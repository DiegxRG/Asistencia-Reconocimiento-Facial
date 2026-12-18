from alembic import context
from sqlalchemy import create_engine, pool
from sqlalchemy.exc import SQLAlchemyError

from app.config import get_settings
from app.db import Base
from app import models  # noqa: F401: registra las tablas en el metadata.

target_metadata = Base.metadata

if context.is_offline_mode():
    context.configure(url=get_settings().database_url, target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()
else:
    engine = create_engine(get_settings().database_url, poolclass=pool.NullPool)
    try:
        with engine.connect() as connection:
            context.configure(connection=connection, target_metadata=target_metadata)
            with context.begin_transaction():
                context.run_migrations()
    except SQLAlchemyError as exc:
        raise RuntimeError(f"No se completó la migración ({type(exc).__name__}). Revisa PostgreSQL y configuración; se omiten parámetros sensibles.") from None
    finally:
        engine.dispose()

