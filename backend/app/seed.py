from datetime import datetime, time
from uuid import uuid4

from sqlalchemy.dialects.postgresql import insert

from .db import SessionLocal
from .config import get_settings
from .domain import LIMA
from .models import AttendanceSession, IdentityLink, Student

DEMO_STUDENTS = [
    ("DEMO-001", "Lucía Mendoza", "1.º Sec. · A", "demo-lucia", True),
    ("DEMO-002", "Mateo Salazar", "1.º Sec. · A", "demo-mateo", True),
    ("DEMO-003", "Valentina Torres", "2.º Sec. · B", "demo-valentina", True),
    ("DEMO-004", "Sebastián Rojas", "2.º Sec. · B", "demo-sebastian", True),
    ("DEMO-005", "Camila Herrera", "3.º Sec. · A", "demo-camila", True),
    ("DEMO-006", "Diego Castillo", "3.º Sec. · A", "demo-diego", True),
    ("DEMO-007", "Sofía Vargas", "4.º Sec. · B", "demo-sofia", True),
    ("DEMO-008", "Nicolás Paredes", "4.º Sec. · B", "demo-nicolas", True),
    ("DEMO-009", "Emma Flores", "5.º Sec. · A", "demo-emma", True),
    ("DEMO-010", "Tomás Medina", "5.º Sec. · A", "demo-tomas", False),
]


def seed_demo():
    """Idempotente: agregar ejemplos no borra observaciones ni asistencias."""
    if get_settings().app_env != "development" or not get_settings().allow_simulator:
        raise RuntimeError("El catálogo ficticio solo puede cargarse en desarrollo")
    with SessionLocal.begin() as db:
        for code, name, section, ref, active in DEMO_STUDENTS:
            student_id = db.execute(insert(Student).values(id=uuid4(), code=code, name=name, section=section, active=active)
                                    .on_conflict_do_update(index_elements=[Student.code], set_={"code": code})
                                    .returning(Student.id)).scalar_one()
            db.execute(insert(IdentityLink).values(external_ref=ref, student_id=student_id).on_conflict_do_nothing())
        db.execute(insert(AttendanceSession).values(
            id=uuid4(), school_date=datetime.now(LIMA).date(), opens_at=time(7),
            on_time_until=time(8), closes_at=time(10), rule_version="demo-v1",
        ).on_conflict_do_nothing(constraint="uq_session_school_date"))


if __name__ == "__main__":
    seed_demo()
    print("Catálogo ficticio disponible. Ventana de EJEMPLO: 07:00–10:00; puntual hasta 08:00, America/Lima.")

