"""Tests for Phase 3 domain calculations & optimizer (U03-U08)."""

from decimal import Decimal

import pytest
from app.domain.factors import EMISSION_FACTORS
from app.domain.home_advice import generate_home_advice
from app.domain.impact import (
    compare_scenarios,
    compute_outdoor_exposure_proxy,
    compute_transport_emissions,
)
from app.domain.optimizer import generate_routine_plan, validate_activities
from app.errors import AppError


def test_u03_carpool_20km_allocation() -> None:
    solo = [{"id": "1", "label": "Commute", "mode": "car", "distance_km": 20, "occupancy": 1}]
    shared = [{"id": "1", "label": "Commute", "mode": "car", "distance_km": 20, "occupancy": 2}]

    solo_co2, _ = compute_transport_emissions(solo)
    shared_co2, _ = compute_transport_emissions(shared)
    assert solo_co2 == Decimal("3.60")
    assert shared_co2 == Decimal("1.80")


def test_u04_zero_baseline_negative_saving_and_incompatible_factor() -> None:
    hourly = [
        {"time": f"2026-11-27T{h:02d}:00", "pm25": 100.0, "pm10": 150.0, "aqi": 170}
        for h in range(24)
    ]
    zero_base = [
        {
            "id": "1",
            "label": "Indoor",
            "start_minute": 480,
            "duration_min": 60,
            "setting": "indoor",
            "mode": "none",
            "distance_km": 0,
            "occupancy": 1,
        }
    ]
    alt_with_trip = [
        {
            "id": "1",
            "label": "Drive",
            "start_minute": 480,
            "duration_min": 60,
            "setting": "outdoor",
            "mode": "car",
            "distance_km": 10,
            "occupancy": 1,
        }
    ]

    metrics = compare_scenarios(zero_base, alt_with_trip, hourly)
    exp_m, co2_m = metrics[0], metrics[1]
    assert exp_m.baseline == 0.0
    assert exp_m.percent_change is None  # zero baseline has no percentage
    assert exp_m.difference == -100.0  # negative saving shown as signed increase
    assert co2_m.baseline == 0.0
    assert co2_m.percent_change is None
    assert co2_m.difference == -1.8

    # Incompatible/missing factor -> unavailable
    bad_mode = [
        {
            "id": "1",
            "label": "Unknown",
            "start_minute": 480,
            "duration_min": 60,
            "setting": "transit",
            "mode": "helicopter",
            "distance_km": 10,
            "occupancy": 1,
        }
    ]
    bad_metrics = compare_scenarios(zero_base, bad_mode, hourly, factor_registry=EMISSION_FACTORS)
    assert bad_metrics[1].status == "unavailable"
    assert bad_metrics[1].alternative is None


def test_u05_u06_hourly_overlap_and_missing_bin() -> None:
    # 30 min at 100 (09:30-10:00 -> bin 9) + 30 min at 200 (10:00-10:30 -> bin 10) = 150
    hourly = [
        {"time": f"2026-11-27T{h:02d}:00", "pm25": 50.0, "pm10": 80.0, "aqi": 100}
        for h in range(24)
    ]
    hourly[9]["pm25"] = 100.0
    hourly[10]["pm25"] = 200.0

    acts = [
        {
            "id": "1",
            "label": "Walk",
            "start_minute": 570,
            "duration_min": 60,
            "setting": "outdoor",
            "mode": "walk",
            "distance_km": 2,
            "occupancy": 1,
        }
    ]
    proxy = compute_outdoor_exposure_proxy(acts, hourly)
    assert proxy == Decimal("150.0")

    # U06: missing bin -> unavailable (None)
    hourly[10]["pm25"] = None
    assert compute_outdoor_exposure_proxy(acts, hourly) is None


def test_u07_fixed_school_trip_severe_pollution_no_purifier() -> None:
    profile = {
        "city_id": "demo:new-delhi",
        "household_size": 4,
        "sensitivity_flags": ["child"],
        "budget_band": "no_cost",
        "purifier": False,
        "cooking_type": "gas",
        "exhaust": True,
        "transport_options": ["carpool"],
        "language": "en",
    }
    activities = [
        {
            "id": "school",
            "label": "School drop-off",
            "start_minute": 480,
            "duration_min": 30,
            "setting": "transit",
            "flexible": False,
            "earliest_minute": None,
            "latest_minute": None,
            "mode": "car",
            "distance_km": 10,
            "occupancy": 1,
        },
        {
            "id": "jog",
            "label": "Morning jog",
            "start_minute": 540,
            "duration_min": 45,
            "setting": "outdoor",
            "flexible": True,
            "earliest_minute": 360,
            "latest_minute": 720,
            "mode": "none",
            "distance_km": 0,
            "occupancy": 1,
        },
    ]
    snapshot = {
        "aqi": {"value": 315, "category": "hazardous"},
        "hourly": [
            {"time": f"2026-11-27T{h:02d}:00", "pm25": 240.0, "pm10": 350.0, "aqi": 315}
            for h in range(24)
        ],
        "cleaner_windows": [],
    }

    plan = generate_routine_plan(profile, activities, snapshot)
    proposed_by_id = {a["id"]: a for a in plan["proposed"]}
    # Fixed school trip remains at exact same time
    assert proposed_by_id["school"]["start_minute"] == 480
    assert proposed_by_id["school"]["occupancy"] == 2
    # Severe pollution moves flexible outdoor jog indoors
    assert proposed_by_id["jog"]["setting"] == "indoor"

    # Healthy Home with gas cooking & no purifier: combustion caution present, no mandatory purchase
    home_cards = generate_home_advice(profile, snapshot)
    titles = " ".join(c["title"] + " " + c["caution"] for c in home_cards).lower()
    assert "never seal" in titles
    assert all(c["cost_band"] == "no_cost" for c in home_cards)


def test_u08_overlapping_activities_and_impossible_shift_rejected() -> None:
    overlapping = [
        {"id": "1", "label": "A", "start_minute": 480, "duration_min": 60},
        {"id": "2", "label": "B", "start_minute": 510, "duration_min": 30},
    ]
    with pytest.raises(AppError) as exc_overlap:
        validate_activities(overlapping)
    assert exc_overlap.value.code == "OVERLAPPING_ACTIVITIES"

    out_of_day = [{"id": "1", "label": "Late", "start_minute": 1400, "duration_min": 60}]
    with pytest.raises(AppError) as exc_day:
        validate_activities(out_of_day)
    assert exc_day.value.code == "OUT_OF_DAY_INTERVAL"
