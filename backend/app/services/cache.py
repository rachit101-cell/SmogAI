"""Bounded LRU/TTL cache with stale fallback and async request coalescing."""

import asyncio
import time
from collections import OrderedDict
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Generic, TypeVar

T = TypeVar("T")


@dataclass
class CacheEntry(Generic[T]):
    """Cached payload paired with its monotonic insertion timestamp."""

    value: T
    stored_monotonic: float


class CoalescingTTLCache(Generic[T]):
    """In-memory bounded cache with fresh TTL, stale window, and in-flight coalescing."""

    def __init__(
        self,
        max_entries: int = 256,
        ttl_seconds: int = 900,
        stale_max_seconds: int = 7200,
    ) -> None:
        self.max_entries = max_entries
        self.ttl_seconds = ttl_seconds
        self.stale_max_seconds = stale_max_seconds
        self._store: OrderedDict[str, CacheEntry[T]] = OrderedDict()
        self._inflight: dict[str, asyncio.Future[T]] = {}
        self._lock = asyncio.Lock()

    def _get_entry(self, key: str) -> tuple[T | None, float]:
        entry = self._store.get(key)
        if entry is None:
            return None, 0.0
        age = time.monotonic() - entry.stored_monotonic
        self._store.move_to_end(key)
        return entry.value, age

    def _put(self, key: str, value: T) -> None:
        self._store[key] = CacheEntry(value=value, stored_monotonic=time.monotonic())
        self._store.move_to_end(key)
        while len(self._store) > self.max_entries:
            self._store.popitem(last=False)

    async def get_or_fetch(
        self, key: str, fetcher: Callable[[], Awaitable[T]]
    ) -> tuple[T, bool, int]:
        """Return (value, is_stale, age_seconds). Coalesces concurrent identical misses."""
        async with self._lock:
            val, age = self._get_entry(key)
            if val is not None and age <= self.ttl_seconds:
                return val, False, int(age)

            existing_future = self._inflight.get(key)
            if existing_future is None:
                loop = asyncio.get_running_loop()
                existing_future = loop.create_future()
                self._inflight[key] = existing_future
                is_owner = True
            else:
                is_owner = False

        if not is_owner:
            result = await existing_future
            return result, False, 0

        try:
            fresh = await fetcher()
            async with self._lock:
                self._put(key, fresh)
                fut = self._inflight.pop(key, None)
                if fut and not fut.done():
                    fut.set_result(fresh)
            return fresh, False, 0
        except Exception as exc:
            async with self._lock:
                stale_val, age = self._get_entry(key)
                fut = self._inflight.pop(key, None)
                if stale_val is not None and age <= self.stale_max_seconds:
                    if fut and not fut.done():
                        fut.set_result(stale_val)
                    return stale_val, True, int(age)
                if fut and not fut.done():
                    fut.set_exception(exc)
            raise

    def clear(self) -> None:
        """Clear cache entries (for testing)."""
        self._store.clear()
        self._inflight.clear()
