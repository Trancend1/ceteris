"""Phase 26: tindak lanjut temuan (F-L26, BR-57).

Tindak lanjut awal hanya dibuat dari scan dan penilaian selesai terbaru setiap dataset. Rumus kunci
disalin dari `ceteris_server.followups` agar migrasi ini tidak berubah bila modul itu berubah.

Revision ID: 0011
Revises: 0010
"""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import UTC, datetime
from typing import Any

import sqlalchemy as sa
from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None

SERIES_KINDS = ("spike", "level_shift", "cross_region_outlier", "stale")


def _time(name: str, nullable: bool = False) -> sa.Column[Any]:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable)


def upgrade() -> None:
    followup = op.create_table(
        "followup",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("key", sa.String(64), nullable=False, unique=True),
        sa.Column("source", sa.String(8), nullable=False),
        sa.Column("dataset_id", sa.String(64), nullable=False),
        sa.Column("kind", sa.String(64), nullable=False),
        sa.Column("series", sa.JSON(none_as_null=True), nullable=True),
        sa.Column("period", sa.String(64), nullable=True),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("assignee_id", sa.String(40), sa.ForeignKey("app_user.id"), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("last_result_id", sa.String(40), nullable=False),
        _time("last_seen_at"),
        sa.Column("present", sa.Boolean(), nullable=False),
        sa.Column("rows_affected_pct", sa.Float(), nullable=True),
        _time("reopened_at", nullable=True),
        _time("created_at"),
        _time("updated_at"),
    )
    for column in ("dataset_id", "status", "assignee_id", "last_seen_at"):
        op.create_index(f"ix_followup_{column}", "followup", [column])
    op.create_table(
        "followup_event",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("followup_id", sa.String(40), sa.ForeignKey("followup.id"), nullable=False),
        _time("at"),
        sa.Column("actor_user_id", sa.String(40), sa.ForeignKey("app_user.id"), nullable=True),
        sa.Column("status_before", sa.String(16), nullable=False),
        sa.Column("status_after", sa.String(16), nullable=False),
        sa.Column("assignee_before", sa.String(40), nullable=True),
        sa.Column("assignee_after", sa.String(40), nullable=True),
        sa.Column("note", sa.String(500), nullable=True),
    )
    op.create_index("ix_followup_event_followup_id", "followup_event", ["followup_id"])
    rows = _from_scans() + _from_assessments()
    if rows:
        op.bulk_insert(followup, rows)


def downgrade() -> None:
    op.drop_table("followup_event")
    op.drop_table("followup")


def _key(*parts: str | None) -> str:
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False).encode()).hexdigest()


def _row(key: str, source: str, dataset_id: str, kind: str, **values: Any) -> dict[str, Any]:
    at = datetime.now(UTC)
    return {
        "id": f"fup_{uuid.uuid4().hex}",
        "key": key,
        "source": source,
        "dataset_id": dataset_id,
        "kind": kind,
        "series": None,
        "period": None,
        "status": "open",
        "assignee_id": None,
        "version": 1,
        "present": True,
        "rows_affected_pct": None,
        "reopened_at": None,
        "created_at": at,
        "updated_at": at,
        **values,
    }


def _from_scans() -> list[dict[str, Any]]:
    scan = sa.table(
        "scan",
        sa.column("id"),
        sa.column("dataset_id"),
        sa.column("status"),
        sa.column("deleted_at"),
        sa.column("created_at", sa.DateTime(timezone=True)),
    )
    finding = sa.table(
        "finding", sa.column("scan_id"), sa.column("issue_type"), sa.column("rows_affected_pct")
    )
    bind = op.get_bind()
    latest: dict[str, Any] = {}
    done = sa.select(scan.c.id, scan.c.dataset_id, scan.c.created_at).where(
        scan.c.status == "done", scan.c.deleted_at.is_(None)
    )
    for row in bind.execute(done.order_by(scan.c.created_at, scan.c.id)):
        latest[row.dataset_id] = row
    rows = []
    for row in latest.values():
        for f in bind.execute(sa.select(finding).where(finding.c.scan_id == row.id)):
            rows.append(
                _row(
                    _key("scan", row.dataset_id, f.issue_type),
                    "scan",
                    row.dataset_id,
                    f.issue_type,
                    last_result_id=row.id,
                    last_seen_at=row.created_at,
                    rows_affected_pct=f.rows_affected_pct,
                )
            )
    return rows


def _from_assessments() -> list[dict[str, Any]]:
    table = sa.table(
        "assessment",
        sa.column("id"),
        sa.column("source_dataset_id"),
        sa.column("status"),
        sa.column("data_as_of", sa.Date()),
        sa.column("created_at", sa.DateTime(timezone=True)),
        sa.column("report", sa.JSON()),
    )
    bind = op.get_bind()
    order = (table.c.data_as_of, table.c.created_at, table.c.id)
    latest: dict[str, str] = {}
    for row in bind.execute(
        sa.select(table.c.id, table.c.source_dataset_id)
        .where(table.c.status == "done")
        .order_by(*order)
    ):
        latest[row.source_dataset_id] = row.id
    rows: dict[str, dict[str, Any]] = {}
    for dataset_id, assessment_id in latest.items():
        source = bind.execute(
            sa.select(table.c.created_at, table.c.report).where(table.c.id == assessment_id)
        ).one()
        for item in (source.report or {}).get("series", []):
            series = item["series_key"]
            parts = [series[k] for k in ("indicator_id", "geo_id", "commodity_id", "unit")]
            for reason in item["trust"]["reasons"]:
                if reason["source"] != "ceteris" or reason["code"] not in SERIES_KINDS:
                    continue
                period = None if reason["code"] == "stale" else reason["period"]
                key = _key("series", dataset_id, *parts, reason["code"], period)
                rows[key] = _row(
                    key,
                    "series",
                    dataset_id,
                    reason["code"],
                    series=series,
                    period=period,
                    last_result_id=assessment_id,
                    last_seen_at=source.created_at,
                )
    return list(rows.values())
