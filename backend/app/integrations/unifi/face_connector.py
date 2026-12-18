"""Conector de lectura del piloto local. Solo genera revisiones."""
import ctypes
from hashlib import sha256
import json
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from ipaddress import IPv4Address
from threading import Event, Lock, Thread
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select

from ...config import ROOT, get_settings
from ...db import SessionLocal, get_db
from ...domain import LIMA
from ...pilot_automatic import register_if_eligible
from ...pilot_models import PilotProtectSuggestion, last_reset
from .identity_probe import ConsoleSession, ProbeError, Sample, authenticate, compare_sample, read_catalog, read_history
from .history_recovery import recent, recover
from .models import WebhookReceipt
from .monitor import require_local
from .monitor_config import load_monitor_config
from .pilot_review import ReviewedDetection, ReviewError, received_detection, stage_review

# Destino verificado del piloto. Una readopción o cambio de certificado requiere revisar el equipo.
CONSOLE = IPv4Address("10.51.1.1")
CAMERA = "6b174bfc015d8603e4000db7"
PIN = "e5b6edfea74383677283223915320ac786a73493b1c5a6d1d18667f6b039ae0a"
VAULT = ROOT / ".local" / "protect-face.dpapi"
router = APIRouter(prefix="/api/integrations/unifi/faces", dependencies=[Depends(require_local)])
lock = Lock()
status = {"message": "", "results": [], "paused": False}
automatic_since = None
MAX_ATTEMPTS = 6
retry_counts = {}


def can_retry(result):
    # No resolver una escena ambigua usando una versión posterior con menos rostros.
    return result["resultado"] == "evento_fuera_de_la_respuesta" or (
        result["resultado"] == "requiere_revision" and result.get("rostros") in (0, 1)
        and not result.get("grupos")
    )


def gate_key():
    digest = sha256(VAULT.read_bytes()).hexdigest()
    return f"{CONSOLE}/{CAMERA}/{PIN}/{digest}"


def set_automatic(since):
    global automatic_since
    path = VAULT.with_suffix(".mode.json")
    try:
        if since is None:
            path.unlink(missing_ok=True)
        else:
            tmp = path.with_suffix(".tmp")
            tmp.write_text(json.dumps(dict(gate=gate_key(), since=since.isoformat())), encoding="utf-8")
            tmp.replace(path)
    except OSError:
        raise HTTPException(503, "No se pudo guardar el modo de ingreso.") from None
    automatic_since = since


def restore_mode():
    global automatic_since
    automatic_since = None
    try:
        saved = json.loads(VAULT.with_suffix(".mode.json").read_text(encoding="utf-8"))
        since = datetime.fromisoformat(saved["since"])
        if since.tzinfo and saved["gate"] == gate_key() and since <= datetime.now(LIMA):
            automatic_since = since
    except (OSError, ValueError, KeyError, TypeError):
        return


def mode_status(day):
    ready = VAULT.exists() and not status["paused"]
    since = automatic_since
    return {"ready": ready, "automatic": ready and since is not None and since.astimezone(LIMA).date() <= day, "preferred": since is not None}


class Blob(ctypes.Structure):
    _fields_ = [("size", ctypes.c_uint32), ("data", ctypes.c_void_p)]


def protect_bytes(value, *, decrypt=False):
    if os.name != "nt":
        raise ProbeError("El almacén del piloto requiere Windows.")
    buffer = ctypes.create_string_buffer(value)
    source = Blob(len(value), ctypes.addressof(buffer))
    output = Blob()
    crypt = ctypes.windll.crypt32
    operation = crypt.CryptUnprotectData if decrypt else crypt.CryptProtectData
    if not operation(ctypes.byref(source), None, None, None, None, 1, ctypes.byref(output)):
        raise ProbeError("Windows no pudo acceder a la cuenta cifrada.")
    try:
        return ctypes.string_at(output.data, output.size)
    finally:
        ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(output.data))


def save_account(account):
    encrypted = protect_bytes(json.dumps(account).encode())
    VAULT.parent.mkdir(exist_ok=True)
    temporary = VAULT.with_suffix(".tmp")
    temporary.write_bytes(encrypted)
    temporary.replace(VAULT)


def parse_alert(receipt):
    try:
        body = json.loads(receipt.raw_body)
        if body.get("sent_by") == "local_test_script":
            return None
        triggers = body["alarm"]["triggers"]
        if len(triggers) != 1 or triggers[0]["key"] != "face_known":
            return None
        trigger = triggers[0]
        event = UUID(trigger["eventId"])
        review = ReviewedDetection(receipt.id, event, CONSOLE, CAMERA, 0)
        detected = received_detection(receipt, review)
        name = (trigger.get("group") or {}).get("name")
        label = name[:100] if isinstance(name, str) else ""
        return Sample(receipt.id, event, round(detected.timestamp() * 1000)), label, detected
    except (ValueError, KeyError, TypeError, AttributeError, IndexError, RecursionError):
        return None


def alerts(db, since, until):
    query = select(WebhookReceipt).where(
        WebhookReceipt.received_at >= since, WebhookReceipt.received_at < until,
    ).order_by(WebhookReceipt.received_at.desc(), WebhookReceipt.id.desc())
    cutoffs = {}
    seen = set()
    for receipt in db.scalars(query.execution_options(yield_per=50)):
        alert = parse_alert(receipt)
        if not alert:
            continue
        day = alert[2].date()
        if day not in cutoffs:
            cutoffs[day] = last_reset(db, day)
        if (not cutoffs[day] or alert[2] > cutoffs[day]) and alert[0].event not in seen:
            seen.add(alert[0].event)
            yield alert


def pending_samples(db, since, limit, deferred=()):
    processed = set(db.scalars(select(PilotProtectSuggestion.event_id).where(
        PilotProtectSuggestion.console == str(CONSOLE))))
    samples = []
    for sample, _, _ in alerts(db, since, datetime.now(timezone.utc) - timedelta(seconds=5)):
        if sample.event not in processed and sample.event not in deferred:
            samples.append(sample)
            if len(samples) == limit:
                break
    return samples


def synchronize(db, account, samples, *, live=False):
    config, _ = load_monitor_config()
    if not config or config.console_url != f"https://{CONSOLE}":
        raise ProbeError("Comprueba el destino del monitor de Protect.")
    session = ConsoleSession(CONSOLE, PIN)
    reviews = []
    confirmation_only = set()
    results = []
    try:
        authenticate(session, account["username"], account["password"], CAMERA)
        catalog = read_catalog(session)
        for sample in samples:
            history = read_history(session, sample)
            result = compare_sample(history, sample, CAMERA, catalog, str)
            groups = result.get("grupos", [])
            outcome = result["resultado"]
            if outcome == "grupo_catalogado" and result["rostros"] != 1:
                confirmation_only.add(sample.event)
                outcome = "varias_capturas"
            results.append({"event": sample.event, "outcome": outcome, "groups": len(groups),
                            "incomplete": can_retry(result)})
            if result["resultado"] == "grupo_catalogado" or len(groups) > 1:
                group = groups[0]["alias"] if result["resultado"] == "grupo_catalogado" else None
                reviews.append(ReviewedDetection(sample.receipt, sample.event, CONSOLE, CAMERA, len(groups), group))
    finally:
        session.close()
    for review in reviews:
        if not db.scalar(select(PilotProtectSuggestion.id).where(
            PilotProtectSuggestion.console == str(CONSOLE), PilotProtectSuggestion.event_id == review.event_id,
        )):
            suggestion = stage_review(db, review)
            if live and review.group_id and review.event_id not in confirmation_only and automatic_since is not None:
                register_if_eligible(db, suggestion, automatic_since, datetime.now(LIMA))
    db.commit()
    return results


def run_check(db, account=None):
    try:
        now = datetime.now(timezone.utc)
        samples = pending_samples(db, now - timedelta(days=7), 2)
        if not samples:
            latest = next(alerts(db, now - timedelta(days=7), now), None)
            if latest:
                samples = [latest[0]]
        replacing = account is not None
        if account is None:
            account = json.loads(protect_bytes(VAULT.read_bytes(), decrypt=True))
        else:
            account["begin"] = now.isoformat()
        if automatic_since is not None:
            # Las comprobaciones del panel no deben consumir eventos del ciclo en vivo.
            samples = [s for s in samples if s.start_ms <= automatic_since.timestamp() * 1000]
        results = synchronize(db, account, samples)
        if replacing:
            set_automatic(None)
            save_account(account)
        status.update(message="Acceso verificado." if samples else "Catálogo accesible. Falta una detección para probar el historial.",
                      results=results, paused=False)
    except (ProbeError, ReviewError) as error:
        status.update(message=str(error), results=[], paused=True)
        raise HTTPException(409, str(error)) from None
    except Exception:
        status.update(message="No se pudo completar la comprobación local.", results=[], paused=True)
        raise HTTPException(503, status["message"]) from None
    return face_status()


@router.get("")
def face_status():
    return {**status, "configured": VAULT.exists(), "busy": lock.locked(), "console": str(CONSOLE)}


async def account_input(request: Request):
    if request.headers.get("x-trener-local") != "1":
        raise HTTPException(403, "Usa el panel local.")
    try:
        data = await request.json()
    except (ValueError, RecursionError):
        data = None
    if not isinstance(data, dict):
        raise HTTPException(422, "Formato de cuenta inválido.")
    if data and (set(data) != {"username", "password"} or
                 any(not isinstance(v, str) or not v.strip() or len(v) > 512 for v in data.values())):
        raise HTTPException(422, "Completa la cuenta local.")
    return data


@router.post("/check")
def check_account(data=Depends(account_input), db=Depends(get_db)):
    global automatic_since
    if not lock.acquire(blocking=False):
        raise HTTPException(409, "Ya hay una consulta en curso.")
    try:
        if not data and not VAULT.exists():
            raise HTTPException(409, "Configura la cuenta local.")
        run_check(db, data or None)
    finally:
        lock.release()
    return face_status()


@router.delete("")
def forget(request: Request):
    global automatic_since
    if request.headers.get("x-trener-local") != "1":
        raise HTTPException(403, "Usa el panel local.")
    with lock:
        set_automatic(None)
        VAULT.unlink(missing_ok=True)
        status.update(message="", results=[], paused=False)
    return face_status()


def poll_batch(db, account, deferred):
    since = datetime.fromisoformat(account["begin"])
    samples = pending_samples(db, since, 5, deferred)
    if not samples:
        return
    results = synchronize(db, account, samples, live=True)
    for item in results:
        event = item["event"]
        attempt = retry_counts.pop(event, 0) + 1
        item["attempt"] = attempt
        if item["incomplete"] and attempt < MAX_ATTEMPTS:
            retry_counts[event] = attempt
            item["outcome"] = "reintentando"
        elif item["outcome"] != "grupo_catalogado":
            deferred.add(event)
    status.update(message="Consulta automática completada.", results=results)


class HistoryReader:
    def __init__(self):
        self.session = self.key = self.expiry = None
        self.next_check = datetime.now(LIMA)

    def close(self):
        if self.session:
            self.session.close()
        self.session = None

    def check(self, db, account):
        now = datetime.now(LIMA)
        if now < self.next_check:
            return
        self.next_check = now + timedelta(seconds=18)
        key = gate_key()
        if not self.session or key != self.key or now >= self.expiry:
            self.close()
            self.session = ConsoleSession(CONSOLE, PIN)
            authenticate(self.session, account["username"], account["password"], CAMERA)
            self.key, self.expiry = key, now + timedelta(minutes=30)
        events = recent(self.session, now)
        catalog = read_catalog(self.session) if events else {}
        status["history"] = recover(db, events, str(CONSOLE), CAMERA, catalog,
                                    datetime.fromisoformat(account["begin"]), automatic_since, datetime.now(LIMA))


def poll(stop):
    reader = HistoryReader()
    deferred = set()
    next_retry = datetime.now(LIMA)
    while not stop.wait(10):
        if not VAULT.exists():
            reader.close()
            continue
        if not lock.acquire(blocking=False):
            continue
        try:
            if status["paused"]:
                if status["message"].startswith("Falló el transporte HTTPS") and datetime.now(LIMA) >= next_retry:
                    next_retry = datetime.now(LIMA) + timedelta(minutes=1)
                    with SessionLocal() as db:
                        try:
                            run_check(db, None)
                        except HTTPException:
                            pass  # run_check ya guardó la causa de la pausa.
                continue
            account = json.loads(protect_bytes(VAULT.read_bytes(), decrypt=True))
            with SessionLocal() as db:
                poll_batch(db, account, deferred)
                try:
                    reader.check(db, account)
                except Exception as exc:
                    reader.close()
                    if isinstance(exc, ProbeError) and ("HTTP 401" in str(exc) or "HTTP 403" in str(exc)
                                                       or "auth/login" in str(exc)):
                        raise
                    status["history"] = {"error": "Historial no disponible. Se reintentará."}
                    reader.next_check = datetime.now(LIMA) + timedelta(minutes=1)
        except (ProbeError, ReviewError) as error:
            status.update(message=str(error), paused=True)
        except Exception:
            status.update(message="Consulta interrumpida. Comprueba la configuración.", paused=True)
        finally:
            lock.release()
    reader.close()


@asynccontextmanager
async def lifespan(app):
    stop = Event()
    if get_settings().app_env == "development" and not app.dependency_overrides:
        restore_mode()
        Thread(target=poll, args=(stop,), daemon=True).start()
    try:
        yield
    finally:
        stop.set()
