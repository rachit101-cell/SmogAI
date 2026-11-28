"""US AQI categorization and pollutant sanitization utilities."""

import math
from typing import Literal

AqiCategory = Literal[
    "good",
    "moderate",
    "unhealthy_for_sensitive_groups",
    "unhealthy",
    "very_unhealthy",
    "hazardous",
]

US_AQI_STANDARD = "US AQI (Open-Meteo)"

_US_AQI_BREAKPOINTS: tuple[tuple[float, AqiCategory], ...] = (
    (50.0, "good"),
    (100.0, "moderate"),
    (150.0, "unhealthy_for_sensitive_groups"),
    (200.0, "unhealthy"),
    (300.0, "very_unhealthy"),
)


def _parse_non_negative_float(value: float | int | None) -> float | None:
    """Parse finite non-negative float or return None if missing or invalid."""
    if value is None:
        return None
    try:
        fval = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(fval) or fval < 0:
        return None
    return fval


def classify_us_aqi(aqi_value: float | int | None) -> AqiCategory | None:
    """Classify numeric US AQI into standard US EPA categories.

    Boundaries:
    0-50: good
    51-100: moderate
    101-150: unhealthy_for_sensitive_groups
    151-200: unhealthy
    201-300: very_unhealthy
    301+: hazardous
    """
    val = _parse_non_negative_float(aqi_value)
    if val is None:
        return None
    for upper_bound, category in _US_AQI_BREAKPOINTS:
        if val <= upper_bound:
            return category
    return "hazardous"


def sanitize_pollutant(value: float | int | None) -> float | None:
    """Return finite non-negative pollutant value rounded to 2 decimals, or None."""
    fval = _parse_non_negative_float(value)
    return round(fval, 2) if fval is not None else None


def sanitize_aqi(value: float | int | None) -> int | None:
    """Return finite non-negative integer AQI, or None."""
    fval = _parse_non_negative_float(value)
    return round(fval) if fval is not None else None
