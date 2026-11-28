"""SQLAlchemy ORM models for SmogWise AI."""

from datetime import UTC, date, datetime
from uuid import uuid4

from sqlalchemy import (
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def utc_now() -> datetime:
    """Return current UTC datetime."""
    return datetime.now(UTC)


def new_uuid() -> str:
    """Return a string UUID4."""
    return str(uuid4())


class UserSession(Base):
    """Anonymous household session stored with hashed opaque token."""

    __tablename__ = "sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    profile: Mapped["Profile | None"] = relationship(
        back_populates="session", cascade="all, delete-orphan", uselist=False
    )
    plans: Mapped[list["Plan"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )


class Profile(Base):
    """Household profile scoped to an anonymous session."""

    __tablename__ = "profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("sessions.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    city_id: Mapped[str] = mapped_column(String(120), nullable=False)
    preferences_json: Mapped[str] = mapped_column(Text, nullable=False)
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )

    session: Mapped[UserSession] = relationship(back_populates="profile")


class Plan(Base):
    """Generated routine plan scoped to session, city snapshot, and profile revision."""

    __tablename__ = "plans"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    city_id: Mapped[str] = mapped_column(String(120), nullable=False)
    snapshot_id: Mapped[str] = mapped_column(String(120), nullable=False)
    data_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    profile_revision: Mapped[int] = mapped_column(Integer, nullable=False)
    baseline_json: Mapped[str] = mapped_column(Text, nullable=False)
    alternatives_json: Mapped[str] = mapped_column(Text, nullable=False)
    accepted_action_ids_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    session: Mapped[UserSession] = relationship(back_populates="plans")


class Community(Base):
    """Community Action Hub group."""

    __tablename__ = "communities"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    owner_session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False
    )
    city_id: Mapped[str] = mapped_column(String(120), nullable=False)
    city_timezone: Mapped[str] = mapped_column(String(64), nullable=False, default="UTC")
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    memberships: Mapped[list["Membership"]] = relationship(
        back_populates="community", cascade="all, delete-orphan"
    )
    invites: Mapped[list["Invite"]] = relationship(
        back_populates="community", cascade="all, delete-orphan"
    )
    challenges: Mapped[list["Challenge"]] = relationship(
        back_populates="community", cascade="all, delete-orphan"
    )


class Membership(Base):
    """One active community membership per household session for MVP."""

    __tablename__ = "memberships"
    __table_args__ = (
        UniqueConstraint("session_id", name="uq_membership_session"),
        UniqueConstraint("community_id", "session_id", name="uq_membership_community_session"),
        Index("ix_membership_community", "community_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    community_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("communities.id", ondelete="CASCADE"), nullable=False
    )
    session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False
    )
    role: Mapped[str] = mapped_column(String(16), nullable=False)  # "owner" | "member"
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    community: Mapped[Community] = relationship(back_populates="memberships")


class Invite(Base):
    """Expiring hashed invite code for joining a community."""

    __tablename__ = "invites"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    community_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("communities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    community: Mapped[Community] = relationship(back_populates="invites")


class Challenge(Base):
    """Community challenge instantiated from a safe template."""

    __tablename__ = "challenges"
    __table_args__ = (Index("ix_challenge_community", "community_id"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    community_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("communities.id", ondelete="CASCADE"), nullable=False
    )
    template_id: Mapped[str] = mapped_column(String(40), nullable=False)
    template_version: Mapped[str] = mapped_column(String(20), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(String(600), nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    community: Mapped[Community] = relationship(back_populates="challenges")
    enrollments: Mapped[list["Enrollment"]] = relationship(
        back_populates="challenge", cascade="all, delete-orphan"
    )
    logs: Mapped[list["ActionLog"]] = relationship(
        back_populates="challenge", cascade="all, delete-orphan"
    )


class Enrollment(Base):
    """Member enrollment in a community challenge."""

    __tablename__ = "enrollments"
    __table_args__ = (
        UniqueConstraint("challenge_id", "session_id", name="uq_enrollment_challenge_session"),
        Index("ix_enrollment_session", "session_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    challenge_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("challenges.id", ondelete="CASCADE"), nullable=False
    )
    session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False
    )
    enrolled_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    challenge: Mapped[Challenge] = relationship(back_populates="enrollments")


class ActionLog(Base):
    """Completed community action log with idempotency and trip deduplication."""

    __tablename__ = "logs"
    __table_args__ = (
        UniqueConstraint("session_id", "challenge_id", "date", name="uq_log_member_challenge_date"),
        UniqueConstraint("challenge_id", "idempotency_key", name="uq_log_challenge_idempotency"),
        UniqueConstraint("community_id", "date", "trip_hash", name="uq_log_community_date_trip"),
        Index("ix_log_challenge_date", "challenge_id", "date"),
        Index("ix_log_session", "session_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    community_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("communities.id", ondelete="CASCADE"), nullable=False
    )
    challenge_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("challenges.id", ondelete="CASCADE"), nullable=False
    )
    session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("sessions.id", ondelete="CASCADE"), nullable=False
    )
    date: Mapped[date] = mapped_column(Date, nullable=False)
    quantity: Mapped[str] = mapped_column(Numeric(12, 4), nullable=False)
    unit: Mapped[str] = mapped_column(String(32), nullable=False)
    inputs_json: Mapped[str] = mapped_column(Text, nullable=False)
    factor_version: Mapped[str] = mapped_column(String(40), nullable=False)
    estimated_co2_kg: Mapped[str | None] = mapped_column(Numeric(12, 4), nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(64), nullable=False)
    trip_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    challenge: Mapped[Challenge] = relationship(back_populates="logs")
