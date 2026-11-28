"""Health and anonymous household session endpoints."""

from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.api.deps import require_mutation_session, require_session
from app.config import Settings, get_settings
from app.db import get_db
from app.domain.models import UserSession
from app.errors import AppError
from app.security import (
    compute_csrf_token,
    generate_opaque_token,
    get_client_ip,
    hash_token,
    rate_limiter,
    verify_origin,
)

router = APIRouter(tags=["session"])


class StrictModel(BaseModel):
    """Base schema forbidding unknown fields."""

    model_config = ConfigDict(extra="forbid")


class HealthResponse(StrictModel):
    """Health check payload without secrets."""

    status: str
    version: str
    mode: str


class SessionResponse(StrictModel):
    """Session establishment payload."""

    session_id: str
    csrf_token: str
    expires_at: datetime
    mode: str


class DeleteSessionRequest(StrictModel):
    """Explicit confirmation for session and personal data deletion."""

    confirm: bool = Field(..., description="Must be true to delete session and data.")


class DeleteSessionResponse(StrictModel):
    """Session deletion confirmation."""

    deleted: bool


@router.get("/health", response_model=HealthResponse)
async def get_health(cfg: Annotated[Settings, Depends(get_settings)]) -> HealthResponse:
    """Return service health and operational mode."""
    return HealthResponse(status="ok", version=cfg.app_version, mode=cfg.app_mode)


@router.get("/session", response_model=SessionResponse)
async def get_current_session(
    session_row: Annotated[UserSession, Depends(require_session)],
    cfg: Annotated[Settings, Depends(get_settings)],
) -> SessionResponse:
    """Restore CSRF token for an existing valid anonymous session cookie."""
    csrf_token = compute_csrf_token(session_row.token_hash, cfg.session_secret)
    return SessionResponse(
        session_id=session_row.id,
        csrf_token=csrf_token,
        expires_at=session_row.expires_at,
        mode=cfg.app_mode,
    )


@router.post("/session", response_model=SessionResponse, status_code=201)
async def create_session(
    request: Request,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
    cfg: Annotated[Settings, Depends(get_settings)],
) -> SessionResponse:
    """Establish a new anonymous household session with HttpOnly cookie and CSRF token."""
    verify_origin(request, cfg)
    client_ip = get_client_ip(request)
    rate_limiter.check(f"session:{client_ip}", cfg.rate_limit_session_per_min)

    raw_token = generate_opaque_token(32)
    token_digest = hash_token(raw_token)
    now = datetime.now(UTC)
    expires_at = now + timedelta(hours=cfg.session_ttl_hours)

    session_row = UserSession(
        token_hash=token_digest,
        expires_at=expires_at,
        created_at=now,
    )
    db.add(session_row)
    db.commit()
    db.refresh(session_row)

    csrf_token = compute_csrf_token(token_digest, cfg.session_secret)
    response.set_cookie(
        key=cfg.cookie_name,
        value=raw_token,
        httponly=True,
        secure=cfg.cookie_secure,
        samesite="lax",
        max_age=cfg.session_ttl_hours * 3600,
        path="/",
    )

    return SessionResponse(
        session_id=session_row.id,
        csrf_token=csrf_token,
        expires_at=expires_at,
        mode=cfg.app_mode,
    )


@router.delete("/session", response_model=DeleteSessionResponse)
async def delete_session(
    payload: DeleteSessionRequest,
    response: Response,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
    cfg: Annotated[Settings, Depends(get_settings)],
) -> DeleteSessionResponse:
    """Delete current session and cascade-delete personal profile, plans, and logs."""
    if not payload.confirm:
        raise AppError(
            422,
            "CONFIRMATION_REQUIRED",
            "Explicit confirmation (confirm=true) is required to delete session data.",
        )

    db.delete(session_row)
    db.commit()

    response.delete_cookie(
        key=cfg.cookie_name,
        httponly=True,
        secure=cfg.cookie_secure,
        samesite="lax",
        path="/",
    )
    return DeleteSessionResponse(deleted=True)
