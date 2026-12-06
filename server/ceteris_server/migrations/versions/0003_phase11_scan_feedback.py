"""Phase 11: umpan balik satu klik per pengguna per scan (ADR 0028 K4).

Revision ID: 0003
Revises: 0002
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "scan_feedback",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("user_id", sa.String(40), sa.ForeignKey("app_user.id"), nullable=False),
        sa.Column("scan_id", sa.String(40), sa.ForeignKey("scan.id"), nullable=False),
        sa.Column("changed_decision", sa.Boolean(), nullable=False),
        sa.Column("answered_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "scan_id", name="uq_scan_feedback_user_scan"),
    )


def downgrade() -> None:
    op.drop_table("scan_feedback")
