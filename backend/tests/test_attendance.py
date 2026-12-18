from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, time, timezone
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.db import get_db
from app.domain import evaluate_entry
from app.main import app
from app.models import AttendanceRecord, AttendanceSession, IdentityLink, Observation, Student
from app.schemas import SimulatedEvent
from app.services import EventConflict, ingest_simulated, process_next

DAY = date(2026, 10, 30)


def prepare(factory):
    with factory.begin() as db:
        s = Student(code="TEST-001", name="Alumno ficticio", section="Ensayo", active=True)
        db.add(s); db.flush()
        db.add(IdentityLink(external_ref="test-known", student_id=s.id))
        db.add(AttendanceSession(school_date=DAY, opens_at=time(7), on_time_until=time(8), closes_at=time(10), rule_version="test-v1"))


def event(at="07:45:00", ref="test-known", event_id=None, device="DEMO-ENTRADA-01"):
    return SimulatedEvent(source_event_id=event_id or str(uuid4()), external_identity_ref=ref,
                          device_id=device, occurred_at=datetime.fromisoformat(f"2026-10-30T{at}-05:00"))


def drain(factory):
    while True:
        with factory() as db:
            if not process_next(db):
                return


def test_event_is_durable_before_processing(factory):
    prepare(factory)
    with factory() as db:
        obs, created = ingest_simulated(db, event())
        obs_id = obs.id
        assert created and obs.status == "pending"
    # Otra conexión representa un receptor reiniciado.
    with factory() as db:
        assert db.get(Observation, obs_id).status == "pending"
        assert db.scalar(select(func.count()).select_from(AttendanceRecord)) == 0
    drain(factory)
    with factory() as db:
        assert db.get(Observation, obs_id).decision == "accepted"
        assert db.scalar(select(func.count()).select_from(AttendanceRecord)) == 1


def test_ten_concurrent_appearances_create_one_attendance(factory):
    prepare(factory)
    def receive(i):
        with factory() as db:
            ingest_simulated(db, event(device="DEMO-ENTRADA-02" if i % 2 else "DEMO-ENTRADA-01"))
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(receive, range(10)))
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda _: drain(factory), range(4)))
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(AttendanceRecord)) == 1
        assert db.scalar(select(func.count()).select_from(Observation)) == 10
        assert db.scalar(select(func.count()).select_from(Observation).where(Observation.decision == "already_recorded")) == 9
        assert db.scalar(select(func.count()).select_from(Observation).where(Observation.status == "failed")) == 0


def test_concurrent_replays_and_conflicting_payload(factory):
    prepare(factory)
    original = event(event_id="same-message")
    def receive(_):
        with factory() as db:
            ingest_simulated(db, original)
    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(receive, range(6)))
    with factory() as db:
        obs = db.scalar(select(Observation))
        assert obs.receipt_count == 6
        with pytest.raises(EventConflict):
            ingest_simulated(db, event(at="09:00:00", event_id="same-message"))
        db.rollback()
    drain(factory)
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(AttendanceRecord)) == 1


def test_unknown_inactive_outside_and_missing_session(factory):
    prepare(factory)
    with factory() as db:
        ingest_simulated(db, event(ref=None))
        ingest_simulated(db, event(at="06:59:00"))
        other_day = event().model_copy(update={"occurred_at": datetime.fromisoformat("2026-10-31T07:45:00-05:00")})
        ingest_simulated(db, other_day)
    drain(factory)
    with factory.begin() as db:
        student = db.scalar(select(Student)); student.active = False
    with factory() as db:
        ingest_simulated(db, event())
    drain(factory)
    with factory() as db:
        assert set(db.scalars(select(Observation.decision))) == {
            "review_unknown", "review_outside_window", "review_no_session", "review_inactive"}
        assert db.scalar(select(func.count()).select_from(AttendanceRecord)) == 0


def test_earlier_event_reconciles_lateness(factory):
    prepare(factory)
    with factory() as db:
        ingest_simulated(db, event(at="08:20:00"))
    drain(factory)
    with factory() as db:
        assert db.scalar(select(AttendanceRecord)).punctuality == "late"
        ingest_simulated(db, event(at="07:50:00"))
    drain(factory)
    with factory() as db:
        records = db.scalars(select(AttendanceRecord)).all()
        assert len(records) == 1 and records[0].punctuality == "on_time"
        assert records[0].first_seen_at == datetime(2026, 10, 30, 12, 50, tzinfo=timezone.utc)
        assert db.get(Observation, records[0].observation_id).decision == "earlier_arrival"


def test_processing_rollback_leaves_event_pending(factory):
    prepare(factory)
    with factory() as db:
        obs, _ = ingest_simulated(db, event()); obs_id = obs.id
    with factory() as db:
        transaction = db.begin()
        obs = db.get(Observation, obs_id, with_for_update=True)
        obs.status = "processed"
        db.flush()
        transaction.rollback()  # Equivale a perder la transacción antes del commit.
    with factory() as db:
        assert db.get(Observation, obs_id).status == "pending"
    drain(factory)
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(AttendanceRecord)) == 1


@pytest.mark.parametrize(("at", "expected"), [("07:00:00", "on_time"), ("08:00:00", "on_time"), ("08:00:01", "late"), ("10:00:00", "late")])
def test_window_boundaries(at, expected):
    decision = evaluate_entry(occurred_at=event(at=at).occurred_at, identity_known=True, student_active=True,
                              session_exists=True, opens_at=time(7), on_time_until=time(8), closes_at=time(10))
    assert decision.accepted and decision.punctuality == expected


def test_api_validation_conflict_and_simulator_boundary(factory, monkeypatch):
    prepare(factory)
    def override():
        with factory() as db:
            yield db
    app.dependency_overrides[get_db] = override
    try:
        with TestClient(app) as client:
            payload = {"source_event_id": "http-event", "external_identity_ref": "test-known",
                       "device_id": "DEMO-ENTRADA-01", "occurred_at": "2026-10-30T07:45:00-05:00"}
            assert client.post("/api/demo/events", json={**payload, "student_id": "inventado"}).status_code == 422
            assert client.post("/api/demo/events", json={**payload, "occurred_at": "2026-10-30T07:45:00"}).status_code == 422
            assert client.post("/api/demo/events", json=payload, headers={"Origin": "https://otro-sitio.example"}).status_code == 403
            result = client.post("/api/demo/events", json=payload)
            assert result.status_code == 202 and result.json()["status"] == "pending"
            assert client.post("/api/demo/events", json={**payload, "device_id": "DEMO-ENTRADA-02"}).status_code == 409
            assert client.get("/api/snapshot?school_date=2026-10-30").json()["summary"]["pending"] == 1
            from app.config import get_settings
            monkeypatch.setattr(get_settings(), "allow_simulator", False)
            assert client.post("/api/demo/events", json=payload).status_code == 403
    finally:
        app.dependency_overrides.clear()


def test_snapshot_uses_lima_date_even_after_utc_midnight(factory):
    prepare(factory)
    late_evening = event().model_copy(update={
        "occurred_at": datetime.fromisoformat("2026-10-30T23:55:00-05:00")})
    with factory() as db:
        ingest_simulated(db, late_evening)
    drain(factory)
    def override():
        with factory() as db:
            yield db
    app.dependency_overrides[get_db] = override
    try:
        with TestClient(app) as client:
            assert client.get("/api/snapshot?school_date=2026-10-30").json()["summary"]["observations"] == 1
            assert client.get("/api/snapshot?school_date=2026-10-31").json()["summary"]["observations"] == 0
    finally:
        app.dependency_overrides.clear()


def test_session_cannot_silently_change_existing_rules(factory):
    prepare(factory)
    def override():
        with factory() as db:
            yield db
    app.dependency_overrides[get_db] = override
    try:
        with TestClient(app) as client:
            existing = {"school_date": "2026-10-30", "opens_at": "07:00:00",
                        "on_time_until": "08:00:00", "closes_at": "10:00:00"}
            assert client.post("/api/demo/sessions", json=existing).status_code == 200
            assert client.post("/api/demo/sessions", json={**existing, "on_time_until": "08:15:00"}).status_code == 409
            assert client.post("/api/demo/sessions", json={**existing, "school_date": "2026-10-31"}).status_code == 200
            assert client.post("/api/demo/sessions", json={**existing, "school_date": "2026-11-01", "opens_at": "09:00:00"}).status_code == 422
    finally:
        app.dependency_overrides.clear()

