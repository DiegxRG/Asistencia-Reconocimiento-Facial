import base64
import hashlib
import json
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import OperationalError

from app.config import Settings, get_settings
from app.db import get_db
from app.integrations.unifi.models import WebhookReceipt
from app.integrations.unifi.webhook import MAX_BODY_BYTES, create_app
from app.models import AttendanceRecord, Observation

PATH = "/integrations/unifi/protect/webhook"
TOKEN = "offline-test-secret-not-a-real-token-123456789"
HEADERS = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"}
BODY = b'{ "alarm": { "name": "test", "triggers": [{"device":"fixture-camera","key":"motion"}] }, "timestamp": 1722526793954 }'


@pytest.fixture
def receiver(factory):
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, unifi_webhook_token=TOKEN)
    def database():
        with factory() as db:
            yield db
    app.dependency_overrides[get_db] = database
    with TestClient(app) as client:
        yield client


def count(factory):
    with factory() as db:
        return db.scalar(select(func.count()).select_from(WebhookReceipt))


def test_capture_is_exact_durable_and_does_not_create_attendance(receiver, factory):
    response = receiver.post(PATH, content=BODY, headers=HEADERS)
    assert response.status_code == 202
    assert response.json()["stored"] and not response.json()["attendance_created"]
    # Una sesión/conexión distinta comprueba que el commit ocurrió antes de confirmar.
    with factory() as db:
        receipt = db.get(WebhookReceipt, UUID(response.json()["receipt_id"]))
        assert receipt.raw_body == BODY
        assert receipt.byte_count == len(BODY)
        assert receipt.body_sha256 == hashlib.sha256(BODY).hexdigest()
        assert receipt.received_at.tzinfo is not None
        assert db.scalar(select(func.count()).select_from(AttendanceRecord)) == 0
        assert db.scalar(select(func.count()).select_from(Observation)) == 0
        assert TOKEN.encode() not in receipt.raw_body


def test_repeated_deliveries_are_retained_without_inventing_event_identity(receiver, factory):
    first = receiver.post(PATH, content=BODY, headers=HEADERS)
    second = receiver.post(PATH, content=BODY, headers=HEADERS)
    assert first.json()["receipt_id"] != second.json()["receipt_id"]
    assert count(factory) == 2
    with factory() as db:
        assert len(set(db.scalars(select(WebhookReceipt.body_sha256)))) == 1


@pytest.mark.parametrize("authorization", [None, "Bearer incorrect", "Basic invalid-base64", "Bearer " + "x" * 4100])
def test_rejects_invalid_authentication_without_storage(receiver, factory, authorization):
    headers = {"Content-Type": "application/json"}
    if authorization:
        headers["Authorization"] = authorization
    response = receiver.post(PATH, content=BODY, headers=headers)
    assert response.status_code == 401
    assert count(factory) == 0
    assert TOKEN not in response.text


def test_accepts_basic_auth_with_fixed_username(receiver):
    credential = base64.b64encode(f"trener:{TOKEN}".encode()).decode()
    response = receiver.post(PATH, content=BODY, headers={**HEADERS, "Authorization": f"Basic {credential}"})
    assert response.status_code == 202
    wrong_user = base64.b64encode(f"otro:{TOKEN}".encode()).decode()
    rejected = receiver.post(PATH, content=BODY, headers={**HEADERS, "Authorization": f"Basic {wrong_user}"})
    assert rejected.status_code == 401
    assert "Basic" in rejected.headers["WWW-Authenticate"]


@pytest.mark.parametrize("body", [b"", b"{invalid}", b"[]", b"null", b'{"x": NaN}', b'{"x": Infinity}', b'{"x":"\xff"}'])
def test_rejects_invalid_json_objects(receiver, factory, body):
    assert receiver.post(PATH, content=body, headers=HEADERS).status_code == 400
    assert count(factory) == 0


def test_limits_declared_and_undeclared_body_and_does_not_trust_forwarded_ip(receiver, factory):
    assert receiver.post(PATH, content=BODY, headers={**HEADERS, "Content-Length": str(MAX_BODY_BYTES + 1)}).status_code == 413
    # httpx usa transferencia por fragmentos sin Content-Length para este generador.
    def chunks():
        yield b'{"x":"'
        yield b"a" * MAX_BODY_BYTES
        yield b'"}'
    assert receiver.post(PATH, content=chunks(), headers=HEADERS).status_code == 413
    assert count(factory) == 0
    assert receiver.post(PATH, content=BODY, headers={**HEADERS, "X-Forwarded-For": "192.0.2.99"}).status_code == 202
    with factory() as db:
        assert db.scalar(select(WebhookReceipt)).peer_address != "192.0.2.99"


@pytest.mark.parametrize("extra, expected", [
    ({"Content-Type": "text/plain"}, 415), ({"Content-Encoding": "gzip"}, 415),
    ({"Content-Length": "nonsense"}, 400), ({"Content-Length": "9" * 5000}, 413),
    ({"Content-Length": "1"}, 400),
])
def test_rejects_unsupported_encoding_and_bad_lengths(receiver, factory, extra, expected):
    assert receiver.post(PATH, content=BODY, headers={**HEADERS, **extra}).status_code == expected
    assert count(factory) == 0


def test_missing_or_short_configuration_fails_closed(receiver, factory):
    for secret in [None, "short"]:
        receiver.app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, unifi_webhook_token=secret)
        assert receiver.post(PATH, content=BODY, headers=HEADERS).status_code == 503
        assert receiver.get("/health").status_code == 503
    assert count(factory) == 0


def test_database_failure_never_confirms_storage_or_echoes_payload(receiver):
    class FailedDatabase:
        def add(self, receipt):
            pass
        def commit(self):
            raise OperationalError("fixture-query", {"token": TOKEN, "raw_body": BODY}, Exception("offline database"))
    receiver.app.dependency_overrides[get_db] = lambda: FailedDatabase()
    response = receiver.post(PATH, content=BODY, headers=HEADERS)
    assert response.status_code == 503
    assert TOKEN not in response.text and "fixture-query" not in response.text
    assert "receipt_id" not in response.json()


def test_receiver_exposes_no_admin_simulation_docs_or_receipt_readback(receiver):
    assert receiver.get("/health").status_code == 200
    assert receiver.get(PATH).status_code == 405
    for path in ["/api/docs", "/docs", "/openapi.json", "/api/snapshot", "/receipts"]:
        assert receiver.get(path).status_code == 404
    assert receiver.post("/api/demo/events", json={}).status_code == 404


def test_payload_shape_is_not_mistaken_for_a_face_or_source_identity(receiver, factory):
    payload = {"unknown_future_field": {"face": "not_an_identity"}, "studentId": "untrusted"}
    assert receiver.post(PATH, content=json.dumps(payload), headers=HEADERS).status_code == 202
    with factory() as db:
        assert json.loads(db.scalar(select(WebhookReceipt)).raw_body) == payload
        assert db.scalar(select(func.count()).select_from(AttendanceRecord)) == 0


def test_exact_size_boundary_and_duplicate_authorization_headers(receiver, factory):
    raw = b'{"x":"' + b"a" * (MAX_BODY_BYTES - 8) + b'"}'
    assert len(raw) == MAX_BODY_BYTES
    assert receiver.post(PATH, content=raw, headers=HEADERS).status_code == 202
    duplicate_headers = [("Content-Type", "application/json"), ("Authorization", f"Bearer {TOKEN}"),
                         ("Authorization", f"Bearer {TOKEN}")]
    assert receiver.post(PATH, content=BODY, headers=duplicate_headers).status_code == 401
    assert count(factory) == 1


def test_slow_body_times_out_without_storage(receiver, factory, monkeypatch):
    from app.integrations.unifi import webhook
    monkeypatch.setattr(webhook, "BODY_TIMEOUT_SECONDS", 0)
    assert receiver.post(PATH, content=BODY, headers=HEADERS).status_code == 408
    assert count(factory) == 0


def test_tokenless_pilot_captures_only_the_configured_direct_peer():
    peer = "172.31.252.115"
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, unifi_webhook_trusted_ip=peer)

    class Database:
        def add(self, row):
            self.pending = row

        def commit(self):
            self.committed.append(self.pending)

    db = Database()
    db.committed = []
    app.dependency_overrides[get_db] = lambda: db
    headers = {"Content-Type": "application/json", "X-Forwarded-For": peer, "Forwarded": f"for={peer}"}
    with TestClient(app, client=("192.168.2.99", 40000)) as client:
        assert client.post(PATH, content=BODY, headers=headers).status_code == 403
    assert not db.committed
    with TestClient(app, client=(peer, 40000)) as client:
        response = client.post(PATH, content=BODY, headers={"Content-Type": "application/json"})
    assert response.status_code == 202
    assert not response.json()["attendance_created"]
    assert len(db.committed) == 1
    assert db.committed[0].peer_address == peer and db.committed[0].raw_body == BODY


@pytest.mark.parametrize("ip, env", [
    ("172.31.252.0/24", "development"), ("127.0.0.1", "development"),
    ("8.8.8.8", "development"), ("172.31.252.115", "production"),
])
def test_tokenless_pilot_fails_closed_with_invalid_scope(ip, env):
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, unifi_webhook_trusted_ip=ip, app_env=env)
    app.dependency_overrides[get_db] = lambda: None
    with TestClient(app, client=(ip, 40000)) as client:
        assert client.get("/health").status_code == 503
        assert client.post(PATH, content=BODY, headers={"Content-Type": "application/json"}).status_code == 503
