"""FastAPI dependencies for session authentication, CSRF, and origin verification."""

from datetime import UTC, datetime
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.domain.models import UserSession
from app.errors import AppError
from app.security import hash_token, verify_csrf_token, verify_origin


def _load_valid_session(request: Request, db: Session, cfg: Settings) -> UserSession:
    """Validate opaque session cookie against hashed token and expiry."""
    raw_token = request.cookies.get(cfg.cookie_name)
    if not raw_token or len(raw_token) < 32:
        raise AppError(401, "UNAUTHORIZED", "Missing or invalid session.")

    token_digest = hash_token(raw_token)
    stmt = select(UserSession).where(UserSession.token_hash == token_digest)
    session_row = db.execute(stmt).scalar_one_or_none()
    if session_row is None:
        raise AppError(401, "UNAUTHORIZED", "Session not found or expired.")

    now = datetime.now(UTC)
    expires_at = session_row.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    if expires_at <= now:
        raise AppError(401, "UNAUTHORIZED", "Session expired.")

    return session_row


def require_session(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    cfg: Annotated[Settings, Depends(get_settings)],
) -> UserSession:
    """Require an authenticated anonymous household session."""
    return _load_valid_session(request, db, cfg)


def require_mutation_session(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    cfg: Annotated[Settings, Depends(get_settings)],
) -> UserSession:
    """Require valid session + Origin/Referer + session-bound CSRF token for mutations."""
    verify_origin(request, cfg)
    session_row = _load_valid_session(request, db, cfg)

    csrf_header = request.headers.get("x-csrf-token")
    if not csrf_header or not verify_csrf_token(
        session_row.token_hash, csrf_header, cfg.session_secret
    ):
        raise AppError(403, "CSRF_FAILED", "Invalid or missing CSRF token.")

    return session_row
