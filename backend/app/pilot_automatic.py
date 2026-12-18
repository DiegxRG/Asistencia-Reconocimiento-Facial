"""Modo automático del piloto para un acceso físicamente exclusivo de entrada."""
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from .domain import LIMA
from .pilot_journey import journey_on, lock_rules
from .pilot_models import PilotEnrollment, PilotIngressMark, PilotProtectLink


def register_if_eligible(db, suggestion, enabled_at, now):
    # Invocado exclusivamente al incorporar evidencia nueva desde la sesión propia.
    day = now.astimezone(LIMA).date()
    detected = suggestion.detected_at
    if (enabled_at is None or detected.astimezone(LIMA).date() != day
            or suggestion.school_date != day or not suggestion.group_id or suggestion.review_reason
            or not enabled_at < detected <= now or now - detected > timedelta(minutes=2)):
        return False
    lock_rules(db, editing=False)
    journey = journey_on(db, day)
    if not journey.is_open:
        return False
    code = db.scalar(select(PilotProtectLink.student_code).join(
        PilotEnrollment, PilotEnrollment.student_code == PilotProtectLink.student_code,
    ).where(PilotProtectLink.console == suggestion.console,
            PilotProtectLink.group_id == suggestion.group_id,
            PilotEnrollment.valid_from <= day, PilotEnrollment.valid_until > day))
    if not code:
        return False
    mark = db.scalar(insert(PilotIngressMark).values(
        student_code=code, school_date=day, occurred_at=detected,
        punctuality="on_time" if detected <= journey.cutoff(day) else "late",
        origin="automatic", actor="TRENER · Protect",
        verification=("Historial Protect" if suggestion.receipt_id is None else "Alarma Protect")
        + " · Perfil verificado en acceso exclusivo de entrada declarado por el operador.",
        protect_suggestion_id=suggestion.id,
    ).on_conflict_do_nothing(constraint="uq_pilot_ingress_student_day").returning(PilotIngressMark.id))
    return mark is not None
