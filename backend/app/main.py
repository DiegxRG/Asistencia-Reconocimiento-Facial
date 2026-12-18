from datetime import date, datetime
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from sqlalchemy import func, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .domain import LIMA
from .models import AttendanceRecord, AttendanceSession, IdentityLink, Observation, Student
from .pilot_ingress import router as pilot_ingress_router
from .pilot_roster import MAX_CSV_BYTES, ROSTER_PATH, router as pilot_roster_router
from .pilot_schedule import router as pilot_schedule_router
from .schemas import SessionInput, SimulatedEvent
from .services import EventConflict, ingest_simulated
from .integrations.unifi.monitor import router as unifi_monitor_router
from .integrations.unifi.face_connector import lifespan, router as face_router

app = FastAPI(title="Trener · API local de asistencia", version="0.1.0", lifespan=lifespan,
              description="Piloto de ingreso manual, simulación y monitor de Protect. El receptor webhook es una app separada.",
              docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)
DB = Annotated[Session, Depends(get_db)]
app.include_router(unifi_monitor_router)
app.include_router(face_router)
app.include_router(pilot_ingress_router)
app.include_router(pilot_roster_router)
app.include_router(pilot_schedule_router)


def require_demo():
    settings = get_settings()
    if settings.app_env != "development" or not settings.allow_simulator:
        raise HTTPException(403, "El laboratorio solo está habilitado en desarrollo")


@app.middleware("http")
async def development_boundary(request: Request, call_next):
    # En esta entrega no hay login: el despliegue SOLO se publica en loopback.
    # Evitar envíos de un sitio web ajeno al laboratorio local.
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        origin = request.headers.get("origin")
        if origin and origin not in {"http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:8000", "http://localhost:8000"}:
            return JSONResponse(status_code=403, content={"detail": "Origen no permitido"})
        size = request.headers.get("content-length")
        limit = MAX_CSV_BYTES if request.url.path in (f"{ROSTER_PATH}/preview", f"{ROSTER_PATH}/import") else 16384
        if size and (not size.isascii() or not size.isdigit() or len(size) > 10 or int(size) > limit):
            return JSONResponse(status_code=413, content={"detail": "Mensaje demasiado grande"})
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(SQLAlchemyError)
async def database_error(request: Request, exc: SQLAlchemyError):
    return JSONResponse(status_code=503, content={"detail": "Base de datos no disponible. No se confirmó la operación."})


@app.get("/api/health")
def health(db: DB):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "postgresql", "mode": "simulation", "unifi_connected": None,
            "unifi_status_url": "/api/integrations/unifi/status"}


@app.post("/api/demo/events", status_code=202, dependencies=[Depends(require_demo)])
def create_simulated_event(event: SimulatedEvent, db: DB):
    try:
        obs, created = ingest_simulated(db, event)
    except EventConflict as exc:
        db.rollback()
        raise HTTPException(409, str(exc)) from exc
    return {"observation_id": str(obs.id), "created": created,
            "status": obs.status, "receipt_count": obs.receipt_count,
            "message": "Persistido. El worker evalúa la asistencia por separado.", "is_simulated": True}


@app.post("/api/demo/sessions", dependencies=[Depends(require_demo)])
def create_session(data: SessionInput, db: DB):
    from uuid import uuid4
    from sqlalchemy.dialects.postgresql import insert
    # La primera versión permite CREAR jornadas. No modifica reglas ya publicadas.
    db.execute(insert(AttendanceSession).values(id=uuid4(), **data.model_dump(), rule_version="demo-v1")
               .on_conflict_do_nothing(constraint="uq_session_school_date"))
    session = db.scalar(select(AttendanceSession).where(AttendanceSession.school_date == data.school_date))
    assert session is not None
    if (session.opens_at, session.on_time_until, session.closes_at) != (data.opens_at, data.on_time_until, data.closes_at):
        db.rollback()
        raise HTTPException(409, "La jornada ya existe. En esta fase sus reglas son inmutables; usa una fecha nueva para otro ensayo.")
    db.commit()
    return {"id": str(session.id), "school_date": session.school_date, "rule_version": session.rule_version}


@app.get("/api/snapshot", dependencies=[Depends(require_demo)])
def snapshot(db: DB, school_date: date | None = Query(default=None)):
    day = school_date or datetime.now(LIMA).date()
    session = db.scalar(select(AttendanceSession).where(AttendanceSession.school_date == day))
    records = {r.student_id: r for r in db.scalars(select(AttendanceRecord).where(
        AttendanceRecord.session_id == session.id)).all()} if session else {}
    links = {link.student_id: link.external_ref for link in db.scalars(select(IdentityLink)).all()}
    students = [{"id": str(s.id), "code": s.code, "name": s.name, "section": s.section,
                 "active": s.active, "external_identity_ref": links.get(s.id),
                 "attendance": records[s.id].punctuality if s.id in records else "unmarked",
                 "first_seen_at": records[s.id].first_seen_at if s.id in records else None}
                for s in db.scalars(select(Student).order_by(Student.code)).all()]
    local_date = func.date(func.timezone("America/Lima", Observation.occurred_at))
    all_counts = db.execute(select(Observation.status, func.count()).where(local_date == day)
                            .group_by(Observation.status)).all()
    counts = dict(all_counts)
    review_count = db.scalar(select(func.count()).select_from(Observation).where(
        local_date == day, Observation.decision.like("review_%"))) or 0
    replay_count = db.scalar(select(func.coalesce(func.sum(Observation.receipt_count - 1), 0))
                            .where(local_date == day)) or 0
    observations = []
    names = {s["id"]: s["name"] for s in students}
    for o in db.scalars(select(Observation).where(local_date == day)
                       .order_by(Observation.received_at.desc(), Observation.id.desc()).limit(100)):
        observations.append({"id": str(o.id), "source_event_id": o.source_event_id,
            "external_identity_ref": o.external_ref, "device_id": o.device_id,
            "occurred_at": o.occurred_at, "received_at": o.received_at,
            "processed_at": o.processed_at, "status": o.status, "decision": o.decision,
            "explanation": o.explanation, "student_name": names.get(str(o.student_id)),
            "rule_version": o.rule_version, "receipt_count": o.receipt_count, "is_simulated": True})
    return {
        "school_date": day, "timezone": "America/Lima", "mode": "simulation",
        "session": {"id": str(session.id), "opens_at": session.opens_at,
                    "on_time_until": session.on_time_until, "closes_at": session.closes_at,
                    "rule_version": session.rule_version} if session else None,
        "students": students, "observations": observations,
        "summary": {"active_students": sum(s["active"] for s in students),
                    "present": len(records), "late": sum(r.punctuality == "late" for r in records.values()),
                    "unmarked": sum(s["active"] and s["attendance"] == "unmarked" for s in students),
                    "observations": sum(counts.values()), "pending": counts.get("pending", 0),
                    "failed": counts.get("failed", 0), "review": review_count, "replays": replay_count},
    }
