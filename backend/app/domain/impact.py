"""Deterministic Decimal impact calculations for outdoor exposure proxy and transport emissions."""

from collections.abc import Mapping
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Literal

from app.domain.factors import EMISSION_FACTORS, FACTOR_VERSION, EmissionFactor

HOURS_PER_DAY = 24
MINUTES_PER_HOUR = 60
PERCENT_SCALE = Decimal("100")
DISPLAY_QUANTUM = Decimal("0.01")


def round_display(val: Decimal | None) -> float | None:
    """Round Decimal to 2 decimal places for display only."""
    if val is None:
        return None
    return float(val.quantize(DISPLAY_QUANTUM, rounding=ROUND_HALF_UP))


@dataclass
class ComparisonMetric:
    """Server-owned comparison metric with provenance and limitations."""

    metric_id: str
    label: str
    unit: str
    baseline: float | None
    alternative: float | None
    difference: float | None  # baseline - alternative (positive = reduction, negative = increase)
    percent_change: float | None
    status: Literal["available", "unavailable"]
    method: str
    factor_version: str
    assumptions: list[str]
    limitations: list[str]


def compute_outdoor_exposure_proxy(
    activities: list[dict[str, Any]],
    hourly_slots: list[dict[str, Any]],
) -> Decimal | None:
    """Compute sum(hourly PM2.5 * outdoor duration in hours) in µg·h/m³.

    Returns None if any overlapping hourly bin for an outdoor activity has missing PM2.5.
    Indoor and transit activities are excluded explicitly.
    """
    outdoor_acts = [a for a in activities if a.get("setting") == "outdoor"]
    if not outdoor_acts:
        return Decimal("0")

    if len(hourly_slots) < HOURS_PER_DAY:
        return None

    total = Decimal("0")
    for act in outdoor_acts:
        start = int(act["start_minute"])
        end = start + int(act["duration_min"])
        for hour_idx in range(HOURS_PER_DAY):
            bin_start = hour_idx * MINUTES_PER_HOUR
            bin_end = (hour_idx + 1) * MINUTES_PER_HOUR
            overlap = min(end, bin_end) - max(start, bin_start)
            if overlap <= 0:
                continue
            pm25_raw = hourly_slots[hour_idx].get("pm25")
            if pm25_raw is None:
                return None
            pm25 = Decimal(str(pm25_raw))
            total += pm25 * (Decimal(overlap) / Decimal(MINUTES_PER_HOUR))
    return total


def compute_transport_emissions(
    activities: list[dict[str, Any]],
    factor_registry: Mapping[str, EmissionFactor] | None = None,
) -> tuple[Decimal | None, list[str]]:
    """Compute estimated transport CO2 (kg) across activities using Decimal.

    Returns (None, assumptions) if any motorized trip lacks a valid factor.
    """
    factors = EMISSION_FACTORS if factor_registry is None else factor_registry
    total = Decimal("0")
    assumptions: list[str] = []

    for act in activities:
        mode = str(act.get("mode", "none"))
        distance = Decimal(str(act.get("distance_km", 0)))
        if distance <= Decimal("0") or mode == "none":
            continue
        factor = factors.get(mode)
        if factor is None:
            return None, [f"Missing or incompatible emission factor for mode '{mode}'."]

        if factor.basis == "per_vehicle":
            occupancy = max(1, int(act.get("occupancy", 1)))
            allocated = (distance * factor.kg_co2_per_km) / Decimal(occupancy)
            total += allocated
            assumptions.append(
                f"{act.get('label', mode)}: {distance} km × {factor.kg_co2_per_km} kg/veh-km "
                f"/ {occupancy} occ ({factor.boundary})"
            )
        else:
            allocated = distance * factor.kg_co2_per_km
            total += allocated
            assumptions.append(
                f"{act.get('label', mode)}: {distance} km × {factor.kg_co2_per_km} kg/pax-km "
                f"({factor.boundary})"
            )

    return total, assumptions


def _summarize_metric_delta(
    baseline: Decimal | None,
    alternative: Decimal | None,
) -> tuple[Decimal | None, float | None, Literal["available", "unavailable"]]:
    """Compute signed difference, percentage change (when baseline > 0), and status."""
    if baseline is None or alternative is None:
        return None, None, "unavailable"
    diff = baseline - alternative
    pct = round_display((diff / baseline) * PERCENT_SCALE) if baseline > Decimal("0") else None
    return diff, pct, "available"


def compare_scenarios(
    baseline_activities: list[dict[str, Any]],
    alternative_activities: list[dict[str, Any]],
    hourly_slots: list[dict[str, Any]],
    factor_registry: Mapping[str, EmissionFactor] | None = None,
) -> list[ComparisonMetric]:
    """Compute separate outdoor exposure proxy and transport emissions comparisons."""
    base_exp = compute_outdoor_exposure_proxy(baseline_activities, hourly_slots)
    alt_exp = compute_outdoor_exposure_proxy(alternative_activities, hourly_slots)
    exp_diff, exp_pct, exp_status = _summarize_metric_delta(base_exp, alt_exp)

    exposure_metric = ComparisonMetric(
        metric_id="METRIC_OUTDOOR_EXPOSURE_PROXY",
        label="Modeled Outdoor PM2.5 Exposure Proxy",
        unit="µg·h/m³",
        baseline=round_display(base_exp),
        alternative=round_display(alt_exp),
        difference=round_display(exp_diff),
        percent_change=exp_pct,
        status=exp_status,
        method="Sum of hourly modelled PM2.5 (µg/m³) × overlapping outdoor duration (hours).",
        factor_version=FACTOR_VERSION,
        assumptions=[
            "Uses city-scale hourly modelled PM2.5 forecast.",
            "Indoor and transit activities are excluded from outdoor proxy.",
        ],
        limitations=[
            "Not inhaled dose, indoor concentration, or medical risk.",
            "Missing hourly PM2.5 bins mark the scenario unavailable.",
        ],
    )

    base_co2, base_assump = compute_transport_emissions(baseline_activities, factor_registry)
    alt_co2, alt_assump = compute_transport_emissions(alternative_activities, factor_registry)
    co2_diff, co2_pct, co2_status = _summarize_metric_delta(base_co2, alt_co2)

    emissions_metric = ComparisonMetric(
        metric_id="METRIC_TRANSPORT_EMISSIONS",
        label="Estimated Transport Tailpipe Emissions",
        unit="kg CO2",
        baseline=round_display(base_co2),
        alternative=round_display(alt_co2),
        difference=round_display(co2_diff),
        percent_change=co2_pct,
        status=co2_status,
        method=(
            "Distance × documented mode factor "
            "(divided by occupancy only for per-vehicle factors)."
        ),
        factor_version=FACTOR_VERSION,
        assumptions=base_assump + alt_assump or ["No motorized distance entered."],
        limitations=[
            "Illustrative/regional proxy factors; does not imply AQI or PM2.5 reduction.",
            "Negative savings indicate an emissions increase.",
        ],
    )

    return [exposure_metric, emissions_metric]
