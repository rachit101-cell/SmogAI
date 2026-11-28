"""Integration and security tests for profile, plans, impact, home advice, and Gemini."""

import httpx
import pytest
from app.config import Settings
from app.providers.gemini import call_gemini_structured, validate_gemini_output
from fastapi.testclient import TestClient


def _auth_headers(client: TestClient) -> dict[str, str]:
    resp = client.post("/api/v1/session", headers={"Origin": "http://localhost:3000"})
    assert resp.status_code == 201
    csrf = resp.json()["csrf_token"]
    return {"Origin": "http://localhost:3000", "X-CSRF-Token": csrf}


def test_i01_end_to_end_profile_plan_impact_home_assistant(client: TestClient) -> None:
    headers = _auth_headers(client)

    # 1. City & snapshot
    env_resp = client.get("/api/v1/environment", params={"city_id": "demo:new-delhi"})
    assert env_resp.status_code == 200
    snapshot = env_resp.json()
    assert snapshot["status"] == "demo"

    # 2. Save profile
    prof_resp = client.put(
        "/api/v1/profile",
        headers=headers,
        json={
            "city_id": "demo:new-delhi",
            "household_size": 4,
            "sensitivity_flags": ["child"],
            "budget_band": "no_cost",
            "cooking_type": "gas",
            "exhaust": True,
            "purifier": False,
            "transport_options": ["carpool"],
            "language": "en",
        },
    )
    assert prof_resp.status_code == 200
    rev = prof_resp.json()["revision"]
    assert rev == 1

    # 3. Generate plan
    plan_resp = client.post(
        "/api/v1/plans",
        headers=headers,
        json={
            "profile_revision": rev,
            "snapshot_id": snapshot["snapshot_id"],
            "city_id": "demo:new-delhi",
            "activities": [
                {
                    "id": "commute",
                    "label": "Office commute",
                    "start_minute": 540,
                    "duration_min": 45,
                    "setting": "transit",
                    "flexible": False,
                    "mode": "car",
                    "distance_km": 20.0,
                    "occupancy": 1,
                },
                {
                    "id": "walk",
                    "label": "Evening park walk",
                    "start_minute": 1080,
                    "duration_min": 45,
                    "setting": "outdoor",
                    "flexible": True,
                    "earliest_minute": 960,
                    "latest_minute": 1200,
                    "mode": "walk",
                    "distance_km": 2.0,
                    "occupancy": 1,
                },
            ],
        },
    )
    assert plan_resp.status_code == 201
    plan = plan_resp.json()
    assert plan["mode"] == "rule_based"
    assert len(plan["recommendations"]) >= 1
    plan_id = plan["plan_id"]

    # 4. Impact recomputation without AI (double distance -> double emissions)
    impact_resp = client.post(
        "/api/v1/impact",
        headers=headers,
        json={
            "plan_id": plan_id,
            "accepted_action_ids": [r["action_id"] for r in plan["recommendations"]],
            "overrides": [{"activity_id": "commute", "distance_km": 40.0}],
        },
    )
    assert impact_resp.status_code == 200
    metrics = {m["metric_id"]: m for m in impact_resp.json()["metrics"]}
    # Baseline was 20 * 0.18 = 3.60; alternative is 40 * 0.18 / 2 = 3.60 -> diff 0.0
    assert metrics["METRIC_TRANSPORT_EMISSIONS"]["baseline"] == 3.6
    assert metrics["METRIC_TRANSPORT_EMISSIONS"]["alternative"] == 3.6

    # 5. Healthy Home advice
    home_resp = client.post(
        "/api/v1/home/advice",
        headers=headers,
        json={"profile_revision": rev, "snapshot_id": snapshot["snapshot_id"]},
    )
    assert home_resp.status_code == 200
    assert len(home_resp.json()["action_cards"]) >= 4

    # 6. Assistant grounded reply + medical safety boundary
    chat_resp = client.post(
        "/api/v1/assistant",
        headers=headers,
        json={"question": "Why should I carpool?", "plan_id": plan_id, "history": []},
    )
    assert chat_resp.status_code == 200
    assert chat_resp.json()["mode"] == "rule_based"

    med_resp = client.post(
        "/api/v1/assistant",
        headers=headers,
        json={"question": "Can you diagnose my asthma attack and prescribe an inhaler?"},
    )
    assert med_resp.status_code == 200
    assert med_resp.json()["unsupported"] is True
    assert "urgent medical attention" in med_resp.json()["answer"].lower()


def test_i03_and_s04_gemini_schema_validation_rejects_unknown_ids_and_urls() -> None:
    allowed_actions = {"SHARED_COMMUTE"}
    allowed_metrics = {"METRIC_TRANSPORT_EMISSIONS"}

    # Unknown action ID rejected
    assert (
        validate_gemini_output(
            {
                "summary": "Ok",
                "explanations": [
                    {
                        "action_id": "INVENTED_ACTION",
                        "reason": "test",
                        "tradeoff": "test",
                        "metric_ids": [],
                    }
                ],
                "unsupported": False,
            },
            allowed_actions,
            allowed_metrics,
        )
        is None
    )

    # URL injection in summary rejected
    assert (
        validate_gemini_output(
            {
                "summary": "Visit https://evil.example for tips",
                "explanations": [],
                "unsupported": False,
            },
            allowed_actions,
            allowed_metrics,
        )
        is None
    )


@pytest.mark.asyncio
async def test_i03_gemini_adapter_valid_and_timeout_fallback() -> None:
    settings = Settings(
        app_mode="live",
        database_url="sqlite:///./live_g.db",
        demo_database_url="sqlite:///./demo_g.db",
        session_secret="live-test-secret-key-at-least-32-characters-long",
        gemini_api_key="fake-test-key",
    )

    async def valid_gemini(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": (
                                        '{"summary":"Carpooling cuts per-person '
                                        'tailpipe emissions.",'
                                        '"explanations":[{"action_id":"SHARED_COMMUTE",'
                                        '"reason":"Halves per-person car emissions.",'
                                        '"tradeoff":"Requires coordinating departure.",'
                                        '"metric_ids":["METRIC_TRANSPORT_EMISSIONS"]}],'
                                        '"unsupported":false}'
                                    )
                                }
                            ]
                        }
                    }
                ]
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(valid_gemini)) as hc:
        res, mode = await call_gemini_structured(
            hc,
            settings,
            {"question": "Why carpool?"},
            {"SHARED_COMMUTE"},
            {"METRIC_TRANSPORT_EMISSIONS"},
        )
        assert mode == "gemini"
        assert res is not None
        assert res.explanations[0].action_id == "SHARED_COMMUTE"

    async def timeout_gemini(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timeout", request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(timeout_gemini)) as hc:
        res2, mode2 = await call_gemini_structured(
            hc,
            settings,
            {"question": "Why carpool?"},
            {"SHARED_COMMUTE"},
            {"METRIC_TRANSPORT_EMISSIONS"},
        )
        assert mode2 == "rule_based"
        assert res2 is None
