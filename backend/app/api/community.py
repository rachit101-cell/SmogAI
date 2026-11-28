"""Community Action Hub API endpoints."""

from datetime import date
from typing import Annotated, Any, Literal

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
    """Payload to create a new neighborhood community."""

    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=3, max_length=60)
    city_id: str = Field(min_length=3, max_length=120)
    city_timezone: str = Field(default="UTC", min_length=2, max_length=64)


class JoinCommunityRequest(BaseModel):
    """Payload to join an existing community using an invite code."""

    model_config = ConfigDict(extra="forbid")
    invite_code: str = Field(min_length=8, max_length=128)


class CreateChallengeRequest(BaseModel):
    """Payload to publish an approved challenge template within a community."""

    model_config = ConfigDict(extra="forbid")
    template_id: str = Field(min_length=3, max_length=40)
    start_date: date
    end_date: date
    title: str | None = Field(default=None, min_length=3, max_length=120)
    description: str | None = Field(default=None, min_length=5, max_length=600)


class LogActionRequest(BaseModel):
    """Idempotent payload for logging a completed challenge action."""

    model_config = ConfigDict(extra="forbid")
    date: date
    idempotency_key: str = Field(min_length=8, max_length=64)
    fields: dict[str, Any] = Field(default_factory=dict)


class ConfirmDeleteRequest(BaseModel):
    """Explicit confirmation payload for destructive community actions."""

    model_config = ConfigDict(extra="forbid")
    confirm: bool


class ChallengeTemplateResponse(BaseModel):
    """Approved safe challenge template metadata."""

    model_config = ConfigDict(extra="forbid")
    template_id: str
    template_version: str
    title: str
    description: str
    objective: str
    instructions: str
    safety_notes: str
    metric_definition: str
    unit: str


class ChallengeTemplatesResponse(BaseModel):
    """List of approved challenge templates."""

    model_config = ConfigDict(extra="forbid")
    templates: list[ChallengeTemplateResponse]


class ChallengeAggregateResponse(BaseModel):
    """Privacy-filtered collective challenge statistics."""

    model_config = ConfigDict(extra="forbid")
    suppressed: bool
    min_contributors: int
    suppression_reason: str | None
    enrolled_households: int
    reporting_households: int | None
    completed_actions: int | None
    total_quantity: float | None
    unit: str
    total_estimated_co2_kg: float | None


class ChallengeResponse(BaseModel):
    """Published community challenge with enrollment state and privacy-filtered metrics."""

    model_config = ConfigDict(extra="forbid")
    challenge_id: str
    community_id: str
    template_id: str
    template_version: str
    title: str
    description: str
    objective: str
    instructions: str
    safety_notes: str
    metric_definition: str
    start_date: str
    end_date: str
    status: str
    enrolled: bool
    aggregate: ChallengeAggregateResponse


class ChallengesListResponse(BaseModel):
    """List of challenges within a community."""

    model_config = ConfigDict(extra="forbid")
    challenges: list[ChallengeResponse]


class CommunitySummaryResponse(BaseModel):
    """Community metadata and caller's role without member PII."""

    model_config = ConfigDict(extra="forbid")
    community_id: str
    name: str
    city_id: str
    city_timezone: str
    role: Literal["owner", "member"]
    member_count: int
    created_at: str


class MyCommunityResponse(BaseModel):
    """Caller's current active community summary, if any."""

    model_config = ConfigDict(extra="forbid")
    community: CommunitySummaryResponse | None


class CreateCommunityResponse(BaseModel):
    """Created community details and initial invite code (returned once)."""

    model_config = ConfigDict(extra="forbid")
    community_id: str
    name: str
    city_id: str
    role: Literal["owner"]
    invite_code: str
    invite_expires_at: str


class JoinCommunityResponse(BaseModel):
    """Joined community summary for the new member."""

    model_config = ConfigDict(extra="forbid")
    community_id: str
    name: str
    city_id: str
    role: Literal["member"]


class RotateInviteResponse(BaseModel):
    """Newly issued community invite code and expiry timestamp."""

    model_config = ConfigDict(extra="forbid")
    invite_code: str
    invite_expires_at: str


class EnrollResponse(BaseModel):
    """Challenge enrollment status."""

    model_config = ConfigDict(extra="forbid")
    challenge_id: str
    enrolled: bool


class ActionLogResponse(BaseModel):
    """Logged member action record without session identifiers."""

    model_config = ConfigDict(extra="forbid")
    log_id: str
    challenge_id: str
    date: str
    quantity: float
    unit: str
    estimated_co2_kg: float | None
    factor_version: str
    created_at: str


class MyLogsResponse(BaseModel):
    """Caller's own logged actions for a challenge."""

    model_config = ConfigDict(extra="forbid")
    logs: list[ActionLogResponse]


class DeleteResponse(BaseModel):
    """Deletion confirmation payload."""

    model_config = ConfigDict(extra="forbid")
    deleted: bool


class LeaveResponse(BaseModel):
    """Membership exit confirmation payload."""

    model_config = ConfigDict(extra="forbid")
    left: bool


@router.get("/communities/templates", response_model=ChallengeTemplatesResponse)
async def list_challenge_templates() -> ChallengeTemplatesResponse:
    """Return approved safe challenge templates."""
    return ChallengeTemplatesResponse(
        templates=[
            ChallengeTemplateResponse(
                template_id=t.template_id,
                template_version=t.template_version,
                title=t.title,
                description=t.description,
                objective=t.objective,
                instructions=t.instructions,
                safety_notes=t.safety_notes,
                metric_definition=t.metric_definition,
                unit=t.unit,
            )
            for t in CHALLENGE_TEMPLATES.values()
        ]
    )


@router.get("/communities/me", response_model=MyCommunityResponse)
async def get_my_community_endpoint(
    session_row: Annotated[UserSession, Depends(require_session)],
    db: Annotated[Session, Depends(get_db)],
) -> MyCommunityResponse:
    """Return current session's active community summary or null."""
    summary = comm_svc.get_my_community(db, session_row.id)
    return MyCommunityResponse.model_validate({"community": summary})


@router.post("/communities", response_model=CreateCommunityResponse, status_code=201)
async def create_community_endpoint(
    payload: CreateCommunityRequest,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> CreateCommunityResponse:
    """Create a new community and return its initial invite code once."""
    created = comm_svc.create_community(
        db, session_row.id, payload.name, payload.city_id, payload.city_timezone
    )
    return CreateCommunityResponse.model_validate(created)


@router.post("/communities/join", response_model=JoinCommunityResponse)
async def join_community_endpoint(
    payload: JoinCommunityRequest,
    request: Request,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
    cfg: Annotated[Settings, Depends(get_settings)],
) -> JoinCommunityResponse:
    """Join a community using an expiring invite code (rate-limited)."""
    rate_limiter.check(f"invite:{get_client_ip(request)}", cfg.rate_limit_invite_per_min)
    joined = comm_svc.join_community(db, session_row.id, payload.invite_code)
    return JoinCommunityResponse.model_validate(joined)


@router.get("/communities/{community_id}", response_model=CommunitySummaryResponse)
async def get_community_endpoint(
    community_id: str,
    session_row: Annotated[UserSession, Depends(require_session)],
    db: Annotated[Session, Depends(get_db)],
) -> CommunitySummaryResponse:
    """Get community metadata and own role."""
    summary = comm_svc.get_community_summary(db, session_row.id, community_id)
    return CommunitySummaryResponse.model_validate(summary)


@router.post("/communities/{community_id}/invite", response_model=RotateInviteResponse)
async def rotate_invite_endpoint(
    community_id: str,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> RotateInviteResponse:
    """Rotate community invite code (owner only)."""
    rotated = comm_svc.rotate_invite(db, session_row.id, community_id)
    return RotateInviteResponse.model_validate(rotated)


@router.post(
    "/communities/{community_id}/challenges",
    response_model=ChallengeResponse,
    status_code=201,
)
async def create_challenge_endpoint(
    community_id: str,
    payload: CreateChallengeRequest,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> ChallengeResponse:
    """Publish a challenge from an approved template (owner only)."""
    challenge = comm_svc.publish_challenge(
        db,
        session_row.id,
        community_id,
        payload.template_id,
        payload.start_date,
        payload.end_date,
        payload.title,
        payload.description,
    )
    return ChallengeResponse.model_validate(challenge)


@router.get("/communities/{community_id}/challenges", response_model=ChallengesListResponse)
async def list_challenges_endpoint(
    community_id: str,
    session_row: Annotated[UserSession, Depends(require_session)],
    db: Annotated[Session, Depends(get_db)],
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ChallengesListResponse:
    """List challenges and privacy-filtered aggregates for a community."""
    items = comm_svc.list_challenges(db, session_row.id, community_id, limit=limit, offset=offset)
    return ChallengesListResponse.model_validate({"challenges": items})


@router.post("/challenges/{challenge_id}/enroll", response_model=EnrollResponse)
async def enroll_challenge_endpoint(
    challenge_id: str,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> EnrollResponse:
    """Enroll current household in a challenge."""
    enrolled = comm_svc.enroll_in_challenge(db, session_row.id, challenge_id)
    return EnrollResponse.model_validate(enrolled)


@router.post("/challenges/{challenge_id}/logs", response_model=ActionLogResponse, status_code=201)
async def log_action_endpoint(
    challenge_id: str,
    payload: LogActionRequest,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> ActionLogResponse:
    """Log a completed challenge action."""
    logged = comm_svc.log_challenge_action(
        db, session_row.id, challenge_id, payload.date, payload.idempotency_key, payload.fields
    )
    return ActionLogResponse.model_validate(logged)


@router.get("/challenges/{challenge_id}/logs/me", response_model=MyLogsResponse)
async def list_my_logs_endpoint(
    challenge_id: str,
    session_row: Annotated[UserSession, Depends(require_session)],
    db: Annotated[Session, Depends(get_db)],
) -> MyLogsResponse:
    """List only the current household's logs for a challenge."""
    logs = comm_svc.list_my_logs(db, session_row.id, challenge_id)
    return MyLogsResponse.model_validate({"logs": logs})


@router.delete("/logs/{log_id}", response_model=DeleteResponse)
async def delete_log_endpoint(
    log_id: str,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> DeleteResponse:
    """Delete own action log."""
    comm_svc.delete_my_log(db, session_row.id, log_id)
    return DeleteResponse(deleted=True)


@router.delete("/communities/{community_id}/membership", response_model=LeaveResponse)
async def leave_community_endpoint(
    community_id: str,
    payload: ConfirmDeleteRequest,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> LeaveResponse:
    """Leave community and remove personal logs."""
    if not payload.confirm:
        return LeaveResponse(left=False)
    comm_svc.leave_community(db, session_row.id, community_id)
    return LeaveResponse(left=True)


@router.delete("/communities/{community_id}", response_model=DeleteResponse)
async def delete_community_endpoint(
    community_id: str,
    payload: ConfirmDeleteRequest,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> DeleteResponse:
    """Delete community and all associated data (owner only)."""
    comm_svc.delete_community(db, session_row.id, community_id, payload.confirm)
    return DeleteResponse(deleted=True)
