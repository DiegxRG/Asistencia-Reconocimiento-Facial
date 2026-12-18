"""Padrón ficticio y marcas manuales persistentes del piloto local."""

from alembic import op
import sqlalchemy as sa

revision = "c521c8deb013"
down_revision = "ba72f619ac10"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "pilot_students",
        sa.Column("code", sa.String(30), primary_key=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("section", sa.String(50), nullable=False),
    )
    op.create_table(
        "pilot_enrollments",
        sa.Column("student_code", sa.String(30), sa.ForeignKey("pilot_students.code"), primary_key=True),
        sa.Column("valid_from", sa.Date(), primary_key=True),
        sa.Column("valid_until", sa.Date(), nullable=False),
        sa.CheckConstraint("valid_from < valid_until", name="ck_pilot_enrollment_period"),
    )
    op.create_table(
        "pilot_ingress_marks",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("student_code", sa.String(30), sa.ForeignKey("pilot_students.code"), nullable=False),
        sa.Column("school_date", sa.Date(), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("punctuality", sa.String(10), nullable=False),
        sa.Column("origin", sa.String(20), nullable=False),
        sa.Column("actor", sa.String(80), nullable=False),
        sa.Column("verification", sa.String(180), nullable=False),
        sa.UniqueConstraint("student_code", "school_date", name="uq_pilot_ingress_student_day"),
        sa.CheckConstraint("punctuality IN ('on_time', 'late')", name="ck_pilot_ingress_punctuality"),
    )
    op.create_index("ix_pilot_ingress_marks_school_date", "pilot_ingress_marks", ["school_date"])


def downgrade():
    op.drop_table("pilot_ingress_marks")
    op.drop_table("pilot_enrollments")
    op.drop_table("pilot_students")
