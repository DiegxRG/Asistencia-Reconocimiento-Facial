"""Diagnóstico separado de la API privada. No modifica Protect ni TRENER."""

import argparse
from collections import Counter
from dataclasses import dataclass
from datetime import datetime
from getpass import GetPassWarning, getpass
from hashlib import sha256
from hmac import compare_digest, digest
from http.client import HTTPSConnection, HTTPException
from http.cookiejar import CookieJar
from ipaddress import IPv4Address, ip_network
import json
import re
import ssl
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import (
    HTTPCookieProcessor, HTTPRedirectHandler, HTTPSHandler, ProxyHandler, Request, build_opener,
)
from uuid import UUID
from warnings import catch_warnings, simplefilter

from sqlalchemy.exc import SQLAlchemyError

from ...db import SessionLocal
from ...domain import LIMA
from .models import WebhookReceipt
from .pilot_review import ReviewedDetection, ReviewError, received_detection

LOGIN = "/api/auth/login"
CAMERAS = "/proxy/protect/api/cameras"
CATALOG = "/proxy/protect/api/recognition/face/groups"
HISTORY = "/proxy/protect/api/detection-search"
CATALOG_PAGE_SIZE = 100
WINDOW_MS = 20_000
RESPONSE_LIMIT = 2 * 1024 * 1024
AUTH_NAMES = {"TOKEN", "UOS_TOKEN"}


class ProbeError(ValueError):
    pass


def login_failure(error):
    # UniFi puede incluir correos, autenticadores y tokens junto al código.
    if error.code == 429:
        return "UniFi limitó los intentos de inicio de sesión. Espera antes de volver a probar."
    try:
        body = error.read(65537)
        payload = json.loads(body) if len(body) <= 65536 else None
    except (ValueError, RecursionError, OSError, HTTPException):
        payload = None
    if isinstance(payload, dict):
        data = payload.get("data")
        if payload.get("code") == "MFA_AUTH_REQUIRED" or (isinstance(data, dict) and data.get("required") == "2fa"):
            return "UniFi exige un segundo factor (MFA) para esta cuenta. Se detuvo el inicio de sesión."
        if payload.get("code") == "AUTHENTICATION_FAILED_LIMIT_REACHED":
            return "UniFi limitó los intentos de inicio de sesión. Espera antes de volver a probar."
    return "UniFi rechazó el inicio de sesión. La respuesta no permite determinar la causa."


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def secure_connection(pin):
    context = ssl.create_default_context()
    if pin is not None:
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE

    class ConsoleConnection(HTTPSConnection):
        def connect(self):
            super().connect()
            # Comprueba el certificado de esta misma conexión antes de enviar HTTP.
            if pin is not None and not compare_digest(sha256(self.sock.getpeercert(binary_form=True)).hexdigest(), pin):
                self.close()
                raise ssl.SSLError("El certificado no coincide con la huella verificada.")

    return context, ConsoleConnection


class ConsoleHTTPSHandler(HTTPSHandler):
    def __init__(self, context, connection):
        super().__init__(context=context)
        self.context = context
        self.connection = connection

    def https_open(self, request):
        return self.do_open(self.connection, request, context=self.context)


class ConsoleSession:
    def __init__(self, console, pin):
        self.console = console
        self.origin = f"https://{console}"
        self.context, self.connection = secure_connection(pin)
        self.cookies = CookieJar()
        self.opener = build_opener(
            ProxyHandler({}), NoRedirect(), ConsoleHTTPSHandler(self.context, self.connection),
            HTTPCookieProcessor(self.cookies),
        )
        self.csrf = None

    def verify_tls(self):
        connection = self.connection(str(self.console), timeout=6, context=self.context)
        try:
            connection.connect()
        finally:
            connection.close()

    def request(self, path, *, login=None, query=None):
        method = "POST" if path == LOGIN else "GET"
        if path not in {LOGIN, CAMERAS, CATALOG, HISTORY} or (path == LOGIN) != (login is not None):
            raise ProbeError("La petición no pertenece a las operaciones del diagnóstico.")
        headers = {"Accept": "application/json"}
        if login is not None:
            headers["Content-Type"] = "application/json"
        if self.csrf:
            headers["X-CSRF-Token"] = self.csrf
        suffix = f"?{urlencode(query, doseq=True)}" if query else ""
        request = Request(
            self.origin + path + suffix, method=method, headers=headers,
            data=json.dumps(login).encode("utf-8") if login is not None else None,
        )
        try:
            with self.opener.open(request, timeout=10) as response:
                print(f"{method} {path} -> HTTP {response.status}", flush=True)
                if path == LOGIN:
                    if response.status != 200 or not (AUTH_NAMES & {item.name for item in self.cookies if item.value}):
                        raise ProbeError("El inicio de sesión no devolvió una cookie válida para esta consola.")
                    self.csrf = response.headers.get("x-csrf-token")
                    return None
                if response.status != 200 or response.headers.get_content_type() != "application/json":
                    raise ProbeError(f"{path} devolvió un formato no reconocido.")
                body = response.read(RESPONSE_LIMIT + 1)
        except HTTPError as error:
            code = error.code
            print(f"{method} {path} -> HTTP {code}", flush=True)
            with error:
                if 300 <= code < 400:
                    detail = "Redirección rechazada."
                elif path == LOGIN:
                    detail = login_failure(error)
                elif code in (401, 403):
                    detail = "Consulta rechazada con la sesión propia. Revisa la vigencia o los permisos de esta ruta."
                else:
                    detail = "Comprueba la disponibilidad de la ruta en la versión instalada."
            raise ProbeError(f"{path} · HTTP {code}. {detail}") from None
        except (URLError, OSError, HTTPException):
            raise ProbeError(f"Falló el transporte HTTPS durante {method} {path}.") from None
        if len(body) > RESPONSE_LIMIT:
            raise ProbeError(f"{path} superó el límite de respuesta.")
        try:
            return json.loads(body)
        except (ValueError, RecursionError):
            raise ProbeError(f"{path} no devolvió JSON compatible.") from None

    def close(self):
        self.cookies.clear()
        self.csrf = None


@dataclass(frozen=True)
class Sample:
    receipt: UUID
    event: UUID
    start_ms: int


def rows(payload, key, context):
    items = payload.get(key) if isinstance(payload, dict) else None
    if not isinstance(items, list) or any(not isinstance(item, dict) for item in items):
        raise ProbeError(f"Esquema incompatible en {context}.")
    return items


def exact_id(item):
    value = item.get("id") if isinstance(item, dict) else None
    return value if isinstance(value, str) and value and value == value.strip() else None


def compare_sample(history, sample, camera, catalog, alias):
    summary = {"recepcion": str(sample.receipt), "evento": str(sample.event)}
    matching = [item for item in rows(history, "events", "historial") if item.get("id") == str(sample.event)]
    if not matching:
        return dict(summary, resultado="evento_fuera_de_la_respuesta")
    if len(matching) != 1 or (matching[0].get("camera"), matching[0].get("start")) != (camera, sample.start_ms):
        return dict(summary, resultado="evento_inconsistente")

    thumbnails = rows(matching[0].get("metadata"), "detectedThumbnails", "miniaturas del evento")
    if any(not isinstance(item.get("type"), str) for item in thumbnails):
        raise ProbeError("El historial devolvió una miniatura sin tipo reconocido.")
    faces = [item for item in thumbnails if item["type"] == "face"]
    groups = [exact_id(item.get("group")) for item in faces]
    distinct = sorted({group for group in groups if group is not None})
    verified = len(distinct) == 1 and None not in groups and catalog[distinct[0]] == 1
    return dict(
        summary, resultado="grupo_catalogado" if verified else "requiere_revision", rostros=len(faces),
        rostros_sin_id=groups.count(None),
        grupos=[{"alias": alias(group), "apariciones_en_catalogo": catalog[group]} for group in distinct],
    )


def group_aliases(console, key):
    aliases = {}

    def alias(group):
        if key is not None:
            value = digest(key, f"{console}\x00{group}".encode(), "sha256").hex()[:24]
            return f"G-{value}"
        if group not in aliases:
            aliases[group] = f"G-{len(aliases) + 1}"
        return aliases[group]

    return alias


def authenticate(session, username, password, camera):
    session.request(LOGIN, login={"username": username, "password": password, "rememberMe": False})
    inventory = session.request(CAMERAS)
    if not isinstance(inventory, list) or not any(exact_id(item) == camera for item in inventory):
        raise ProbeError("La sesión no devuelve la G6 Turret indicada en el inventario privado.")


def read_catalog(session):
    payload = session.request(CATALOG, query={
        "labels": ["groupType:known,groupType:interest", "groupType:known,groupType:interest,groupType:degraded"],
        "orderBy": "name", "orderDirection": "asc", "pageSize": CATALOG_PAGE_SIZE,
    })
    ids = [exact_id(item) for item in rows(payload, "groups", "catálogo")]
    if None in ids:
        raise ProbeError("El catálogo contiene un grupo sin ID válido.")
    return Counter(ids)


def read_history(session, sample):
    return session.request(HISTORY, query={
        "labels": "smartDetectType:face", "excludeMotion": "true", "orderDirection": "DESC",
        "start": sample.start_ms - WINDOW_MS, "end": sample.start_ms + WINDOW_MS,
    })


def run_probe(session, username, password, camera, samples, key=None):
    authenticate(session, username, password, camera)
    alias = group_aliases(session.console, key)
    catalog = None
    try:
        catalog = read_catalog(session)
        print(json.dumps({"grupos_en_pagina": catalog.total(), "limite_solicitado": CATALOG_PAGE_SIZE}))
    except ProbeError as error:
        print(error)
    verified = catalog is not None
    for sample in samples:
        try:
            payload = read_history(session, sample)
            result = compare_sample(payload, sample, camera, catalog or Counter(), alias)
            if catalog is None:
                result["catalogo_disponible"] = False
            print(json.dumps(result), flush=True)
            verified &= result["resultado"] == "grupo_catalogado"
        except ProbeError as error:
            print(error)
            verified = False
    return verified


def sample_pair(value):
    try:
        receipt, event = value.split(":")
        return UUID(receipt), UUID(event)
    except ValueError:
        raise argparse.ArgumentTypeError("usa UUID_DE_RECEPCIÓN:UUID_DE_EVENTO") from None


def hex_digest(value):
    value = value.replace(":", "").strip().lower()
    if not re.fullmatch(r"[0-9a-f]{64}", value):
        raise ValueError("Se necesitan 64 dígitos hexadecimales SHA-256.")
    return value


def local_samples(console, camera, pairs):
    with SessionLocal() as db:
        samples = []
        for receipt_id, event_id in pairs:
            receipt = db.get(WebhookReceipt, receipt_id)
            if receipt is None:
                raise ProbeError("Una de las recepciones solicitadas no se encontró en PostgreSQL.")
            source = ReviewedDetection(receipt_id, event_id, console, camera, 0)
            detected_at = received_detection(receipt, source)
            samples.append(Sample(receipt_id, event_id, round(detected_at.timestamp() * 1000)))
        return samples


def main():
    parser = argparse.ArgumentParser(description="Prueba autorizada, de solo lectura, del ID facial nativo.")
    parser.add_argument("--console", type=IPv4Address, required=True)
    parser.add_argument("--camera", required=True)
    parser.add_argument("--sample", action="append", type=sample_pair, required=True, metavar="RECEPCIÓN:EVENTO")
    parser.add_argument("--tls-sha256", help="Huella SHA-256 pública, cotejada desde la consola autorizada")
    parser.add_argument("--compare-runs", action="store_true", help="Pedir una clave local para aliases estables")
    args = parser.parse_args()
    if len(args.sample) > 10 or len(set(args.sample)) != len(args.sample):
        parser.error("Indica hasta diez muestras de recepciones distintas.")
    if not any(args.console in ip_network(cidr) for cidr in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")):
        parser.error("Indica la IPv4 LAN verificada de la consola UniFi.")

    session = None
    try:
        pin = hex_digest(args.tls_sha256) if args.tls_sha256 else None
        samples = local_samples(args.console, args.camera, args.sample)
        print(f"Consola https://{args.console} | G6 {args.camera} | {datetime.now(LIMA).isoformat()}", flush=True)
        session = ConsoleSession(args.console, pin)
        session.verify_tls()
        print("Certificado verificado. Usa la cuenta dedicada local de UniFi OS.", flush=True)
        with catch_warnings():
            simplefilter("error", GetPassWarning)
            username = getpass("Usuario local dedicado (entrada oculta): ").strip()
            password = getpass("Contraseña local (entrada oculta): ")
            key = bytes.fromhex(hex_digest(getpass("Clave privada de comparación (entrada oculta): "))) if args.compare_runs else None
        if not username or not password:
            raise ProbeError("La cuenta local requiere usuario y contraseña.")
        success = run_probe(session, username, password, args.camera, samples, key)
        print("VALIDADA: consultas autorizadas y grupo cotejado." if success else
              "PENDIENTE: falta confirmar la consulta o la coincidencia inequívoca.")
        return 0 if success else 2
    except (EOFError, KeyboardInterrupt, GetPassWarning):
        print("Diagnóstico cancelado. Se requiere una terminal local con entrada oculta.")
    except ssl.SSLError:
        print("No se verificó el certificado. Coteja la huella SHA-256 de la consola antes de introducir credenciales.")
    except (OSError, HTTPException):
        print("No se completó la conexión HTTPS. Comprueba Teleport, destino y certificado.")
    except SQLAlchemyError:
        print("No se pudo leer la recepción de PostgreSQL.")
    except (ProbeError, ReviewError) as error:
        print(error)
    except ValueError:
        print("La huella o la clave de comparación debe contener 64 dígitos hexadecimales.")
    finally:
        if session is not None:
            session.close()
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
