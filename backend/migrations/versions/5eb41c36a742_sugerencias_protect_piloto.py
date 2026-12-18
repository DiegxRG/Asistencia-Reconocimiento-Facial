"""Vínculos y sugerencias asistidas de Protect en el piloto."""

import sqlalchemy as sa
from alembic import op

revision = "5eb41c36a742"
down_revision = "261a62543985"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "pilot_protect_links",
        sa.Column("console", sa.String(255), primary_key=True),
        sa.Column("group_id", sa.String(128), primary_key=True),
        sa.Column("student_code", sa.String(30), sa.ForeignKey("pilot_students.code"), nullable=False),
    )
    op.create_table(
        "pilot_protect_suggestions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("receipt_id", sa.Uuid(), sa.ForeignKey("unifi_webhook_receipts.id"), nullable=False, unique=True),
        sa.Column("console", sa.String(255), nullable=False),
        sa.Column("event_id", sa.Uuid(), nullable=False),
        sa.Column("detected_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("school_date", sa.Date(), nullable=False),
        sa.Column("group_id", sa.String(128)),
        sa.Column("review_reason", sa.String(20)),
        sa.UniqueConstraint("console", "event_id", name="uq_pilot_protect_event"),
        sa.CheckConstraint("(group_id IS NOT NULL AND review_reason IS NULL) OR "
                           "(group_id IS NULL AND review_reason IS NOT NULL "
                           "AND review_reason IN ('multiple_groups', 'unverified'))",
                           name="ck_pilot_protect_review"),
    )
    op.create_index("ix_pilot_protect_suggestions_school_date", "pilot_protect_suggestions", ["school_date"])
    op.add_column("pilot_ingress_marks", sa.Column("protect_suggestion_id", sa.Uuid()))
    op.create_foreign_key(
        "fk_pilot_ingress_protect_suggestion", "pilot_ingress_marks",
        "pilot_protect_suggestions", ["protect_suggestion_id"], ["id"],
    )


def downgrade():
    op.drop_constraint("fk_pilot_ingress_protect_suggestion", "pilot_ingress_marks", type_="foreignkey")
    op.drop_column("pilot_ingress_marks", "protect_suggestion_id")
    op.drop_table("pilot_protect_suggestions")
    op.drop_table("pilot_protect_links")
