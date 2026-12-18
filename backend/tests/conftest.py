import re
from uuid import uuid4

import psycopg
import pytest
from psycopg import sql
from sqlalchemy import create_engine, delete
from sqlalchemy.orm import sessionmaker
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.schema import CreateSchema, DropSchema

from app.config import get_settings
from app.db import Base
from app import models  # noqa: F401


@pytest.fixture(autouse=True)
def isolated_connector(tmp_path, monkeypatch):
    from app.integrations.unifi import face_connector
    monkeypatch.setattr(face_connector, "VAULT", tmp_path / "test.dpapi")
    monkeypatch.setattr(face_connector, "status", {"message": "", "results": [], "paused": False})
    monkeypatch.setattr(face_connector, "poll", lambda stop: None)
    monkeypatch.setattr(face_connector, "automatic_since", None)


@pytest.fixture(scope="session")
def test_engine():
    # Base dedicada. Nunca vaciar el catálogo usado por la aplicación.
    from sqlalchemy.engine import make_url
    url = make_url(get_settings().database_url).set(database="trener_lab_test")
    assert url.database == "trener_lab_test" and re.fullmatch(r"[a-z_]+", url.database)
    schema = f"pytest_{uuid4().hex}"
    engine = None
    try:
        with psycopg.connect(host=url.host, port=url.port, user=url.username, password=url.password,
                             dbname="postgres", autocommit=True, connect_timeout=5) as connection:
            if not connection.execute("SELECT 1 FROM pg_database WHERE datname = %s", (url.database,)).fetchone():
                connection.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(url.database)))
        engine = create_engine(url, pool_pre_ping=True, connect_args={"options": f"-csearch_path={schema}"})
        with engine.begin() as connection:
            connection.execute(CreateSchema(schema))
            Base.metadata.create_all(connection)
    except (psycopg.Error, SQLAlchemyError):
        if engine is not None:
            engine.dispose()
        # El traceback de psycopg puede mostrar conninfo/password. No propagarlo.
        raise RuntimeError("No se pudo preparar trener_lab_test. Revisa PostgreSQL, permisos de red y configuración local.") from None
    try:
        yield engine
    finally:
        try:
            with engine.begin() as connection:
                connection.execute(DropSchema(schema, cascade=True))
        finally:
            engine.dispose()


@pytest.fixture
def factory(test_engine):
    with test_engine.begin() as connection:
        for table in reversed(Base.metadata.sorted_tables):
            connection.execute(delete(table))
    return sessionmaker(bind=test_engine, expire_on_commit=False)

