"""Phase 24: profil kolom per scan (F-L20, BR-18).

Scan lama tidak dihitung ulang (BR-61), sehingga tabel mulai kosong.

Revision ID: 0010
Revises: 0009
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "scan_column_profile",
        sa.Column("scan_id", sa.String(40), sa.ForeignKey("scan.id"), primary_key=True),
        sa.Column("version", sa.String(16), nullable=False),
        sa.Column("columns", sa.JSON(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("scan_column_profile")
