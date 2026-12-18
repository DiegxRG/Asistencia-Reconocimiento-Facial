from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import DateTime, Index, Integer, JSON, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from ...db import Base


class ConnectionCheck(Base):
    __tablename__ = "unifi_connection_checks"
    __table_args__ = (Index("ix_unifi_check_config_time", "config_fingerprint", "checked_at", "id"),)
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    config_fingerprint: Mapped[str] = mapped_column(String(64))
    console_url: Mapped[str] = mapped_column(String(512))
    checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    outcome: Mapped[str] = mapped_column(String(40))
    duration_ms: Mapped[int] = mapped_column(Integer)
    protect_version: Mapped[str | None] = mapped_column(String(80), nullable=True)
    cameras: Mapped[list] = mapped_column(JSON, default=list)
