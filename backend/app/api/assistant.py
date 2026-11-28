"""Context-aware multilingual AI Assistant endpoint with strict grounding and fallback."""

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
from app.domain.models import Plan, Profile, UserSession
from app.providers.gemini import (
    MEDICAL_KEYWORDS,
    build_rule_based_assistant_reply,
    call_gemini_structured,
)
from app.security import get_client_ip, rate_limiter
from app.services.environment import EnvironmentService

router = APIRouter(tags=["assistant"])


class ChatTurn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=1000)


class AssistantRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=1000)
    plan_id: str | None = Field(default=None, max_length=64)
    history: list[ChatTurn] = Field(default_factory=list, max_length=6)


@router.post("/assistant")
async def ask_assistant(
    payload: AssistantRequest,
    request: Request,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
    env_svc: Annotated[EnvironmentService, Depends(get_environment_service)],
    cfg: Annotated[Settings, Depends(get_settings)],
) -> dict[str, Any]:
    """Answer user questions grounded in validated city, profile, and plan context."""
    rate_limiter.check(f"ai:{session_row.id}:{get_client_ip(request)}", cfg.rate_limit_ai_per_min)

    profile_row = db.execute(
        select(Profile).where(Profile.session_id == session_row.id)
    ).scalar_one_or_none()
    prefs = json.loads(profile_row.preferences_json) if profile_row else {}
    language = str(prefs.get("language", "en"))
    city_id = profile_row.city_id if profile_row else "demo:new-delhi"

    snapshot = await env_svc.get_environment(city_id, request.app.state.http_client)
    recommendations: list[dict[str, Any]] = []

    if payload.plan_id:
        plan_row = db.execute(
            select(Plan).where(Plan.id == payload.plan_id, Plan.session_id == session_row.id)
        ).scalar_one_or_none()
        if plan_row is not None:
            recommendations = json.loads(plan_row.alternatives_json)

    # Medical safety gate always handled deterministically first
    if MEDICAL_KEYWORDS.search(payload.question):
        return build_rule_based_assistant_reply(
            payload.question,
            language,
            snapshot["city_name"],
            snapshot["aqi"]["category"],
            recommendations,
        )

    if cfg.app_mode == "live" and cfg.gemini_api_key.strip() and recommendations:
        allowed_actions = {r["catalog_action_id"] for r in recommendations}
        allowed_metrics = {"METRIC_OUTDOOR_EXPOSURE_PROXY", "METRIC_TRANSPORT_EMISSIONS"}
        ctx = {
            "language": language,
            "city": snapshot["city_name"],
            "aqi_category": snapshot["aqi"]["category"],
            "question": payload.question,
            "history": [t.model_dump() for t in payload.history[-6:]],
            "approved_actions": [
                {
                    "action_id": r["catalog_action_id"],
                    "reason": r["reason"],
                    "tradeoff": r["tradeoff"],
                }
                for r in recommendations[:5]
            ],
            "allowed_metric_ids": list(allowed_metrics),
        }
        gemini_resp, mode = await call_gemini_structured(
            request.app.state.http_client,
            cfg,
            ctx,
            allowed_actions,
            allowed_metrics,
        )
        if gemini_resp is not None:
            return {
                "answer": gemini_resp.summary,
                "action_ids": [e.action_id for e in gemini_resp.explanations],
                "metric_ids": ["METRIC_OUTDOOR_EXPOSURE_PROXY", "METRIC_TRANSPORT_EMISSIONS"],
                "unsupported": gemini_resp.unsupported,
                "mode": mode,
            }

    return build_rule_based_assistant_reply(
        payload.question,
        language,
        snapshot["city_name"],
        snapshot["aqi"]["category"],
        recommendations,
    )
