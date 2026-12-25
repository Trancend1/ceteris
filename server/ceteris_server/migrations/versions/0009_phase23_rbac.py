"""Phase 23: peran pengguna, asal peristiwa audit, dan status webhook gate (F-L09, BR-74, BR-75).

Akun yang sudah ada menjadi `editor` (keputusan P23-2) dan peristiwa lama ditandai `api`.
Downgrade membuang peran: semua akun kembali setara.

Revision ID: 0009
Revises: 0008
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "app_user", sa.Column("role", sa.String(16), nullable=False, server_default="editor")
    )
    op.add_column(
        "audit_event", sa.Column("via", sa.String(8), nullable=False, server_default="api")
    )
    op.add_column("gate_run", sa.Column("webhook_status", sa.String(8), nullable=True))


def downgrade() -> None:
    op.drop_column("gate_run", "webhook_status")
    op.drop_column("audit_event", "via")
    op.drop_column("app_user", "role")
