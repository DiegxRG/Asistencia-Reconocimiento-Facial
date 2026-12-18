"""Consultas GET a Protect y resumen de recepción. No modifica la cámara."""
import json
import time
from datetime import datetime, timezone
from threading import Lock

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ...db import get_db
from ...config import get_settings
from .models import WebhookReceipt
from .monitor_config import MonitorConfig, load_monitor_config
from .monitor_models import ConnectionCheck

def require_local(request: Request):
    if get_settings().app_env != "development" or not request.client or request.client.host not in ("127.0.0.1", "::1"):
        raise HTTPException(403, "Este panel de integración está limitado al desarrollo local.")


router = APIRouter(prefix="/api/integrations/unifi", tags=["Estado UniFi local"], dependencies=[Depends(require_local)])
FRESH_SECONDS = 90
COOLDOWN_SECONDS = 10
MAX_RESPONSE_BYTES = 2 * 1024 * 1024
probe_lock = Lock()


def clean_text(value, limit=180):
    return value[:limit] if isinstance(value, str) else None


def clean_bool(value):
    return value if type(value) is bool else None


def clean_types(value):
    return [item for item in value[:30] if isinstance(item, str) and len(item) <= 50] if isinstance(value, list) else []


def clean_volume(value):
    return value if type(value) in (int, float) and 0 <= value <= 100 else None


def clean_osd(value):
    if not isinstance(value, dict):
        return None
    return {
        "name_enabled": clean_bool(value.get("isNameEnabled")),
        "date_enabled": clean_bool(value.get("isDateEnabled")),
        "logo_enabled": clean_bool(value.get("isLogoEnabled")),
        "debug_enabled": clean_bool(value.get("isDebugEnabled")),
        "overlay_location": clean_text(value.get("overlayLocation"), 30),
    }


def clean_led(value):
    if not isinstance(value, dict):
        return None
    return {
        "enabled": clean_bool(value.get("isEnabled")),
        "welcome_led": clean_bool(value.get("welcomeLed")),
        "flood_led": clean_bool(value.get("floodLed")),
    }


def clean_camera(item):
    if not isinstance(item, dict) or not isinstance(item.get("id"), str) or not item["id"] or item.get("modelKey") != "camera":
        raise ValueError("Invalid camera")
    features = item.get("featureFlags") if isinstance(item.get("featureFlags"), dict) else {}
    settings = item.get("smartDetectSettings") if isinstance(item.get("smartDetectSettings"), dict) else {}
    return {
        "id": clean_text(item["id"]), "name": clean_text(item.get("name")), "model": clean_text(item.get("type")),
        "state": item.get("state") if item.get("state") in ("CONNECTED", "CONNECTING", "DISCONNECTED") else "UNKNOWN",
        "guid": clean_text(item.get("guid"), 64),
        "mac": clean_text(item.get("mac"), 40), "video_mode": clean_text(item.get("videoMode"), 50),
        "hdr": clean_text(item.get("hdrType"), 30), "microphone_enabled": clean_bool(item.get("isMicEnabled")),
        "mic_volume": clean_volume(item.get("micVolume")),
        "supported_detections": clean_types(features.get("smartDetectTypes")),
        "configured_detections": clean_types(settings.get("objectTypes")),
        "supported_detections_known": isinstance(features.get("smartDetectTypes"), list),
        "configured_detections_known": isinstance(settings.get("objectTypes"), list),
        "supported_audio": clean_types(features.get("smartDetectAudioTypes")),
        "configured_audio": clean_types(settings.get("audioTypes")),
        "supported_video_modes": clean_types(features.get("videoModes")),
        "has_microphone": clean_bool(features.get("hasMic")), "has_speaker": clean_bool(features.get("hasSpeaker")),
        "has_led_status": clean_bool(features.get("hasLedStatus")), "has_hdr": clean_bool(features.get("hasHdr")),
        "full_hd_snapshot": clean_bool(features.get("supportFullHdSnapshot")),
        "has_package_camera": clean_bool(item.get("hasPackageCamera")),
        "osd": clean_osd(item.get("osdSettings")), "led": clean_led(item.get("ledSettings")),
    }


def get_json(client, url):
    with client.stream("GET", url) as response:
        if response.status_code != 200:
            mapping = {401: "unauthorized", 403: "forbidden", 404: "not_found"}
            raise ProbeFailure(mapping.get(response.status_code, "http_error"))
        body = bytearray()
        for chunk in response.iter_bytes():
            if len(body) + len(chunk) > MAX_RESPONSE_BYTES:
                raise ProbeFailure("invalid_response")
            body.extend(chunk)
        return json.loads(body)


class ProbeFailure(Exception):
    pass


def probe(config: MonitorConfig) -> dict:
    started = time.monotonic()
    result = {"checked_at": datetime.now(timezone.utc), "outcome": "ok", "protect_version": None, "cameras": []}
    try:
        with httpx.Client(verify=config.verify_tls, follow_redirects=False, trust_env=False,
                          timeout=httpx.Timeout(5, connect=3), headers={"X-API-KEY": config.api_key.get_secret_value(), "Accept": "application/json"}) as client:
            base = config.console_url + "/proxy/protect/integration/v1"
            info = get_json(client, base + "/meta/info")
            if not isinstance(info, dict) or not isinstance(info.get("applicationVersion"), str) or not info["applicationVersion"].strip():
                raise ProbeFailure("invalid_response")
            cameras = get_json(client, base + "/cameras")
            if not isinstance(cameras, list) or len(cameras) > 500:
                raise ProbeFailure("invalid_response")
            result["cameras"] = [clean_camera(camera) for camera in cameras]
            result["protect_version"] = info["applicationVersion"][:80]
    except ProbeFailure as error:
        result["outcome"] = str(error)
    except httpx.TimeoutException:
        result["outcome"] = "timeout"
    except httpx.RequestError as error:
        result["outcome"] = "tls_error" if "CERTIFICATE_VERIFY_FAILED" in str(error) else "unreachable"
    except (ValueError, UnicodeError, RecursionError):
        result["outcome"] = "invalid_response"
    result["duration_ms"] = round((time.monotonic() - started) * 1000)
    return result


def receipt_summary(item):
    payload = json.loads(item.raw_body)
    alarm = payload.get("alarm") if isinstance(payload.get("alarm"), dict) else {}
    triggers = alarm.get("triggers") if isinstance(alarm.get("triggers"), list) else []
    local = payload.get("sent_by") == "local_test_script"
    webhook = any(isinstance(trigger, dict) and trigger.get("key") == "webhook" for trigger in triggers)
    return {"id": str(item.id), "received_at": item.received_at, "peer": item.peer_address, "bytes": item.byte_count,
            "kind": "local_test" if local else "webhook" if webhook else "unclassified",
            "alarm_name": clean_text(alarm.get("name"), 120)}


def overview(db: Session, config: MonitorConfig | None, config_error: str | None, *, busy=False):
    now = datetime.now(timezone.utc)
    latest = success = None
    if config:
        query = select(ConnectionCheck).where(ConnectionCheck.config_fingerprint == config.fingerprint)
        latest = db.scalar(query.order_by(ConnectionCheck.checked_at.desc(), ConnectionCheck.id.desc()).limit(1))
        success = db.scalar(query.where(ConnectionCheck.outcome == "ok").order_by(ConnectionCheck.checked_at.desc(), ConnectionCheck.id.desc()).limit(1))
    age = max(0, (now - latest.checked_at).total_seconds()) if latest else None
    state = "not_configured" if not config else "never_checked" if not latest else "failed" if latest.outcome != "ok" else "stale" if age > FRESH_SECONDS else "connected"
    receipts = db.scalars(select(WebhookReceipt).order_by(WebhookReceipt.received_at.desc(), WebhookReceipt.id.desc()).limit(10)).all()
    total = db.scalar(select(func.count()).select_from(WebhookReceipt)) or 0
    return {
        "server_time": now, "configuration": {"configured": bool(config), "error": config_error,
            "console_url": config.console_url if config else None, "verify_tls": config.verify_tls if config else None},
        "connection": {"state": state, "last_attempt_at": latest.checked_at if latest else None,
            "last_success_at": success.checked_at if success else None, "outcome": latest.outcome if latest else None,
            "duration_ms": latest.duration_ms if latest else None, "protect_version": success.protect_version if success else None,
            "fresh_for_seconds": FRESH_SECONDS, "probe_busy": busy,
            "retry_after_seconds": max(0, round(COOLDOWN_SECONDS - age)) if age is not None else 0},
        "camera_snapshot_at": success.checked_at if success else None, "cameras": success.cameras if success else [],
        "webhooks": {"total_received": total, "last_received_at": receipts[0].received_at if receipts else None,
            "receipts": [receipt_summary(item) for item in receipts]},
    }


@router.get("/status")
def status(db: Session = Depends(get_db)):
    config, error = load_monitor_config()
    return overview(db, config, error)


@router.post("/check")
def check(db: Session = Depends(get_db)):
    config, error = load_monitor_config()
    if config is None:
        return JSONResponse(status_code=409, content={"detail": "La conexión con Protect no está configurada en el servidor.", "code": error})
    if not probe_lock.acquire(blocking=False):
        return overview(db, config, error, busy=True)
    try:
        latest = db.scalar(select(ConnectionCheck).where(ConnectionCheck.config_fingerprint == config.fingerprint)
                           .order_by(ConnectionCheck.checked_at.desc()).limit(1))
        if latest is None or (datetime.now(timezone.utc) - latest.checked_at).total_seconds() >= COOLDOWN_SECONDS:
            result = probe(config)
            db.add(ConnectionCheck(config_fingerprint=config.fingerprint, console_url=config.console_url, **result))
            db.commit()
        return overview(db, config, error)
    finally:
        probe_lock.release()
