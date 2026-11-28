"""Orchestration service for routine planning, impact recomputation, and assistant Q&A."""

import json
from collections.abc import Mapping, Sequence
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings
from app.domain.impact import compare_scenarios
from app.domain.models import Plan, Profile, UserSession
from app.domain.optimizer import generate_routine_plan
from app.errors import AppError
from app.providers.gemini import (
    MEDICAL_KEYWORDS,
    build_rule_based_assistant_reply,
    build_rule_based_plan_explanation,
    call_gemini_structured,
)
from app.security import rate_limiter
from app.services.environment import EnvironmentService

ALLOWED_IMPACT_METRICS = ("METRIC_OUTDOOR_EXPOSURE_PROXY", "METRIC_TRANSPORT_EMISSIONS")
MAX_PLAN_EXPLANATION_ITEMS = 10
MAX_ASSISTANT_ACTIONS = 5
MAX_ASSISTANT_HISTORY_TURNS = 6


def _load_validated_profile(
    db: Session,
    session_id: str,
    expected_revision: int,
    expected_city_id: str,
) -> tuple[Profile, dict[str, Any]]:
    """Fetch session profile and validate revision and city consistency."""
    profile_row = db.execute(
        select(Profile).where(Profile.session_id == session_id)
    ).scalar_one_or_none()
    if profile_row is None:
        raise AppError(
            422, "PROFILE_REQUIRED", "Save a household profile before generating a plan."
        )
    if profile_row.revision != expected_revision:
        raise AppError(
            409, "STALE_PROFILE_REVISION", "Profile revision is outdated; refresh and retry."
        )
    if profile_row.city_id != expected_city_id:
        raise AppError(409, "CITY_MISMATCH", "Selected city does not match saved profile city.")

    prefs: dict[str, Any] = json.loads(profile_row.preferences_json)
    return profile_row, {"city_id": profile_row.city_id, **prefs}


def _resolve_accepted_activities(
    baseline: list[dict[str, Any]],
    recommendations: list[dict[str, Any]],
    accepted_action_ids: list[str],
) -> tuple[set[str], list[dict[str, Any]]]:
    """Apply accepted recommendations while rejecting unknown or conflicting selections."""
    rec_by_action = {r["action_id"]: r for r in recommendations}
    accepted_set = set(accepted_action_ids)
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
    return accepted_set, alternative


def _apply_activity_overrides(
    alternative: list[dict[str, Any]],
    overrides: Sequence[Mapping[str, Any]],
) -> None:
    """Apply validated non-null transport overrides onto alternative activities."""
    overrides_by_id = {ov["activity_id"]: ov for ov in overrides}
    for act in alternative:
        ov = overrides_by_id.get(act["id"])
        if ov is None:
            continue
        for field_name in ("mode", "distance_km", "occupancy"):
            if ov.get(field_name) is not None:
                act[field_name] = ov[field_name]


async def create_routine_plan(
    *,
    db: Session,
    env_svc: EnvironmentService,
    cfg: Settings,
    http_client: httpx.AsyncClient,
    session_row: UserSession,
    client_ip: str,
    profile_revision: int,
    snapshot_id: str,
    city_id: str,
    activities_raw: list[dict[str, Any]],
) -> dict[str, Any]:
    """Validate household context, optimize routine, compute metrics, and explain safely."""
    profile_row, profile_dict = _load_validated_profile(
        db, session_row.id, profile_revision, city_id
    )
    snapshot = await env_svc.get_environment(city_id, http_client)
    if snapshot["snapshot_id"] != snapshot_id and cfg.app_mode == "live":
        raise AppError(
            409, "SNAPSHOT_MISMATCH", "Environment snapshot is stale; refresh dashboard."
        )

    plan_result = generate_routine_plan(profile_dict, activities_raw, snapshot)
    metrics = compare_scenarios(
        plan_result["baseline"],
        plan_result["proposed"],
        snapshot.get("hourly") or [],
    )

    recs: list[dict[str, Any]] = plan_result["recommendations"]
    allowed_actions = {r["catalog_action_id"] for r in recs}
    allowed_metrics = {m.metric_id for m in metrics}

    mode = "rule_based"
    explanation_block = build_rule_based_plan_explanation(
        recs,
        str(profile_dict.get("language", "en")),
        snapshot.get("aqi", {}).get("category"),
    )

    if recs and cfg.app_mode == "live" and cfg.gemini_api_key.strip():
        rate_limiter.check(f"ai:{session_row.id}:{client_ip}", cfg.rate_limit_ai_per_min)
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
                for r in recs[:MAX_PLAN_EXPLANATION_ITEMS]
            ],
            "allowed_metric_ids": list(allowed_metrics),
        }
        gemini_resp, mode = await call_gemini_structured(
            http_client,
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
        city_id=city_id,
        snapshot_id=snapshot["snapshot_id"],
        data_mode=snapshot["status"],
        profile_revision=profile_row.revision,
        baseline_json=json.dumps(plan_result["baseline"]),
        alternatives_json=json.dumps(recs),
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


async def recompute_plan_impact(
    *,
    db: Session,
    env_svc: EnvironmentService,
    http_client: httpx.AsyncClient,
    session_id: str,
    plan_id: str,
    accepted_action_ids: list[str],
    overrides: Sequence[Mapping[str, Any]],
) -> dict[str, Any]:
    """Recalculate deterministic exposure and emissions impact without invoking AI."""
    plan_row = db.execute(
        select(Plan).where(Plan.id == plan_id, Plan.session_id == session_id)
    ).scalar_one_or_none()
    if plan_row is None:
        raise AppError(404, "PLAN_NOT_FOUND", "Plan not found for current session.")

    baseline: list[dict[str, Any]] = json.loads(plan_row.baseline_json)
    recommendations: list[dict[str, Any]] = json.loads(plan_row.alternatives_json)
    accepted_set, alternative = _resolve_accepted_activities(
        baseline, recommendations, accepted_action_ids
    )
    _apply_activity_overrides(alternative, overrides)

    plan_row.accepted_action_ids_json = json.dumps(list(accepted_set))
    db.commit()

    snapshot = await env_svc.get_environment(plan_row.city_id, http_client)
    metrics = compare_scenarios(baseline, alternative, snapshot.get("hourly") or [])

    return {
        "plan_id": plan_row.id,
        "baseline": baseline,
        "alternative": alternative,
        "metrics": [m.__dict__ for m in metrics],
        "mode": snapshot["status"],
    }


async def answer_household_question(
    *,
    db: Session,
    env_svc: EnvironmentService,
    cfg: Settings,
    http_client: httpx.AsyncClient,
    session_id: str,
    client_ip: str,
    question: str,
    plan_id: str | None,
    history: Sequence[Mapping[str, str]],
) -> dict[str, Any]:
    """Answer household air quality question grounded in validated city, profile, and plan."""
    rate_limiter.check(f"ai:{session_id}:{client_ip}", cfg.rate_limit_ai_per_min)

    profile_row = db.execute(
        select(Profile).where(Profile.session_id == session_id)
    ).scalar_one_or_none()
    prefs = json.loads(profile_row.preferences_json) if profile_row else {}
    language = str(prefs.get("language", "en"))
    city_id = profile_row.city_id if profile_row else "demo:new-delhi"

    snapshot = await env_svc.get_environment(city_id, http_client)
    recommendations: list[dict[str, Any]] = []
    if plan_id:
        plan_row = db.execute(
            select(Plan).where(Plan.id == plan_id, Plan.session_id == session_id)
        ).scalar_one_or_none()
        if plan_row is not None:
            recommendations = json.loads(plan_row.alternatives_json)

    # Medical safety gate always runs deterministically before any LLM call
    if MEDICAL_KEYWORDS.search(question):
        return build_rule_based_assistant_reply(
            question,
            language,
            snapshot["city_name"],
            snapshot["aqi"]["category"],
            recommendations,
        )

    if cfg.gemini_api_key.strip() and recommendations:
        allowed_actions = {r["catalog_action_id"] for r in recommendations}
        allowed_metrics = set(ALLOWED_IMPACT_METRICS)
        ctx = {
            "language": language,
            "city": snapshot["city_name"],
            "aqi_category": snapshot["aqi"]["category"],
            "question": question,
            "history": list(history[-MAX_ASSISTANT_HISTORY_TURNS:]),
            "approved_actions": [
                {
                    "action_id": r["catalog_action_id"],
                    "reason": r["reason"],
                    "tradeoff": r["tradeoff"],
                }
                for r in recommendations[:MAX_ASSISTANT_ACTIONS]
            ],
            "allowed_metric_ids": list(ALLOWED_IMPACT_METRICS),
        }
        gemini_resp, mode = await call_gemini_structured(
            http_client,
            cfg,
            ctx,
            allowed_actions,
            allowed_metrics,
        )
        if gemini_resp is not None:
            return {
                "answer": gemini_resp.summary,
                "action_ids": [e.action_id for e in gemini_resp.explanations],
                "metric_ids": list(ALLOWED_IMPACT_METRICS),
                "unsupported": gemini_resp.unsupported,
                "mode": mode,
            }

    return build_rule_based_assistant_reply(
        question,
        language,
        snapshot["city_name"],
        snapshot["aqi"]["category"],
        recommendations,
    )
