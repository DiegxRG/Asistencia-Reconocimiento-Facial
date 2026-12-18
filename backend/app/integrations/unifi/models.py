from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, DateTime, Index, Integer, LargeBinary, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from ...db import Base


class WebhookReceipt(Base):
    """Una entrega autenticada; no equivale a identidad, observación normalizada o asistencia."""

    __tablename__ = "unifi_webhook_receipts"
    __table_args__ = (
        CheckConstraint("byte_count > 0 AND byte_count <= 65536", name="ck_unifi_receipt_size"),
        Index("ix_unifi_receipt_received", "received_at", "id"),
        Index("ix_unifi_receipt_digest", "body_sha256"),
    )
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    peer_address: Mapped[str | None] = mapped_column(String(128), nullable=True)
    content_type: Mapped[str] = mapped_column(String(80))
    byte_count: Mapped[int] = mapped_column(Integer)
    body_sha256: Mapped[str] = mapped_column(String(64))
    raw_body: Mapped[bytes] = mapped_column(LargeBinary)
