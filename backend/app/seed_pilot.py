"""Carga idempotente del padrón ficticio para el año del piloto."""

from datetime import date

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from .config import get_settings
from .db import SessionLocal
from .pilot_ingress import now_lima
from .pilot_models import PilotEnrollment, PilotStudent

ROSTER = (
    ("DEMO-001", "Ana Prueba", "5.º A · Secundaria"),
    ("DEMO-002", "Bruno Prueba", "5.º A · Secundaria"),
    ("DEMO-003", "Carla Prueba", "5.º B · Secundaria"),
    ("DEMO-004", "Dante Prueba", "5.º B · Secundaria"),
    ("DEMO-005", "Elena Prueba", "5.º B · Secundaria"),
)


def seed_pilot(db: Session, today: date) -> None:
    demo_codes = {code for code, *_ in ROSTER}
    if db.scalar(select(PilotStudent.code).where(PilotStudent.code.not_in(demo_codes)).limit(1)) is not None:
        return
    start = date(today.year, 1, 1)
    end = date(today.year + 1, 1, 1)
    db.execute(insert(PilotStudent).values([
        {"code": code, "name": name, "section": section} for code, name, section in ROSTER
    ]).on_conflict_do_nothing())
    db.execute(insert(PilotEnrollment).values([
        {"student_code": code, "valid_from": start, "valid_until": end} for code, *_ in ROSTER[:-1]
    ] + [{"student_code": ROSTER[-1][0], "valid_from": date(today.year - 1, 1, 1), "valid_until": start}])
        .on_conflict_do_nothing())
    db.commit()


def main() -> None:
    if get_settings().app_env != "development":
        return
    try:
        with SessionLocal() as db:
            seed_pilot(db, now_lima().date())
    except SQLAlchemyError:
        raise SystemExit("No se pudo cargar el padrón del piloto. Revisa PostgreSQL y las migraciones.") from None


if __name__ == "__main__":
    main()
