import json
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import OperationalError

from app.db import get_db
from app.main import app
from app.integrations.unifi import monitor, monitor_config
from app.integrations.unifi.monitor_config import MonitorConfig
from app.integrations.unifi.monitor_models import ConnectionCheck
from app.integrations.unifi.models import WebhookReceipt

KEY = "offline-protect-key-not-real-123456789"
BASE = "/api/integrations/unifi"


@pytest.fixture
def config_path(tmp_path, monkeypatch):
    path = tmp_path / "monitor.json"
    monkeypatch.setattr(monitor_config, "CONFIG_PATH", path)
    return path


@pytest.fixture
def configured(config_path):
    config_path.write_text(json.dumps({"console_url": "https://192.0.2.1", "api_key": KEY, "verify_tls": False}))
    return MonitorConfig(console_url="https://192.0.2.1", api_key=KEY, verify_tls=False)


@pytest.fixture
def local_client(factory, config_path):
    def database():
        with factory() as db:
            yield db
    app.dependency_overrides[get_db] = database
    with TestClient(app, client=("127.0.0.1", 50100)) as client:
        yield client
    app.dependency_overrides.clear()


def install_transport(monkeypatch, handler):
    original = httpx.Client
    options = []
    def make_client(**kwargs):
        options.append(kwargs)
        return original(**kwargs, transport=httpx.MockTransport(handler))
    monkeypatch.setattr(monitor.httpx, "Client", make_client)
    return options


def good_camera():
    return {"id": "fixture-camera", "modelKey": "camera", "name": "Acceso principal", "type": "UVC G6 Turret",
            "state": "CONNECTED", "guid": "guid-fixture", "mac": "00:00:00:00:00:01",
            "isMicEnabled": False, "micVolume": 40, "hasPackageCamera": False,
            "osdSettings": {"isNameEnabled": True, "isDateEnabled": True, "isLogoEnabled": False,
                            "isDebugEnabled": False, "overlayLocation": "topLeft", "password": KEY},
            "ledSettings": {"isEnabled": True, "welcomeLed": False, "floodLed": False},
            "featureFlags": {"smartDetectTypes": ["person", "face"], "hasMic": True, "hasHdr": True,
                             "hasLedStatus": True, "videoModes": ["default", "sport"]},
            "smartDetectSettings": {"objectTypes": ["person", "face"]},
            "password": KEY, "rtsps": "rtsps://credential-example"}


def add_check(factory, config, outcome="ok", age=0):
    with factory.begin() as db:
        db.add(ConnectionCheck(config_fingerprint=config.fingerprint, console_url=config.console_url,
            checked_at=datetime.now(timezone.utc)-timedelta(seconds=age), outcome=outcome,
            duration_ms=25, protect_version="7.3.70" if outcome=="ok" else None,
            cameras=[monitor.clean_camera(good_camera())] if outcome=="ok" else []))


def test_status_without_credentials_reads_real_receipts_but_never_calls_protect(local_client, factory, monkeypatch):
    monkeypatch.setattr(monitor, "probe", lambda _: pytest.fail("Un GET de estado no debe consultar Protect"))
    payload = {"alarm": {"name": "Alarma ficticia", "triggers": [{"key": "webhook"}], "password": KEY}}
    raw = json.dumps(payload).encode()
    with factory.begin() as db:
        db.add(WebhookReceipt(id=uuid4(), received_at=datetime.now(timezone.utc), peer_address="192.0.2.2",
            content_type="application/json", byte_count=len(raw), raw_body=raw, body_sha256="a"*64))
    response = local_client.get(BASE+"/status")
    assert response.status_code == 200
    data = response.json()
    assert data["connection"]["state"] == "not_configured"
    assert data["webhooks"]["total_received"] == 1
    assert data["webhooks"]["receipts"][0]["kind"] == "webhook"
    assert KEY not in response.text and "raw_body" not in response.text
    assert local_client.post(BASE+"/check").status_code == 409


def test_check_uses_two_gets_saves_only_safe_inventory_and_reuses_recent_probe(local_client, factory, configured, monkeypatch):
    calls=[]
    def handler(request):
        calls.append(request)
        assert request.method == "GET" and request.headers["X-API-KEY"] == KEY
        assert str(request.url).startswith("https://192.0.2.1/proxy/protect/integration/v1/")
        return httpx.Response(200, json={"applicationVersion":"7.3.70"} if request.url.path.endswith("/meta/info") else [good_camera()])
    options=install_transport(monkeypatch,handler)
    response=local_client.post(BASE+"/check")
    assert response.status_code==200
    data=response.json()
    assert data["connection"]["state"]=="connected"
    camera = data["cameras"][0]
    assert camera["configured_detections"]==["person","face"]
    assert camera["microphone_enabled"] is False
    assert camera["guid"]=="guid-fixture" and camera["mic_volume"]==40
    assert camera["supported_video_modes"]==["default","sport"]
    assert camera["has_hdr"] is True and camera["has_led_status"] is True
    assert camera["has_package_camera"] is False
    assert camera["osd"]["name_enabled"] is True and camera["osd"]["overlay_location"]=="topLeft"
    assert camera["led"]["enabled"] is True and camera["led"]["flood_led"] is False
    assert KEY not in response.text and "rtsps://" not in response.text
    assert options[0]["verify"] is False and options[0]["follow_redirects"] is False and options[0]["trust_env"] is False
    local_client.post(BASE+"/check")
    local_client.get(BASE+"/status")
    assert len(calls)==2
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(ConnectionCheck))==1
        assert KEY not in json.dumps(db.scalar(select(ConnectionCheck)).cameras)


@pytest.mark.parametrize("status,code",[(401,"unauthorized"),(403,"forbidden"),(404,"not_found"),(500,"http_error"),(302,"http_error")])
def test_http_failures_are_not_reported_as_connected(local_client, configured, monkeypatch, status, code):
    calls=[]
    def handler(request):
        calls.append(request)
        return httpx.Response(status, text=KEY, headers={"Location":"https://other.invalid/"})
    install_transport(monkeypatch,handler)
    response=local_client.post(BASE+"/check")
    assert response.json()["connection"]["state"]=="failed"
    assert response.json()["connection"]["outcome"]==code
    assert KEY not in response.text and len(calls)==1


@pytest.mark.parametrize("failure,code",[("timeout","timeout"),("tls","tls_error"),("network","unreachable"),("json","invalid_response"),("camera","invalid_response")])
def test_transport_and_schema_errors_do_not_leak_details(local_client, configured, monkeypatch, failure, code):
    def handler(request):
        if failure=="timeout": raise httpx.ReadTimeout(KEY,request=request)
        if failure=="tls": raise httpx.ConnectError("CERTIFICATE_VERIFY_FAILED "+KEY,request=request)
        if failure=="network": raise httpx.ConnectError(KEY,request=request)
        if failure=="json": return httpx.Response(200, text="<html>"+KEY)
        return httpx.Response(200,json={"applicationVersion":"7.3.70"} if request.url.path.endswith("/meta/info") else [{"id":"wrong","modelKey":"sensor","token":KEY}])
    install_transport(monkeypatch,handler)
    response=local_client.post(BASE+"/check")
    assert response.json()["connection"]["outcome"]==code
    assert response.json()["cameras"]==[] and KEY not in response.text


def test_old_success_and_failed_latest_are_explicit_history(local_client, factory, configured):
    add_check(factory,configured,age=120)
    data=local_client.get(BASE+"/status").json()
    assert data["connection"]["state"]=="stale"
    assert data["cameras"][0]["state"]=="CONNECTED"
    add_check(factory,configured,outcome="unreachable")
    data=local_client.get(BASE+"/status").json()
    assert data["connection"]["state"]=="failed"
    assert data["camera_snapshot_at"]==data["connection"]["last_success_at"]
    assert data["connection"]["last_attempt_at"]!=data["camera_snapshot_at"]


def test_credential_change_requires_new_verification(local_client, factory, configured, config_path):
    add_check(factory,configured)
    config_path.write_text(json.dumps({"console_url":"https://192.0.2.1","api_key":"new-offline-key","verify_tls":False}))
    data=local_client.get(BASE+"/status").json()
    assert data["connection"]["state"]=="never_checked" and data["cameras"]==[]


def test_missing_flags_are_unknown_not_unsupported():
    camera=monitor.clean_camera({"id":"x","modelKey":"camera","state":"future-state",
                                 "micVolume":150,"osdSettings":"invalid","ledSettings":[]})
    assert camera["state"]=="UNKNOWN"
    assert camera["supported_detections_known"] is False
    assert camera["configured_detections_known"] is False
    assert camera["microphone_enabled"] is None
    assert camera["guid"] is None and camera["mic_volume"] is None
    assert camera["supported_video_modes"]==[]
    assert camera["has_hdr"] is None and camera["has_led_status"] is None
    assert camera["has_package_camera"] is None
    assert camera["osd"] is None and camera["led"] is None


@pytest.mark.parametrize("url",["http://192.0.2.1","https://user:password@192.0.2.1","https://192.0.2.1/path","https://192.0.2.1?token=hidden","https://192.0.2.1:0"])
def test_invalid_configuration_never_exposes_secrets(config_path,url):
    config_path.write_text(json.dumps({"console_url":url,"api_key":KEY}))
    config,error=monitor_config.load_monitor_config()
    assert config is None and error=="invalid_configuration"


def test_nonlocal_clients_are_refused(factory):
    with TestClient(app,client=("192.0.2.10",50000)) as external:
        assert external.get(BASE+"/status").status_code==403


def test_db_failure_is_sanitized(local_client, configured):
    class FailedDatabase:
        def scalar(self,*args,**kwargs): raise OperationalError("private SQL",{"key":KEY},Exception("offline"))
    app.dependency_overrides[get_db]=lambda:FailedDatabase()
    response=local_client.get(BASE+"/status")
    assert response.status_code==503 and KEY not in response.text and "private SQL" not in response.text


def test_busy_probe_does_not_create_another_network_request(local_client, configured, monkeypatch):
    monkeypatch.setattr(monitor,"probe",lambda _:pytest.fail("Comprobación concurrente"))
    assert monitor.probe_lock.acquire(blocking=False)
    try:
        data=local_client.post(BASE+"/check").json()
        assert data["connection"]["probe_busy"] is True
    finally: monitor.probe_lock.release()


def test_health_does_not_claim_camera_status_or_probe(local_client, monkeypatch):
    monkeypatch.setattr(monitor, "probe", lambda _: pytest.fail("Salud local no debe consultar Protect"))
    data = local_client.get("/api/health").json()
    assert data["status"] == "ok" and data["unifi_connected"] is None
    assert data["unifi_status_url"] == BASE + "/status"


@pytest.mark.parametrize("body",[b'x' * (monitor.MAX_RESPONSE_BYTES+1), b'{"applicationVersion":""}'])
def test_oversized_or_empty_version_is_not_an_inventory(local_client, configured, monkeypatch, body):
    install_transport(monkeypatch, lambda request: httpx.Response(200, content=body))
    data = local_client.post(BASE + "/check").json()
    assert data["connection"]["outcome"] == "invalid_response" and data["cameras"] == []
