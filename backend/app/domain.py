"""Reglas puras: no conocen FastAPI, SQL ni el formato de UniFi."""

from dataclasses import dataclass
from datetime import datetime, time
from zoneinfo import ZoneInfo

LIMA = ZoneInfo("America/Lima")


@dataclass(frozen=True)
class EntryDecision:
    accepted: bool
    code: str
    explanation: str
    punctuality: str | None = None


def evaluate_entry(*, occurred_at: datetime, identity_known: bool, student_active: bool,
                   session_exists: bool, opens_at: time | None = None,
                   on_time_until: time | None = None, closes_at: time | None = None) -> EntryDecision:
    if not identity_known:
        return EntryDecision(False, "review_unknown", "Identidad sin asociación en el catálogo ficticio. Requiere revisión; no se asignó un alumno.")
    if not student_active:
        return EntryDecision(False, "review_inactive", "El alumno del catálogo está inactivo. No se creó asistencia.")
    if not session_exists:
        return EntryDecision(False, "review_no_session", "No existe una jornada configurada para la fecha local del evento.")
    if opens_at is None or on_time_until is None or closes_at is None:
        raise ValueError("Una jornada requiere su ventana completa")
    local_time = occurred_at.astimezone(LIMA).time().replace(tzinfo=None)
    if not opens_at <= local_time <= closes_at:
        return EntryDecision(False, "review_outside_window", "La observación está fuera de la ventana de ingreso de esta jornada de ensayo.")
    punctuality = "on_time" if local_time <= on_time_until else "late"
    return EntryDecision(True, "accepted", "Identidad asociada, alumno activo y horario válido en un acceso de ingreso SIMULADO.", punctuality)

