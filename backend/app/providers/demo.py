"""Deterministic offline demo city and air quality fixtures."""

from datetime import UTC, datetime, timedelta
from typing import TypedDict
from zoneinfo import ZoneInfo


class CityRecord(TypedDict):
    """Canonical city metadata returned by search providers."""

    city_id: str
    name: str
    region: str
    country: str
    timezone: str
    lat: float
    lon: float


class HourlyDemoSlot(TypedDict):
    """Single hourly air quality data point in a demo forecast."""

    time: str
    pm25: float
    pm10: float
    aqi: int


class DemoForecastPayload(TypedDict):
    """Deterministic 24-hour forecast fixture payload."""

    city: CityRecord
    source: str
    model_vs_measurement: str
    valid_at: str
    fetched_at: str
    current_pm25: float
    current_pm10: float
    current_aqi: int
    hourly: list[HourlyDemoSlot]


class DemoCityProfile(TypedDict):
    """Static baseline configuration for a synthetic demo city."""

    city: CityRecord
    base_pm25: float
    base_pm10: float
    base_aqi: int
    diurnal_amplitude: float


DEMO_CITIES: dict[str, DemoCityProfile] = {
    "demo:new-delhi": {
        "city": {
            "city_id": "demo:new-delhi",
            "name": "New Delhi",
            "region": "Delhi",
            "country": "India",
            "timezone": "Asia/Kolkata",
            "lat": 28.6139,
            "lon": 77.2090,
        },
        "base_pm25": 235.0,
        "base_pm10": 340.0,
        "base_aqi": 312,
        "diurnal_amplitude": 55.0,
    },
}


def search_demo_cities(query: str, limit: int = 8) -> list[CityRecord]:
    """Search deterministic demo cities by name, region, or country."""
    q = query.strip().lower()
    matches: list[CityRecord] = []
    for entry in DEMO_CITIES.values():
        city = entry["city"]
        haystack = f"{city['name']} {city['region']} {city['country']}".lower()
        if q in haystack:
            matches.append(city)
    return matches[:limit]


def get_demo_city(city_id: str) -> CityRecord | None:
    """Lookup canonical demo city by ID."""
    entry = DEMO_CITIES.get(city_id)
    return entry["city"] if entry else None


def build_demo_forecast(city_id: str, now_utc: datetime | None = None) -> DemoForecastPayload:
    """Build a deterministic 24-hour forecast fixture for a demo city."""
    entry = DEMO_CITIES[city_id]
    city = entry["city"]
    tz = ZoneInfo(city["timezone"])
    base_utc = (now_utc or datetime.now(UTC)).replace(minute=0, second=0, microsecond=0)
    local_start = base_utc.astimezone(tz).replace(hour=0, minute=0, second=0, microsecond=0)

    # Deterministic diurnal curve: higher morning/late-evening winter inversion, lower 13:00-16:00
    hourly_offsets = [
        1.15,
        1.12,
        1.08,
        1.05,
        1.05,
        1.10,
        1.20,
        1.25,
        1.22,
        1.10,
        0.95,
        0.85,
        0.75,
        0.68,
        0.65,
        0.70,
        0.82,
        0.95,
        1.08,
        1.18,
        1.22,
        1.20,
        1.18,
        1.16,
    ]

    hourly: list[HourlyDemoSlot] = []
    for h in range(24):
        slot_dt = local_start + timedelta(hours=h)
        factor = hourly_offsets[h]
        pm25 = round(max(2.0, entry["base_pm25"] * factor), 1)
        pm10 = round(max(4.0, entry["base_pm10"] * factor), 1)
        aqi = max(10, round(entry["base_aqi"] * factor))
        hourly.append(
            {
                "time": slot_dt.isoformat(),
                "pm25": pm25,
                "pm10": pm10,
                "aqi": aqi,
            }
        )

    current_hour = base_utc.astimezone(tz).hour
    current_slot = hourly[current_hour]
    return {
        "city": city,
        "source": "SmogWise Deterministic Demo Fixture (Offline Mode)",
        "model_vs_measurement": "modelled_fixture",
        "valid_at": base_utc.isoformat(),
        "fetched_at": (now_utc or datetime.now(UTC)).isoformat(),
        "current_pm25": current_slot["pm25"],
        "current_pm10": current_slot["pm10"],
        "current_aqi": current_slot["aqi"],
        "hourly": hourly,
    }
