"""Context-aware multilingual AI Assistant endpoint with strict grounding and fallback."""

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
from app.services.planning import answer_household_question

router = APIRouter(tags=["assistant"])


class ChatTurn(BaseModel):
    """Single bounded turn in recent assistant conversation history."""

    model_config = ConfigDict(extra="forbid")
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=1000)


class AssistantRequest(BaseModel):
    """User question payload with optional routine plan context and chat history."""

    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=1000)
    plan_id: str | None = Field(default=None, max_length=64)
    history: list[ChatTurn] = Field(default_factory=list, max_length=6)


class AssistantResponse(BaseModel):
    """Grounded assistant answer with referenced allowlisted action and metric IDs."""

    model_config = ConfigDict(extra="forbid")

    answer: str
    action_ids: list[str]
    metric_ids: list[str]
    unsupported: bool
    mode: str


@router.post("/assistant", response_model=AssistantResponse)
async def ask_assistant(
    payload: AssistantRequest,
    request: Request,
    session_row: Annotated[UserSession, Depends(require_mutation_session)],
    db: Annotated[Session, Depends(get_db)],
    env_svc: Annotated[EnvironmentService, Depends(get_environment_service)],
    cfg: Annotated[Settings, Depends(get_settings)],
) -> AssistantResponse:
    """Answer user questions grounded in validated city, profile, and plan context."""
    reply = await answer_household_question(
        db=db,
        env_svc=env_svc,
        cfg=cfg,
        http_client=request.app.state.http_client,
        session_id=session_row.id,
        client_ip=get_client_ip(request),
        question=payload.question,
        plan_id=payload.plan_id,
        history=[t.model_dump() for t in payload.history],
    )
    return AssistantResponse.model_validate(reply)
