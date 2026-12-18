from datetime import datetime

from fastapi.testclient import TestClient
import pytest

from app import pilot_ingress, pilot_schedule
from app.config import Settings, get_settings
from app.db import get_db
from app.domain import LIMA
from app.main import app
from app.seed_pilot import seed_pilot

PATH = "/api/pilot/schedule"
INGRESS = "/api/pilot/ingress"
FRIDAY = "2026-12-04"
SATURDAY = "2026-12-05"
WEEK = {"valid_from": FRIDAY, "entry_time": "08:30", "tolerance_minutes": 10, "weekdays": list(range(5))}


@pytest.fixture
def client_and_clock(factory, monkeypatch):
    clock = [datetime(2026, 12, 4, 15, tzinfo=LIMA)]
    monkeypatch.setattr(pilot_ingress, "now_lima", lambda: clock[0])
    monkeypatch.setattr(pilot_schedule, "now_lima", lambda: clock[0])

    def database():
        with factory() as db:
            yield db

    with factory() as db:
        seed_pilot(db, clock[0].date())
    monkeypatch.setitem(app.dependency_overrides, get_db, database)
    monkeypatch.setitem(app.dependency_overrides, get_settings, lambda: Settings(_env_file=None))
    with TestClient(app, client=("127.0.0.1", 50000)) as client:
        yield client, clock


def post_mark(client, day, arrival_time, code="DEMO-001"):
    return client.post(f"{INGRESS}/manual", json={"student_code": code, "school_date": day,
        "arrival_time": arrival_time, "verification": "Ingreso de ensayo"})


def test_weekly_schedule_applies_by_effective_date_and_keeps_history(client_and_clock):
    client, clock = client_and_clock
    original = post_mark(client, "2026-12-03", "08:05:01").json()["mark"]
    assert client.put(f"{PATH}/weekly", json=WEEK).status_code == 200
    day = client.get(INGRESS).json()
    assert day["entry_time"] == "08:30" and day["on_time_until"] == "08:40:00"
    assert post_mark(client, FRIDAY, "08:40:00").json()["mark"]["punctuality"] == "on_time"
    assert post_mark(client, FRIDAY, "08:40:01", "DEMO-002").json()["mark"]["punctuality"] == "late"
    assert client.put(f"{PATH}/weekly", json={**WEEK, "entry_time": "09:00"}).status_code == 409
    future = {**WEEK, "valid_from": "2026-12-07", "entry_time": "09:00", "tolerance_minutes": 0}
    assert client.put(f"{PATH}/weekly", json=future).status_code == 200
    clock[0] = datetime(2026, 12, 7, 15, tzinfo=LIMA)
    assert client.get(INGRESS).json()["on_time_until"] == "09:00:00"
    historical = client.get(INGRESS, params={"day": "2026-12-03"}).json()
    assert historical["on_time_until"] == "08:05:00"
    assert historical["students"][0]["mark"] == original


def test_closed_days_reject_marks_and_special_days_override_week(client_and_clock):
    client, clock = client_and_clock
    assert client.put(f"{PATH}/weekly", json=WEEK).status_code == 200
    closed = {"kind": "closed", "reason": "Feriado local"}
    assert client.put(f"{PATH}/exceptions/{FRIDAY}", json=closed).status_code == 200
    friday = client.get(INGRESS).json()
    assert not friday["is_open"] and friday["students"] == [] and friday["exception_reason"] == "Feriado local"
    assert post_mark(client, FRIDAY, "08:05").status_code == 409
    special = {"kind": "special", "reason": "Recuperación", "entry_time": "09:00", "tolerance_minutes": 15}
    assert client.put(f"{PATH}/exceptions/{SATURDAY}", json=special).status_code == 200
    assert client.delete(f"{PATH}/exceptions/{SATURDAY}").status_code == 204
    assert client.get(PATH).json()["exceptions"][0]["school_date"] == FRIDAY
    assert client.put(f"{PATH}/exceptions/{SATURDAY}", json=special).status_code == 200
    clock[0] = datetime(2026, 12, 5, 15, tzinfo=LIMA)
    saturday = client.get(INGRESS).json()
    assert saturday["is_open"] and saturday["on_time_until"] == "09:15:00" and len(saturday["students"]) == 4
    assert post_mark(client, SATURDAY, "09:15:00").status_code == 201
    assert client.delete(f"{PATH}/exceptions/{SATURDAY}").status_code == 409


@pytest.mark.parametrize("payload", [
    {"weekdays": []}, {"weekdays": [0, 0]}, {"tolerance_minutes": -1},
    {"entry_time": "23:59", "tolerance_minutes": 10}, {"valid_from": "2026-12-03"},
])
def test_invalid_or_past_week_is_rejected(client_and_clock, payload):
    client, _ = client_and_clock
    assert client.put(f"{PATH}/weekly", json={**WEEK, **payload}).status_code == 422
    assert client.get(PATH).json()["schedules"] == []
