"""Environment service: city search, air quality snapshot, cache, and priority actions."""

from collections.abc import Mapping
from datetime import UTC, datetime
from hashlib import sha256
from typing import Any

import httpx

from app.config import Settings
from app.domain.aqi import (
    US_AQI_STANDARD,
    classify_us_aqi,
    sanitize_aqi,
    sanitize_pollutant,
)
from app.errors import AppError
from app.providers.demo import (
    CityRecord,
    build_demo_forecast,
    get_demo_city,
    search_demo_cities,
)
from app.providers.open_meteo import (
    fetch_open_meteo_air_quality,
    parse_open_meteo_city_id,
    search_open_meteo_cities,
)
from app.services.cache import CoalescingTTLCache


def _build_priority_actions(aqi_category: str | None) -> list[dict[str, str]]:
    """Return 3 deterministic priority actions based on AQI category."""
    if aqi_category in ("very_unhealthy", "hazardous", "unhealthy"):
        return [
            {
                "id": "ACT_AVOID_OUTDOOR_EXERTION",
                "title": "Move strenuous exercise indoors",
                "reason": "Elevated PM2.5 increases inhalation during exertion.",
            },
            {
                "id": "ACT_REDUCE_INDOOR_SMOKE",
                "title": "Eliminate indoor smoke & incense",
                "reason": "Indoor combustion adds directly to fine particulate load.",
            },
            {
                "id": "ACT_SHIFT_FLEXIBLE_TRIPS",
                "title": "Consolidate or shift flexible errands",
                "reason": "Reduces both outdoor transit exposure and tailpipe emissions.",
            },
        ]
    if aqi_category in ("moderate", "unhealthy_for_sensitive_groups"):
        return [
            {
                "id": "ACT_SHIFT_FLEXIBLE_OUTDOOR",
                "title": "Prefer lower-PM2.5 hours for outdoor tasks",
                "reason": "Sensitive groups benefit from avoiding peak inversion hours.",
            },
            {
                "id": "ACT_SHARED_COMMUTE",
                "title": "Carpool or use public transit where feasible",
                "reason": "Lowers per-person commute emissions.",
            },
            {
                "id": "ACT_COOKING_EXHAUST",
                "title": "Use kitchen exhaust while cooking",
                "reason": "Ventilates cooking particulates safely.",
            },
        ]
    return [
        {
            "id": "ACT_MAINTAIN_VENTILATION",
            "title": "Ventilate living spaces during clean hours",
            "reason": "Outdoor air quality is currently favorable for fresh air exchange.",
        },
        {
            "id": "ACT_LOW_EMISSION_COMMUTE",
            "title": "Walk, cycle, or use transit for short trips",
            "reason": "Keeps local emissions low while outdoor air is good.",
        },
        {
            "id": "ACT_AVOID_IDLING",
            "title": "Turn off engine when safely parked",
            "reason": "Prevents unnecessary localized exhaust.",
        },
    ]


def _extract_cleaner_windows(hourly: list[dict[str, Any]], is_stale: bool) -> list[dict[str, Any]]:
    """Identify up to 2 relatively lower-PM2.5 windows only when forecast is fresh and complete."""
    if is_stale or len(hourly) < 12:
        return []
    valid_slots = [
        (idx, slot)
        for idx, slot in enumerate(hourly)
        if sanitize_pollutant(slot.get("pm25")) is not None
    ]
    if len(valid_slots) < 12:
        return []

    best_idx = min(valid_slots, key=lambda pair: float(pair[1]["pm25"]))[0]
    end_idx = min(len(hourly) - 1, best_idx + 2)
    start_time = str(hourly[best_idx]["time"])
    end_time = str(hourly[end_idx]["time"])
    avg_pm25 = round(
        sum(
            float(hourly[i]["pm25"])
            for i in range(best_idx, end_idx + 1)
            if hourly[i]["pm25"] is not None
        )
        / max(1, (end_idx - best_idx + 1)),
        1,
    )
    return [
        {
            "start_time": start_time,
            "end_time": end_time,
            "avg_pm25": avg_pm25,
            "note": "Relatively lower modelled PM2.5 window (not guaranteed safe).",
        }
    ]


class EnvironmentService:
    """Coordinates city search and air quality snapshots with caching and coalescing."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.cache: CoalescingTTLCache[dict[str, Any]] = CoalescingTTLCache(
            max_entries=settings.cache_max_entries,
            ttl_seconds=settings.cache_ttl_seconds,
            stale_max_seconds=settings.cache_stale_max_seconds,
        )

    async def search_cities(self, query: str, client: httpx.AsyncClient) -> list[CityRecord]:
        """Search cities via demo fixtures or Open-Meteo geocoding."""
        if self.settings.app_mode == "demo":
            return search_demo_cities(query, limit=8)
        return await search_open_meteo_cities(client, query, limit=8)

    async def get_environment(self, city_id: str, client: httpx.AsyncClient) -> dict[str, Any]:
        """Fetch or return cached environment snapshot for a canonical city ID."""
        if self.settings.app_mode == "demo":
            if not city_id.startswith("demo:") or get_demo_city(city_id) is None:
                raise AppError(404, "CITY_NOT_FOUND", "Demo city not found.")
            demo_raw = build_demo_forecast(city_id)
            return self._format_snapshot(
                city_id=city_id,
                city_name=demo_raw["city"]["name"],
                timezone=demo_raw["city"]["timezone"],
                raw=demo_raw,
                status="demo",
                age_seconds=0,
            )

        # Live mode: never silently fall back to demo
        coords = parse_open_meteo_city_id(city_id)
        if coords is None:
            raise AppError(404, "CITY_NOT_FOUND", "Invalid or unknown live city ID.")
        lat, lon = coords
        cache_key = f"env:live:{lat:.4f},{lon:.4f}"

        raw, is_stale, age_seconds = await self.cache.get_or_fetch(
            cache_key,
            lambda: fetch_open_meteo_air_quality(client, lat, lon),
        )
        status = "stale" if is_stale else "live"
        return self._format_snapshot(
            city_id=city_id,
            city_name="New Delhi" if city_id == "demo:new-delhi" else city_id,
            timezone=str(raw.get("timezone") or "UTC"),
            raw=raw,
            status=status,
            age_seconds=age_seconds,
        )

    def _format_snapshot(
        self,
        city_id: str,
        city_name: str,
        timezone: str,
        raw: Mapping[str, Any],
        status: str,
        age_seconds: int,
    ) -> dict[str, Any]:
        aqi_val = sanitize_aqi(raw.get("current_aqi"))
        aqi_cat = classify_us_aqi(aqi_val)
        pm25 = sanitize_pollutant(raw.get("current_pm25"))
        pm10 = sanitize_pollutant(raw.get("current_pm10"))

        hourly_clean: list[dict[str, Any]] = []
        for slot in raw.get("hourly") or []:
            hourly_clean.append(
                {
                    "time": str(slot.get("time", "")),
                    "pm25": sanitize_pollutant(slot.get("pm25")),
                    "pm10": sanitize_pollutant(slot.get("pm10")),
                    "aqi": sanitize_aqi(slot.get("aqi")),
                }
            )

        is_stale = status == "stale"
        valid_at = str(raw.get("valid_at") or datetime.now(UTC).isoformat())
        digest = sha256(f"{city_id}:{valid_at}:{status}".encode()).hexdigest()[:16]

        return {
            "snapshot_id": f"snap_{digest}",
            "city_id": city_id,
            "city_name": city_name,
            "timezone": timezone,
            "source": str(raw.get("source", "")),
            "model_vs_measurement": str(raw.get("model_vs_measurement", "modelled")),
            "standard": US_AQI_STANDARD,
            "valid_at": valid_at,
            "fetched_at": str(raw.get("fetched_at") or datetime.now(UTC).isoformat()),
            "age_seconds": age_seconds,
            "status": status,
            "aqi": {
                "value": aqi_val,
                "standard": US_AQI_STANDARD,
                "category": aqi_cat,
            },
            "pollutants": {
                "pm25": pm25,
                "pm10": pm10,
                "unit": "µg/m³",
            },
            "hourly": hourly_clean,
            "cleaner_windows": _extract_cleaner_windows(hourly_clean, is_stale=is_stale),
            "priority_actions": _build_priority_actions(aqi_cat),
        }
