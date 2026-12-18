from datetime import date, datetime, time
from uuid import UUID, uuid4

from sqlalchemy import JSON, select, Index, text, CheckConstraint, Date, DateTime, ForeignKey, Integer, String, Time, UniqueConstraint, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


class DemoRound(Base):
    __tablename__ = "pilot_demo_rounds"
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    school_date: Mapped[date] = mapped_column(Date)
    closed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    records: Mapped[dict] = mapped_column(JSON)


def last_reset(db, day):
    return db.scalar(select(func.max(DemoRound.closed_at)).where(DemoRound.school_date == day))


class PilotStudent(Base):
    __tablename__ = "pilot_students"

    code: Mapped[str] = mapped_column(String(30), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    section: Mapped[str] = mapped_column(String(50))


class PilotEnrollment(Base):
    __tablename__ = "pilot_enrollments"
    __table_args__ = (CheckConstraint("valid_from < valid_until", name="ck_pilot_enrollment_period"),)

    student_code: Mapped[str] = mapped_column(ForeignKey("pilot_students.code"), primary_key=True)
    valid_from: Mapped[date] = mapped_column(Date, primary_key=True)
    valid_until: Mapped[date] = mapped_column(Date)  # Fecha efectiva de baja; no se incluye.


class PilotIngressMark(Base):
    __tablename__ = "pilot_ingress_marks"
    __table_args__ = (
        UniqueConstraint("student_code", "school_date", name="uq_pilot_ingress_student_day"),
        CheckConstraint("punctuality IN ('on_time', 'late')", name="ck_pilot_ingress_punctuality"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    student_code: Mapped[str] = mapped_column(ForeignKey("pilot_students.code"))
    school_date: Mapped[date] = mapped_column(Date, index=True)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    punctuality: Mapped[str] = mapped_column(String(10))
    origin: Mapped[str] = mapped_column(String(20))
    actor: Mapped[str] = mapped_column(String(80))
    verification: Mapped[str] = mapped_column(String(180))
    protect_suggestion_id: Mapped[UUID | None] = mapped_column(ForeignKey("pilot_protect_suggestions.id"))


class PilotProtectLink(Base):
    __tablename__ = "pilot_protect_links"

    console: Mapped[str] = mapped_column(String(255), primary_key=True)
    group_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    student_code: Mapped[str] = mapped_column(ForeignKey("pilot_students.code"))


class PilotProtectSuggestion(Base):
    __tablename__ = "pilot_protect_suggestions"
    __table_args__ = (
        Index("uq_pilot_webhook_event", "console", "event_id", unique=True,
              postgresql_where=text("receipt_id IS NOT NULL")),
        UniqueConstraint("console", "event_id", "group_id", name="uq_pilot_event_group"),
        CheckConstraint("receipt_id IS NOT NULL OR group_id IS NOT NULL", name="ck_pilot_history_group"),
        CheckConstraint("(group_id IS NOT NULL AND review_reason IS NULL) OR "
                        "(group_id IS NULL AND review_reason IS NOT NULL "
                        "AND review_reason IN ('multiple_groups', 'unverified'))",
                        name="ck_pilot_protect_review"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    receipt_id: Mapped[UUID | None] = mapped_column(ForeignKey("unifi_webhook_receipts.id"), unique=True)
    console: Mapped[str] = mapped_column(String(255))
    event_id: Mapped[UUID] = mapped_column(Uuid)
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    school_date: Mapped[date] = mapped_column(Date, index=True)
    group_id: Mapped[str | None] = mapped_column(String(128))
    resolution: Mapped[str | None] = mapped_column(String(180))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    review_reason: Mapped[str | None] = mapped_column(String(20))


class PilotWeeklySchedule(Base):
    __tablename__ = "pilot_weekly_schedules"
    __table_args__ = (
        CheckConstraint("weekdays BETWEEN 1 AND 127", name="ck_pilot_weekdays"),
        CheckConstraint("tolerance_minutes BETWEEN 0 AND 180", name="ck_pilot_weekly_tolerance"),
    )

    valid_from: Mapped[date] = mapped_column(Date, primary_key=True)
    entry_time: Mapped[time] = mapped_column(Time)
    tolerance_minutes: Mapped[int] = mapped_column(Integer)
    weekdays: Mapped[int] = mapped_column(Integer)  # Bit 0: lunes; bit 6: domingo.


class PilotDayException(Base):
    __tablename__ = "pilot_day_exceptions"
    __table_args__ = (
        CheckConstraint("(kind = 'closed' AND entry_time IS NULL AND tolerance_minutes IS NULL) OR "
                        "(kind = 'special' AND entry_time IS NOT NULL AND tolerance_minutes IS NOT NULL "
                        "AND tolerance_minutes BETWEEN 0 AND 180)", name="ck_pilot_exception_rule"),
    )

    school_date: Mapped[date] = mapped_column(Date, primary_key=True)
    kind: Mapped[str] = mapped_column(String(10))
    reason: Mapped[str] = mapped_column(String(120))
    entry_time: Mapped[time | None] = mapped_column(Time)
    tolerance_minutes: Mapped[int | None] = mapped_column(Integer)
