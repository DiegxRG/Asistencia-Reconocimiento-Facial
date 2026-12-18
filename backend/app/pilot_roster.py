"""Importación aditiva y transaccional del padrón local de ensayo."""

import csv
import io
import re
from collections import Counter, defaultdict
from dataclasses import asdict, dataclass
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert

from .pilot_ingress import DB, require_local_pilot
from .pilot_models import PilotEnrollment, PilotStudent

MAX_CSV_BYTES = 512 * 1024
MAX_ROWS = 1000
ROSTER_PATH = "/api/pilot/roster"
HEADERS = ("codigo", "nombre", "grupo", "vigente_desde", "vigente_hasta")
router = APIRouter(prefix=ROSTER_PATH, tags=["Padrón del piloto"], dependencies=[Depends(require_local_pilot)])


@dataclass(frozen=True)
class RosterRow:
    line: int
    code: str
    name: str
    section: str
    valid_from: date
    valid_until: date


async def read_csv_body(request: Request) -> str:
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "text/csv":
        raise HTTPException(415, "Envía un archivo CSV en UTF-8.")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_CSV_BYTES:
            raise HTTPException(413, "El CSV supera 512 KiB.")
        body.extend(chunk)
    try:
        return body.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(422, "Guarda el archivo como CSV UTF-8.") from None


def parse_date(value: str) -> date:
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError
    return date.fromisoformat(value)


def parse_roster(content: str) -> tuple[list[RosterRow], list[dict]]:
    first = content.split("\n", 1)[0]
    delimiter = ";" if first.count(";") > first.count(",") else ","
    reader = csv.reader(io.StringIO(content, newline=""), delimiter=delimiter, strict=True)
    rows, issues = [], []
    try:
        if tuple(next(reader, ())) != HEADERS:
            raise HTTPException(422, "Encabezado esperado: " + ", ".join(HEADERS) + ".")
        for index, cells in enumerate(reader, start=1):
            if index > MAX_ROWS:
                raise HTTPException(413, "El CSV admite hasta 1000 filas por archivo.")
            if not cells:
                continue
            if len(cells) != len(HEADERS):
                issues.append({"line": reader.line_num, "message": "Se esperaban cinco columnas."})
                continue
            code, name, section, start, end = (value.strip() for value in cells)
            code = code.upper()
            if not re.fullmatch(r"[A-Z0-9-]{1,30}", code):
                issues.append({"line": reader.line_num, "message": "Código inválido: usa letras, números o guiones."})
                continue
            if (not 1 <= len(name) <= 120 or not 1 <= len(section) <= 50
                    or any(not char.isprintable() for char in name + section)):
                issues.append({"line": reader.line_num, "message": "Revisa nombre y grupo. Ambos son obligatorios."})
                continue
            try:
                valid_from, valid_until = parse_date(start), parse_date(end)
                if valid_from >= valid_until:
                    raise ValueError
            except ValueError:
                issues.append({"line": reader.line_num, "message": "Fechas AAAA-MM-DD; la fecha final debe ser posterior al inicio."})
                continue
            rows.append(RosterRow(reader.line_num, code, name, section, valid_from, valid_until))
    except csv.Error:
        raise HTTPException(422, f"CSV inválido cerca de la línea {reader.line_num}.") from None
    if not rows and not issues:
        raise HTTPException(422, "El CSV no contiene registros.")
    return rows, issues


def roster_plan(db: DB, rows: list[RosterRow], issues: list[dict]) -> tuple[list[dict], list[RosterRow]]:
    counts = Counter(row.code for row in rows)
    students = {row.code: row for row in db.scalars(select(PilotStudent).where(PilotStudent.code.in_(counts)))}
    periods = defaultdict(list)
    for period in db.scalars(select(PilotEnrollment).where(PilotEnrollment.student_code.in_(counts))):
        periods[period.student_code].append((period.valid_from, period.valid_until))

    preview, pending = [], []
    for row in rows:
        student = students.get(row.code)
        known = periods[row.code]
        action = "add_enrollment" if student else "add_student"
        conflict = None
        if counts[row.code] > 1:
            conflict = "Código repetido en el mismo archivo."
        elif student and (student.name, student.section) != (row.name, row.section):
            conflict = "El código ya existe con otro nombre o grupo."
        elif (row.valid_from, row.valid_until) in known:
            action = "unchanged"
        elif any(row.valid_from < end and start < row.valid_until for start, end in known):
            conflict = "El período se superpone con una matrícula existente."
        if conflict:
            issues.append({"line": row.line, "message": conflict})
            action = "conflict"
        elif action != "unchanged":
            pending.append(row)
        preview.append({**asdict(row), "action": action})
    return preview, pending


CsvBody = Annotated[str, Depends(read_csv_body)]


@router.post("/preview")
def preview_roster(content: CsvBody, db: DB):
    rows, issues = parse_roster(content)
    preview, _ = roster_plan(db, rows, issues)
    return {"rows": preview, "issues": issues}


@router.post("/import")
def import_roster(content: CsvBody, db: DB):
    rows, issues = parse_roster(content)
    # Dos importaciones no deben validar simultáneamente los mismos códigos.
    db.execute(text("SELECT pg_advisory_xact_lock(3717040926)"))
    preview, pending = roster_plan(db, rows, issues)
    if issues:
        raise HTTPException(409, "El padrón tiene conflictos. Revisa la vista previa de nuevo.")
    new_codes = {item["code"] for item in preview if item["action"] == "add_student"}
    if new_codes:
        db.execute(insert(PilotStudent).values([
            {"code": row.code, "name": row.name, "section": row.section} for row in pending if row.code in new_codes
        ]))
    if pending:
        db.execute(insert(PilotEnrollment).values([
            {"student_code": row.code, "valid_from": row.valid_from, "valid_until": row.valid_until} for row in pending
        ]))
    db.commit()
    return {"added_students": len(new_codes), "added_enrollments": len(pending), "unchanged": len(rows) - len(pending)}
