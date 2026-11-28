"""Routine planner and deterministic impact comparison endpoints."""

import json
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_mutation_session
from app.api.environment import get_environment_service
from app.config import Settings, get_settings
from app.db import get_db
from app.domain.impact import compare_scenarios
from app.domain.models import Plan, Profile, UserSession
from app.domain.optimizer import generate_routine_plan
from app.errors import AppError
from app.providers.gemini import (
    build_rule_based_plan_explanation,
    call_gemini_structured,
)
from app.security import get_client_ip, rate_limiter
from app.services.environment import EnvironmentService

router = APIRouter(tags=["plans"])

SettingType = Literal["indoor", "outdoor", "transit"]
ModeType = Literal["car", "two_wheeler", "bus", "metro", "ev_car", "walk", "cycle", "none"]


class ActivityInput(BaseModel):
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
    model_config = ConfigDict(extra="forbid")

    profile_revision: int = Field(ge=1)
    snapshot_id: str = Field(min_length=3, max_length=120)
    city_id: str = Field(min_length=3, max_length=120)
    activities: list[ActivityInput] = Field(min_length=1, max_length=20)


class ImpactOverride(BaseModel):
    model_config = ConfigDict(extra="forbid")

    activity_id: str = Field(min_length=1, max_length=64)
    mode: ModeType | None = None
    distance_km: float | None = Field(default=None, ge=0.0, le=200.0)
    occupancy: int | None = Field(default=None, ge=1, le=8)


class ImpactRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    plan_id: str = Field(min_length=1, max_length=64)
    accepted_action_ids: list[str] = Field(default_factory=list, max_length=20)
    overrides: list[ImpactOverride] = Field(default_factory=list, max_length=20)


@router.post("/plans", status_code=201)
async def create_plan(
    payload: PlanRequest,
    request: Request,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
    env_svc: Annotated[EnvironmentService, Depends(get_environment_service)],
    cfg: Annotated[Settings, Depends(get_settings)],
) -> dict[str, Any]:
    """Generate a safety-checked routine plan with server-owned metrics and explanation."""
    profile_row = db.execute(
        select(Profile).where(Profile.session_id == session_row.id)
    ).scalar_one_or_none()
    if profile_row is None:
        raise AppError(
            422, "PROFILE_REQUIRED", "Save a household profile before generating a plan."
        )
    if profile_row.revision != payload.profile_revision:
        raise AppError(
            409, "STALE_PROFILE_REVISION", "Profile revision is outdated; refresh and retry."
        )
    if profile_row.city_id != payload.city_id:
        raise AppError(409, "CITY_MISMATCH", "Selected city does not match saved profile city.")

    snapshot = await env_svc.get_environment(payload.city_id, request.app.state.http_client)
    if snapshot["snapshot_id"] != payload.snapshot_id and cfg.app_mode == "live":
        raise AppError(
            409, "SNAPSHOT_MISMATCH", "Environment snapshot is stale; refresh dashboard."
        )

    prefs = json.loads(profile_row.preferences_json)
    profile_dict = {"city_id": profile_row.city_id, **prefs}
    activities_raw = [a.model_dump() for a in payload.activities]

    plan_result = generate_routine_plan(profile_dict, activities_raw, snapshot)
    metrics = compare_scenarios(
        plan_result["baseline"],
        plan_result["proposed"],
        snapshot.get("hourly") or [],
    )

    recs = plan_result["recommendations"]
    allowed_actions = {r["catalog_action_id"] for r in recs}
    allowed_metrics = {m.metric_id for m in metrics}

    mode = "rule_based"
    explanation_block = build_rule_based_plan_explanation(
        recs,
        profile_dict.get("language", "en"),
        snapshot.get("aqi", {}).get("category"),
    )

    if recs and cfg.app_mode == "live" and cfg.gemini_api_key.strip():
        rate_limiter.check(
            f"ai:{session_row.id}:{get_client_ip(request)}", cfg.rate_limit_ai_per_min
        )
        compact_ctx = {
            "language": profile_dict.get("language", "en"),
            "city": snapshot.get("city_name"),
            "aqi_category": snapshot.get("aqi", {}).get("category"),
            "eligible_actions": [
                {
                    "action_id": r["catalog_action_id"],
                    "reason": r["reason"],
                    "tradeoff": r["tradeoff"],
                }
                for r in recs[:10]
            ],
            "allowed_metric_ids": list(allowed_metrics),
        }
        gemini_resp, mode = await call_gemini_structured(
            request.app.state.http_client,
            cfg,
            compact_ctx,
            allowed_actions,
            allowed_metrics,
        )
        if gemini_resp is not None:
            explanation_block = {
                "summary": gemini_resp.summary,
                "explanations": [e.model_dump() for e in gemini_resp.explanations],
                "unsupported": gemini_resp.unsupported,
                "mode": "gemini",
            }

    plan_row = Plan(
        session_id=session_row.id,
        city_id=payload.city_id,
        snapshot_id=snapshot["snapshot_id"],
        data_mode=snapshot["status"],
        profile_revision=profile_row.revision,
        baseline_json=json.dumps(plan_result["baseline"]),
        alternatives_json=json.dumps(plan_result["recommendations"]),
        accepted_action_ids_json=json.dumps([r["action_id"] for r in recs]),
    )
    db.add(plan_row)
    db.commit()
    db.refresh(plan_row)

    return {
        "plan_id": plan_row.id,
        "city_id": plan_row.city_id,
        "snapshot_id": plan_row.snapshot_id,
        "data_mode": plan_row.data_mode,
        "baseline": plan_result["baseline"],
        "proposed": plan_result["proposed"],
        "recommendations": recs,
        "metrics": [m.__dict__ for m in metrics],
        "explanations": explanation_block,
        "mode": mode,
    }


@router.post("/impact")
async def compare_impact(
    payload: ImpactRequest,
    request: Request,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
    env_svc: Annotated[EnvironmentService, Depends(get_environment_service)],
) -> dict[str, Any]:
    """Recompute deterministic impact for accepted changes and bounded overrides without Gemini."""
    plan_row = db.execute(
        select(Plan).where(Plan.id == payload.plan_id, Plan.session_id == session_row.id)
    ).scalar_one_or_none()
    if plan_row is None:
        raise AppError(404, "PLAN_NOT_FOUND", "Plan not found for current session.")

    baseline: list[dict[str, Any]] = json.loads(plan_row.baseline_json)
    recommendations: list[dict[str, Any]] = json.loads(plan_row.alternatives_json)
    rec_by_action = {r["action_id"]: r for r in recommendations}

    accepted_set = set(payload.accepted_action_ids)
    proposed_by_act: dict[str, dict[str, Any]] = {}
    for action_id in accepted_set:
        rec = rec_by_action.get(action_id)
        if rec is None:
            raise AppError(
                422, "UNKNOWN_ACTION_ID", f"Action '{action_id}' is not part of this plan."
            )
        act_id = rec["activity_id"]
        if act_id in proposed_by_act:
            raise AppError(
                409,
                "CONFLICTING_ACCEPTED_CHANGES",
                "Multiple accepted changes target the same activity.",
            )
        proposed_by_act[act_id] = dict(rec["proposed_activity"])

    alternative = [dict(proposed_by_act.get(a["id"], a)) for a in baseline]

    overrides_by_id = {ov.activity_id: ov for ov in payload.overrides}
    for act in alternative:
        ov = overrides_by_id.get(act["id"])
        if ov is not None:
            if ov.mode is not None:
                act["mode"] = ov.mode
            if ov.distance_km is not None:
                act["distance_km"] = ov.distance_km
            if ov.occupancy is not None:
                act["occupancy"] = ov.occupancy

    plan_row.accepted_action_ids_json = json.dumps(list(accepted_set))
    db.commit()

    snapshot = await env_svc.get_environment(plan_row.city_id, request.app.state.http_client)
    metrics = compare_scenarios(baseline, alternative, snapshot.get("hourly") or [])

    return {
        "plan_id": plan_row.id,
        "baseline": baseline,
        "alternative": alternative,
        "metrics": [m.__dict__ for m in metrics],
        "mode": snapshot["status"],
    }
