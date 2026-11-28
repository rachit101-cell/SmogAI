"""Community Action Hub service: membership, invites, challenges, logs, and k>=5 privacy."""

import hashlib
import json
from datetime import UTC, date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.domain.community_templates import CHALLENGE_TEMPLATES
from app.domain.factors import EMISSION_FACTORS, FACTOR_VERSION
from app.domain.models import (
    ActionLog,
    Challenge,
    Community,
    Enrollment,
    Invite,
    Membership,
)
from app.errors import AppError
from app.security import generate_invite_code, hash_token

MIN_CONTRIBUTORS_THRESHOLD = 5
INVITE_TTL_DAYS = 7
MAX_CHALLENGE_DURATION_DAYS = 30
MAX_PAGE_LIMIT = 50


def _today_in_tz(tz_name: str) -> date:
    try:
        tz = ZoneInfo(tz_name)
    except Exception:
        tz = ZoneInfo("UTC")
    return datetime.now(UTC).astimezone(tz).date()


def _derive_challenge_status(ch: Challenge, local_today: date) -> str:
    if ch.closed_at is not None:
        return "closed"
    if local_today < ch.start_date:
        return "upcoming"
    if local_today > ch.end_date:
        return "ended"
    return "active"


def _require_membership(db: Session, session_id: str, community_id: str) -> Membership:
    row = db.execute(
        select(Membership).where(
            Membership.session_id == session_id,
            Membership.community_id == community_id,
        )
    ).scalar_one_or_none()
    if row is None:
        raise AppError(404, "COMMUNITY_NOT_FOUND", "Community not found or access denied.")
    return row


def _require_owner(db: Session, session_id: str, community_id: str) -> Membership:
    mem = _require_membership(db, session_id, community_id)
    if mem.role != "owner":
        raise AppError(403, "FORBIDDEN", "Only the community owner can perform this action.")
    return mem


def compute_challenge_aggregate(db: Session, challenge: Challenge) -> dict[str, Any]:
    """Compute privacy-preserving SQL aggregate with 5-contributor suppression."""
    tpl = CHALLENGE_TEMPLATES[challenge.template_id]
    enrolled_count = db.execute(
        select(func.count(Enrollment.id)).where(Enrollment.challenge_id == challenge.id)
    ).scalar_one()

    distinct_contributors = db.execute(
        select(func.count(func.distinct(ActionLog.session_id))).where(
            ActionLog.challenge_id == challenge.id
        )
    ).scalar_one()

    if distinct_contributors < MIN_CONTRIBUTORS_THRESHOLD:
        return {
            "suppressed": True,
            "min_contributors": MIN_CONTRIBUTORS_THRESHOLD,
            "suppression_reason": (
                f"Aggregate metrics are suppressed until at least {MIN_CONTRIBUTORS_THRESHOLD} "
                "distinct households contribute, to protect member privacy."
            ),
            "enrolled_households": int(enrolled_count),
            "reporting_households": None,
            "completed_actions": None,
            "total_quantity": None,
            "unit": tpl.unit,
            "total_estimated_co2_kg": None,
        }

    stats = db.execute(
        select(
            func.count(ActionLog.id),
            func.sum(ActionLog.quantity),
            func.sum(ActionLog.estimated_co2_kg),
        ).where(ActionLog.challenge_id == challenge.id)
    ).one()

    total_actions = int(stats[0] or 0)
    total_qty = float(Decimal(str(stats[1] or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
    total_co2 = (
        float(Decimal(str(stats[2])).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
        if tpl.supports_co2 and stats[2] is not None
        else None
    )

    return {
        "suppressed": False,
        "min_contributors": MIN_CONTRIBUTORS_THRESHOLD,
        "suppression_reason": None,
        "enrolled_households": int(enrolled_count),
        "reporting_households": int(distinct_contributors),
        "completed_actions": total_actions,
        "total_quantity": total_qty,
        "unit": tpl.unit,
        "total_estimated_co2_kg": total_co2,
    }


def create_community(
    db: Session, session_id: str, name: str, city_id: str, city_timezone: str
) -> dict[str, Any]:
    """Create a new community, assign creator as owner, and return initial invite code once."""
    existing = db.execute(
        select(Membership).where(Membership.session_id == session_id)
    ).scalar_one_or_none()
    if existing is not None:
        raise AppError(
            409,
            "ALREADY_IN_COMMUNITY",
            "Household already belongs to an active community. Leave it first.",
        )

    now = datetime.now(UTC)
    community = Community(
        owner_session_id=session_id,
        city_id=city_id,
        city_timezone=city_timezone,
        name=name.strip(),
        created_at=now,
    )
    db.add(community)
    db.flush()

    membership = Membership(
        community_id=community.id,
        session_id=session_id,
        role="owner",
        joined_at=now,
    )
    raw_code = generate_invite_code()
    invite = Invite(
        community_id=community.id,
        token_hash=hash_token(raw_code),
        expires_at=now + timedelta(days=INVITE_TTL_DAYS),
        created_at=now,
    )
    db.add(membership)
    db.add(invite)
    db.commit()

    return {
        "community_id": community.id,
        "name": community.name,
        "city_id": community.city_id,
        "role": "owner",
        "invite_code": raw_code,
        "invite_expires_at": invite.expires_at.isoformat(),
    }


def join_community(db: Session, session_id: str, invite_code: str) -> dict[str, Any]:
    """Join a community using an active, unexpired invite code."""
    existing = db.execute(
        select(Membership).where(Membership.session_id == session_id)
    ).scalar_one_or_none()
    if existing is not None:
        raise AppError(
            409,
            "ALREADY_IN_COMMUNITY",
            "Household already belongs to an active community.",
        )

    digest = hash_token(invite_code.strip())
    invite = db.execute(select(Invite).where(Invite.token_hash == digest)).scalar_one_or_none()
    now = datetime.now(UTC)
    if invite is None or invite.revoked_at is not None:
        raise AppError(403, "INVALID_INVITE", "Invalid or expired invite code.")

    exp = invite.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=UTC)
    if exp <= now:
        raise AppError(403, "INVALID_INVITE", "Invalid or expired invite code.")

    membership = Membership(
        community_id=invite.community_id,
        session_id=session_id,
        role="member",
        joined_at=now,
    )
    db.add(membership)
    db.commit()

    community = db.get(Community, invite.community_id)
    if community is None:
        raise AppError(404, "COMMUNITY_NOT_FOUND", "Community not found.")
    return {
        "community_id": community.id,
        "name": community.name,
        "city_id": community.city_id,
        "role": "member",
    }


def rotate_invite(db: Session, session_id: str, community_id: str) -> dict[str, Any]:
    """Revoke existing invites and issue a new 7-day invite code (owner only)."""
    _require_owner(db, session_id, community_id)
    now = datetime.now(UTC)
    active_invites = (
        db.execute(
            select(Invite).where(Invite.community_id == community_id, Invite.revoked_at.is_(None))
        )
        .scalars()
        .all()
    )
    for inv in active_invites:
        inv.revoked_at = now

    raw_code = generate_invite_code()
    new_inv = Invite(
        community_id=community_id,
        token_hash=hash_token(raw_code),
        expires_at=now + timedelta(days=INVITE_TTL_DAYS),
        created_at=now,
    )
    db.add(new_inv)
    db.commit()
    return {
        "invite_code": raw_code,
        "invite_expires_at": new_inv.expires_at.isoformat(),
    }


def get_my_community(db: Session, session_id: str) -> dict[str, Any] | None:
    """Return current session's community summary, or None."""
    mem = db.execute(
        select(Membership).where(Membership.session_id == session_id)
    ).scalar_one_or_none()
    if mem is None:
        return None
    return get_community_summary(db, session_id, mem.community_id)


def get_community_summary(db: Session, session_id: str, community_id: str) -> dict[str, Any]:
    """Return community metadata, own role, and member count (privacy-safe)."""
    mem = _require_membership(db, session_id, community_id)
    comm = db.get(Community, community_id)
    if comm is None:
        raise AppError(404, "COMMUNITY_NOT_FOUND", "Community not found.")

    member_count = db.execute(
        select(func.count(Membership.id)).where(Membership.community_id == community_id)
    ).scalar_one()

    return {
        "community_id": comm.id,
        "name": comm.name,
        "city_id": comm.city_id,
        "city_timezone": comm.city_timezone,
        "role": mem.role,
        "member_count": int(member_count),
        "created_at": comm.created_at.isoformat(),
    }


def publish_challenge(
    db: Session,
    session_id: str,
    community_id: str,
    template_id: str,
    start_date: date,
    end_date: date,
    title: str | None = None,
    description: str | None = None,
) -> dict[str, Any]:
    """Publish a community challenge from an approved template (owner only)."""
    _require_owner(db, session_id, community_id)
    tpl = CHALLENGE_TEMPLATES.get(template_id)
    if tpl is None:
        raise AppError(422, "UNKNOWN_TEMPLATE", "Unknown challenge template.")
    if end_date < start_date or (end_date - start_date).days + 1 > MAX_CHALLENGE_DURATION_DAYS:
        raise AppError(
            422,
            "INVALID_DATE_RANGE",
            f"Challenge duration must be 1 to {MAX_CHALLENGE_DURATION_DAYS} days.",
        )

    comm = db.get(Community, community_id)
    if comm is None:
        raise AppError(404, "COMMUNITY_NOT_FOUND", "Community not found.")

    ch = Challenge(
        community_id=community_id,
        template_id=tpl.template_id,
        template_version=tpl.template_version,
        title=(title or tpl.title).strip()[:120],
        description=(description or tpl.description).strip()[:600],
        start_date=start_date,
        end_date=end_date,
    )
    db.add(ch)
    db.commit()
    db.refresh(ch)
    return format_challenge(db, session_id, ch, comm.city_timezone)


def format_challenge(
    db: Session, session_id: str, ch: Challenge, city_timezone: str
) -> dict[str, Any]:
    """Format challenge with safety notes, own enrollment, and privacy-filtered aggregate."""
    tpl = CHALLENGE_TEMPLATES[ch.template_id]
    local_today = _today_in_tz(city_timezone)
    enrolled = (
        db.execute(
            select(Enrollment).where(
                Enrollment.challenge_id == ch.id,
                Enrollment.session_id == session_id,
            )
        ).scalar_one_or_none()
        is not None
    )
    return {
        "challenge_id": ch.id,
        "community_id": ch.community_id,
        "template_id": ch.template_id,
        "template_version": ch.template_version,
        "title": ch.title,
        "description": ch.description,
        "objective": tpl.objective,
        "instructions": tpl.instructions,
        "safety_notes": tpl.safety_notes,
        "metric_definition": tpl.metric_definition,
        "start_date": ch.start_date.isoformat(),
        "end_date": ch.end_date.isoformat(),
        "status": _derive_challenge_status(ch, local_today),
        "enrolled": enrolled,
        "aggregate": compute_challenge_aggregate(db, ch),
    }


def list_challenges(
    db: Session, session_id: str, community_id: str, limit: int = 20, offset: int = 0
) -> list[dict[str, Any]]:
    """List challenges for a community member."""
    _require_membership(db, session_id, community_id)
    comm = db.get(Community, community_id)
    if comm is None:
        raise AppError(404, "COMMUNITY_NOT_FOUND", "Community not found.")
    rows = (
        db.execute(
            select(Challenge)
            .where(Challenge.community_id == community_id)
            .order_by(Challenge.created_at.desc())
            .limit(min(limit, MAX_PAGE_LIMIT))
            .offset(max(0, offset))
        )
        .scalars()
        .all()
    )
    return [format_challenge(db, session_id, ch, comm.city_timezone) for ch in rows]


def enroll_in_challenge(db: Session, session_id: str, challenge_id: str) -> dict[str, Any]:
    """Enroll current member in a community challenge."""
    ch = db.get(Challenge, challenge_id)
    if ch is None:
        raise AppError(404, "CHALLENGE_NOT_FOUND", "Challenge not found.")
    _require_membership(db, session_id, ch.community_id)

    comm = db.get(Community, ch.community_id)
    if comm is None:
        raise AppError(404, "COMMUNITY_NOT_FOUND", "Community not found.")
    status = _derive_challenge_status(ch, _today_in_tz(comm.city_timezone))
    if status in ("closed", "ended"):
        raise AppError(409, "CHALLENGE_CLOSED", "Cannot enroll in a closed or ended challenge.")

    existing = db.execute(
        select(Enrollment).where(
            Enrollment.challenge_id == challenge_id,
            Enrollment.session_id == session_id,
        )
    ).scalar_one_or_none()
    if existing is None:
        db.add(Enrollment(challenge_id=challenge_id, session_id=session_id))
        db.commit()

    return {"challenge_id": challenge_id, "enrolled": True}


def _hash_trip_ref(log_date: date, ref: str) -> str:
    return hashlib.sha256(f"{log_date.isoformat()}:{ref.lower()}".encode()).hexdigest()


def _parse_carpool_action(
    log_date: date, fields: dict[str, Any]
) -> tuple[Decimal, Decimal | None, str | None]:
    km = Decimal(str(fields.get("distance_km", 0)))
    occ = int(fields.get("occupancy", 0))
    displaced = int(fields.get("solo_cars_displaced", 0))
    ref = str(fields.get("trip_reference", "")).strip()
    if (
        not (Decimal("0.1") <= km <= Decimal("200"))
        or not (2 <= occ <= 8)
        or not (1 <= displaced <= 7)
        or len(ref) < 2
    ):
        raise AppError(
            422,
            "INVALID_CARPOOL_INPUT",
            "Invalid carpool parameters or missing trip reference.",
        )
    estimated_co2 = (km * EMISSION_FACTORS["car"].kg_co2_per_km * Decimal(displaced)).quantize(
        Decimal("0.0001"), rounding=ROUND_HALF_UP
    )
    return km, estimated_co2, _hash_trip_ref(log_date, ref)


def _parse_avoid_trips_action(
    log_date: date, fields: dict[str, Any]
) -> tuple[Decimal, Decimal | None, str | None]:
    km = Decimal(str(fields.get("distance_km", 0)))
    vtype = str(fields.get("baseline_vehicle_type", ""))
    not_replaced = bool(fields.get("not_replaced_by_motorized", False))
    if (
        not (Decimal("0.1") <= km <= Decimal("200"))
        or vtype not in ("car", "two_wheeler")
        or not not_replaced
    ):
        raise AppError(422, "INVALID_TRIP_INPUT", "Invalid avoided trip parameters.")
    estimated_co2 = (km * EMISSION_FACTORS[vtype].kg_co2_per_km).quantize(
        Decimal("0.0001"), rounding=ROUND_HALF_UP
    )
    ref = str(fields.get("trip_reference", "")).strip()
    trip_hash = _hash_trip_ref(log_date, ref) if ref else None
    return km, estimated_co2, trip_hash


def _parse_avoid_waste_action(
    _log_date: date, fields: dict[str, Any]
) -> tuple[Decimal, Decimal | None, str | None]:
    if not bool(fields.get("confirmed", False)):
        raise AppError(422, "CONFIRMATION_REQUIRED", "Confirm zero waste burning for the day.")
    return Decimal("1"), None, None


def _parse_reduce_idling_action(
    _log_date: date, fields: dict[str, Any]
) -> tuple[Decimal, Decimal | None, str | None]:
    mins = Decimal(str(fields.get("minutes", 0)))
    safely_parked = bool(fields.get("safely_parked", False))
    no_need = bool(fields.get("no_safety_critical_need", False))
    if not (Decimal("1") <= mins <= Decimal("120")) or not safely_parked or not no_need:
        raise AppError(
            422, "INVALID_IDLING_INPUT", "Minutes must be 1–120 with safety confirmations."
        )
    return mins, None, None


_ACTION_PARSERS = {
    "carpool": _parse_carpool_action,
    "avoid_trips": _parse_avoid_trips_action,
    "avoid_waste_burning": _parse_avoid_waste_action,
    "reduce_idling": _parse_reduce_idling_action,
}


def _find_idempotent_replay(
    db: Session,
    challenge_id: str,
    session_id: str,
    log_date: date,
    idempotency_key: str,
    inputs_json: str,
) -> dict[str, Any] | None:
    existing = db.execute(
        select(ActionLog).where(
            ActionLog.challenge_id == challenge_id,
            ActionLog.idempotency_key == idempotency_key,
        )
    ).scalar_one_or_none()
    if existing is None:
        return None
    if (
        existing.session_id == session_id
        and existing.date == log_date
        and existing.inputs_json == inputs_json
    ):
        return _format_log(existing)
    raise AppError(
        409, "IDEMPOTENCY_CONFLICT", "Idempotency key already used with different payload."
    )


def _validate_log_eligibility(
    db: Session, session_id: str, challenge_id: str, log_date: date
) -> Challenge:
    ch = db.get(Challenge, challenge_id)
    if ch is None:
        raise AppError(404, "CHALLENGE_NOT_FOUND", "Challenge not found.")
    _require_membership(db, session_id, ch.community_id)

    enrollment = db.execute(
        select(Enrollment).where(
            Enrollment.challenge_id == challenge_id,
            Enrollment.session_id == session_id,
        )
    ).scalar_one_or_none()
    if enrollment is None:
        raise AppError(403, "NOT_ENROLLED", "Enroll in this challenge before logging actions.")

    comm = db.get(Community, ch.community_id)
    if comm is None:
        raise AppError(404, "COMMUNITY_NOT_FOUND", "Community not found.")
    local_today = _today_in_tz(comm.city_timezone)
    if ch.closed_at is not None:
        raise AppError(409, "CHALLENGE_CLOSED", "Challenge is closed.")
    if log_date < ch.start_date or log_date > ch.end_date or log_date > local_today:
        raise AppError(
            422,
            "INVALID_LOG_DATE",
            "Log date must fall within the challenge dates and cannot be in the future.",
        )
    return ch


def log_challenge_action(
    db: Session,
    session_id: str,
    challenge_id: str,
    log_date: date,
    idempotency_key: str,
    fields: dict[str, Any],
) -> dict[str, Any]:
    """Log a completed challenge action with idempotency, date bounds, and trip deduplication."""
    ch = _validate_log_eligibility(db, session_id, challenge_id, log_date)

    parser = _ACTION_PARSERS.get(ch.template_id)
    if parser is None:
        raise AppError(422, "UNKNOWN_TEMPLATE", "Unsupported challenge template.")

    quantity, estimated_co2, trip_hash = parser(log_date, fields)
    tpl = CHALLENGE_TEMPLATES[ch.template_id]
    inputs_json = json.dumps(fields, sort_keys=True)

    replay = _find_idempotent_replay(
        db, challenge_id, session_id, log_date, idempotency_key, inputs_json
    )
    if replay is not None:
        return replay

    log_row = ActionLog(
        community_id=ch.community_id,
        challenge_id=challenge_id,
        session_id=session_id,
        date=log_date,
        quantity=str(quantity),
        unit=tpl.unit,
        inputs_json=inputs_json,
        factor_version=FACTOR_VERSION,
        estimated_co2_kg=str(estimated_co2) if estimated_co2 is not None else None,
        idempotency_key=idempotency_key,
        trip_hash=trip_hash,
    )
    db.add(log_row)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        msg = str(exc.orig).lower()
        if "uq_log_community_date_trip" in msg or "trip_hash" in msg:
            raise AppError(
                409, "DUPLICATE_SHARED_TRIP", "This shared trip reference was already logged today."
            ) from exc
        if "uq_log_challenge_idempotency" in msg or "idempotency_key" in msg:
            raise AppError(409, "IDEMPOTENCY_CONFLICT", "Duplicate idempotency key.") from exc
        raise AppError(
            409, "DUPLICATE_DAILY_LOG", "You have already logged an action for this date."
        ) from exc

    db.refresh(log_row)
    return _format_log(log_row)


def _format_log(row: ActionLog) -> dict[str, Any]:
    return {
        "log_id": row.id,
        "challenge_id": row.challenge_id,
        "date": row.date.isoformat(),
        "quantity": float(Decimal(str(row.quantity))),
        "unit": row.unit,
        "estimated_co2_kg": (
            float(
                Decimal(str(row.estimated_co2_kg)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            )
            if row.estimated_co2_kg is not None
            else None
        ),
        "factor_version": row.factor_version,
        "created_at": row.created_at.isoformat(),
    }


def list_my_logs(
    db: Session, session_id: str, challenge_id: str, limit: int = 30
) -> list[dict[str, Any]]:
    """Return only the current member's logs for a challenge."""
    ch = db.get(Challenge, challenge_id)
    if ch is None:
        raise AppError(404, "CHALLENGE_NOT_FOUND", "Challenge not found.")
    _require_membership(db, session_id, ch.community_id)

    rows = (
        db.execute(
            select(ActionLog)
            .where(ActionLog.challenge_id == challenge_id, ActionLog.session_id == session_id)
            .order_by(ActionLog.date.desc())
            .limit(min(limit, MAX_PAGE_LIMIT))
        )
        .scalars()
        .all()
    )
    return [_format_log(r) for r in rows]


def delete_my_log(db: Session, session_id: str, log_id: str) -> None:
    """Delete own action log and let aggregates recompute dynamically."""
    row = db.get(ActionLog, log_id)
    if row is None or row.session_id != session_id:
        raise AppError(404, "LOG_NOT_FOUND", "Action log not found.")
    db.delete(row)
    db.commit()


def leave_community(db: Session, session_id: str, community_id: str) -> None:
    """Member leaves community; deletes membership, enrollments, and logs in one transaction."""
    mem = _require_membership(db, session_id, community_id)
    if mem.role == "owner":
        raise AppError(
            409,
            "OWNER_MUST_DELETE",
            "Community owner must delete the community instead of leaving.",
        )

    challenge_ids = (
        db.execute(select(Challenge.id).where(Challenge.community_id == community_id))
        .scalars()
        .all()
    )
    if challenge_ids:
        logs = (
            db.execute(
                select(ActionLog).where(
                    ActionLog.session_id == session_id,
                    ActionLog.challenge_id.in_(challenge_ids),
                )
            )
            .scalars()
            .all()
        )
        for log_row in logs:
            db.delete(log_row)

        enrollments = (
            db.execute(
                select(Enrollment).where(
                    Enrollment.session_id == session_id,
                    Enrollment.challenge_id.in_(challenge_ids),
                )
            )
            .scalars()
            .all()
        )
        for enr in enrollments:
            db.delete(enr)

    db.delete(mem)
    db.commit()


def delete_community(db: Session, session_id: str, community_id: str, confirm: bool) -> None:
    """Delete community and cascade all invites, challenges, enrollments, and logs (owner only)."""
    if not confirm:
        raise AppError(
            422, "CONFIRMATION_REQUIRED", "Explicit confirmation required to delete community."
        )
    _require_owner(db, session_id, community_id)
    comm = db.get(Community, community_id)
    if comm is None:
        raise AppError(404, "COMMUNITY_NOT_FOUND", "Community not found.")
    db.delete(comm)
    db.commit()
