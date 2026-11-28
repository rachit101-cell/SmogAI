"""Tests for error envelope, exception handlers, and get_request_id."""

from unittest.mock import MagicMock

from app.errors import AppError, ErrorResponse, get_request_id
from fastapi.testclient import TestClient


def test_app_error_envelope_with_field_errors(client: TestClient) -> None:
    """PUT /profile with an extra forbidden field should return structured 422."""
    # First create a session
    resp = client.post("/api/v1/session", headers={"Origin": "http://localhost:3000"})
    assert resp.status_code == 201
    csrf = resp.json()["csrf_token"]

    # Send profile with an extra field -> Pydantic extra="forbid" triggers 422
    resp = client.put(
        "/api/v1/profile",
        headers={"Origin": "http://localhost:3000", "X-CSRF-Token": csrf},
        json={
            "city_id": "demo:new-delhi",
            "household_size": 4,
            "sensitivity_flags": [],
            "budget_band": "no_cost",
            "cooking_type": "gas",
            "exhaust": False,
            "purifier": False,
            "transport_options": [],
            "language": "en",
            "INJECTED_FIELD": "xss",
        },
    )
    assert resp.status_code == 422
    body = resp.json()
    assert body["error"]["code"] == "VALIDATION_ERROR"
    assert "request_id" in body["error"]
    assert "field_errors" in body["error"]


def test_http_exception_and_unexpected_error_envelopes() -> None:
    """HTTPException and unexpected Exception are formatted into ErrorResponse envelopes."""
    from app.errors import register_exception_handlers
    from fastapi import FastAPI, HTTPException

    mini_app = FastAPI()
    register_exception_handlers(mini_app)

    @mini_app.get("/raise-http")
    def raise_http() -> None:
        raise HTTPException(status_code=404, detail="Custom missing item")

    @mini_app.get("/raise-boom")
    def raise_boom() -> None:
        raise RuntimeError("sensitive internal stack details")

    with TestClient(mini_app, raise_server_exceptions=False) as tc:
        r404 = tc.get("/raise-http")
        assert r404.status_code == 404
        b404 = r404.json()
        assert b404["error"]["code"] == "NOT_FOUND"
        assert b404["error"]["message"] == "Custom missing item"
        assert "request_id" in b404["error"]

        r500 = tc.get("/raise-boom")
        assert r500.status_code == 500
        b500 = r500.json()
        assert b500["error"]["code"] == "INTERNAL_ERROR"
        assert "sensitive" not in b500["error"]["message"].lower()


def test_app_error_with_custom_headers(client: TestClient) -> None:
    """Rate limiter produces 429 with Retry-After header via AppError.headers."""
    from app.security import rate_limiter

    # Exhaust the session creation rate limit
    for _ in range(31):
        client.post("/api/v1/session", headers={"Origin": "http://localhost:3000"})

    resp = client.post("/api/v1/session", headers={"Origin": "http://localhost:3000"})
    # Should be rate limited
    assert resp.status_code == 429
    body = resp.json()
    assert body["error"]["code"] == "RATE_LIMITED"
    assert "Retry-After" in resp.headers
    rate_limiter.reset()


def test_get_request_id_uses_state_if_present() -> None:
    """get_request_id returns request.state.request_id if set."""
    mock_request = MagicMock()
    mock_request.state.request_id = "test-request-id-abc"
    assert get_request_id(mock_request) == "test-request-id-abc"


def test_get_request_id_generates_uuid_if_missing() -> None:
    """get_request_id generates a UUID if request.state has no request_id."""
    mock_request = MagicMock()
    mock_request.state.request_id = None
    rid = get_request_id(mock_request)
    assert len(rid) > 10  # UUID string
    assert "-" in rid


def test_get_request_id_generates_uuid_if_empty_string() -> None:
    """get_request_id generates UUID if request_id is empty string."""
    mock_request = MagicMock()
    mock_request.state.request_id = ""
    rid = get_request_id(mock_request)
    assert len(rid) > 10


def test_error_response_model_serialization() -> None:
    """ErrorResponse model excludes None fields correctly."""
    from app.errors import ErrorDetail

    resp = ErrorResponse(
        error=ErrorDetail(
            code="TEST", message="test msg", field_errors=None, request_id="r1"
        )
    )
    dumped = resp.model_dump(exclude_none=True)
    assert "field_errors" not in dumped["error"]
    assert dumped["error"]["code"] == "TEST"


def test_app_error_has_correct_attributes() -> None:
    """AppError stores status_code, code, message, field_errors, headers."""
    err = AppError(
        422,
        "TEST_CODE",
        "Test message",
        field_errors={"name": "too long"},
        headers={"X-Custom": "val"},
    )
    assert err.status_code == 422
    assert err.code == "TEST_CODE"
    assert err.message == "Test message"
    assert err.field_errors == {"name": "too long"}
    assert err.headers == {"X-Custom": "val"}

    # Default headers is empty dict
    err2 = AppError(400, "X", "Y")
    assert err2.headers == {}
