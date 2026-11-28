"""Household profile endpoints (GET/PUT /api/v1/profile)."""

import json
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_mutation_session, require_session
from app.db import get_db
from app.domain.models import Profile, UserSession

router = APIRouter(tags=["profile"])

SensitivityFlag = Literal["child", "older_adult", "respiratory_sensitivity"]
BudgetBand = Literal["no_cost", "low_cost", "moderate"]
CookingType = Literal["gas", "lpg", "induction_electric", "biomass_solid"]
TransportOption = Literal["carpool", "public_transit", "ev_cab", "remote_work", "walk_cycle"]
LanguageCode = Literal["en", "hi"]


class ProfilePayload(BaseModel):
    """Validated household context, sensitivity flags, home setup, and commute options."""

    model_config = ConfigDict(extra="forbid")

    city_id: str = Field(min_length=3, max_length=120)
    household_size: int = Field(ge=1, le=20)
    sensitivity_flags: list[SensitivityFlag] = Field(default_factory=list, max_length=3)
    budget_band: BudgetBand = "no_cost"
    cooking_type: CookingType = "gas"
    exhaust: bool = False
    purifier: bool = False
    transport_options: list[TransportOption] = Field(default_factory=list, max_length=5)
    language: LanguageCode = "en"


class ProfileResponse(BaseModel):
    """Response payload returning current household profile and revision counter."""

    model_config = ConfigDict(extra="forbid")

    profile: ProfilePayload | None
    revision: int


@router.get("/profile", response_model=ProfileResponse)
async def get_profile(
    session_row: Annotated[UserSession, Depends(require_session)],
    db: Annotated[Session, Depends(get_db)],
) -> ProfileResponse:
    """Return current session's household profile if saved."""
    stmt = select(Profile).where(Profile.session_id == session_row.id)
    row = db.execute(stmt).scalar_one_or_none()
    if row is None:
        return ProfileResponse(profile=None, revision=0)

    prefs = json.loads(row.preferences_json)
    return ProfileResponse(
        profile=ProfilePayload(city_id=row.city_id, **prefs),
        revision=row.revision,
    )


@router.put("/profile", response_model=ProfileResponse)
async def upsert_profile(
    payload: ProfilePayload,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
) -> ProfileResponse:
    """Create or update session-scoped household profile and increment revision."""
    stmt = select(Profile).where(Profile.session_id == session_row.id)
    row = db.execute(stmt).scalar_one_or_none()

    prefs_dict = payload.model_dump(exclude={"city_id"})
    prefs_json = json.dumps(prefs_dict, sort_keys=True)

    if row is None:
        row = Profile(
            session_id=session_row.id,
            city_id=payload.city_id,
            preferences_json=prefs_json,
            revision=1,
        )
        db.add(row)
    else:
        row.city_id = payload.city_id
        row.preferences_json = prefs_json
        row.revision += 1

    db.commit()
    db.refresh(row)
    return ProfileResponse(profile=payload, revision=row.revision)
