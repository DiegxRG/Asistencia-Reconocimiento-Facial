import json
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import date, datetime, timedelta
from ipaddress import IPv4Address
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app import pilot_ingress
from app.config import Settings, get_settings
from app.db import get_db
from app.domain import LIMA
from app.integrations.unifi.models import WebhookReceipt
from app.integrations.unifi import face_connector as connector, identity_probe as probe
from app.integrations.unifi.pilot_review import ReviewedDetection, ReviewError, stage_review
from app.main import app
from app.pilot_models import PilotIngressMark, PilotProtectSuggestion
from app.seed_pilot import seed_pilot

URL = "/api/pilot/ingress"
DAY = "2026-12-03"
PAYLOAD = {"school_date": DAY, "student_code": "DEMO-001", "arrival_time": "08:05:00", "verification": "Registro de portería"}


@pytest.fixture
def pilot(factory, monkeypatch):
    monkeypatch.setattr(pilot_ingress, "now_lima", lambda: datetime(2026, 12, 3, 10, tzinfo=LIMA))

    def database():
        with factory() as db:
            yield db

    with factory() as db:
        seed_pilot(db, date.fromisoformat(DAY))
    monkeypatch.setitem(app.dependency_overrides, get_db, database)
    monkeypatch.setitem(app.dependency_overrides, get_settings, lambda: Settings(_env_file=None))
    with TestClient(app, client=("127.0.0.1", 50000)) as client:
        yield client


def test_school_view_shares_roster_and_marks_without_group_ids(pilot, face_event, factory):
    with factory.begin() as db:
        suggestion = stage_review(db, replace(face_event, student_code="DEMO-001"))
        key = str(suggestion.id)
    saved = pilot.post(URL + "/manual", json=dict(PAYLOAD, protect_suggestion_id=key)).json()
    snapshot = pilot.get(URL + "/school").json()
    assert len(snapshot["enrollments"]) == 4
    assert [r["code"] for r in snapshot["enrollments"] if r["linked"]] == ["DEMO-001"]
    assert snapshot["students"] == pilot.get(URL).json()["students"]
    assert snapshot["protect_suggestions"][0]["mark_id"] == saved["mark"]["id"]
    assert "face_fixture" not in str(snapshot)


def test_roster_excludes_withdrawn_on_effective_date(pilot):
    day = pilot.get(URL).json()
    assert day["school_date"] == DAY and day["on_time_until"] == "08:05:00"
    assert len(day["students"]) == 4 and all(row["mark"] is None for row in day["students"])
    assert "DEMO-005" not in {row["code"] for row in day["students"]}
    before = pilot.get(URL, params={"day": "2025-12-31"}).json()
    assert "DEMO-005" in {row["code"] for row in before["students"]}
    effective = pilot.get(URL, params={"day": "2026-01-01"}).json()
    assert "DEMO-005" not in {row["code"] for row in effective["students"]}


def test_cutoff_audit_and_reseed_preserve_marks(pilot, factory):
    created = pilot.post(f"{URL}/manual", json=PAYLOAD)
    assert created.status_code == 201
    late = pilot.post(f"{URL}/manual", json={**PAYLOAD, "student_code": "DEMO-002", "arrival_time": "08:05:01"})
    assert late.status_code == 201 and late.json()["mark"]["punctuality"] == "late"
    mark = created.json()["mark"]
    assert mark["punctuality"] == "on_time" and mark["origin"] == "manual"
    assert mark["actor"] == pilot_ingress.PILOT_ACTOR and mark["verification"] == PAYLOAD["verification"]
    assert datetime.fromisoformat(mark["occurred_at"]).astimezone(LIMA).strftime("%H:%M:%S") == "08:05:00"
    assert datetime.fromisoformat(mark["recorded_at"]).tzinfo is not None
    with factory() as db:
        seed_pilot(db, date.fromisoformat(DAY))
        assert db.scalar(select(func.count()).select_from(PilotIngressMark)) == 2
    with TestClient(app, client=("127.0.0.1", 50001)) as reopened:
        assert reopened.get(URL).json()["students"][0]["mark"] == mark


def test_concurrent_requests_create_one_mark_and_never_overwrite(pilot, factory):
    barrier = Barrier(2, timeout=5)

    def send(arrival_time):
        with TestClient(app, client=("127.0.0.1", 50001)) as client:
            barrier.wait()
            return client.post(f"{URL}/manual", json={**PAYLOAD, "arrival_time": arrival_time})

    with ThreadPoolExecutor(2) as pool:
        responses = list(pool.map(send, ["08:04", "08:06"]))
    assert sorted(resp.status_code for resp in responses) == [200, 201]
    assert responses[0].json()["mark"] == responses[1].json()["mark"]
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(PilotIngressMark)) == 1


@pytest.mark.parametrize("data, status", [
    ({"student_code": "DEMO-005"}, 404), ({"student_code": "DEMO-999"}, 404),
    ({"arrival_time": "10:00:01"}, 422), ({"school_date": "2026-12-04"}, 422),
    ({"arrival_time": "08:00Z"}, 422), ({"verification": "  "}, 422), ({"actor": "Otro operador"}, 422),
])
def test_invalid_ingress_does_not_write(pilot, factory, data, status):
    assert pilot.post(f"{URL}/manual", json={**PAYLOAD, **data}).status_code == status
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(PilotIngressMark)) == 0


def test_restricts_access_to_local_development(pilot, monkeypatch):
    with TestClient(app, client=("192.0.2.10", 50000)) as remote:
        assert remote.get(URL, headers={"X-Forwarded-For": "127.0.0.1"}).status_code == 403
    assert pilot.post(f"{URL}/manual", json=PAYLOAD, headers={"Origin": "https://example.com"}).status_code == 403
    monkeypatch.setitem(app.dependency_overrides, get_settings, lambda: Settings(_env_file=None, app_env="production"))
    assert pilot.get(URL).status_code == 403


def receive_detection(db, *, console=IPv4Address("10.0.0.100"), event_id=None, test_alarm=False):
    event_id = event_id or uuid4()
    start = datetime.fromisoformat(f"{DAY}T08:04:30").replace(tzinfo=LIMA)
    trigger = {"key": "face_known", "eventId": str(event_id), "group": {"name": "Etiqueta ficticia"}}
    if not test_alarm:
        trigger["sourceEvent"] = {"id": str(event_id), "camera": "camera-fixture", "start": int(start.timestamp() * 1000)}
    body = json.dumps({"alarm": {"eventLocalLink": f"https://{console}/protect", "triggers": [trigger]}}).encode()
    receipt = WebhookReceipt(
        received_at=start + timedelta(seconds=4), peer_address="10.0.0.101", content_type="application/json",
        byte_count=len(body), body_sha256="0" * 64, raw_body=body,
    )
    db.add(receipt)
    db.flush()
    return ReviewedDetection(receipt.id, event_id, console, "camera-fixture", 1, "face_fixture")


@pytest.fixture
def face_event(factory, monkeypatch):
    for module in (connector, pilot_ingress):
        monkeypatch.setattr(module, "CAMERA", "camera-fixture")
    with factory.begin() as db:
        return receive_detection(db, console=connector.CONSOLE)


def test_alert_without_link_is_one_off(pilot, face_event, factory):
    with factory.begin() as db:
        receive_detection(db, console=connector.CONSOLE, event_id=face_event.event_id)
    alert, = pilot.get(URL).json()["protect_suggestions"]
    assert alert["review_reason"] == "unverified" and not alert["student_code"]
    payload = dict(PAYLOAD, receipt_id=alert["receipt_id"])
    mark = pilot.post(URL + "/manual", json=payload).json()["mark"]
    assert pilot.post(URL + "/manual", json=payload).json()["mark"] == mark
    assert pilot.post(URL + "/manual", json=dict(payload, student_code="DEMO-002")).status_code == 409
    assert pilot.get(URL).json()["protect_suggestions"][0]["student_code"] == "DEMO-001"


@pytest.mark.parametrize("groups", [["native-a"], ["native-a", "native-b"], ["native-a", "native-a"]])
def test_connector_and_operator(pilot, face_event, factory, monkeypatch, groups):
    from types import SimpleNamespace
    monkeypatch.setattr(connector, "load_monitor_config", lambda: (SimpleNamespace(console_url=f"https://{connector.CONSOLE}"), None))

    class LocalSession:
        def request(self, path, **kwargs):
            if path == probe.LOGIN:
                return None
            if path == probe.CAMERAS:
                return [{"id": connector.CAMERA}]
            if path == probe.CATALOG:
                return {"groups": [{"id": value} for value in set(groups)]}
            assert path == probe.HISTORY
            return {"events": [{"id": str(face_event.event_id), "camera": connector.CAMERA,
                    "start": kwargs["query"]["start"] + probe.WINDOW_MS,
                    "metadata": {"detectedThumbnails": [{"type": "face", "group": {"id": g}} for g in groups]}}]}

        def close(self):
            pass

    monkeypatch.setattr(connector, "ConsoleSession", lambda *args: LocalSession())
    with factory() as db:
        sample = connector.parse_alert(db.get(WebhookReceipt, face_event.receipt_id))[0]
        monkeypatch.setattr(connector, "automatic_since", datetime.now(LIMA))
        monkeypatch.setattr(connector, "register_if_eligible", lambda *args: pytest.fail("Requiere confirmación"))
        result = connector.synchronize(db, {"username": "dummy", "password": "fixture"}, [sample], live=len(groups) > 1)
        assert "native-a" not in str(result)
    alert, = pilot.get(URL).json()["protect_suggestions"]
    link = dict(student_code="DEMO-001", school_date=DAY, suggestion_id=alert["id"])
    if len(set(groups)) > 1:
        assert alert["review_reason"] == "multiple_groups"
        assert pilot.post(URL + "/link", json=link).status_code == 409
        return
    if len(groups) > 1:
        assert result[0]["outcome"] == "varias_capturas"
    assert alert["review_reason"] == "no_link"
    assert pilot.post(URL + "/link", json=link).status_code == 200
    assert pilot.post(URL + "/link", json=dict(link, student_code="DEMO-002")).status_code == 409
    daily = pilot.get(URL).json()
    assert daily["protect_suggestions"][0]["student_code"] == "DEMO-001"
    assert all(not student["mark"] for student in daily["students"])
    assert pilot.post(URL + "/manual", json=dict(PAYLOAD, protect_suggestion_id=alert["id"])).status_code == 201


@pytest.mark.skipif(connector.os.name != "nt", reason="DPAPI de Windows")
def test_account_validated_saved_and_removed(pilot, monkeypatch):
    url = "/api/integrations/unifi/faces"
    headers = {"X-Trener-Local": "1"}
    dummy = {"username": "fixture", "password": "test-local-only"}

    def sync(db, account, samples):
        assert account["password"] == dummy["password"]
        return []

    monkeypatch.setattr(connector, "synchronize", sync)
    for data in (dummy, {}):
        if not data:
            monkeypatch.setattr(connector, "automatic_since", datetime.now(LIMA))
        response = pilot.post(url + "/check", json=data, headers=headers)
        assert response.json()["configured"] and dummy["password"] not in response.text
        if not data:
            assert connector.automatic_since is not None
        assert dummy["password"].encode() not in connector.VAULT.read_bytes()
    assert not pilot.delete(url, headers=headers).json()["configured"]


@pytest.mark.parametrize("success_at", [2, None])
def test_live_retry_missing_profile(pilot, face_event, monkeypatch, factory, success_at):
    from collections import Counter
    from types import SimpleNamespace
    monkeypatch.setattr(connector, "retry_counts", {})
    monkeypatch.setattr(connector, "load_monitor_config", lambda: (SimpleNamespace(console_url=f"https://{connector.CONSOLE}"), None))
    monkeypatch.setattr(connector, "ConsoleSession", lambda *args: SimpleNamespace(close=lambda: None))
    monkeypatch.setattr(connector, "authenticate", lambda *args: None)
    monkeypatch.setattr(connector, "read_catalog", lambda session: Counter(["face_fixture"]))
    calls = []
    def history(session, sample):
        calls.append(sample.event)
        face = {"type": "face"}
        if len(calls) == success_at:
            face["group"] = {"id": "face_fixture"}
        return {"events": [{"id": str(sample.event), "camera": connector.CAMERA, "start": sample.start_ms,
                            "metadata": {"detectedThumbnails": [face]}}]}
    monkeypatch.setattr(connector, "read_history", history)
    deferred = set()
    account = dict(begin=DAY + "T00:00:00-05:00", username="fixture", password="fixture")
    with factory() as db:
        for _ in range(connector.MAX_ATTEMPTS + 2):
            connector.poll_batch(db, account, deferred)
        assert len(calls) == (success_at or connector.MAX_ATTEMPTS)
        assert (face_event.event_id in deferred) == (success_at is None)
        assert not connector.retry_counts
        assert db.scalar(select(func.count()).select_from(PilotProtectSuggestion)) == int(bool(success_at))
        assert db.scalar(select(func.count()).select_from(PilotIngressMark)) == 0
    assert not connector.can_retry(dict(resultado="requiere_revision", rostros=2, grupos=[]))
    assert connector.can_retry(dict(resultado="evento_fuera_de_la_respuesta"))


def test_mode_needs_local_verified_gate_and_current_day(pilot):
    headers = {"X-Trener-Local": "1"}
    choice = dict(automatic=True, school_date=DAY, entry_only=True)
    def update(**kwargs):
        return pilot.post(URL + "/mode", json={**choice, **kwargs}, headers=headers)
    assert update().status_code == 409
    connector.VAULT.touch()
    assert update(entry_only=False).status_code == 409
    assert update(school_date="2026-12-02").status_code == 409
    assert update().json()["automatic"]
    assert pilot.get(URL).json()["mode"]["automatic"]
    since = connector.automatic_since
    connector.automatic_since = None
    connector.restore_mode()
    assert connector.automatic_since == since
    assert connector.mode_status(since.date() + timedelta(days=1))["automatic"]
    assert not update(automatic=False, entry_only=False).json()["automatic"]
    connector.restore_mode()
    assert connector.automatic_since is None
    assert update().json()["automatic"]
    connector.VAULT.write_bytes(b"changed")
    connector.restore_mode()
    assert connector.automatic_since is None


def test_auto_only_fresh_verified_link_once(pilot, factory, face_event):
    from app.pilot_automatic import register_if_eligible
    with factory.begin() as db:
        row = stage_review(db, face_event)
        start = row.detected_at - timedelta(seconds=1)
        now = row.detected_at + timedelta(seconds=12)
        assert not register_if_eligible(db, row, start, now)
        stage_review(db, replace(face_event, student_code="DEMO-001"))
        assert not register_if_eligible(db, row, None, now)
        assert not register_if_eligible(db, row, now, now)
        assert not register_if_eligible(db, row, start, now + timedelta(minutes=3))
        assert register_if_eligible(db, row, start - timedelta(days=1), now)
        assert not register_if_eligible(db, row, start, now)
    student = pilot.get(URL).json()["students"][0]
    assert student["mark"]["origin"] == "automatic"
    assert student["mark"]["punctuality"] == "on_time"


def test_connector_rejects_bad_input_without_echo(pilot):
    url = "/api/integrations/unifi/faces/check"
    response = pilot.post(url, json=["private-fixture"], headers={"X-Trener-Local": "1"})
    assert response.status_code == 422 and "private-fixture" not in response.text
    assert pilot.post(url, json={}).status_code == 403


def test_reviewed_recognition_requires_confirmation_then_preserves_original(pilot, factory):
    with factory.begin() as db:
        review = replace(receive_detection(db), student_code="DEMO-001")
        suggestion = stage_review(db, review)
        replay = receive_detection(db, event_id=review.event_id)
        assert stage_review(db, replay).id == suggestion.id
        suggestion_id = str(suggestion.id)
        assert db.scalar(select(func.count()).select_from(PilotProtectSuggestion)) == 1
        assert db.scalar(select(func.count()).select_from(PilotIngressMark)) == 0

    daily = pilot.get(URL).json()
    assert daily["protect_suggestions"] == [{
        "id": suggestion_id, "student_code": "DEMO-001", "review_reason": None,
        "detected_at": daily["protect_suggestions"][0]["detected_at"],
    }]
    detected_at = datetime.fromisoformat(daily["protect_suggestions"][0]["detected_at"]).astimezone(LIMA)
    assert detected_at.isoformat() == f"{DAY}T08:04:30-05:00"
    assert "face_fixture" not in str(daily) and "Etiqueta ficticia" not in str(daily)
    data = {**PAYLOAD, "protect_suggestion_id": suggestion_id}
    assert pilot.post(f"{URL}/manual", json={**data, "student_code": "DEMO-002"}).status_code == 409
    assert pilot.post(f"{URL}/manual", json={**data, "school_date": "2026-12-02"}).status_code == 409
    confirmed = pilot.post(f"{URL}/manual", json=data)
    assert confirmed.status_code == 201
    mark = confirmed.json()["mark"]
    assert mark["origin"] == "manual" and mark["protect_reviewed"] is True
    duplicate = pilot.post(f"{URL}/manual", json={**data, "arrival_time": "08:07:00", "verification": "Otro intento"})
    assert duplicate.status_code == 200
    assert duplicate.json() == {"created": False, "mark": mark}
    with TestClient(app, client=("127.0.0.1", 50001)) as reopened:
        assert reopened.get(URL).json()["students"][0]["mark"] == mark
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(PilotIngressMark)) == 1


@pytest.mark.parametrize(("group_count", "linked", "reason"), [
    (2, True, "multiple_groups"), (1, False, "no_link"), (0, False, "unverified"),
])
def test_unresolved_detection_stays_in_review(pilot, factory, group_count, linked, reason):
    with factory.begin() as db:
        review = receive_detection(db)
        if linked:
            stage_review(db, replace(review, student_code="DEMO-001"))
            review = receive_detection(db)
        suggestion = stage_review(db, replace(
            review, group_count=group_count, group_id=review.group_id if group_count == 1 else None,
        ))
        suggestion_id = str(suggestion.id)
    item = next(item for item in pilot.get(URL).json()["protect_suggestions"] if item["id"] == suggestion_id)
    assert item["student_code"] is None and item["review_reason"] == reason
    blocked = pilot.post(f"{URL}/manual", json={**PAYLOAD, "protect_suggestion_id": suggestion_id})
    assert blocked.status_code == 409
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(PilotIngressMark)) == 0


def test_review_checks_console_camera_and_real_event_and_keeps_link(pilot, factory):
    with factory.begin() as db:
        test = receive_detection(db, test_alarm=True)
        real = receive_detection(db)
        for review in (test, replace(real, camera_id="other"), replace(real, console=IPv4Address("10.0.0.3")),
                       replace(real, event_id=uuid4())):
            with pytest.raises(ReviewError):
                stage_review(db, review)
        stage_review(db, replace(real, student_code="DEMO-001"))
        with pytest.raises(ReviewError, match="otro participante"):
            stage_review(db, replace(real, student_code="DEMO-002"))
        with pytest.raises(ReviewError, match="difiere"):
            stage_review(db, replace(real, group_id="another_group"))
        other_console = receive_detection(db, console=IPv4Address("10.0.0.200"))
        stage_review(db, other_console)
    suggestions = pilot.get(URL).json()["protect_suggestions"]
    assert sorted(item["student_code"] or "" for item in suggestions) == ["", "DEMO-001"]

@pytest.mark.parametrize("auto,conflict,count", [(True, False, 2), (False, False, 0), (True, True, 0)])
def test_recovery_per_object_and_retry(pilot, factory, auto, conflict, count):
    from app.integrations.unifi.history_recovery import recover
    from app.pilot_models import PilotProtectLink
    now = datetime(2026, 12, 3, 9, tzinfo=LIMA)
    ms = int(now.timestamp()*1000)
    console = str(connector.CONSOLE)
    def face(obj, group, delay):
        return dict(type="face", objectId=obj, group={"id": group}, clockBestWall=ms-delay)
    faces = [face("1", "face_2", 17000), face("1" if conflict else "2", "face_3", 10000),
             face("3", "unknown", 5000), face("4", "unlinked", 6000)]
    event = dict(id=str(uuid4()), camera=connector.CAMERA, start=ms-20000, end=ms-1000,
                 metadata={"detectedThumbnails": faces})
    with factory() as db:
        for i in (1, 2):
            db.add(PilotProtectLink(console=console, student_code=f"DEMO-00{i}", group_id=f"face_{i+1}"))
        db.commit()
        def run(events):
            return recover(db, events, console, connector.CAMERA,
                           {"face_2": 1, "face_3": 1, "unlinked": 1}, now-timedelta(hours=1),
                           now-timedelta(minutes=1) if auto else None, now)
        assert run([dict(event, camera="other"), dict(event, end=None)])["added"] == 0
        assert run([event])["marked"] == count
        assert run([event])["added"] == 0
        assert run([dict(event, id=str(uuid4()))])["marked"] == 0
        assert db.scalar(select(func.count()).select_from(PilotIngressMark)) == count
        if count:
            assert sorted(x.occurred_at for x in db.scalars(select(PilotIngressMark))) == [
                now-timedelta(seconds=17), now-timedelta(seconds=10)]
    result = pilot.get(URL + "/school").json()
    assert len(result["protect_suggestions"]) == (0 if conflict else 4)
    assert all(x["source"] == "history" for x in result["protect_suggestions"])


def test_history_limits_and_double_identity():
    from app.integrations.unifi.history_recovery import candidates
    now = datetime(2026, 12, 3, 9, tzinfo=LIMA)
    ms = int(now.timestamp()*1000)
    a = dict(type="face", objectId="a", group={"id":"one"}, clockBestWall=ms-10000)
    def check(faces):
        event = dict(id=str(uuid4()), camera="cam", start=ms-150000, end=ms-1,
                     metadata={"detectedThumbnails":faces})
        return candidates([event], "cam", {"one":1}, now-timedelta(minutes=2), now)
    assert len(check([a, dict(a, objectId="b", group={"id":"unknown"})])) == 1
    assert not check([a, dict(a, objectId="b")])
    assert not check([dict(a, clockBestWall=ms-130000)])
    assert not check([dict(a, clockBestWall=ms+1)])
    assert not check([dict(a, objectId=None)])


def test_demo_reset_archives_and_accepts_only_new_passes(pilot, factory, face_event, monkeypatch):
    from app.pilot_models import DemoRound, PilotProtectLink
    from app.integrations.unifi.history_recovery import recover
    reset = URL + "/reset-demo"
    body = dict(school_date=DAY, confirm=True, reset_at=None)
    headers = {"X-Trener-Local":"1"}
    now = pilot_ingress.now_lima()
    connector.VAULT.touch()
    enabled = now - timedelta(hours=3)
    monkeypatch.setattr(connector, "automatic_since", enabled)
    with factory.begin() as db:
        row = stage_review(db, replace(face_event, student_code="DEMO-001"))
        first = row.id
    assert pilot.post(URL + "/manual", json=dict(PAYLOAD, protect_suggestion_id=str(first))).status_code == 201
    assert pilot.post(reset, json=body).status_code == 403
    assert pilot.post(reset, headers=headers, json=dict(body, confirm=False)).status_code == 403
    assert pilot.post(reset, headers=headers, json=dict(body, school_date="2026-12-02")).status_code == 409
    assert pilot.post(reset, headers=headers, json=body).json()["marks"] == 1
    assert pilot.post(reset, headers=headers, json=body).status_code == 409
    day = pilot.get(URL).json()
    assert day["mode"]["automatic"] and not day["protect_suggestions"]
    assert all(not student["mark"] for student in day["students"])
    assert pilot.post(URL + "/manual", json=dict(PAYLOAD, receipt_id=str(face_event.receipt_id))).status_code == 409
    with factory() as db:
        assert len(db.scalar(select(DemoRound)).records["pilot_ingress_marks"]) == 1
        assert db.get(WebhookReceipt, face_event.receipt_id)
        assert db.scalar(select(PilotProtectLink.student_code)) == "DEMO-001"
        ms = int(now.timestamp()*1000)
        def run(start):
            event = dict(id=str(uuid4()), camera=connector.CAMERA, start=start, end=ms+8000,
                         metadata={"detectedThumbnails":[dict(type="face", objectId="a",
                         group={"id":face_event.group_id}, clockBestWall=ms+5000)]})
            return recover(db,[event],str(connector.CONSOLE),connector.CAMERA,{face_event.group_id:1},
                           enabled,enabled,now+timedelta(seconds=10))
        assert run(ms-5000)["added"] == 0
        assert run(ms+1000)["marked"] == 1
        assert run(ms+1000)["marked"] == 0


@pytest.mark.parametrize("close_only", [True, False])
def test_multi_profile_resolution(pilot, factory, face_event, close_only):
    with factory.begin() as db:
        stage_review(db, replace(face_event, group_count=2, group_id=None))
    item, = pilot.get(URL + "/school").json()["protect_suggestions"]
    assert item["receipt_id"] == str(face_event.receipt_id)
    assert item["review_reason"] == "multiple_groups" and not item["student_code"]
    body = dict(suggestion_id=item["id"], school_date=DAY, reason="Sin evidencia suficiente")
    headers = {"X-Trener-Local": "1"}
    payload = dict(PAYLOAD, receipt_id=item["receipt_id"])
    if close_only:
        assert pilot.post(URL + "/close-alert", json=body).status_code == 403
        assert pilot.post(URL + "/close-alert", json=body, headers=headers).status_code == 200
        assert pilot.post(URL + "/manual", json=payload).status_code == 409
    else:
        assert pilot.post(URL + "/manual", json=payload).status_code == 201
    assert pilot.post(URL + "/close-alert", json=body, headers=headers).status_code == 409
    result = pilot.get(URL + "/school").json()
    updated, = result["protect_suggestions"]
    if close_only:
        assert updated["resolution"] == body["reason"] and not updated["mark_id"]
    else:
        assert updated["student_code"] == "DEMO-001" and updated["mark_id"]
    assert sum(bool(s["mark"]) for s in result["students"]) == int(not close_only)
