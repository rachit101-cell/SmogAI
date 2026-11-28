"""Community Action Hub API endpoints."""

from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.api.deps import require_mutation_session, require_session
from app.config import Settings, get_settings
from app.db import get_db
from app.domain.community_templates import CHALLENGE_TEMPLATES
from app.domain.models import UserSession
from app.security import get_client_ip, rate_limiter
from app.services import community as comm_svc

router = APIRouter(tags=["community"])


class CreateCommunityRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=3, max_length=60)
    city_id: str = Field(min_length=3, max_length=120)
    city_timezone: str = Field(default="UTC", min_length=2, max_length=64)


class JoinCommunityRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    invite_code: str = Field(min_length=8, max_length=128)


class CreateChallengeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    template_id: str = Field(min_length=3, max_length=40)
    start_date: date
    end_date: date
    title: str | None = Field(default=None, min_length=3, max_length=120)
    description: str | None = Field(default=None, min_length=5, max_length=600)


class LogActionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    date: date
    idempotency_key: str = Field(min_length=8, max_length=64)
    fields: dict[str, Any] = Field(default_factory=dict)


class ConfirmDeleteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    confirm: bool


@router.get("/communities/templates")
async def list_challenge_templates() -> dict[str, Any]:
    """Return approved safe challenge templates."""
    return {
        "templates": [
            {
                "template_id": t.template_id,
                "template_version": t.template_version,
                "title": t.title,
                "description": t.description,
                "objective": t.objective,
                "instructions": t.instructions,
                "safety_notes": t.safety_notes,
                "metric_definition": t.metric_definition,
                "unit": t.unit,
            }
            for t in CHALLENGE_TEMPLATES.values()
        ]
    }


@router.get("/communities/me")
async def get_my_community_endpoint(
    session_row: Annotated[UserSession, Depends(require_session)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    """Return current session's active community summary or null."""
    summary = comm_svc.get_my_community(db, session_row.id)
    return {"community": summary}


@router.post("/communities", status_code=201)
async def create_community_endpoint(
    payload: CreateCommunityRequest,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    """Create a new community and return its initial invite code once."""
    return comm_svc.create_community(
        db, session_row.id, payload.name, payload.city_id, payload.city_timezone
    )


@router.post("/communities/join")
async def join_community_endpoint(
    payload: JoinCommunityRequest,
    request: Request,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
    cfg: Annotated[Settings, Depends(get_settings)],
) -> dict[str, Any]:
    """Join a community using an expiring invite code (rate-limited)."""
    rate_limiter.check(f"invite:{get_client_ip(request)}", cfg.rate_limit_invite_per_min)
    return comm_svc.join_community(db, session_row.id, payload.invite_code)


@router.get("/communities/{community_id}")
async def get_community_endpoint(
    community_id: str,
    session_row: Annotated[UserSession, Depends(require_session)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    """Get community metadata and own role."""
    return comm_svc.get_community_summary(db, session_row.id, community_id)


@router.post("/communities/{community_id}/invite")
async def rotate_invite_endpoint(
    community_id: str,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    """Rotate community invite code (owner only)."""
    return comm_svc.rotate_invite(db, session_row.id, community_id)


@router.post("/communities/{community_id}/challenges", status_code=201)
async def create_challenge_endpoint(
    community_id: str,
    payload: CreateChallengeRequest,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    """Publish a challenge from an approved template (owner only)."""
    return comm_svc.publish_challenge(
        db,
        session_row.id,
        community_id,
        payload.template_id,
        payload.start_date,
        payload.end_date,
        payload.title,
        payload.description,
    )


@router.get("/communities/{community_id}/challenges")
async def list_challenges_endpoint(
    community_id: str,
    session_row: Annotated[UserSession, Depends(require_session)],
    db: Annotated[Session, Depends(get_db)],
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict[str, Any]:
    """List challenges and privacy-filtered aggregates for a community."""
    items = comm_svc.list_challenges(db, session_row.id, community_id, limit=limit, offset=offset)
    return {"challenges": items}


@router.post("/challenges/{challenge_id}/enroll")
async def enroll_challenge_endpoint(
    challenge_id: str,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    """Enroll current household in a challenge."""
    return comm_svc.enroll_in_challenge(db, session_row.id, challenge_id)


@router.post("/challenges/{challenge_id}/logs", status_code=201)
async def log_action_endpoint(
    challenge_id: str,
    payload: LogActionRequest,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    """Log a completed challenge action."""
    return comm_svc.log_challenge_action(
        db, session_row.id, challenge_id, payload.date, payload.idempotency_key, payload.fields
    )


@router.get("/challenges/{challenge_id}/logs/me")
async def list_my_logs_endpoint(
    challenge_id: str,
    session_row: Annotated[UserSession, Depends(require_session)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    """List only the current household's logs for a challenge."""
    return {"logs": comm_svc.list_my_logs(db, session_row.id, challenge_id)}


@router.delete("/logs/{log_id}")
async def delete_log_endpoint(
    log_id: str,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    """Delete own action log."""
    comm_svc.delete_my_log(db, session_row.id, log_id)
    return {"deleted": True}


@router.delete("/communities/{community_id}/membership")
async def leave_community_endpoint(
    community_id: str,
    payload: ConfirmDeleteRequest,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    """Leave community and remove personal logs."""
    if not payload.confirm:
        return {"left": False}
    comm_svc.leave_community(db, session_row.id, community_id)
    return {"left": True}


@router.delete("/communities/{community_id}")
async def delete_community_endpoint(
    community_id: str,
    payload: ConfirmDeleteRequest,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    """Delete community and all associated data (owner only)."""
    comm_svc.delete_community(db, session_row.id, community_id, payload.confirm)
    return {"deleted": True}
