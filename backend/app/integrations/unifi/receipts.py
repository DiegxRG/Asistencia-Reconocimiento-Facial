"""Inspección local; no hay un endpoint de lectura expuesto en el receptor."""
import argparse
import json
from datetime import timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from ...db import SessionLocal
from .models import WebhookReceipt


def main():
    parser = argparse.ArgumentParser(description="Consultar recepciones UniFi desde esta computadora.")
    parser.add_argument("--limit", type=int, default=10)
    parser.add_argument("--id", type=UUID, help="Mostrar el cuerpo JSON de una recepción concreta.")
    arguments = parser.parse_args()
    if not 1 <= arguments.limit <= 100:
        parser.error("--limit debe estar entre 1 y 100")
    try:
        with SessionLocal() as db:
            if arguments.id:
                receipt = db.get(WebhookReceipt, arguments.id)
                if not receipt:
                    parser.exit(1, "Recepción no encontrada.\n")
                print(json.dumps(json.loads(receipt.raw_body.decode("utf-8")), ensure_ascii=True, indent=2))
            else:
                receipts = db.scalars(select(WebhookReceipt).order_by(
                    WebhookReceipt.received_at.desc(), WebhookReceipt.id.desc()).limit(arguments.limit))
                result = [{"id": str(item.id), "received_at": item.received_at.astimezone(timezone.utc).isoformat(),
                           "peer": item.peer_address, "bytes": item.byte_count, "sha256": item.body_sha256}
                          for item in receipts]
                print(json.dumps(result, ensure_ascii=True, indent=2))
    except SQLAlchemyError:
        parser.exit(1, "No se pudo consultar PostgreSQL. Revisa conexión y migraciones; no se muestran datos sensibles del error.\n")


if __name__ == "__main__":
    main()
