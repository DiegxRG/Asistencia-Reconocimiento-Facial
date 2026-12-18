"""Registra el cotejo manual de una detección de Protect con su recepción."""

import argparse
import json
import re
from dataclasses import dataclass
from datetime import datetime, timedelta
from getpass import GetPassWarning, getpass
from ipaddress import IPv4Address
from urllib.parse import urlsplit
from uuid import UUID
from warnings import catch_warnings, simplefilter

from sqlalchemy import and_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from ...config import get_settings
from ...db import SessionLocal
from ...domain import LIMA
from ...pilot_models import PilotEnrollment, PilotProtectLink, PilotProtectSuggestion
from .models import WebhookReceipt


class ReviewError(ValueError):
    pass


@dataclass(frozen=True)
class ReviewedDetection:
    receipt_id: UUID
    event_id: UUID
    console: IPv4Address
    camera_id: str
    group_count: int
    group_id: str | None = None  # Solo si el catálogo confirma un único grupo inequívoco.
    student_code: str | None = None


def received_detection(receipt: WebhookReceipt, review: ReviewedDetection) -> datetime:
    try:
        alarm = json.loads(receipt.raw_body)["alarm"]
        local_link = urlsplit(alarm["eventLocalLink"])
        if local_link.scheme != "https" or local_link.hostname != str(review.console):
            raise ReviewError("La recepción indica otra consola.")
        starts = set()
        for trigger in alarm["triggers"]:
            if trigger["key"] != "face_known" or trigger["eventId"] != str(review.event_id):
                continue
            event = trigger["sourceEvent"]
            if event["id"] != str(review.event_id) or event["camera"] != review.camera_id:
                raise ReviewError("El evento o la cámara difiere de la recepción.")
            if type(event["start"]) is not int:
                raise TypeError
            starts.add(event["start"])
        if len(starts) == 1:
            detected_at = datetime.fromtimestamp(starts.pop() / 1000, tz=LIMA)
            if detected_at <= datetime.now(LIMA) and detected_at <= receipt.received_at + timedelta(seconds=1):
                return detected_at
    except ReviewError:
        raise
    except (KeyError, ValueError, TypeError, AttributeError, OSError, OverflowError):
        pass
    raise ReviewError("La recepción no contiene un reconocimiento real compatible con la revisión.")


def stage_review(db: Session, review: ReviewedDetection) -> PilotProtectSuggestion:
    if review.group_count < 0 or (review.group_id is not None and (
        review.group_count != 1 or not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", review.group_id)
    )):
        raise ReviewError("Comprueba la cantidad de grupos y el identificador del catálogo.")
    if review.student_code and (not review.group_id or not re.fullmatch(r"[A-Z0-9-]{1,30}", review.student_code)):
        raise ReviewError("Para vincular un participante se requiere un grupo verificado y un código válido.")

    receipt = db.get(WebhookReceipt, review.receipt_id)
    if receipt is None:
        raise ReviewError("No se encontró la recepción en PostgreSQL.")
    detected_at = received_detection(receipt, review)
    from ...pilot_models import last_reset
    school_date = detected_at.date()
    cutoff = last_reset(db, school_date)
    if cutoff and detected_at <= cutoff:
        raise ReviewError("La detección pertenece a una ronda anterior.")
    console = str(review.console)
    reason = None
    if review.group_id is None:
        reason = "multiple_groups" if review.group_count > 1 else "unverified"
    db.execute(insert(PilotProtectSuggestion).values(
        receipt_id=receipt.id, console=console, event_id=review.event_id, detected_at=detected_at,
        school_date=school_date, group_id=review.group_id, review_reason=reason,
    ).on_conflict_do_nothing())
    suggestion = db.scalar(select(PilotProtectSuggestion).where(
        PilotProtectSuggestion.console == console, PilotProtectSuggestion.event_id == review.event_id,
        PilotProtectSuggestion.receipt_id.is_not(None),
    ))
    if suggestion is None or (suggestion.detected_at, suggestion.group_id, suggestion.review_reason) != (
        detected_at, review.group_id, reason,
    ):
        raise ReviewError("La revisión difiere de la evidencia ya registrada. Comprueba el evento original.")

    if review.student_code:
        enrolled = db.scalar(select(PilotEnrollment.student_code).where(
            PilotEnrollment.student_code == review.student_code, PilotEnrollment.valid_from <= school_date,
            school_date < PilotEnrollment.valid_until,
        ).limit(1))
        if enrolled is None:
            raise ReviewError("El participante debe tener matrícula vigente el día de la detección.")
        db.execute(insert(PilotProtectLink).values(
            console=console, group_id=review.group_id, student_code=review.student_code,
        ).on_conflict_do_nothing())
        link = db.get(PilotProtectLink, (console, review.group_id))
        if link.student_code != review.student_code:
            raise ReviewError("Ese grupo ya está asociado a otro participante.")
    return suggestion


def suggestions_with_links():
    return select(PilotProtectSuggestion, PilotProtectLink.student_code).outerjoin(
        PilotProtectLink, and_(PilotProtectLink.console == PilotProtectSuggestion.console,
                               PilotProtectLink.group_id == PilotProtectSuggestion.group_id),
    )


def main():
    parser = argparse.ArgumentParser(description="Incorporar una revisión manual de Protect sin guardar un ingreso.")
    parser.add_argument("--receipt", type=UUID, required=True)
    parser.add_argument("--event", type=UUID, required=True)
    parser.add_argument("--console", type=IPv4Address, required=True, help="IPv4 LAN verificada de la consola")
    parser.add_argument("--camera", required=True, help="ID de inventario de la cámara")
    args = parser.parse_args()
    if get_settings().app_env != "development":
        parser.exit(1, "La revisión manual solo está disponible en el piloto de desarrollo.\n")
    try:
        group_count = int(input("Cantidad de group.id distintos observados en este evento: "))
        group_id, student_code = None, None
        if group_count == 1 and input(
            "¿Hay un único grupo inequívoco para el aviso y su ID coincide exactamente con el catálogo? [s/N]: "
        ).strip().lower() == "s":
            with catch_warnings():
                simplefilter("error", GetPassWarning)
                group_id = getpass("group.id cotejado (entrada oculta): ").strip()
            student_code = input("Código del adulto autorizado (vacío para usar un vínculo existente): ").strip() or None
        with SessionLocal() as db:
            suggestion = stage_review(db, ReviewedDetection(
                args.receipt, args.event, args.console, args.camera, group_count, group_id, student_code,
            ))
            day = suggestion.school_date
            db.commit()
        print(f"Revisión guardada. Abre Ingreso de hoy para la jornada {day:%d/%m/%Y} y actualiza la página.")
    except ReviewError as error:
        parser.exit(1, f"No se guardó la revisión. {error}\n")
    except ValueError:
        parser.exit(1, "No se guardó la revisión. Comprueba la cantidad de grupos ingresada.\n")
    except SQLAlchemyError:
        parser.exit(1, "No se guardó la revisión. Comprueba PostgreSQL y las migraciones.\n")
    except (EOFError, KeyboardInterrupt, GetPassWarning):
        parser.exit(1, "No se guardó la revisión. Usa una terminal local interactiva.\n")


if __name__ == "__main__":
    main()
