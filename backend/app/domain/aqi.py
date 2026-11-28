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
    if aqi_value is None:
        return None
    if isinstance(aqi_value, float) and not math.isfinite(aqi_value):
        return None
    val = float(aqi_value)
    if val < 0:
        return None
    if val <= 50:
        return "good"
    if val <= 100:
        return "moderate"
    if val <= 150:
        return "unhealthy_for_sensitive_groups"
    if val <= 200:
        return "unhealthy"
    if val <= 300:
        return "very_unhealthy"
    return "hazardous"


def sanitize_pollutant(value: float | int | None) -> float | None:
    """Return finite non-negative pollutant value or None if missing/invalid."""
    if value is None:
        return None
    try:
        fval = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(fval) or fval < 0:
        return None
    return round(fval, 2)


def sanitize_aqi(value: float | int | None) -> int | None:
    """Return finite non-negative integer AQI or None."""
    if value is None:
        return None
    try:
        fval = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(fval) or fval < 0:
        return None
    return round(fval)
