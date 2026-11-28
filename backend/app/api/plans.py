"""Routine planner and deterministic impact comparison endpoints."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.api.deps import require_mutation_session
from app.api.environment import get_environment_service
from app.config import Settings, get_settings
from app.db import get_db
from app.domain.models import UserSession
from app.security import get_client_ip
from app.services.environment import EnvironmentService
from app.services.planning import create_routine_plan, recompute_plan_impact

router = APIRouter(tags=["plans"])

SettingType = Literal["indoor", "outdoor", "transit"]
ModeType = Literal["car", "two_wheeler", "bus", "metro", "ev_car", "walk", "cycle", "none"]


class ActivityInput(BaseModel):
    """Single household daily activity with timing, setting, and travel attributes."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=64)
    label: str = Field(min_length=1, max_length=100)
    start_minute: int = Field(ge=0, le=1435)
    duration_min: int = Field(ge=5, le=720)
    setting: SettingType
    flexible: bool = False
    earliest_minute: int | None = Field(default=None, ge=0, le=1435)
    latest_minute: int | None = Field(default=None, ge=5, le=1440)
    mode: ModeType = "none"
    distance_km: float = Field(default=0.0, ge=0.0, le=200.0)
    occupancy: int = Field(default=1, ge=1, le=8)


class PlanRequest(BaseModel):
    """Request payload to generate a safety-checked routine plan."""

    model_config = ConfigDict(extra="forbid")

    profile_revision: int = Field(ge=1)
    snapshot_id: str = Field(min_length=3, max_length=120)
    city_id: str = Field(min_length=3, max_length=120)
    activities: list[ActivityInput] = Field(min_length=1, max_length=20)


class ImpactOverride(BaseModel):
    """Per-activity assumption override for deterministic Impact Lab comparison."""

    model_config = ConfigDict(extra="forbid")

    activity_id: str = Field(min_length=1, max_length=64)
    mode: ModeType | None = None
    distance_km: float | None = Field(default=None, ge=0.0, le=200.0)
    occupancy: int | None = Field(default=None, ge=1, le=8)


class ImpactRequest(BaseModel):
    """Request payload to recompute exposure and emission impacts without AI."""

    model_config = ConfigDict(extra="forbid")

    plan_id: str = Field(min_length=1, max_length=64)
    accepted_action_ids: list[str] = Field(default_factory=list, max_length=20)
    overrides: list[ImpactOverride] = Field(default_factory=list, max_length=20)


class RecommendationResponse(BaseModel):
    """Single approved alternative activity recommendation with safety metadata."""

    model_config = ConfigDict(extra="forbid")

    action_id: str
    catalog_action_id: str
    activity_id: str
    proposed_activity: ActivityInput
    reason: str
    tradeoff: str
    caution: str
    cost_band: str
    source_ids: list[str]


class ComparisonMetricResponse(BaseModel):
    """Server-owned comparison metric between baseline and alternative scenarios."""

    model_config = ConfigDict(extra="forbid")

    metric_id: str
    label: str
    unit: str
    baseline: float | None
    alternative: float | None
    difference: float | None
    percent_change: float | None
    status: Literal["available", "unavailable"]
    method: str
    factor_version: str
    assumptions: list[str]
    limitations: list[str]


class PlanExplanationItemResponse(BaseModel):
    """Explanation entry tied to an allowlisted catalog action ID."""

    model_config = ConfigDict(extra="forbid")

    action_id: str
    reason: str
    tradeoff: str
    metric_ids: list[str]


class PlanExplanationsBlock(BaseModel):
    """Summary and per-action explanations from Gemini or rule-based templates."""

    model_config = ConfigDict(extra="forbid")

    summary: str
    explanations: list[PlanExplanationItemResponse]
    unsupported: bool
    mode: str


class PlanResponse(BaseModel):
    """Complete generated routine optimization response."""

    model_config = ConfigDict(extra="forbid")

    plan_id: str
    city_id: str
    snapshot_id: str
    data_mode: str
    baseline: list[ActivityInput]
    proposed: list[ActivityInput]
    recommendations: list[RecommendationResponse]
    metrics: list[ComparisonMetricResponse]
    explanations: PlanExplanationsBlock
    mode: str


class ImpactResponse(BaseModel):
    """Recalculated deterministic baseline vs. alternative comparison response."""

    model_config = ConfigDict(extra="forbid")

    plan_id: str
    baseline: list[ActivityInput]
    alternative: list[ActivityInput]
    metrics: list[ComparisonMetricResponse]
    mode: str


@router.post("/plans", response_model=PlanResponse, status_code=201)
async def create_plan(
    payload: PlanRequest,
    request: Request,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
    env_svc: Annotated[EnvironmentService, Depends(get_environment_service)],
    cfg: Annotated[Settings, Depends(get_settings)],
) -> PlanResponse:
    """Generate a safety-checked routine plan with server-owned metrics and explanation."""
    result = await create_routine_plan(
        db=db,
        env_svc=env_svc,
        cfg=cfg,
        http_client=request.app.state.http_client,
        session_row=session_row,
        client_ip=get_client_ip(request),
        profile_revision=payload.profile_revision,
        snapshot_id=payload.snapshot_id,
        city_id=payload.city_id,
        activities_raw=[a.model_dump() for a in payload.activities],
    )
    return PlanResponse.model_validate(result)


@router.post("/impact", response_model=ImpactResponse)
async def compare_impact(
    payload: ImpactRequest,
    request: Request,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
    env_svc: Annotated[EnvironmentService, Depends(get_environment_service)],
) -> ImpactResponse:
    """Recompute deterministic impact for accepted changes and bounded overrides without Gemini."""
    result = await recompute_plan_impact(
        db=db,
        env_svc=env_svc,
        http_client=request.app.state.http_client,
        session_id=session_row.id,
        plan_id=payload.plan_id,
        accepted_action_ids=payload.accepted_action_ids,
        overrides=[ov.model_dump() for ov in payload.overrides],
    )
    return ImpactResponse.model_validate(result)
