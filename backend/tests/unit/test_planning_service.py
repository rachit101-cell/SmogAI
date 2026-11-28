"""Tests for planning, impact, home advice, and profile error and validation paths."""

from fastapi.testclient import TestClient


def _create_session_headers(client: TestClient) -> dict[str, str]:
    resp = client.post("/api/v1/session", headers={"Origin": "http://localhost:3000"})
    assert resp.status_code == 201
    return {"Origin": "http://localhost:3000", "X-CSRF-Token": resp.json()["csrf_token"]}


def _sample_profile(city_id: str = "demo:new-delhi") -> dict[str, object]:
    return {
        "city_id": city_id,
        "household_size": 3,
        "sensitivity_flags": ["child"],
        "budget_band": "no_cost",
        "cooking_type": "gas",
        "exhaust": True,
        "purifier": False,
        "transport_options": ["carpool"],
        "language": "en",
    }


def _sample_activities() -> list[dict[str, object]]:
    return [
        {
            "id": "school",
            "label": "School Drop-off",
            "start_minute": 480,
            "duration_min": 30,
            "setting": "transit",
            "flexible": False,
            "mode": "car",
            "distance_km": 10.0,
            "occupancy": 1,
        }
    ]


def test_profile_and_plan_validation_error_branches(client: TestClient) -> None:
    headers = _create_session_headers(client)

    # Profile initially unset
    initial = client.get("/api/v1/profile")
    assert initial.status_code == 200
    assert initial.json() == {"profile": None, "revision": 0}

    # Plan / home advice require a saved profile first
    missing_plan = client.post(
        "/api/v1/plans",
        headers=headers,
        json={
            "profile_revision": 1,
            "snapshot_id": "snap_any",
            "city_id": "demo:new-delhi",
            "activities": _sample_activities(),
        },
    )
    assert missing_plan.status_code == 422
    assert missing_plan.json()["error"]["code"] == "PROFILE_REQUIRED"

    missing_home = client.post(
        "/api/v1/home/advice",
        headers=headers,
        json={"profile_revision": 1, "snapshot_id": "snap_any"},
    )
    assert missing_home.status_code == 422
    assert missing_home.json()["error"]["code"] == "PROFILE_REQUIRED"

    # Save and update profile increments revision
    p1 = client.put("/api/v1/profile", headers=headers, json=_sample_profile())
    assert p1.status_code == 200
    assert p1.json()["revision"] == 1

    p2 = client.put("/api/v1/profile", headers=headers, json=_sample_profile())
    assert p2.status_code == 200
    assert p2.json()["revision"] == 2
    assert client.get("/api/v1/profile").json()["revision"] == 2

    # Stale profile revision rejected on /plans and /home/advice
    stale_plan = client.post(
        "/api/v1/plans",
        headers=headers,
        json={
            "profile_revision": 1,
            "snapshot_id": "snap_any",
            "city_id": "demo:new-delhi",
            "activities": _sample_activities(),
        },
    )
    assert stale_plan.status_code == 409
    assert stale_plan.json()["error"]["code"] == "STALE_PROFILE_REVISION"

    stale_home = client.post(
        "/api/v1/home/advice",
        headers=headers,
        json={"profile_revision": 1, "snapshot_id": "snap_any"},
    )
    assert stale_home.status_code == 409
    assert stale_home.json()["error"]["code"] == "STALE_PROFILE_REVISION"

    # Mismatched city rejected on /plans
    city_mismatch = client.post(
        "/api/v1/plans",
        headers=headers,
        json={
            "profile_revision": 2,
            "snapshot_id": "snap_any",
            "city_id": "demo:other-city",
            "activities": _sample_activities(),
        },
    )
    assert city_mismatch.status_code == 409
    assert city_mismatch.json()["error"]["code"] == "CITY_MISMATCH"


def test_impact_error_branches(client: TestClient) -> None:
    headers = _create_session_headers(client)
    env = client.get("/api/v1/environment", params={"city_id": "demo:new-delhi"}).json()
    client.put("/api/v1/profile", headers=headers, json=_sample_profile())
    plan = client.post(
        "/api/v1/plans",
        headers=headers,
        json={
            "profile_revision": 1,
            "snapshot_id": env["snapshot_id"],
            "city_id": "demo:new-delhi",
            "activities": _sample_activities(),
        },
    ).json()

    unknown_plan = client.post(
        "/api/v1/impact",
        headers=headers,
        json={"plan_id": "nonexistent", "accepted_action_ids": [], "overrides": []},
    )
    assert unknown_plan.status_code == 404
    assert unknown_plan.json()["error"]["code"] == "PLAN_NOT_FOUND"

    unknown_action = client.post(
        "/api/v1/impact",
        headers=headers,
        json={
            "plan_id": plan["plan_id"],
            "accepted_action_ids": ["UNKNOWN:act"],
            "overrides": [],
        },
    )
    assert unknown_action.status_code == 422
    assert unknown_action.json()["error"]["code"] == "UNKNOWN_ACTION_ID"

    # Valid mode + occupancy override works deterministically
    override_resp = client.post(
        "/api/v1/impact",
        headers=headers,
        json={
            "plan_id": plan["plan_id"],
            "accepted_action_ids": [],
            "overrides": [
                {"activity_id": "school", "mode": "metro", "distance_km": 10.0, "occupancy": 1}
            ],
        },
    )
    assert override_resp.status_code == 200
    co2 = next(
        m for m in override_resp.json()["metrics"] if m["metric_id"] == "METRIC_TRANSPORT_EMISSIONS"
    )
    assert co2["alternative"] == 0.4
