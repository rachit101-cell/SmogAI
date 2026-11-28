"""Tests for Phase 1 foundation: health, anonymous session, CSRF, origin, and deletion."""

from app.config import Settings
from fastapi.testclient import TestClient


def test_health_endpoint_returns_ok_without_secrets(client: TestClient) -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["mode"] == "demo"
    assert "session_secret" not in str(data).lower()


def test_session_lifecycle_and_csrf_enforcement(client: TestClient) -> None:
    # Create session with allowed origin
    resp = client.post("/api/v1/session", headers={"Origin": "http://localhost:3000"})
    assert resp.status_code == 201
    body = resp.json()
    assert "csrf_token" in body
    assert "session_id" in body

    # GET /session restores same session_id and CSRF token for existing cookie
    restore = client.get("/api/v1/session")
    assert restore.status_code == 200
    assert restore.json()["session_id"] == body["session_id"]
    assert restore.json()["csrf_token"] == body["csrf_token"]

    # Delete without CSRF header must fail 403
    bad_del = client.request(
        "DELETE",
        "/api/v1/session",
        json={"confirm": True},
        headers={"Origin": "http://localhost:3000"},
    )
    assert bad_del.status_code == 403
    assert bad_del.json()["error"]["code"] == "CSRF_FAILED"

    # Delete with wrong origin must fail 403
    bad_origin = client.request(
        "DELETE",
        "/api/v1/session",
        json={"confirm": True},
        headers={"Origin": "https://evil.example", "X-CSRF-Token": body["csrf_token"]},
    )
    assert bad_origin.status_code == 403
    assert bad_origin.json()["error"]["code"] == "INVALID_ORIGIN"

    # Delete with confirm=false must fail 422
    unconfirmed = client.request(
        "DELETE",
        "/api/v1/session",
        json={"confirm": False},
        headers={"Origin": "http://localhost:3000", "X-CSRF-Token": body["csrf_token"]},
    )
    assert unconfirmed.status_code == 422

    # Valid delete succeeds and invalidates session
    good_del = client.request(
        "DELETE",
        "/api/v1/session",
        json={"confirm": True},
        headers={"Origin": "http://localhost:3000", "X-CSRF-Token": body["csrf_token"]},
    )
    assert good_del.status_code == 200
    assert good_del.json()["deleted"] is True

    # Subsequent delete with old cookie fails 401
    after_del = client.request(
        "DELETE",
        "/api/v1/session",
        json={"confirm": True},
        headers={"Origin": "http://localhost:3000", "X-CSRF-Token": body["csrf_token"]},
    )
    assert after_del.status_code == 401


def test_live_mode_rejects_insecure_default_secret() -> None:
    import pytest

    with pytest.raises(ValueError, match="SESSION_SECRET"):
        Settings(
            app_mode="live",
            database_url="sqlite:///./live.db",
            demo_database_url="sqlite:///./demo.db",
            session_secret="dev-only-insecure-session-secret-change-in-production-32bytes",
        )


def test_oversized_body_rejected_with_413(client: TestClient) -> None:
    huge = "x" * 70000
    resp = client.post(
        "/api/v1/session",
        content=huge,
        headers={"Origin": "http://localhost:3000", "Content-Type": "application/json"},
    )
    assert resp.status_code == 413
    assert resp.json()["error"]["code"] == "PAYLOAD_TOO_LARGE"
