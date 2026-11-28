"""Open-Meteo geocoding and air quality HTTP provider with allowlisted hosts."""

import asyncio
from datetime import UTC, datetime
from typing import Any

import httpx

from app.errors import AppError
from app.providers.demo import CityRecord

GEOCODING_HOST = "https://geocoding-api.open-meteo.com/v1/search"
AIR_QUALITY_HOST = "https://air-quality-api.open-meteo.com/v1/air-quality"


async def search_open_meteo_cities(
    client: httpx.AsyncClient, query: str, limit: int = 8
) -> list[CityRecord]:
    """Query Open-Meteo Geocoding API with bounded results."""
    try:
        resp = await client.get(
            GEOCODING_HOST,
            params={"name": query, "count": limit, "language": "en", "format": "json"},
        )
        resp.raise_for_status()
        payload: dict[str, Any] = resp.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise AppError(
            503, "PROVIDER_UNAVAILABLE", "Unable to reach city geocoding service."
        ) from exc

    results = payload.get("results") or []
    cities: list[CityRecord] = []
    for item in results[:limit]:
        raw_id = item.get("id")
        lat = item.get("latitude")
        lon = item.get("longitude")
        tz = item.get("timezone") or "UTC"
        if raw_id is None or lat is None or lon is None:
            continue
        cities.append(
            {
                "city_id": f"om:{raw_id}:{float(lat):.4f},{float(lon):.4f}",
                "name": str(item.get("name", "")),
                "region": str(item.get("admin1") or ""),
                "country": str(item.get("country") or ""),
                "timezone": str(tz),
                "lat": float(lat),
                "lon": float(lon),
            }
        )
    return cities


def parse_open_meteo_city_id(city_id: str) -> tuple[float, float] | None:
    """Extract (lat, lon) from canonical Open-Meteo city_id or 'demo:new-delhi'."""
    if city_id == "demo:new-delhi":
        return 28.6139, 77.2090
    if not city_id.startswith("om:"):
        return None
    parts = city_id.split(":")
    if len(parts) != 3:
        return None
    coords = parts[2].split(",")
    if len(coords) != 2:
        return None
    try:
        lat = float(coords[0])
        lon = float(coords[1])
    except ValueError:
        return None
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        return None
    return (lat, lon)


async def fetch_open_meteo_air_quality(
    client: httpx.AsyncClient, lat: float, lon: float, timezone: str = "auto"
) -> dict[str, Any]:
    """Fetch current and 24-hour hourly air quality from Open-Meteo."""
    payload: dict[str, Any] | None = None
    last_exc: Exception | None = None
    for attempt in range(2):
        try:
            resp = await client.get(
                AIR_QUALITY_HOST,
                headers={"User-Agent": "SmogWiseAI/1.0"},
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "current": "pm10,pm2_5,us_aqi",
                    "hourly": "pm10,pm2_5,us_aqi",
                    "forecast_days": 1,
                    "timezone": timezone,
                },
            )
            resp.raise_for_status()
            payload = resp.json()
            break
        except (httpx.HTTPError, ValueError) as exc:
            last_exc = exc
            if attempt == 0:
                await asyncio.sleep(0.6)
    if payload is None:
        raise AppError(
            503, "PROVIDER_UNAVAILABLE", "Unable to reach Open-Meteo air quality service."
        ) from last_exc

    current = payload.get("current") or {}
    hourly_block = payload.get("hourly") or {}
    times = hourly_block.get("time") or []
    pm25_list = hourly_block.get("pm2_5") or []
    pm10_list = hourly_block.get("pm10") or []
    aqi_list = hourly_block.get("us_aqi") or []

    hourly: list[dict[str, object]] = []
    for idx, t in enumerate(times[:24]):
        hourly.append(
            {
                "time": str(t),
                "pm25": pm25_list[idx] if idx < len(pm25_list) else None,
                "pm10": pm10_list[idx] if idx < len(pm10_list) else None,
                "aqi": aqi_list[idx] if idx < len(aqi_list) else None,
            }
        )

    now_iso = datetime.now(UTC).isoformat()
    return {
        "source": "Open-Meteo Air Quality API (CAMS/modelled)",
        "model_vs_measurement": "modelled",
        "timezone": str(payload.get("timezone") or "UTC"),
        "valid_at": str(current.get("time") or now_iso),
        "fetched_at": now_iso,
        "current_pm25": current.get("pm2_5"),
        "current_pm10": current.get("pm10"),
        "current_aqi": current.get("us_aqi"),
        "hourly": hourly,
    }
