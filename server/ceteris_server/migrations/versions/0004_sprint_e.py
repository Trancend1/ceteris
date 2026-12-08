"""Sprint E: indeks untuk FK dan `scan.created_at` (B-07), dan dua kolom `scan` yang boleh kosong.

- `snapshot_purged_at`: snapshot sudah dihapus dari object store (retensi D-13, ADR 0029 KP-8).
- `created_by`: pengguna pembuat scan, untuk KPI aktivasi (U-7, `product.md` 6.2).
Kolom lain tidak berubah.

Revision ID: 0004
Revises: 0003
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

INDEXES = (
    ("ix_scan_dataset_id", "scan", "dataset_id"),
    ("ix_scan_created_at", "scan", "created_at"),
    ("ix_finding_scan_id", "finding", "scan_id"),
    ("ix_impact_estimate_scan_id", "impact_estimate", "scan_id"),
    ("ix_api_token_user_id", "api_token", "user_id"),
    ("ix_scan_feedback_scan_id", "scan_feedback", "scan_id"),
)


def upgrade() -> None:
    with op.batch_alter_table("scan") as batch:
        batch.add_column(sa.Column("snapshot_purged_at", sa.DateTime(timezone=True), nullable=True))
    with op.batch_alter_table("scan") as batch:
        batch.add_column(
            sa.Column(
                "created_by",
                sa.String(40),
                sa.ForeignKey("app_user.id", name="fk_scan_created_by"),
                nullable=True,
            )
        )
    for name, table, column in INDEXES:
        op.create_index(name, table, [column])


def downgrade() -> None:
    for name, table, _ in reversed(INDEXES):
        op.drop_index(name, table_name=table)
    with op.batch_alter_table("scan") as batch:
        batch.drop_constraint("fk_scan_created_by", type_="foreignkey")
        batch.drop_column("created_by")
        batch.drop_column("snapshot_purged_at")
