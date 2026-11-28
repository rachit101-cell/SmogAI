"""Tests for uncovered optimizer branches: shift window, remote work, transit fallback, too many."""

import pytest
from app.domain.optimizer import generate_routine_plan, validate_activities
from app.errors import AppError


def _make_hourly(pm25: float = 100.0) -> list[dict]:
    return [
        {"time": f"2026-11-27T{h:02d}:00", "pm25": pm25, "pm10": 150.0, "aqi": 170}
        for h in range(24)
    ]


def test_too_many_activities_rejected() -> None:
    """More than 20 activities raises TOO_MANY_ACTIVITIES."""
    activities = [
        {"id": str(i), "label": f"Act{i}", "start_minute": i * 30, "duration_min": 20}
        for i in range(21)
    ]
    with pytest.raises(AppError) as exc_info:
        validate_activities(activities)
    assert exc_info.value.code == "TOO_MANY_ACTIVITIES"


def test_invalid_shift_window_rejected() -> None:
    """Flexible activity with shift window smaller than duration raises error."""
    activities = [
        {
            "id": "a1",
            "label": "Walk",
            "start_minute": 480,
            "duration_min": 120,
            "flexible": True,
            "earliest_minute": 480,
            "latest_minute": 540,  # window is 60 min but duration is 120
        }
    ]
    with pytest.raises(AppError) as exc_info:
        validate_activities(activities)
    assert exc_info.value.code == "INVALID_SHIFT_WINDOW"


def test_shift_to_cleaner_window_moderate_pollution() -> None:
    """Non-severe pollution with cleaner windows shifts flexible outdoor activity."""
    hourly = _make_hourly(80.0)
    # Make hour 6 much cleaner
    hourly[6]["pm25"] = 20.0

    profile = {
        "transport_options": [],
        "language": "en",
    }
    activities = [
        {
            "id": "walk",
            "label": "Evening walk",
            "start_minute": 1080,  # 18:00
            "duration_min": 60,
            "setting": "outdoor",
            "flexible": True,
            "earliest_minute": 300,
            "latest_minute": 1200,
            "mode": "walk",
            "distance_km": 2,
            "occupancy": 1,
        }
    ]
    snapshot = {
        "aqi": {"value": 120, "category": "unhealthy_for_sensitive"},
        "hourly": hourly,
        "cleaner_windows": [
            {"start_time": "2026-11-27T06:00", "end_time": "2026-11-27T07:00", "avg_pm25": 20.0}
        ],
    }

    plan = generate_routine_plan(profile, activities, snapshot)
    recs = plan["recommendations"]
    # Should have a SHIFT_FLEXIBLE_OUTDOOR recommendation
    shift_recs = [r for r in recs if r["catalog_action_id"] == "SHIFT_FLEXIBLE_OUTDOOR"]
    assert len(shift_recs) >= 1
    # Proposed start should be shifted to hour 6 (360 min)
    assert plan["proposed"][0]["start_minute"] == 360


def test_remote_work_recommendation() -> None:
    """Flexible motorized commute with remote_work option gets REMOTE_COMMUTE."""
    profile = {
        "transport_options": ["remote_work"],
        "language": "hi",
    }
    activities = [
        {
            "id": "commute",
            "label": "Office commute",
            "start_minute": 540,
            "duration_min": 45,
            "setting": "transit",
            "flexible": True,
            "mode": "car",
            "distance_km": 15,
            "occupancy": 1,
        }
    ]
    snapshot = {
        "aqi": {"value": 80, "category": "moderate"},
        "hourly": _make_hourly(60.0),
        "cleaner_windows": [],
    }

    plan = generate_routine_plan(profile, activities, snapshot)
    remote_recs = [r for r in plan["recommendations"] if r["catalog_action_id"] == "REMOTE_COMMUTE"]
    assert len(remote_recs) >= 1
    # Proposed activity should have mode=none, distance=0, indoor
    proposed = plan["proposed"][0]
    assert proposed["mode"] == "none"
    assert proposed["distance_km"] == 0
    assert proposed["setting"] == "indoor"


def test_public_transit_fallback_no_carpool() -> None:
    """Solo car commute with only public_transit option suggests metro switch."""
    profile = {
        "transport_options": ["public_transit"],
        "language": "en",
    }
    activities = [
        {
            "id": "commute",
            "label": "Office",
            "start_minute": 540,
            "duration_min": 45,
            "setting": "transit",
            "flexible": False,
            "mode": "car",
            "distance_km": 20,
            "occupancy": 1,
        }
    ]
    snapshot = {
        "aqi": {"value": 100, "category": "moderate"},
        "hourly": _make_hourly(60.0),
        "cleaner_windows": [],
    }

    plan = generate_routine_plan(profile, activities, snapshot)
    shared_recs = [r for r in plan["recommendations"] if r["catalog_action_id"] == "SHARED_COMMUTE"]
    assert len(shared_recs) >= 1
    assert plan["proposed"][0]["mode"] == "metro"
    tradeoff_lower = shared_recs[0]["tradeoff"].lower()
    assert "metro" in tradeoff_lower or "transit" in tradeoff_lower


def test_remote_commute_during_severe_pollution_gets_safety_rank_0() -> None:
    """REMOTE_COMMUTE in hazardous AQI gets safety_rank 0 (highest priority)."""
    profile = {
        "transport_options": ["remote_work"],
        "language": "en",
    }
    activities = [
        {
            "id": "work",
            "label": "Office",
            "start_minute": 540,
            "duration_min": 45,
            "setting": "outdoor",
            "flexible": True,
            "mode": "car",
            "distance_km": 10,
            "occupancy": 1,
        }
    ]
    snapshot = {
        "aqi": {"value": 400, "category": "hazardous"},
        "hourly": _make_hourly(300.0),
        "cleaner_windows": [],
    }

    plan = generate_routine_plan(profile, activities, snapshot)
    # Should have INDOOR_EXERCISE as top recommendation due to severe + outdoor + flexible
    recs = plan["recommendations"]
    assert len(recs) >= 1
    # First recommendation should be INDOOR_EXERCISE (safety_rank=0)
    assert recs[0]["catalog_action_id"] == "INDOOR_EXERCISE"


def test_no_recommendations_for_fully_indoor_routine() -> None:
    """All-indoor, no-transport routine produces empty recommendations."""
    profile = {
        "transport_options": [],
        "language": "en",
    }
    activities = [
        {
            "id": "study",
            "label": "Study",
            "start_minute": 480,
            "duration_min": 120,
            "setting": "indoor",
            "flexible": False,
            "mode": "none",
            "distance_km": 0,
            "occupancy": 1,
        }
    ]
    snapshot = {
        "aqi": {"value": 300, "category": "hazardous"},
        "hourly": _make_hourly(250.0),
        "cleaner_windows": [],
    }

    plan = generate_routine_plan(profile, activities, snapshot)
    assert plan["recommendations"] == []
    assert plan["proposed"] == activities


def test_cleaner_window_overlap_prevents_shift() -> None:
    """Shift is blocked when proposed time overlaps with a fixed activity."""
    profile = {
        "transport_options": [],
        "language": "en",
    }
    activities = [
        {
            "id": "fixed",
            "label": "Meeting",
            "start_minute": 360,  # 06:00 - blocks the cleaner window
            "duration_min": 60,
            "setting": "indoor",
            "flexible": False,
            "mode": "none",
            "distance_km": 0,
            "occupancy": 1,
        },
        {
            "id": "walk",
            "label": "Walk",
            "start_minute": 1080,
            "duration_min": 60,
            "setting": "outdoor",
            "flexible": True,
            "earliest_minute": 300,
            "latest_minute": 1200,
            "mode": "walk",
            "distance_km": 2,
            "occupancy": 1,
        },
    ]
    hourly = _make_hourly(80.0)
    hourly[6]["pm25"] = 20.0
    snapshot = {
        "aqi": {"value": 120, "category": "unhealthy_for_sensitive"},
        "hourly": hourly,
        "cleaner_windows": [
            {"start_time": "2026-11-27T06:00", "end_time": "2026-11-27T07:00", "avg_pm25": 20.0}
        ],
    }

    plan = generate_routine_plan(profile, activities, snapshot)
    shift_recs = [
        r for r in plan["recommendations"] if r["catalog_action_id"] == "SHIFT_FLEXIBLE_OUTDOOR"
    ]
    # Shift should be blocked because hour 6 overlaps with fixed "Meeting"
    assert len(shift_recs) == 0
