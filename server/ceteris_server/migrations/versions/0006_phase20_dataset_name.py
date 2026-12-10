"""Phase 20: nama dataset isian pengunggah dan jeda rilis opsional pada `assessment`.

Kolom baru yang boleh kosong; baris lama tetap sah dan tampil dengan ID dataset. `release_lag_days`
boleh kosong (ui-design 4.12): tanpa jeda rilis kesegaran tidak dinilai (BR-94).

Downgrade tidak bisa dibalik tanpa kehilangan data: jeda rilis yang kosong ditulis 0, sehingga
unggahan tanpa jeda rilis tidak bisa dibedakan dari jeda nol hari, dan nama dataset dibuang.

Revision ID: 0006
Revises: 0005
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("assessment") as batch:
        batch.add_column(sa.Column("source_dataset_name", sa.String(200), nullable=True))
        batch.alter_column("release_lag_days", existing_type=sa.Integer(), nullable=True)


def downgrade() -> None:
    op.execute("UPDATE assessment SET release_lag_days = 0 WHERE release_lag_days IS NULL")
    with op.batch_alter_table("assessment") as batch:
        batch.alter_column("release_lag_days", existing_type=sa.Integer(), nullable=False)
        batch.drop_column("source_dataset_name")
