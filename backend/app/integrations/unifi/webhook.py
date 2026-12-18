"""Entrada de red acotada. No montar la aplicación del laboratorio en este puerto."""
import asyncio
import base64
import binascii
import hashlib
import hmac
import json
import logging
from datetime import datetime, timezone
from ipaddress import IPv4Address, IPv4Network
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from starlette.requests import ClientDisconnect
from starlette.concurrency import run_in_threadpool

from ...config import Settings, get_settings
from ...db import get_db
from .models import WebhookReceipt

MAX_BODY_BYTES = 65536
BODY_TIMEOUT_SECONDS = 10
PILOT_NETWORKS = tuple(IPv4Network(cidr) for cidr in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))
WEBHOOK_PATH = "/integrations/unifi/protect/webhook"
logger = logging.getLogger("uvicorn.error")


def configured_token(settings: Settings) -> bytes:
    value = settings.unifi_webhook_token.get_secret_value() if settings.unifi_webhook_token else ""
    if not 32 <= len(value) <= 256 or any(not 33 <= ord(char) <= 126 for char in value):
        raise HTTPException(503, "Receptor no configurado: requiere un secreto de 32 a 256 caracteres ASCII visibles.")
    return value.encode("ascii")


def configured_trusted_ip(settings: Settings) -> str:
    value = settings.unifi_webhook_trusted_ip
    if not value:
        return ""
    try:
        address = IPv4Address(value)
        if settings.app_env == "development" and any(address in network for network in PILOT_NETWORKS):
            return str(address)
    except ValueError:
        pass
    raise HTTPException(503, "El modo sin token requiere desarrollo y una IPv4 privada concreta de Protect.")


def authorize(request: Request, settings: Settings = Depends(get_settings)) -> None:
    trusted_ip = configured_trusted_ip(settings)
    if trusted_ip:
        # El lanzador deshabilita proxy headers: solo cuenta el par de la conexión directa.
        if request.client is None or request.client.host != trusted_ip:
            raise HTTPException(403, "Origen no autorizado para el receptor de piloto.")
        return
    expected = configured_token(settings)
    values = request.headers.getlist("authorization")
    candidate = b""
    if len(values) == 1 and len(values[0]) <= 4096:
        scheme, _, credential = values[0].partition(" ")
        if scheme.lower() == "bearer":
            candidate = credential.encode("utf-8")
        elif scheme.lower() == "basic":
            try:
                decoded = base64.b64decode(credential, validate=True)
                username, separator, password = decoded.partition(b":")
                if separator and hmac.compare_digest(username, b"trener"):
                    candidate = password
            except (ValueError, binascii.Error):
                pass
    if not hmac.compare_digest(candidate, expected):
        raise HTTPException(401, "Autenticación del receptor requerida.", headers={
            "WWW-Authenticate": 'Bearer realm="trener-webhook", Basic realm="trener-webhook"'})


async def read_object(request: Request) -> tuple[bytes, str]:
    if request.headers.get("content-encoding", "identity").lower() != "identity":
        raise HTTPException(415, "No se acepta contenido comprimido.")
    media = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if media != "application/json":
        raise HTTPException(415, "Se requiere Content-Type: application/json.")
    lengths = request.headers.getlist("content-length")
    if len(lengths) > 1 or (lengths and (not lengths[0].isascii() or not lengths[0].isdigit())):
        raise HTTPException(400, "Content-Length inválido.")
    normalized_length = (lengths[0].lstrip("0") or "0") if lengths else None
    if normalized_length is not None and len(normalized_length) > 5:
        raise HTTPException(413, "El mensaje supera 64 KiB.")
    declared = int(normalized_length) if normalized_length is not None else None
    if declared is not None and declared > MAX_BODY_BYTES:
        raise HTTPException(413, "El mensaje supera 64 KiB.")
    body = bytearray()
    try:
        async with asyncio.timeout(BODY_TIMEOUT_SECONDS):
            async for chunk in request.stream():
                if len(body) + len(chunk) > MAX_BODY_BYTES:
                    raise HTTPException(413, "El mensaje supera 64 KiB.")
                body.extend(chunk)
    except TimeoutError:
        raise HTTPException(408, "Tiempo de recepción agotado.") from None
    except ClientDisconnect:
        raise HTTPException(400, "El emisor interrumpió el mensaje.") from None
    if declared is not None and declared != len(body):
        raise HTTPException(400, "La longitud no coincide con el cuerpo recibido.")

    def reject_constant(_: str):
        raise ValueError("JSON no finito")

    try:
        payload = json.loads(body.decode("utf-8"), parse_constant=reject_constant)
        if not isinstance(payload, dict):
            raise ValueError("Se requiere objeto")
    except (ValueError, UnicodeError, RecursionError):
        raise HTTPException(400, "Se requiere un objeto JSON válido codificado en UTF-8.") from None
    # Se conserva el mensaje original; no se inventan identidades, tiempos ni claves de deduplicación.
    return bytes(body), media


def create_app() -> FastAPI:
    receiver = FastAPI(title="Trener - Recepción UniFi", docs_url=None, redoc_url=None, openapi_url=None)

    @receiver.middleware("http")
    async def response_headers(request: Request, call_next):
        response = await call_next(request)
        if request.method == "POST" and request.url.path == WEBHOOK_PATH:
            logger.info("Webhook UniFi: origen=%s HTTP=%d", request.client.host if request.client else "desconocido",
                        response.status_code)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @receiver.exception_handler(SQLAlchemyError)
    async def unavailable(request: Request, exc: SQLAlchemyError):
        # No incluir SQL/parametros: podrían contener el cuerpo recibido.
        return JSONResponse(status_code=503, content={"detail": "No se confirmó el guardado: base de datos no disponible."})

    @receiver.get("/health")
    def health(settings: Settings = Depends(get_settings), db: Session = Depends(get_db)):
        if not configured_trusted_ip(settings):
            configured_token(settings)
        db.execute(select(WebhookReceipt.id).limit(1))
        return {"status": "ready", "purpose": "webhook_capture"}

    @receiver.post(WEBHOOK_PATH, status_code=202, dependencies=[Depends(authorize)])
    async def capture(request: Request, db: Session = Depends(get_db)):
        received_at = datetime.now(timezone.utc)
        raw_body, media = await read_object(request)
        receipt = WebhookReceipt(
            id=uuid4(), received_at=received_at,
            peer_address=request.client.host[:128] if request.client else None,
            content_type=media, byte_count=len(raw_body),
            body_sha256=hashlib.sha256(raw_body).hexdigest(), raw_body=raw_body,
        )
        def persist():
            db.add(receipt)
            db.commit()
        await run_in_threadpool(persist)
        return {"receipt_id": str(receipt.id), "stored": True, "status": "captured", "attendance_created": False}

    return receiver


app = create_app()
