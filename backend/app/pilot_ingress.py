"""Registro manual del piloto local. Las horas de jornada se interpretan en Lima."""

from datetime import date, datetime, time, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, StrictBool, StringConstraints
from sqlalchemy import and_, select, delete
from fastapi.encoders import jsonable_encoder
from .pilot_models import DemoRound, last_reset
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .config import Settings, get_settings
from .db import get_db
from .domain import LIMA
from .integrations.unifi import face_connector
from .integrations.unifi.face_connector import CAMERA, CONSOLE, alerts, parse_alert
from .integrations.unifi.models import WebhookReceipt
from .integrations.unifi.pilot_review import ReviewedDetection, ReviewError, stage_review, suggestions_with_links
from .pilot_journey import journey_on, lock_rules
from .pilot_models import PilotEnrollment, PilotIngressMark, PilotProtectSuggestion, PilotStudent, PilotProtectLink

PILOT_ACTOR = "Operador local del piloto"
DB = Annotated[Session, Depends(get_db)]


def require_local_pilot(request: Request, settings: Annotated[Settings, Depends(get_settings)]):
    if settings.app_env != "development" or not request.client or request.client.host not in ("127.0.0.1", "::1"):
        raise HTTPException(403, "El piloto de ingreso solo está disponible en desarrollo local.")


router = APIRouter(prefix="/api/pilot/ingress", tags=["Ingreso del piloto"], dependencies=[Depends(require_local_pilot)])


class ManualIngress(BaseModel):
    model_config = ConfigDict(extra="forbid")
    student_code: Annotated[str, StringConstraints(pattern=r"^[A-Z0-9-]{1,30}$")]
    school_date: date
    arrival_time: Annotated[str, StringConstraints(pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9])?$")]
    verification: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=180)]
    protect_suggestion_id: UUID | None = None
    receipt_id: UUID | None = None


def now_lima() -> datetime:
    return datetime.now(LIMA)


def enrolled_on(day: date):
    return select(PilotEnrollment.student_code).where(
        PilotEnrollment.student_code == PilotStudent.code,
        PilotEnrollment.valid_from <= day,
        day < PilotEnrollment.valid_until,
    ).exists()


def mark_data(mark: PilotIngressMark):
    return {
        "id": mark.id, "occurred_at": mark.occurred_at, "recorded_at": mark.recorded_at,
        "punctuality": mark.punctuality, "origin": mark.origin, "actor": mark.actor, "verification": mark.verification,
        "protect_reviewed": mark.protect_suggestion_id is not None,
    }


def daily_suggestions(db: Session, day: date, is_open: bool, enrolled_codes: set[str]):
    rows = db.execute(suggestions_with_links().where(PilotProtectSuggestion.school_date == day)
                      .order_by(PilotProtectSuggestion.detected_at, PilotProtectSuggestion.id))
    suggestions = []
    by_event = {}
    for suggestion, student_code in rows:
        reason = suggestion.review_reason
        if reason is None:
            if student_code is None:
                reason = "no_link"
            elif not is_open:
                reason = "closed_day"
            elif student_code not in enrolled_codes:
                reason = "not_enrolled"
        suggestions.append({
            **({"resolution": suggestion.resolution} if suggestion.resolution else {}),
            **({"source": "history"} if suggestion.receipt_id is None else {}),
            "id": suggestion.id, "detected_at": suggestion.detected_at, "review_reason": reason,
            "student_code": student_code if reason is None else None,
        })
        if suggestion.console == str(CONSOLE) and (suggestion.receipt_id or suggestion.event_id not in by_event):
            by_event[suggestion.event_id] = suggestions[-1]
    start = datetime.combine(day, time.min, LIMA)
    for sample, label, detected in alerts(db, start - timedelta(seconds=1), start + timedelta(days=1, minutes=5)):
        if detected.date() != day:
            continue
        if sample.event in by_event:
            item = by_event[sample.event]
            if item["review_reason"] not in ("unverified", "no_link", "multiple_groups"):
                continue
        else:
            item = {"id": sample.receipt, "student_code": None, "review_reason": "unverified", "detected_at": detected}
            attempts = face_connector.retry_counts.get(sample.event)
            if attempts and face_connector.VAULT.exists() and not face_connector.status["paused"]:
                item["retry_attempt"] = attempts
            suggestions.append(item)
        item.update(receipt_id=sample.receipt, label=label)
    for suggestion_id, code in db.execute(select(PilotIngressMark.protect_suggestion_id, PilotIngressMark.student_code)
            .where(PilotIngressMark.school_date == day, PilotIngressMark.protect_suggestion_id.is_not(None))):
        for item in suggestions:
            if item["id"] == suggestion_id:
                item.update(student_code=code, review_reason=None)
    return sorted(suggestions, key=lambda item: item["detected_at"], reverse=True)


@router.get("")
def get_daily_ingress(db: DB, day: date | None = None):
    today = now_lima().date()
    day = day or today
    if day > today:
        raise HTTPException(422, "La jornada consultada no puede estar en el futuro.")
    lock_rules(db, editing=False)
    journey = journey_on(db, day)
    rows = db.execute(select(PilotStudent, PilotIngressMark).outerjoin(
        PilotIngressMark, and_(PilotIngressMark.student_code == PilotStudent.code, PilotIngressMark.school_date == day),
    ).where(enrolled_on(day)).order_by(PilotStudent.name, PilotStudent.code)).all() if journey.is_open else []
    return {
        "reset_at": last_reset(db, day), "school_date": day, "today": today, "timezone": "America/Lima", "gate": "Portón principal",
        "entry_time": journey.entry_time.strftime("%H:%M"), "tolerance_minutes": journey.tolerance_minutes,
        "on_time_until": journey.cutoff(day).strftime("%H:%M:%S"), "actor": PILOT_ACTOR,
        "is_open": journey.is_open, "exception_reason": journey.exception_reason,
        "mode": face_connector.mode_status(day),
        "students": [{"code": student.code, "name": student.name, "section": student.section,
                      "mark": mark_data(mark) if mark else None} for student, mark in rows],
        "protect_suggestions": daily_suggestions(db, day, journey.is_open, {student.code for student, _ in rows}),
    }


@router.get("/school")
def school_snapshot(db: DB, day: date | None = None):
    day = day or now_lima().date()
    daily = get_daily_ingress(db, day)
    start, end = date(day.year, 1, 1), date(day.year + 1, 1, 1)
    linked = set(db.scalars(select(PilotProtectLink.student_code).where(PilotProtectLink.console == str(CONSOLE))))
    roster = db.execute(select(PilotStudent, PilotEnrollment).join(
        PilotEnrollment, PilotEnrollment.student_code == PilotStudent.code,
    ).where(PilotEnrollment.valid_from < end, PilotEnrollment.valid_until > start)
        .order_by(PilotStudent.code, PilotEnrollment.valid_from))
    daily["enrollments"] = [
        {"code": s.code, "name": s.name, "section": s.section, "linked": s.code in linked,
         "from": max(e.valid_from, start), "until": min(e.valid_until, end)} for s, e in roster
    ]
    evidence = dict(db.execute(select(PilotIngressMark.protect_suggestion_id, PilotIngressMark.id).where(
        PilotIngressMark.school_date == day, PilotIngressMark.protect_suggestion_id.is_not(None))).all())
    received = dict(db.execute(select(PilotProtectSuggestion.id, WebhookReceipt.received_at).join(
        WebhookReceipt, WebhookReceipt.id == PilotProtectSuggestion.receipt_id,
    ).where(PilotProtectSuggestion.school_date == day)).all())
    for item in daily["protect_suggestions"]:
        item["mark_id"] = evidence.get(item["id"])
        item["received_at"] = received.get(item["id"])
        if not item["received_at"] and item.get("receipt_id"):
            item["received_at"] = db.get(WebhookReceipt, item["receipt_id"]).received_at
    return daily


class ResetDemo(BaseModel):
    model_config = ConfigDict(extra="forbid")
    school_date: date
    reset_at: datetime | None
    confirm: StrictBool


@router.post("/reset-demo")
def reset_demo(data: ResetDemo, request: Request, db: DB):
    if request.headers.get("x-trener-local") != "1" or not data.confirm:
        raise HTTPException(403, "Confirma el reinicio desde Ingreso de hoy.")
    if not face_connector.lock.acquire(timeout=8):
        raise HTTPException(409, "Hay una consulta en curso. Inténtalo de nuevo.")
    try:
        lock_rules(db, editing=True)
        now = now_lima()
        day = now.date()
        if data.school_date != day or not journey_on(db, day).is_open or last_reset(db, day) != data.reset_at:
            raise HTTPException(409, "La jornada o la ronda cambió. Actualiza antes de reiniciar.")
        records = {}
        for model in (PilotIngressMark, PilotProtectSuggestion):
            rows = db.execute(delete(model).where(model.school_date == day).returning(*model.__table__.columns))
            records[model.__tablename__] = [jsonable_encoder(dict(row)) for row in rows.mappings()]
        db.add(DemoRound(school_date=day, closed_at=now, records=records))
        db.commit()
        face_connector.retry_counts.clear()
        return {"reset_at": now, "marks": len(records["pilot_ingress_marks"])}
    finally:
        face_connector.lock.release()


class ModeChoice(BaseModel):
    model_config = ConfigDict(extra="forbid")
    school_date: date
    automatic: StrictBool
    entry_only: StrictBool


@router.post("/mode")
def change_mode(data: ModeChoice, request: Request, db: DB):
    if request.headers.get("x-trener-local") != "1":
        raise HTTPException(403, "Usa la pantalla de ingreso local.")
    if not face_connector.lock.acquire(blocking=False):
        raise HTTPException(409, "Hay una consulta en curso. Vuelve a intentarlo al terminar.")
    try:
        now = now_lima()
        if data.automatic:
            if (data.school_date != now.date() or not data.entry_only
                    or not face_connector.mode_status(now.date())["ready"]
                    or not journey_on(db, now.date()).is_open):
                raise HTTPException(409, "Se requiere jornada abierta, conector y un acceso exclusivo verificado.")
        face_connector.set_automatic(now if data.automatic else None)
        return face_connector.mode_status(now.date())
    finally:
        face_connector.lock.release()


class CloseAlert(BaseModel):
    model_config = ConfigDict(extra="forbid")
    suggestion_id: UUID
    school_date: date
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=180)]


@router.post("/close-alert")
def close_alert(data: CloseAlert, request: Request, db: DB):
    if request.headers.get("x-trener-local") != "1":
        raise HTTPException(403, "Usa el panel local.")
    lock_rules(db, editing=False)
    row = db.get(PilotProtectSuggestion, data.suggestion_id, with_for_update=True)
    if row is None:
        receipt = db.get(WebhookReceipt, data.suggestion_id, with_for_update=True)
        alert = parse_alert(receipt) if receipt else None
        if not alert or alert[2].date() != data.school_date:
            raise HTTPException(409, "Actualiza la jornada para revisar el aviso.")
        try:
            row = stage_review(db, ReviewedDetection(receipt.id, alert[0].event, CONSOLE, CAMERA, 0))
        except ReviewError:
            raise HTTPException(409, "El aviso cambió. Actualiza la jornada.") from None
    if (row.console != str(CONSOLE) or row.school_date != data.school_date or row.resolution
            or db.scalar(select(PilotIngressMark.id).where(PilotIngressMark.protect_suggestion_id == row.id))):
        raise HTTPException(409, "El aviso cambió o ya fue resuelto.")
    row.resolution = data.reason
    row.resolved_at = now_lima()
    db.commit()
    return {"closed": True}


class ProfileLink(BaseModel):
    model_config = ConfigDict(extra="forbid")
    suggestion_id: UUID
    student_code: str
    school_date: date


@router.post("/link")
def link_profile(data: ProfileLink, db: DB):
    lock_rules(db, editing=False)
    row = db.get(PilotProtectSuggestion, data.suggestion_id, with_for_update=True)
    if (not row or row.resolution or not row.receipt_id or row.console != str(CONSOLE) or not row.group_id or row.review_reason
            or row.school_date != data.school_date or not journey_on(db, data.school_date).is_open
            or not data.student_code):
        raise HTTPException(409, "Se requiere un perfil verificado y jornada abierta.")
    try:
        stage_review(db, ReviewedDetection(row.receipt_id, row.event_id, CONSOLE, CAMERA,
                                           1, row.group_id, data.student_code))
    except ReviewError as error:
        raise HTTPException(409, str(error)) from None
    db.commit()
    return {"linked": True}


@router.post("/manual", status_code=201, responses={200: {"description": "Ya existe una marca; se devuelve sin cambios."}})
def record_manual_ingress(data: ManualIngress, db: DB, response: Response):
    occurred_at = datetime.combine(data.school_date, time.fromisoformat(data.arrival_time), LIMA)
    if occurred_at > now_lima():
        raise HTTPException(422, "La hora de ingreso no puede estar en el futuro.")
    lock_rules(db, editing=False)
    journey = journey_on(db, data.school_date)
    if not journey.is_open:
        raise HTTPException(409, "Sin jornada: no se admiten registros en esta fecha.")
    if db.scalar(select(PilotStudent.code).where(PilotStudent.code == data.student_code, enrolled_on(data.school_date))) is None:
        raise HTTPException(404, "No hay matrícula vigente para ese alumno en la fecha indicada.")
    suggestion_id = data.protect_suggestion_id
    if data.receipt_id is not None:
        receipt = db.get(WebhookReceipt, data.receipt_id, with_for_update=True)
        alert = parse_alert(receipt) if receipt else None
        if not alert or alert[2].date() != data.school_date or suggestion_id is not None:
            raise HTTPException(409, "Comprueba la detección y la jornada.")
        sample = alert[0]
        existing = db.scalar(select(PilotProtectSuggestion).where(
            PilotProtectSuggestion.console == str(CONSOLE), PilotProtectSuggestion.event_id == sample.event,
            PilotProtectSuggestion.receipt_id.is_not(None),
        ))
        if existing is None:
            try:
                existing = stage_review(db, ReviewedDetection(receipt.id, sample.event, CONSOLE, CAMERA, 0))
            except ReviewError:
                raise HTTPException(409, "Actualiza la jornada y revisa el aviso.") from None
        suggestion_id = existing.id
        db.refresh(existing, with_for_update=True)
        linked = db.execute(suggestions_with_links().where(PilotProtectSuggestion.id == existing.id)).one().student_code
        used = db.scalar(select(PilotIngressMark.student_code).where(PilotIngressMark.protect_suggestion_id == suggestion_id))
        if existing.resolution or existing.review_reason not in ("unverified", "multiple_groups") or any(code and code != data.student_code for code in (linked, used)):
            raise HTTPException(409, "La detección requiere revisión o ya está asignada.")
    elif suggestion_id is not None:
        target = db.get(PilotProtectSuggestion, suggestion_id, with_for_update=True)
        if not target or target.resolution:
            raise HTTPException(409, "Este aviso ya no está pendiente.")
        match = db.execute(suggestions_with_links().where(
            PilotProtectSuggestion.id == data.protect_suggestion_id,
            PilotProtectSuggestion.school_date == data.school_date,
            PilotProtectSuggestion.review_reason.is_(None),
        )).one_or_none()
        if match is None or match.student_code != data.student_code:
            raise HTTPException(409, "La revisión de Protect no confirma una sugerencia para este participante y jornada.")
    mark = db.scalars(insert(PilotIngressMark).values(
        student_code=data.student_code, school_date=data.school_date, occurred_at=occurred_at,
        punctuality="on_time" if occurred_at <= journey.cutoff(data.school_date) else "late",
        origin="manual", actor=PILOT_ACTOR, verification=data.verification,
        protect_suggestion_id=suggestion_id,
    ).on_conflict_do_nothing(constraint="uq_pilot_ingress_student_day").returning(PilotIngressMark)).one_or_none()
    created = mark is not None
    if mark is None:
        mark = db.scalars(select(PilotIngressMark).where(
            PilotIngressMark.student_code == data.student_code,
            PilotIngressMark.school_date == data.school_date,
        )).one()
        response.status_code = 200
    db.commit()
    return {"created": created, "mark": mark_data(mark)}
