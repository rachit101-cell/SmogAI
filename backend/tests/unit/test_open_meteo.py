"""Unit tests for Open-Meteo HTTP provider with mocked transport."""

import httpx
import pytest
from app.errors import AppError
from app.providers.open_meteo import (
    fetch_open_meteo_air_quality,
    parse_open_meteo_city_id,
    search_open_meteo_cities,
)


def test_parse_open_meteo_city_id_cases() -> None:
    assert parse_open_meteo_city_id("demo:new-delhi") == (28.6139, 77.2090)
    assert parse_open_meteo_city_id("demo:other") is None
    assert parse_open_meteo_city_id("om:123") is None
    assert parse_open_meteo_city_id("om:123:28.6") is None
    assert parse_open_meteo_city_id("om:123:bad,77.2") is None
    assert parse_open_meteo_city_id("om:123:99.0,77.2") is None
    assert parse_open_meteo_city_id("om:123:28.6,77.2") == (28.6, 77.2)


@pytest.mark.asyncio
async def test_search_open_meteo_cities_success_and_error() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "results": [
                    {
                        "id": 1261481,
                        "name": "New Delhi",
                        "admin1": "Delhi",
                        "country": "India",
                        "timezone": "Asia/Kolkata",
                        "latitude": 28.6139,
                        "longitude": 77.209,
                    },
                    {"id": None, "name": "Incomplete"},
                ]
            },
        )

    transport = httpx.MockTransport(handler)
    async with httpx.AsyncClient(transport=transport) as client:
        cities = await search_open_meteo_cities(client, "Delhi", limit=5)
        assert len(cities) == 1
        assert cities[0]["city_id"].startswith("om:1261481:")

    def err_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(502)

    async with httpx.AsyncClient(transport=httpx.MockTransport(err_handler)) as client:
        with pytest.raises(AppError) as exc_info:
            await search_open_meteo_cities(client, "Delhi")
        assert exc_info.value.status_code == 503


@pytest.mark.asyncio
async def test_fetch_open_meteo_air_quality_success_and_error() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "current": {
                    "time": "2026-11-27T12:00",
                    "pm2_5": 110.5,
                    "pm10": 180.0,
                    "us_aqi": 179,
                },
                "hourly": {
                    "time": ["2026-11-27T12:00", "2026-11-27T13:00"],
                    "pm2_5": [110.5, 95.0],
                    "pm10": [180.0, 160.0],
                    "us_aqi": [179, 171],
                },
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        data = await fetch_open_meteo_air_quality(client, 28.6139, 77.209, "Asia/Kolkata")
        assert data["current_pm25"] == 110.5
        assert len(data["hourly"]) == 2

    def err_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500)

    async with httpx.AsyncClient(transport=httpx.MockTransport(err_handler)) as client:
        with pytest.raises(AppError) as exc_info:
            await fetch_open_meteo_air_quality(client, 28.6139, 77.209)
        assert exc_info.value.status_code == 503
