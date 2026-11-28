"""Healthy Home indoor air quality advice endpoint."""

import json
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_mutation_session
from app.api.environment import get_environment_service
from app.db import get_db
from app.domain.home_advice import generate_home_advice
from app.domain.models import Profile, UserSession
from app.errors import AppError
from app.services.environment import EnvironmentService

router = APIRouter(tags=["home"])


class HomeAdviceRequest(BaseModel):
    """Request payload for tailored indoor air quality recommendations."""

    model_config = ConfigDict(extra="forbid")

    profile_revision: int = Field(ge=1)
    snapshot_id: str = Field(min_length=3, max_length=120)


class HomeActionCardResponse(BaseModel):
    """Single prioritized indoor air quality recommendation card."""

    model_config = ConfigDict(extra="forbid")

    action_id: str
    title: str
    when: str
    how: str
    reason: str
    cost_band: str
    caution: str
    source_ids: list[str]


class HomeAdviceResponse(BaseModel):
    """Response payload containing safety-checked indoor action cards."""

    model_config = ConfigDict(extra="forbid")

    city_id: str
    snapshot_id: str
    action_cards: list[HomeActionCardResponse]
    mode: str


@router.post("/home/advice", response_model=HomeAdviceResponse)
async def get_home_advice(
    payload: HomeAdviceRequest,
    request: Request,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
    env_svc: Annotated[EnvironmentService, Depends(get_environment_service)],
) -> HomeAdviceResponse:
    """Return safety-checked indoor air quality action cards."""
    profile_row = db.execute(
        select(Profile).where(Profile.session_id == session_row.id)
    ).scalar_one_or_none()
    if profile_row is None:
        raise AppError(422, "PROFILE_REQUIRED", "Save a household profile first.")
    if profile_row.revision != payload.profile_revision:
        raise AppError(
            409, "STALE_PROFILE_REVISION", "Profile revision is outdated; refresh and retry."
        )

    snapshot = await env_svc.get_environment(profile_row.city_id, request.app.state.http_client)
    prefs = json.loads(profile_row.preferences_json)
    profile_dict = {"city_id": profile_row.city_id, **prefs}

    cards = generate_home_advice(profile_dict, snapshot)
    return HomeAdviceResponse.model_validate(
        {
            "city_id": profile_row.city_id,
            "snapshot_id": snapshot["snapshot_id"],
            "action_cards": cards,
            "mode": "rule_based",
        }
    )
