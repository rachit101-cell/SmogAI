"""Tests for security.py uncovered branches: rate limiter, origin, CSRF, client IP."""

from unittest.mock import MagicMock

import pytest
from app.config import Settings
from app.errors import AppError
from app.security import (
    SlidingWindowRateLimiter,
    compute_csrf_token,
    generate_invite_code,
    generate_opaque_token,
    get_client_ip,
    hash_token,
    verify_csrf_token,
    verify_origin,
)


def test_rate_limiter_allows_within_limit() -> None:
    """Requests within limit should not raise."""
    rl = SlidingWindowRateLimiter()
    for _ in range(5):
        rl.check("test-key", limit=5, window_seconds=60)


def test_rate_limiter_blocks_over_limit() -> None:
    """Request exceeding limit raises 429 with Retry-After."""
    rl = SlidingWindowRateLimiter()
    for _ in range(5):
        rl.check("test-key", limit=5, window_seconds=60)
    with pytest.raises(AppError) as exc_info:
        rl.check("test-key", limit=5, window_seconds=60)
    assert exc_info.value.status_code == 429
    assert exc_info.value.code == "RATE_LIMITED"
    assert "Retry-After" in exc_info.value.headers


def test_rate_limiter_reset_clears_all() -> None:
    """reset() clears all buckets."""
    rl = SlidingWindowRateLimiter()
    for _ in range(5):
        rl.check("test-key", limit=5, window_seconds=60)
    rl.reset()
    # Should work again after reset
    rl.check("test-key", limit=5, window_seconds=60)


def test_rate_limiter_different_keys_independent() -> None:
    """Different keys have independent counters."""
    rl = SlidingWindowRateLimiter()
    for _ in range(5):
        rl.check("key-a", limit=5, window_seconds=60)
    # key-b should still work
    rl.check("key-b", limit=5, window_seconds=60)


def test_verify_origin_accepts_valid_origin() -> None:
    """Valid origin header passes without error."""
    settings = Settings(
        app_mode="demo",
        allowed_origin="http://localhost:3000",
        session_secret="test-secret-key-at-least-32-characters-long-1234",
    )
    mock_request = MagicMock()
    mock_request.headers = {"origin": "http://localhost:3000"}
    verify_origin(mock_request, settings)  # Should not raise


def test_verify_origin_rejects_invalid_origin() -> None:
    """Invalid origin header raises 403."""
    settings = Settings(
        app_mode="demo",
        allowed_origin="http://localhost:3000",
        session_secret="test-secret-key-at-least-32-characters-long-1234",
    )
    mock_request = MagicMock()
    mock_request.headers = {"origin": "https://evil.example"}
    with pytest.raises(AppError) as exc_info:
        verify_origin(mock_request, settings)
    assert exc_info.value.status_code == 403
    assert exc_info.value.code == "INVALID_ORIGIN"


def test_verify_origin_referer_fallback() -> None:
    """When no Origin header, falls back to Referer validation."""
    settings = Settings(
        app_mode="demo",
        allowed_origin="http://localhost:3000",
        session_secret="test-secret-key-at-least-32-characters-long-1234",
    )
    # Valid referer
    mock_request = MagicMock()
    mock_request.headers = {"referer": "http://localhost:3000/dashboard"}
    verify_origin(mock_request, settings)  # Should not raise

    # Invalid referer
    mock_request2 = MagicMock()
    mock_request2.headers = {"referer": "https://evil.example/page"}
    with pytest.raises(AppError) as exc_info:
        verify_origin(mock_request2, settings)
    assert exc_info.value.code == "INVALID_ORIGIN"


def test_verify_origin_no_origin_no_referer_passes() -> None:
    """When neither Origin nor Referer header is present, request passes."""
    settings = Settings(
        app_mode="demo",
        allowed_origin="http://localhost:3000",
        session_secret="test-secret-key-at-least-32-characters-long-1234",
    )
    mock_request = MagicMock()
    mock_request.headers.get = lambda key, default=None: None
    verify_origin(mock_request, settings)  # Should not raise


def test_csrf_token_roundtrip() -> None:
    """compute + verify CSRF token roundtrip."""
    session_hash = hash_token("my-session-token")
    secret = "my-secret-key"
    csrf = compute_csrf_token(session_hash, secret)
    assert verify_csrf_token(session_hash, csrf, secret) is True
    assert verify_csrf_token(session_hash, "wrong-token", secret) is False
    assert verify_csrf_token(session_hash, csrf, "wrong-secret") is False


def test_generate_opaque_token_length() -> None:
    """Token should be URL-safe and have sufficient entropy."""
    token = generate_opaque_token(32)
    assert len(token) >= 40  # base64url of 32 bytes


def test_generate_invite_code_uniqueness() -> None:
    """Two invite codes should differ."""
    c1 = generate_invite_code()
    c2 = generate_invite_code()
    assert c1 != c2
    assert len(c1) >= 20


def test_hash_token_deterministic() -> None:
    """hash_token is deterministic SHA-256."""
    h1 = hash_token("test-token")
    h2 = hash_token("test-token")
    assert h1 == h2
    assert len(h1) == 64  # SHA-256 hex digest


def test_get_client_ip_with_client() -> None:
    """Returns client.host when available."""
    mock_request = MagicMock()
    mock_request.client.host = "192.168.1.1"
    assert get_client_ip(mock_request) == "192.168.1.1"


def test_get_client_ip_without_client() -> None:
    """Returns 'unknown' when no client."""
    mock_request = MagicMock()
    mock_request.client = None
    assert get_client_ip(mock_request) == "unknown"


def test_get_client_ip_empty_host() -> None:
    """Returns 'unknown' when host is empty string."""
    mock_request = MagicMock()
    mock_request.client.host = ""
    assert get_client_ip(mock_request) == "unknown"
