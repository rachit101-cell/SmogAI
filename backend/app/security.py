"""Security utilities: tokens, CSRF, Origin checks, rate limiting, and log redaction."""

import hashlib
import hmac
import secrets
import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import Request

from app.config import Settings, get_settings
from app.errors import AppError


def generate_opaque_token(num_bytes: int = 32) -> str:
    """Generate a cryptographically random URL-safe token (>=256 bits)."""
    return secrets.token_urlsafe(num_bytes)


def hash_token(raw_token: str) -> str:
    """Hash a session or invite token with SHA-256."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_invite_code() -> str:
    """Generate a high-entropy human-typeable invite code (128+ bits)."""
    return secrets.token_urlsafe(16)


def compute_csrf_token(session_token_hash: str, secret: str) -> str:
    """Compute a session-bound HMAC-SHA256 CSRF token."""
    return hmac.new(
        secret.encode("utf-8"),
        session_token_hash.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def verify_csrf_token(session_token_hash: str, provided_token: str, secret: str) -> bool:
    """Constant-time verification of session-bound CSRF token."""
    expected = compute_csrf_token(session_token_hash, secret)
    return hmac.compare_digest(expected, provided_token)


def _is_allowed_origin(value: str, allowed_origin: str, prefix: bool = False) -> bool:
    allowed_set = [allowed_origin]
    if allowed_origin == "http://localhost:3000":
        allowed_set.append("http://127.0.0.1:3000")
    if prefix:
        return any(value.startswith(item) for item in allowed_set)
    return value in allowed_set


def verify_origin(request: Request, settings: Settings | None = None) -> None:
    """Verify Origin or Referer header on state-changing requests."""
    cfg = settings or get_settings()
    origin = request.headers.get("origin")
    if origin is not None:
        if not _is_allowed_origin(origin, cfg.allowed_origin):
            raise AppError(403, "INVALID_ORIGIN", "Request origin is not allowed.")
        return

    referer = request.headers.get("referer")
    if referer is not None and not _is_allowed_origin(referer, cfg.allowed_origin, prefix=True):
        raise AppError(403, "INVALID_ORIGIN", "Request referer is not allowed.")


class SlidingWindowRateLimiter:
    """In-memory single-instance sliding-window rate limiter."""

    def __init__(self) -> None:
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, limit: int, window_seconds: int = 60) -> None:
        """Raise 429 with Retry-After if key exceeds limit in window."""
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            q = self._buckets[key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                retry_after = max(1, int(window_seconds - (now - q[0])) + 1)
                raise AppError(
                    429,
                    "RATE_LIMITED",
                    "Too many requests. Please try again later.",
                    headers={"Retry-After": str(retry_after)},
                )
            q.append(now)

    def reset(self) -> None:
        """Clear all rate limit buckets (for testing)."""
        with self._lock:
            self._buckets.clear()


rate_limiter = SlidingWindowRateLimiter()


def get_client_ip(request: Request) -> str:
    """Return direct client host without trusting arbitrary forwarded headers."""
    if request.client and request.client.host:
        return request.client.host
    return "unknown"
