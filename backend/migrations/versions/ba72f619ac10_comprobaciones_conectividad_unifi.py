"""Comprobaciones saneadas de conectividad; ninguna credencial en esta tabla."""
from alembic import op
import sqlalchemy as sa

revision = "ba72f619ac10"
down_revision = "8f1c47d2a900"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("unifi_connection_checks",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("config_fingerprint", sa.String(64), nullable=False),
        sa.Column("console_url", sa.String(512), nullable=False),
        sa.Column("checked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("outcome", sa.String(40), nullable=False),
        sa.Column("duration_ms", sa.Integer(), nullable=False),
        sa.Column("protect_version", sa.String(80), nullable=True),
        sa.Column("cameras", sa.JSON(), nullable=False),
        sa.PrimaryKeyConstraint("id"))
    op.create_index("ix_unifi_check_config_time", "unifi_connection_checks", ["config_fingerprint", "checked_at", "id"])


def downgrade():
    op.drop_index("ix_unifi_check_config_time", table_name="unifi_connection_checks")
    op.drop_table("unifi_connection_checks")
