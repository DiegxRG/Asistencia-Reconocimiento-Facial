"""Persistencia transaccional e ingesta. La decisión de horario vive en domain.py."""
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .domain import LIMA, evaluate_entry
from .models import AttendanceRecord, AttendanceSession, IdentityLink, Observation, Student
from .schemas import SimulatedEvent


class EventConflict(ValueError):
    pass


def ingest_simulated(db: Session, event: SimulatedEvent) -> tuple[Observation, bool]:
    """Persistir antes del HTTP 202; mismo ID con otro contenido se rechaza."""
    event_id = uuid4()
    created = db.execute(insert(Observation).values(
        id=event_id, source="simulator", source_event_id=event.source_event_id,
        external_ref=event.external_identity_ref, device_id=event.device_id,
        occurred_at=event.occurred_at, status="pending", receipt_count=1, attempts=0,
    ).on_conflict_do_nothing(constraint="uq_observation_source_event").returning(Observation.id)).scalar_one_or_none()
    obs = db.scalar(select(Observation).where(
        Observation.source == "simulator", Observation.source_event_id == event.source_event_id,
    ).with_for_update())
    assert obs is not None
    if created is None:
        if (obs.external_ref != event.external_identity_ref or obs.device_id != event.device_id
                or obs.occurred_at != event.occurred_at.astimezone(timezone.utc)):
            raise EventConflict("El identificador ya existe con otro contenido. Use otro ID para otra observación.")
        obs.receipt_count += 1
    db.commit()
    return obs, created is not None


def process_next(db: Session) -> bool:
    """Bloqueo durante una transacción corta; una caída libera el trabajo pendiente.

    SKIP LOCKED permite varios workers sin procesar la misma observación a la vez.
    Aquí no hay llamadas de red: nunca retenemos este bloqueo esperando a un tercero.
    """
    with db.begin():
        obs = db.scalar(select(Observation).where(Observation.status == "pending")
                        .order_by(Observation.received_at, Observation.id).with_for_update(skip_locked=True).limit(1))
        if obs is None:
            return False
        # El savepoint revierte efectos parciales si falla el procesamiento.
        try:
            with db.begin_nested():
                _evaluate_observation(db, obs)
        except Exception:
            obs.attempts += 1
            obs.last_error = "processing_error"  # No exponer trazas o secretos al panel.
            if obs.attempts >= 3:
                obs.status = "failed"
                obs.explanation = "No se pudo procesar tras tres intentos. Revisión técnica pendiente."
        return True


def _evaluate_observation(db: Session, obs: Observation) -> None:
    link = db.get(IdentityLink, obs.external_ref) if obs.external_ref else None
    student = db.get(Student, link.student_id) if link else None
    session = db.scalar(select(AttendanceSession).where(
        AttendanceSession.school_date == obs.occurred_at.astimezone(LIMA).date()))
    decision = evaluate_entry(
        occurred_at=obs.occurred_at, identity_known=student is not None,
        student_active=student.active if student else False, session_exists=session is not None,
        opens_at=session.opens_at if session else None,
        on_time_until=session.on_time_until if session else None,
        closes_at=session.closes_at if session else None,
    )
    obs.student_id = student.id if student else None
    obs.rule_version = session.rule_version if session else None
    obs.decision, obs.explanation = decision.code, decision.explanation
    if decision.accepted and student and session:
        inserted = db.execute(insert(AttendanceRecord).values(
            id=uuid4(), student_id=student.id, session_id=session.id,
            first_seen_at=obs.occurred_at, punctuality=decision.punctuality,
            observation_id=obs.id, rule_version=session.rule_version,
        ).on_conflict_do_nothing(constraint="uq_attendance_student_session")
            .returning(AttendanceRecord.id)).scalar_one_or_none()
        if inserted is None:
            record = db.scalar(select(AttendanceRecord).where(
                AttendanceRecord.student_id == student.id, AttendanceRecord.session_id == session.id,
            ).with_for_update())
            assert record is not None
            if obs.occurred_at < record.first_seen_at:
                record.first_seen_at = obs.occurred_at
                record.punctuality = decision.punctuality
                record.observation_id = obs.id
                obs.decision = "earlier_arrival"
                obs.explanation = "Llegó una observación anterior válida: se actualizó la primera hora sin crear otra asistencia."
            else:
                obs.decision = "already_recorded"
                obs.explanation = "El alumno ya tiene asistencia en esta jornada. Se conservó la observación sin duplicar la marca."
    obs.status = "processed"
    obs.processed_at = datetime.now(timezone.utc)
    obs.attempts += 1
    obs.last_error = None

