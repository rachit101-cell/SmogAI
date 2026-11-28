"""City search and environment snapshot endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import BaseModel, ConfigDict

from app.config import Settings, get_settings
from app.services.environment import EnvironmentService

router = APIRouter(tags=["environment"])

_env_services: dict[str, EnvironmentService] = {}


def get_environment_service(
    cfg: Annotated[Settings, Depends(get_settings)],
) -> EnvironmentService:
    """Return EnvironmentService instance keyed by app_mode."""
    key = f"{cfg.app_mode}:{cfg.cache_ttl_seconds}"
    if key not in _env_services:
        _env_services[key] = EnvironmentService(cfg)
    return _env_services[key]


class Coordinates(BaseModel):
    """Latitude and longitude coordinate pair."""

    model_config = ConfigDict(extra="forbid")
    lat: float
    lon: float


class CityMatch(BaseModel):
    """Canonical city match returned by search."""

    model_config = ConfigDict(extra="forbid")
    city_id: str
    name: str
    region: str
    country: str
    timezone: str
    coordinates: Coordinates


class CitiesResponse(BaseModel):
    """City search response wrapper with active operational mode."""

    model_config = ConfigDict(extra="forbid")
    cities: list[CityMatch]
    mode: str


class AqiInfo(BaseModel):
    """Normalized Air Quality Index summary under a single documented standard."""

    model_config = ConfigDict(extra="forbid")
    value: int | None
    standard: str
    category: str | None


class PollutantsInfo(BaseModel):
    """Normalized fine and coarse particulate concentrations."""

    model_config = ConfigDict(extra="forbid")
    pm25: float | None
    pm10: float | None
    unit: str


class HourlySlot(BaseModel):
    """Single hourly air quality forecast data point."""

    model_config = ConfigDict(extra="forbid")
    time: str
    pm25: float | None
    pm10: float | None
    aqi: int | None


class CleanerWindow(BaseModel):
    """Relatively lower modelled PM2.5 interval within a fresh forecast."""

    model_config = ConfigDict(extra="forbid")
    start_time: str
    end_time: str
    avg_pm25: float
    note: str


class PriorityAction(BaseModel):
    """Deterministic priority guidance action card."""

    model_config = ConfigDict(extra="forbid")
    id: str
    title: str
    reason: str


class EnvironmentResponse(BaseModel):
    """Current and 24-hour forecast environment snapshot."""

    model_config = ConfigDict(extra="forbid")
    snapshot_id: str
    city_id: str
    city_name: str
    timezone: str
    source: str
    model_vs_measurement: str
    standard: str
    valid_at: str
    fetched_at: str
    age_seconds: int
    status: str
    aqi: AqiInfo
    pollutants: PollutantsInfo
    hourly: list[HourlySlot]
    cleaner_windows: list[CleanerWindow]
    priority_actions: list[PriorityAction]


@router.get("/cities", response_model=CitiesResponse)
async def search_cities(
    request: Request,
    q: Annotated[str, Query(min_length=2, max_length=80)],
    svc: Annotated[EnvironmentService, Depends(get_environment_service)],
    cfg: Annotated[Settings, Depends(get_settings)],
) -> CitiesResponse:
    """Search for cities (2-80 chars) and return up to 8 canonical matches."""
    client = request.app.state.http_client
    records = await svc.search_cities(q, client)
    return CitiesResponse(
        cities=[
            CityMatch(
                city_id=r["city_id"],
                name=r["name"],
                region=r["region"],
                country=r["country"],
                timezone=r["timezone"],
                coordinates=Coordinates(lat=r["lat"], lon=r["lon"]),
            )
            for r in records
        ],
        mode=cfg.app_mode,
    )


@router.get("/environment", response_model=EnvironmentResponse)
async def get_environment(
    request: Request,
    response: Response,
    city_id: Annotated[str, Query(min_length=3, max_length=120)],
    svc: Annotated[EnvironmentService, Depends(get_environment_service)],
) -> EnvironmentResponse:
    """Get current and 24-hour forecast air quality snapshot for a canonical city_id."""
    client = request.app.state.http_client
    data = await svc.get_environment(city_id, client)
    response.headers["Cache-Control"] = (
        "no-store" if data.get("status") == "stale" else "private, max-age=30"
    )
    return EnvironmentResponse.model_validate(data)
