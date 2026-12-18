"""Archivo de rondas del ensayo local."""
from alembic import op
import sqlalchemy as sa

revision = "b091e581df20"
down_revision = "a819de22b315"
branch_labels = depends_on = None


def upgrade():
    op.create_table("pilot_demo_rounds",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("school_date", sa.Date(), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("records", sa.JSON(), nullable=False))


def downgrade():
    if op.get_bind().scalar(sa.text("SELECT EXISTS (SELECT 1 FROM pilot_demo_rounds)")):
        raise RuntimeError("Hay rondas archivadas. No se eliminarán automáticamente.")
    op.drop_table("pilot_demo_rounds")
