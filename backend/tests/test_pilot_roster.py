from fastapi.testclient import TestClient
import pytest

from app.config import Settings, get_settings
from app.db import get_db
from app.main import app

PATH = "/api/pilot/roster"
INGRESS = "/api/pilot/ingress"
HEAD = "codigo,nombre,grupo,vigente_desde,vigente_hasta\n"
ROW = "0001,Alumna de ensayo,Piloto,2026-01-01,2027-01-01\n"


@pytest.fixture
def client(factory, monkeypatch):
    def database():
        with factory() as db:
            yield db

    monkeypatch.setitem(app.dependency_overrides, get_db, database)
    monkeypatch.setitem(app.dependency_overrides, get_settings, lambda: Settings(_env_file=None))
    with TestClient(app, client=("127.0.0.1", 50000)) as http:
        yield http


def send(client, operation, data):
    return client.post(f"{PATH}/{operation}", content=data, headers={"Content-Type": "text/csv"})


def roster(client, day="2026-03-01"):
    return client.get(INGRESS, params={"day": day}).json()["students"]


def test_preview_is_read_only_and_reimport_preserves_mark(client):
    data = ("\ufeff" + HEAD + ROW).replace(",", ";")
    preview = send(client, "preview", data).json()
    assert not preview["issues"] and preview["rows"][0]["action"] == "add_student"
    assert roster(client) == []

    saved = send(client, "import", data)
    assert saved.status_code == 200
    assert saved.json() == {"added_students": 1, "added_enrollments": 1, "unchanged": 0}
    assert [row["code"] for row in roster(client)] == ["0001"]
    mark = client.post(f"{INGRESS}/manual", json={
        "student_code": "0001", "school_date": "2026-03-01", "arrival_time": "08:02",
        "verification": "Ensayo de portón",
    }).json()["mark"]

    assert send(client, "preview", data).json()["rows"][0]["action"] == "unchanged"
    assert send(client, "import", data).json() == {"added_students": 0, "added_enrollments": 0, "unchanged": 1}
    assert roster(client)[0]["mark"] == mark


def test_conflict_rejects_whole_file_and_keeps_existing_roster(client):
    assert send(client, "import", HEAD + ROW).status_code == 200
    data = HEAD + ROW.replace("Alumna de ensayo", "Otro nombre") + ROW.replace("0001", "0002")
    assert send(client, "preview", data).json()["issues"][0]["line"] == 2
    assert send(client, "import", data).status_code == 409
    assert [(row["code"], row["name"]) for row in roster(client)] == [("0001", "Alumna de ensayo")]


def test_import_respects_end_date_and_rejects_overlapping_periods(client):
    data = HEAD + ROW.replace("2027-01-01", "2026-04-30")
    assert send(client, "import", data).status_code == 200
    assert len(roster(client, "2026-04-29")) == 1
    assert roster(client, "2026-04-30") == []
    assert send(client, "import", HEAD + ROW).status_code == 409
    adjoining = HEAD + ROW.replace("2026-01-01", "2026-04-30")
    assert send(client, "import", adjoining).json()["added_enrollments"] == 1
    assert len(roster(client, "2026-04-30")) == 1


def test_rejects_duplicate_codes_and_invalid_dates(client):
    entry = ROW.replace("0001", "PILOTO-001")
    data = HEAD + entry + entry.lower() + ROW.replace("2026-01-01", "2026-02-31")
    preview = send(client, "preview", data).json()
    assert sorted(issue["line"] for issue in preview["issues"]) == [2, 3, 4]
    assert send(client, "import", data).status_code == 409
    assert roster(client) == []


def test_roster_handles_full_pilot_and_bounds_csv(client):
    entries = "".join(ROW.replace("0001", f"P-{i}") for i in range(1000))
    assert send(client, "import", HEAD + entries).json()["added_students"] == 1000
    assert len(roster(client)) == 1000
    assert send(client, "preview", HEAD + entries + ROW).status_code == 413
    assert send(client, "preview", b"x" * (512 * 1024 + 1)).status_code == 413


def test_roster_write_is_local_and_requires_csv(client):
    assert client.post(f"{PATH}/import", content=HEAD + ROW).status_code == 415
    assert send(client, "preview", b"\xff").status_code == 422
    with TestClient(app, client=("192.0.2.10", 50000)) as remote:
        assert send(remote, "import", HEAD + ROW).status_code == 403
