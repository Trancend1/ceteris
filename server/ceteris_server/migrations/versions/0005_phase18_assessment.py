"""Phase 18: tabel `assessment` untuk unggahan ekspor deret waktu (F-L16, ADR 0035 K3).

Tabel baru saja; tabel lain tidak berubah. Isinya jejak unggahan dan ringkasan seri tanpa nilai
seri (BR-97, AC-6).

Revision ID: 0005
Revises: 0004
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "assessment",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("source_system", sa.String(32), nullable=False),
        sa.Column("source_dataset_id", sa.String(64), nullable=False),
        sa.Column("data_as_of", sa.Date(), nullable=False),
        sa.Column("release_lag_days", sa.Integer(), nullable=False),
        sa.Column("coverage_confirmed", sa.Boolean(), nullable=False),
        sa.Column("frequency", sa.String(16), nullable=True),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("files", sa.JSON(), nullable=False),
        sa.Column("summary", sa.JSON(), nullable=True),
        sa.Column("report", sa.JSON(), nullable=True),
        sa.Column("error", sa.JSON(), nullable=True),
        sa.Column("trace_id", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_by",
            sa.String(40),
            sa.ForeignKey("app_user.id", name="fk_assessment_created_by"),
            nullable=True,
        ),
        sa.Column("files_purged_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_assessment_source_dataset_id", "assessment", ["source_dataset_id"])
    op.create_index("ix_assessment_created_at", "assessment", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_assessment_created_at", table_name="assessment")
    op.drop_index("ix_assessment_source_dataset_id", table_name="assessment")
    op.drop_table("assessment")
