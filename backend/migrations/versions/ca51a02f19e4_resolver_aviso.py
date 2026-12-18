"""Resolución explícita de una detección sin ingreso."""
import sqlalchemy as sa
from alembic import op

revision = "ca51a02f19e4"
down_revision = "b091e581df20"
branch_labels = depends_on = None


def upgrade():
    op.add_column("pilot_protect_suggestions", sa.Column("resolution", sa.String(180)))
    op.add_column("pilot_protect_suggestions", sa.Column("resolved_at", sa.DateTime(timezone=True)))


def downgrade():
    op.drop_column("pilot_protect_suggestions", "resolved_at")
    op.drop_column("pilot_protect_suggestions", "resolution")
