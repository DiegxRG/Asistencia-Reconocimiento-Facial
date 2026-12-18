"""Horario semanal por vigencia y excepciones del piloto."""

from alembic import op
import sqlalchemy as sa

revision = "261a62543985"
down_revision = "c521c8deb013"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "pilot_weekly_schedules",
        sa.Column("valid_from", sa.Date(), primary_key=True),
        sa.Column("entry_time", sa.Time(), nullable=False),
        sa.Column("tolerance_minutes", sa.Integer(), nullable=False),
        sa.Column("weekdays", sa.Integer(), nullable=False),
        sa.CheckConstraint("weekdays BETWEEN 1 AND 127", name="ck_pilot_weekdays"),
        sa.CheckConstraint("tolerance_minutes BETWEEN 0 AND 180", name="ck_pilot_weekly_tolerance"),
    )
    op.create_table(
        "pilot_day_exceptions",
        sa.Column("school_date", sa.Date(), primary_key=True),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("reason", sa.String(120), nullable=False),
        sa.Column("entry_time", sa.Time(), nullable=True),
        sa.Column("tolerance_minutes", sa.Integer(), nullable=True),
        sa.CheckConstraint("(kind = 'closed' AND entry_time IS NULL AND tolerance_minutes IS NULL) OR "
                           "(kind = 'special' AND entry_time IS NOT NULL AND tolerance_minutes IS NOT NULL "
                           "AND tolerance_minutes BETWEEN 0 AND 180)", name="ck_pilot_exception_rule"),
    )
    # Lunes a viernes a partir de la instalación; las jornadas anteriores conservan la regla anterior.
    op.execute("INSERT INTO pilot_weekly_schedules (valid_from, entry_time, tolerance_minutes, weekdays) "
               "VALUES (CAST(timezone('America/Lima', CURRENT_TIMESTAMP) AS date), TIME '08:00', 5, 31)")


def downgrade():
    op.drop_table("pilot_day_exceptions")
    op.drop_table("pilot_weekly_schedules")
