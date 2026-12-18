"""Una evidencia por perfil para eventos de historial sin fabricar webhooks."""
from alembic import op
import sqlalchemy as sa

revision = "a819de22b315"
down_revision = "5eb41c36a742"
branch_labels = depends_on = None
table = "pilot_protect_suggestions"


def upgrade():
    op.alter_column(table, "receipt_id", nullable=True)
    op.drop_constraint("uq_pilot_protect_event", table, type_="unique")
    op.create_index("uq_pilot_webhook_event", table, ["console", "event_id"],
                    unique=True, postgresql_where=sa.text("receipt_id IS NOT NULL"))
    op.create_unique_constraint("uq_pilot_event_group", table, ["console", "event_id", "group_id"])
    op.create_check_constraint("ck_pilot_history_group", table, "receipt_id IS NOT NULL OR group_id IS NOT NULL")


def downgrade():
    if op.get_bind().scalar(sa.text("SELECT EXISTS (SELECT 1 FROM pilot_protect_suggestions WHERE receipt_id IS NULL)")):
        raise RuntimeError("Hay evidencias de historial. No se eliminarán automáticamente.")
    op.drop_constraint("ck_pilot_history_group", table)
    op.drop_constraint("uq_pilot_event_group", table)
    op.drop_index("uq_pilot_webhook_event", table_name=table)
    op.create_unique_constraint("uq_pilot_protect_event", table, ["console", "event_id"])
    op.alter_column(table, "receipt_id", nullable=False)
