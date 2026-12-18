from datetime import date, datetime, time
from uuid import UUID, uuid4

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, String, Time, UniqueConstraint, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base
from .integrations.unifi.models import WebhookReceipt  # noqa: F401: metadata para Alembic y pruebas.
from .integrations.unifi.monitor_models import ConnectionCheck  # noqa: F401
from .pilot_models import PilotDayException, PilotEnrollment, PilotIngressMark, PilotStudent, PilotWeeklySchedule  # noqa: F401


class Student(Base):
    __tablename__ = "students"
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    code: Mapped[str] = mapped_column(String(30), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    section: Mapped[str] = mapped_column(String(50))
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class IdentityLink(Base):
    __tablename__ = "identity_links"
    external_ref: Mapped[str] = mapped_column(String(120), primary_key=True)
    student_id: Mapped[UUID] = mapped_column(ForeignKey("students.id"))
    # Esta primera tabla solo enlaza identidades FICTICIAS del simulador.


class AttendanceSession(Base):
    __tablename__ = "attendance_sessions"
    __table_args__ = (
        UniqueConstraint("school_date", name="uq_session_school_date"),
        CheckConstraint("opens_at <= on_time_until AND on_time_until <= closes_at", name="ck_session_window"),
    )
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    school_date: Mapped[date] = mapped_column(Date)
    opens_at: Mapped[time] = mapped_column(Time)
    on_time_until: Mapped[time] = mapped_column(Time)
    closes_at: Mapped[time] = mapped_column(Time)
    rule_version: Mapped[str] = mapped_column(String(40), default="demo-v1")


class Observation(Base):
    __tablename__ = "observations"
    __table_args__ = (
        UniqueConstraint("source", "source_event_id", name="uq_observation_source_event"),
        CheckConstraint("status IN ('pending', 'processed', 'failed')", name="ck_observation_status"),
        CheckConstraint("receipt_count >= 1", name="ck_observation_receipts"),
        Index("ix_observation_pending", "status", "received_at"),
    )
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    source: Mapped[str] = mapped_column(String(30), default="simulator")
    source_event_id: Mapped[str] = mapped_column(String(100))
    external_ref: Mapped[str | None] = mapped_column(String(120), nullable=True)
    device_id: Mapped[str] = mapped_column(String(40))
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    status: Mapped[str] = mapped_column(String(20), default="pending")
    decision: Mapped[str | None] = mapped_column(String(40), nullable=True)
    explanation: Mapped[str | None] = mapped_column(String(600), nullable=True)
    student_id: Mapped[UUID | None] = mapped_column(ForeignKey("students.id"), nullable=True)
    rule_version: Mapped[str | None] = mapped_column(String(40), nullable=True)
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    receipt_count: Mapped[int] = mapped_column(Integer, default=1)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    last_error: Mapped[str | None] = mapped_column(String(200), nullable=True)


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"
    __table_args__ = (UniqueConstraint("student_id", "session_id", name="uq_attendance_student_session"),)
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    student_id: Mapped[UUID] = mapped_column(ForeignKey("students.id"))
    session_id: Mapped[UUID] = mapped_column(ForeignKey("attendance_sessions.id"))
    first_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    punctuality: Mapped[str] = mapped_column(String(20))
    observation_id: Mapped[UUID] = mapped_column(ForeignKey("observations.id"))
    rule_version: Mapped[str] = mapped_column(String(40))
