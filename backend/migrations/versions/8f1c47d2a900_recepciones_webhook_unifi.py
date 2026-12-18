"""Recepciones autenticadas UniFi, independientes de asistencia y simulación."""
from alembic import op
import sqlalchemy as sa

revision = "8f1c47d2a900"
down_revision = "327f04cdfe55"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("unifi_webhook_receipts",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("peer_address", sa.String(128), nullable=True),
        sa.Column("content_type", sa.String(80), nullable=False),
        sa.Column("byte_count", sa.Integer(), nullable=False),
        sa.Column("body_sha256", sa.String(64), nullable=False),
        sa.Column("raw_body", sa.LargeBinary(), nullable=False),
        sa.CheckConstraint("byte_count > 0 AND byte_count <= 65536", name="ck_unifi_receipt_size"),
        sa.PrimaryKeyConstraint("id"))
    op.create_index("ix_unifi_receipt_received", "unifi_webhook_receipts", ["received_at", "id"])
    op.create_index("ix_unifi_receipt_digest", "unifi_webhook_receipts", ["body_sha256"])


def downgrade():
    op.drop_index("ix_unifi_receipt_digest", table_name="unifi_webhook_receipts")
    op.drop_index("ix_unifi_receipt_received", table_name="unifi_webhook_receipts")
    op.drop_table("unifi_webhook_receipts")
