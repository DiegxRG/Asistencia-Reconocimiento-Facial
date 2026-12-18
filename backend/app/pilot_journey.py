from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from .domain import LIMA
from .pilot_models import PilotDayException, PilotWeeklySchedule

DEFAULT_TIME = time(8)
DEFAULT_TOLERANCE = 5


@dataclass(frozen=True)
class Journey:
    entry_time: time
    tolerance_minutes: int
    is_open: bool = True
    exception_reason: str | None = None

    def cutoff(self, day: date) -> datetime:
        return datetime.combine(day, self.entry_time, LIMA) + timedelta(minutes=self.tolerance_minutes)


def weekly_schedule_on(db: Session, day: date) -> PilotWeeklySchedule | None:
    return db.scalar(select(PilotWeeklySchedule).where(PilotWeeklySchedule.valid_from <= day)
                     .order_by(PilotWeeklySchedule.valid_from.desc()).limit(1))


def journey_on(db: Session, day: date) -> Journey:
    weekly = weekly_schedule_on(db, day)
    base = (Journey(weekly.entry_time, weekly.tolerance_minutes, bool(weekly.weekdays & (1 << day.weekday())))
            if weekly else Journey(DEFAULT_TIME, DEFAULT_TOLERANCE))
    exception = db.get(PilotDayException, day)
    if exception is not None:
        if exception.kind == "closed":
            return Journey(base.entry_time, base.tolerance_minutes, False, exception.reason)
        if exception.entry_time is not None and exception.tolerance_minutes is not None:
            return Journey(exception.entry_time, exception.tolerance_minutes, True, exception.reason)
    return base


def lock_rules(db: Session, *, editing: bool) -> None:
    # Una configuración espera los registros en curso; los registros pueden compartir el bloqueo.
    sql = "SELECT pg_advisory_xact_lock(3717040927)" if editing else "SELECT pg_advisory_xact_lock_shared(3717040927)"
    db.execute(text(sql))
