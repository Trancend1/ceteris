"""G10: indeks `assessment.status` untuk katalog dataset yang hanya membaca unggahan `done`.

Revision ID: 0007
Revises: 0006
"""

from __future__ import annotations

from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index("ix_assessment_status", "assessment", ["status"])


def downgrade() -> None:
    op.drop_index("ix_assessment_status", table_name="assessment")
