"""Versioned emission factors and curated public health guidance sources."""

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal


@dataclass(frozen=True)
class EmissionFactor:
    """Versioned transport emission factor with explicit boundary and unit."""

    factor_id: str
    factor_version: str
    mode: str
    kg_co2_per_km: Decimal
    basis: Literal["per_vehicle", "per_passenger"]
    boundary: str
    geography: str
    year: int
    source_url: str
    is_demo_illustrative: bool


FACTOR_VERSION = "sw-factors-2026.1-demo"

EMISSION_FACTORS: dict[str, EmissionFactor] = {
    "car": EmissionFactor(
        factor_id="EF_CAR_PETROL_DEMO",
        factor_version=FACTOR_VERSION,
        mode="car",
        kg_co2_per_km=Decimal("0.18"),
        basis="per_vehicle",
        boundary="tailpipe_co2_illustrative",
        geography="Global/Demo",
        year=2026,
        source_url="https://www.epa.gov/greenvehicles/greenhouse-gas-emissions-typical-passenger-vehicle",
        is_demo_illustrative=True,
    ),
    "two_wheeler": EmissionFactor(
        factor_id="EF_TWO_WHEELER_DEMO",
        factor_version=FACTOR_VERSION,
        mode="two_wheeler",
        kg_co2_per_km=Decimal("0.07"),
        basis="per_vehicle",
        boundary="tailpipe_co2_illustrative",
        geography="Global/Demo",
        year=2026,
        source_url="https://www.epa.gov/greenvehicles/greenhouse-gas-emissions-typical-passenger-vehicle",
        is_demo_illustrative=True,
    ),
    "ev_car": EmissionFactor(
        factor_id="EF_EV_CAR_DEMO",
        factor_version=FACTOR_VERSION,
        mode="ev_car",
        kg_co2_per_km=Decimal("0.05"),
        basis="per_vehicle",
        boundary="grid_electricity_proxy_illustrative",
        geography="Global/Demo",
        year=2026,
        source_url="https://www.epa.gov/greenvehicles/greenhouse-gas-emissions-typical-passenger-vehicle",
        is_demo_illustrative=True,
    ),
    "bus": EmissionFactor(
        factor_id="EF_BUS_PAX_DEMO",
        factor_version=FACTOR_VERSION,
        mode="bus",
        kg_co2_per_km=Decimal("0.08"),
        basis="per_passenger",
        boundary="tailpipe_co2_per_passenger_illustrative",
        geography="Global/Demo",
        year=2026,
        source_url="https://www.epa.gov/greenvehicles/greenhouse-gas-emissions-typical-passenger-vehicle",
        is_demo_illustrative=True,
    ),
    "metro": EmissionFactor(
        factor_id="EF_METRO_PAX_DEMO",
        factor_version=FACTOR_VERSION,
        mode="metro",
        kg_co2_per_km=Decimal("0.04"),
        basis="per_passenger",
        boundary="grid_electricity_per_passenger_illustrative",
        geography="Global/Demo",
        year=2026,
        source_url="https://www.epa.gov/greenvehicles/greenhouse-gas-emissions-typical-passenger-vehicle",
        is_demo_illustrative=True,
    ),
    "walk": EmissionFactor(
        factor_id="EF_WALK_ZERO",
        factor_version=FACTOR_VERSION,
        mode="walk",
        kg_co2_per_km=Decimal("0.00"),
        basis="per_passenger",
        boundary="tailpipe_co2_only",
        geography="Global",
        year=2026,
        source_url="https://www.epa.gov/greenvehicles/greenhouse-gas-emissions-typical-passenger-vehicle",
        is_demo_illustrative=False,
    ),
    "cycle": EmissionFactor(
        factor_id="EF_CYCLE_ZERO",
        factor_version=FACTOR_VERSION,
        mode="cycle",
        kg_co2_per_km=Decimal("0.00"),
        basis="per_passenger",
        boundary="tailpipe_co2_only",
        geography="Global",
        year=2026,
        source_url="https://www.epa.gov/greenvehicles/greenhouse-gas-emissions-typical-passenger-vehicle",
        is_demo_illustrative=False,
    ),
    "none": EmissionFactor(
        factor_id="EF_NO_TRIP",
        factor_version=FACTOR_VERSION,
        mode="none",
        kg_co2_per_km=Decimal("0.00"),
        basis="per_passenger",
        boundary="avoided_commute_tailpipe_only",
        geography="Global",
        year=2026,
        source_url="https://www.epa.gov/greenvehicles/greenhouse-gas-emissions-typical-passenger-vehicle",
        is_demo_illustrative=False,
    ),
}


@dataclass(frozen=True)
class GuidanceSource:
    """Verified public health guidance reference."""

    source_id: str
    title: str
    url: str
    reviewed_date: str
    limitations: str


GUIDANCE_SOURCES: dict[str, GuidanceSource] = {
    "SRC_AIRNOW_AQI": GuidanceSource(
        source_id="SRC_AIRNOW_AQI",
        title="US EPA AirNow AQI Basics",
        url="https://www.airnow.gov/aqi/aqi-basics/",
        reviewed_date="2026-11-01",
        limitations=(
            "US AQI scale; city-level modelled estimates do not represent street-level exposure."
        ),
    ),
    "SRC_EPA_IAQ": GuidanceSource(
        source_id="SRC_EPA_IAQ",
        title="US EPA Indoor Air Quality (IAQ)",
        url="https://www.epa.gov/indoor-air-quality-iaq",
        reviewed_date="2026-11-01",
        limitations=(
            "General source-control and ventilation principles; "
            "does not estimate indoor PM without sensors."
        ),
    ),
}
