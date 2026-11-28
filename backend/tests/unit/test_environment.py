"""Tests for Phase 2 environment: AQI boundaries, sanitization, stale cache, and coalescing."""

import asyncio
import math
import time
from typing import Any

import httpx
import pytest
from app.config import Settings
from app.domain.aqi import classify_us_aqi, sanitize_pollutant
from app.errors import AppError
from app.services.cache import CoalescingTTLCache
from app.services.environment import EnvironmentService
from fastapi.testclient import TestClient


@pytest.mark.parametrize(
    ("aqi", "expected"),
    [
        (0, "good"),
        (50, "good"),
        (51, "moderate"),
        (100, "moderate"),
        (101, "unhealthy_for_sensitive_groups"),
        (150, "unhealthy_for_sensitive_groups"),
        (151, "unhealthy"),
        (200, "unhealthy"),
        (201, "very_unhealthy"),
        (300, "very_unhealthy"),
        (301, "hazardous"),
        (450, "hazardous"),
        (-1, None),
        (None, None),
        (math.nan, None),
        (math.inf, None),
    ],
)
def test_u01_aqi_category_boundaries(aqi: float | int | None, expected: str | None) -> None:
    assert classify_us_aqi(aqi) == expected


def test_u02_pollutant_sanitization() -> None:
    assert sanitize_pollutant(None) is None
    assert sanitize_pollutant(-5.0) is None
    assert sanitize_pollutant(math.nan) is None
    assert sanitize_pollutant(math.inf) is None
    assert sanitize_pollutant(0.0) == 0.0
    assert sanitize_pollutant(123.456) == 123.46


def test_demo_city_search_and_environment_differentiation(client: TestClient) -> None:
    cities_resp = client.get("/api/v1/cities", params={"q": "Delhi"})
    assert cities_resp.status_code == 200
    cities = cities_resp.json()["cities"]
    assert len(cities) == 1
    assert cities[0]["city_id"] == "demo:new-delhi"

    # Only Delhi is included in demo database
    other_resp = client.get("/api/v1/cities", params={"q": "London"})
    assert other_resp.status_code == 200
    assert other_resp.json()["cities"] == []

    delhi_env = client.get("/api/v1/environment", params={"city_id": "demo:new-delhi"}).json()
    assert delhi_env["status"] == "demo"
    assert delhi_env["aqi"]["standard"] == "US AQI (Open-Meteo)"
    assert delhi_env["pollutants"]["unit"] == "µg/m³"
    assert delhi_env["aqi"]["category"] in ("very_unhealthy", "hazardous")
    assert len(delhi_env["priority_actions"]) >= 1


@pytest.mark.asyncio
async def test_p01_concurrent_cache_misses_coalesce_to_one_upstream_call() -> None:
    cache: CoalescingTTLCache[dict[str, Any]] = CoalescingTTLCache(
        max_entries=16, ttl_seconds=60, stale_max_seconds=300
    )
    call_count = 0

    async def slow_fetch() -> dict[str, Any]:
        nonlocal call_count
        call_count += 1
        await asyncio.sleep(0.05)
        return {"pm25": 42.0}

    results = await asyncio.gather(*[cache.get_or_fetch("city:1", slow_fetch) for _ in range(10)])
    assert call_count == 1
    assert all(r[0]["pm25"] == 42.0 for r in results)


@pytest.mark.asyncio
async def test_i02_live_provider_timeout_uses_stale_cache_not_demo_fallback() -> None:
    settings = Settings(
        app_mode="live",
        database_url="sqlite:///./live_test.db",
        demo_database_url="sqlite:///./demo_test.db",
        session_secret="live-test-secret-key-at-least-32-characters-long",
        cache_ttl_seconds=30,
        cache_stale_max_seconds=3600,
    )
    svc = EnvironmentService(settings)

    async def ok_transport(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "timezone": "Asia/Kolkata",
                "current": {
                    "time": "2026-11-27T10:00",
                    "pm2_5": 190.0,
                    "pm10": 280.0,
                    "us_aqi": 240,
                },
                "hourly": {
                    "time": [f"2026-11-27T{h:02d}:00" for h in range(24)],
                    "pm2_5": [190.0] * 24,
                    "pm10": [280.0] * 24,
                    "us_aqi": [240] * 24,
                },
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(ok_transport)) as client:
        fresh = await svc.get_environment("om:1261481:28.6139,77.2090", client)
        assert fresh["status"] == "live"
        assert len(fresh["cleaner_windows"]) >= 1

    # Force cache entry to be expired past TTL (30s) but within stale window (3600s)
    cache_key = "env:live:28.6139,77.2090"
    svc.cache._store[cache_key].stored_monotonic = time.monotonic() - 120

    async def failing_transport(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("Upstream timeout", request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(failing_transport)) as client:
        stale = await svc.get_environment("om:1261481:28.6139,77.2090", client)
        assert stale["status"] == "stale"
        assert stale["age_seconds"] >= 100
        # Stale forecast must suppress time-specific cleaner windows
        assert stale["cleaner_windows"] == []

    # Without cache, live timeout must fail 503, never return demo values
    svc.cache.clear()
    async with httpx.AsyncClient(transport=httpx.MockTransport(failing_transport)) as client:
        with pytest.raises(AppError) as exc_info:
            await svc.get_environment("om:1261481:28.6139,77.2090", client)
        assert exc_info.value.status_code == 503
