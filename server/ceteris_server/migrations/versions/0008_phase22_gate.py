"""Phase 22: kebijakan gate per dataset, gate run, dan audit perubahan kebijakan (F-L06, BR-54).

Revision ID: 0008
Revises: 0007
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "gate_policy",
        sa.Column("dataset_id", sa.String(40), sa.ForeignKey("dataset.id"), primary_key=True),
        sa.Column("threshold", sa.Float(), nullable=True),
        sa.Column("on_rejected", sa.String(8), nullable=False),
        sa.Column("webhook_url", sa.Text(), nullable=True),
        sa.Column("webhook_secret", sa.String(128), nullable=True),
        sa.Column("notify_on", sa.JSON(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_by", sa.String(40), sa.ForeignKey("app_user.id"), nullable=True),
    )
    op.create_table(
        "gate_run",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("dataset_id", sa.String(40), sa.ForeignKey("dataset.id"), nullable=False),
        sa.Column("scan_id", sa.String(40), sa.ForeignKey("scan.id"), nullable=False),
        sa.Column("policy", sa.JSON(), nullable=False),
        sa.Column("decision", sa.String(8), nullable=True),
        sa.Column("reasons", sa.JSON(), nullable=True),
        sa.Column("status", sa.String(32), nullable=True),
        sa.Column("threshold_gate", sa.Float(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", sa.String(40), sa.ForeignKey("app_user.id"), nullable=True),
    )
    op.create_index("ix_gate_run_dataset_id", "gate_run", ["dataset_id"])
    op.create_index("ix_gate_run_scan_id", "gate_run", ["scan_id"])
    op.create_table(
        "audit_event",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("actor_user_id", sa.String(40), sa.ForeignKey("app_user.id"), nullable=True),
        sa.Column("actor_token_id", sa.String(40), nullable=True),
        sa.Column("action", sa.String(64), nullable=False),
        sa.Column("target", sa.String(80), nullable=False),
        sa.Column("before", sa.JSON(), nullable=True),
        sa.Column("after", sa.JSON(), nullable=True),
    )
    op.create_index("ix_audit_event_at", "audit_event", ["at"])
    op.create_index("ix_audit_event_target", "audit_event", ["target"])


def downgrade() -> None:
    op.drop_table("audit_event")
    op.drop_table("gate_run")
    op.drop_table("gate_policy")
