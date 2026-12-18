from datetime import date, time
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator
from sqlalchemy import select

from .pilot_ingress import DB, now_lima, require_local_pilot
from .pilot_journey import DEFAULT_TIME, DEFAULT_TOLERANCE, lock_rules, weekly_schedule_on
from .pilot_models import PilotDayException, PilotIngressMark, PilotWeeklySchedule

router = APIRouter(prefix="/api/pilot/schedule", tags=["Jornada del piloto"], dependencies=[Depends(require_local_pilot)])

Clock = Annotated[str, StringConstraints(pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")]
Tolerance = Annotated[int, Field(strict=True, ge=0, le=180)]
Weekday = Annotated[int, Field(strict=True, ge=0, le=6)]


def validate_cutoff(entry_time: str, tolerance: int):
    entry = time.fromisoformat(entry_time)
    if entry.hour * 60 + entry.minute + tolerance >= 1440:
        raise ValueError("El límite de puntualidad debe quedar en la misma jornada.")


class WeeklyInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    valid_from: date
    entry_time: Clock
    tolerance_minutes: Tolerance
    weekdays: Annotated[list[Weekday], Field(min_length=1, max_length=7)]

    @field_validator("weekdays")
    @classmethod
    def unique_days(cls, days):
        if len(set(days)) != len(days):
            raise ValueError("No se permiten días repetidos.")
        return days

    @model_validator(mode="after")
    def same_day(self):
        validate_cutoff(self.entry_time, self.tolerance_minutes)
        return self


class ExceptionInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["closed", "special"]
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    entry_time: Clock | None = None
    tolerance_minutes: Tolerance | None = None

    @model_validator(mode="after")
    def exception_fields(self):
        if self.kind == "closed":
            if self.entry_time is not None or self.tolerance_minutes is not None:
                raise ValueError("Una jornada cerrada no tiene horario.")
        elif self.entry_time is None or self.tolerance_minutes is None:
            raise ValueError("El horario especial requiere hora de ingreso y tolerancia.")
        else:
            validate_cutoff(self.entry_time, self.tolerance_minutes)
        return self


def weekly_data(row: PilotWeeklySchedule | None):
    return {"valid_from": row.valid_from if row else None,
            "entry_time": (row.entry_time if row else DEFAULT_TIME).strftime("%H:%M"),
            "tolerance_minutes": row.tolerance_minutes if row else DEFAULT_TOLERANCE,
            "weekdays": [day for day in range(7) if row is None or row.weekdays & (1 << day)]}


def exception_data(row: PilotDayException):
    return {"school_date": row.school_date, "kind": row.kind, "reason": row.reason,
            "entry_time": row.entry_time.strftime("%H:%M") if row.entry_time else None,
            "tolerance_minutes": row.tolerance_minutes}


def require_editable(db: DB, day: date, *, weekly: bool = False):
    if day < now_lima().date():
        raise HTTPException(422, "Solo se pueden configurar jornadas desde hoy.")
    lock_rules(db, editing=True)
    has_marks = PilotIngressMark.school_date >= day if weekly else PilotIngressMark.school_date == day
    if db.scalar(select(PilotIngressMark.id).where(has_marks).limit(1)) is not None:
        raise HTTPException(409, "La configuración afectaría ingresos guardados. Elige otra fecha.")


@router.get("")
def schedule_panel(db: DB):
    today = now_lima().date()
    return {"today": today, "current_schedule": weekly_data(weekly_schedule_on(db, today)),
            "schedules": [weekly_data(row) for row in db.scalars(select(PilotWeeklySchedule).order_by(PilotWeeklySchedule.valid_from.desc()))],
            "exceptions": [exception_data(row) for row in db.scalars(select(PilotDayException).order_by(PilotDayException.school_date.desc()))]}


@router.put("/weekly")
def save_weekly(data: WeeklyInput, db: DB):
    require_editable(db, data.valid_from, weekly=True)
    row = db.merge(PilotWeeklySchedule(valid_from=data.valid_from, entry_time=time.fromisoformat(data.entry_time),
                                      tolerance_minutes=data.tolerance_minutes, weekdays=sum(1 << day for day in data.weekdays)))
    db.commit()
    return weekly_data(row)


@router.put("/exceptions/{day}")
def save_exception(day: date, data: ExceptionInput, db: DB):
    require_editable(db, day)
    row = db.merge(PilotDayException(school_date=day, kind=data.kind, reason=data.reason,
                                    entry_time=time.fromisoformat(data.entry_time) if data.entry_time else None,
                                    tolerance_minutes=data.tolerance_minutes))
    db.commit()
    return exception_data(row)


@router.delete("/exceptions/{day}", status_code=204)
def remove_exception(day: date, db: DB):
    require_editable(db, day)
    row = db.get(PilotDayException, day)
    if row:
        db.delete(row)
    db.commit()
    return Response(status_code=204)
