"""Tindak lanjut temuan (F-L26, F-L27, BR-57, BR-58; docs/design/reviews/phase26-usulan.md).

Worker memanggil `sync_scan` dan `sync_assessment` di transaksi yang menyimpan hasilnya, sehingga
laporan dan tindak lanjutnya tersimpan atau batal bersama. Pengguna mengubahnya lewat `change`.
Tindak lanjut hanya membaca laporan: ΔAUC, status scan, gate, dan trust signal tidak berubah.
Catatan pengguna hanya disimpan di riwayat, tidak di audit log atau log.
"""

from __future__ import annotations

import hashlib
import json
from collections import Counter
from collections.abc import Collection, Iterable
from dataclasses import dataclass
from datetime import datetime
from typing import Annotated, Any, Final, Literal, cast

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from sqlalchemy import ColumnElement, CursorResult, func, or_, select, text, update
from sqlalchemy.orm import Session

from ceteris.timeseries import ReportSeriesKey
from ceteris_server import audit
from ceteris_server.audit import Actor
from ceteris_server.db import (
    Assessment,
    Dataset,
    Finding,
    Followup,
    FollowupEvent,
    Scan,
    User,
    new_id,
    now,
)
from ceteris_server.services import ServiceError, live_scan

Source = Literal["scan", "series"]
Status = Literal["open", "in_progress", "reported", "accepted", "resolved", "false_alarm"]
Kind = Literal[
    "missing",
    "duplicate_exact",
    "duplicate_conflict",
    "outlier",
    "label_noise",
    "spike",
    "level_shift",
    "cross_region_outlier",
    "stale",
]
HANDLED: Final = ("reported", "accepted", "resolved", "false_alarm")  # BR-58
ASSIGNABLE_ROLES: Final = ("editor", "admin")
SERIES_KINDS: Final = ("spike", "level_shift", "cross_region_outlier", "stale")


# --- kontrak ---


class PersonOut(BaseModel):
    id: str
    email: str


class AssigneeOut(PersonOut):
    can_act: bool = Field(description="false bila akunnya nonaktif atau tidak lagi editor")


class FollowupOut(BaseModel):
    """Satu tindak lanjut (BR-57)."""

    id: str
    source: Source
    dataset_id: str
    dataset_name: str | None
    kind: Kind
    series: ReportSeriesKey | None
    period: str | None
    status: Status
    assignee: AssigneeOut | None
    version: int = Field(description="kirim kembali saat mengubah; berbeda berarti sudah berubah")
    present: bool = Field(description="false bila hasil terbaru tidak lagi memuat temuan ini")
    reopened: bool = Field(description="dibuka lagi karena muncul lagi setelah selesai")
    rows_affected_pct: float | None = Field(description="porsi baris di hasil terakhir; scan saja")
    last_seen_at: datetime
    last_scan_id: str | None = Field(description="scan terakhir yang memuatnya, bila masih ada")
    created_at: datetime
    updated_at: datetime


class FollowupEventOut(BaseModel):
    at: datetime
    actor: PersonOut | None = Field(description="kosong bila dibuka lagi oleh sistem")
    status_before: Status
    status_after: Status
    assignee_before: PersonOut | None
    assignee_after: PersonOut | None
    note: str | None


class FollowupDetailOut(FollowupOut):
    events: list[FollowupEventOut] = Field(description="terbaru lebih dulu")


class FollowupListOut(BaseModel):
    total: int = Field(description="jumlah yang cocok dengan filter, tanpa batas halaman")
    items: list[FollowupOut]


class FollowupPatch(BaseModel):
    """Hanya field yang dikirim yang berubah; `assignee_id: null` mengosongkannya."""

    model_config = ConfigDict(extra="forbid")

    version: int = Field(ge=1)
    status: Status | None = None
    assignee_id: str | None = Field(default=None, max_length=40)
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None

    @field_validator("note")
    @classmethod
    def _no_nul(cls, value: str | None) -> str | None:
        if value and "\x00" in value:  # tidak bisa disimpan Postgres
            raise ValueError("catatan memuat karakter yang tidak bisa disimpan")
        return value


# --- kunci (BR-57) ---


def _key(*parts: str | None) -> str:
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False).encode()).hexdigest()


def scan_key(dataset_id: str, issue_type: str) -> str:
    return _key("scan", dataset_id, issue_type)


def series_key(dataset_id: str, key: dict[str, Any], kind: str, period: str | None) -> str:
    """Seri terlambat satu tindak lanjut per seri, bukan per periode yang diharapkan."""
    parts = (key["indicator_id"], key["geo_id"], key["commodity_id"], key["unit"])
    return _key("series", dataset_id, *parts, kind, None if kind == "stale" else period)


# --- sinkronisasi oleh worker ---


@dataclass(frozen=True)
class _Seen:
    """Satu temuan di hasil baru. `eligible` membuat atau membuka lagi tindak lanjut."""

    key: str
    kind: str
    series: dict[str, Any] | None = None
    period: str | None = None
    rows_affected_pct: float | None = None
    eligible: bool = True


def _lock(session: Session, source: str, dataset_id: str) -> None:
    """Dua hasil dari dataset yang sama diproses bergantian. SQLite sudah mengunci penulisnya."""
    if session.get_bind().dialect.name == "postgresql":
        session.execute(
            text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"),
            {"key": f"followup:{source}:{dataset_id}"},
        )


def sync_scan(session: Session, scan_id: str) -> None:
    """Terapkan temuan satu scan `done` ke tindak lanjut datasetnya."""
    session.flush()
    scan = session.get_one(Scan, scan_id)
    _lock(session, "scan", scan.dataset_id)
    newer = select(Scan.id).where(
        Scan.dataset_id == scan.dataset_id,
        Scan.status == "done",
        Scan.deleted_at.is_(None),
        or_(
            Scan.created_at > scan.created_at,
            (Scan.created_at == scan.created_at) & (Scan.id > scan.id),
        ),
    )
    if session.scalars(newer.limit(1)).first() is not None:
        return
    findings = session.scalars(select(Finding).where(Finding.scan_id == scan_id))
    seen = [
        _Seen(
            scan_key(scan.dataset_id, f.issue_type),
            f.issue_type,
            rows_affected_pct=f.rows_affected_pct,
        )
        for f in findings
    ]
    scope = (Followup.source == "scan", Followup.dataset_id == scan.dataset_id)
    rows = list(session.scalars(select(Followup).where(*scope).with_for_update()))
    _apply(session, "scan", scan.dataset_id, scan_id, scan.created_at, rows, seen)


def _identity(key: dict[str, Any]) -> tuple[str, str, str, str]:
    return key["indicator_id"], key["geo_id"], key["commodity_id"] or "", key["unit"]


def _series_seen(dataset_id: str, item: dict[str, Any]) -> list[_Seen]:
    """Temuan satu seri; yang memenuhi syarat adalah alasan `perlu_ditinjau` milik Ceteris."""
    key = item["series_key"]
    reasons = {
        (r["code"], None if r["code"] == "stale" else r["period"])
        for r in item["trust"]["reasons"]
        if r["source"] == "ceteris" and r["code"] in SERIES_KINDS
    }
    found = {(f["kind"], f["period"]) for f in item["findings"]} | reasons
    return [
        _Seen(
            series_key(dataset_id, key, kind, period),
            kind,
            series=dict(key),
            period=period,
            eligible=(kind, period) in reasons,
        )
        for kind, period in sorted(found, key=lambda f: (f[0], f[1] or ""))
    ]


def sync_assessment(session: Session, assessment_id: str) -> None:
    """Terapkan temuan satu penilaian `done`; seri yang sudah punya data lebih baru dilewati."""
    session.flush()
    row = session.get_one(Assessment, assessment_id)
    dataset_id = row.source_dataset_id
    _lock(session, "series", dataset_id)
    others = session.scalars(
        select(Assessment).where(
            Assessment.source_dataset_id == dataset_id,
            Assessment.status == "done",
            Assessment.report.is_not(None),  # unggahan Phase 18 tidak punya laporan
            Assessment.id != assessment_id,
            or_(
                Assessment.data_as_of > row.data_as_of,
                (Assessment.data_as_of == row.data_as_of)
                & (
                    (Assessment.created_at > row.created_at)
                    | ((Assessment.created_at == row.created_at) & (Assessment.id > row.id))
                ),
            ),
        )
    )
    superseded = {
        _identity(s["series_key"]) for o in others for s in (o.report or {}).get("series", [])
    }
    series = {
        _identity(item["series_key"]): item
        for item in (row.report or {}).get("series", [])
        if _identity(item["series_key"]) not in superseded
    }
    seen = [found for item in series.values() for found in _series_seen(dataset_id, item)]
    scope = (Followup.source == "series", Followup.dataset_id == dataset_id)
    rows = [
        r
        for r in session.scalars(select(Followup).where(*scope).with_for_update())
        if _identity(r.series or {}) in series
    ]
    _apply(session, "series", dataset_id, assessment_id, row.created_at, rows, seen)


def _apply(
    session: Session,
    source: Source,
    dataset_id: str,
    result_id: str,
    seen_at: datetime,
    rows: Iterable[Followup],
    seen: Collection[_Seen],
) -> None:
    """Tabel transisi BR-57 untuk hasil terbaru sebuah dataset atau seri."""
    found = {item.key: item for item in seen}
    known: set[str] = set()
    at = now()
    for row in rows:
        known.add(row.key)
        item = found.get(row.key)
        row.present = item is not None
        if item is None:
            continue
        row.last_result_id = result_id
        row.last_seen_at = seen_at
        row.rows_affected_pct = item.rows_affected_pct
        if row.status == "resolved" and item.eligible:
            session.add(_event(row, None, "open", row.assignee_id, None))
            row.status = "open"
            row.reopened_at = at
            row.updated_at = at
            row.version += 1
    for item in found.values():
        if item.key in known or not item.eligible:
            continue
        session.add(
            Followup(
                id=new_id("fup"),
                key=item.key,
                source=source,
                dataset_id=dataset_id,
                kind=item.kind,
                series=item.series,
                period=item.period,
                status="open",
                version=1,
                last_result_id=result_id,
                last_seen_at=seen_at,
                present=True,
                rows_affected_pct=item.rows_affected_pct,
            )
        )


def _event(
    row: Followup, actor_id: str | None, status: str, assignee_id: str | None, note: str | None
) -> FollowupEvent:
    return FollowupEvent(
        id=new_id("fue"),
        followup_id=row.id,
        at=now(),
        actor_user_id=actor_id,
        status_before=row.status,
        status_after=status,
        assignee_before=row.assignee_id,
        assignee_after=assignee_id,
        note=note,
    )


# --- perubahan oleh pengguna ---


def _live(session: Session, followup_id: str) -> Followup:
    row = session.get(Followup, followup_id)
    if row is None:
        raise ServiceError(404, "not_found", f"tindak lanjut {followup_id} tidak ada")
    return row


def _can_act(user: User) -> bool:
    return user.disabled_at is None and user.role in ASSIGNABLE_ROLES


def change(session: Session, followup_id: str, patch: FollowupPatch, actor: Actor) -> None:
    """Ubah status, penanggung jawab, atau tambah catatan (BR-57, BR-75)."""
    row = _live(session, followup_id)
    if row.version != patch.version:
        raise _conflict()
    status = patch.status or row.status
    assignee = patch.assignee_id if "assignee_id" in patch.model_fields_set else row.assignee_id
    note = patch.note or None
    if assignee is not None and assignee != row.assignee_id:
        user = session.get(User, assignee)
        if user is None or not _can_act(user):
            raise ServiceError(
                422, "assignee_invalid", "penanggung jawab harus akun editor atau admin yang aktif"
            )
    before = {"status": row.status, "assignee_id": row.assignee_id}
    after = {"status": status, "assignee_id": assignee}
    if before == after and note is None:
        return
    event = _event(row, actor.user_id, status, assignee, note)
    values: dict[str, Any] = {**after, "version": row.version + 1, "updated_at": now()}
    if status != row.status:
        values["reopened_at"] = None
    result = session.execute(
        update(Followup)
        .where(Followup.id == followup_id, Followup.version == patch.version)
        .values(**values)
        .execution_options(synchronize_session=False)
    )
    if cast("CursorResult[Any]", result).rowcount != 1:  # kalah dari permintaan lain
        raise _conflict()
    session.expire(row)
    session.add(event)
    if before != after:
        audit.record(session, actor, "followup.update", f"followup:{row.id}", before, after)


def _conflict() -> ServiceError:
    return ServiceError(409, "followup_changed", "tindak lanjut sudah diubah; muat ulang dulu")


# --- pembacaan ---


def assignees(session: Session) -> list[PersonOut]:
    rows = session.scalars(
        select(User)
        .where(User.disabled_at.is_(None), User.role.in_(ASSIGNABLE_ROLES))
        .order_by(User.email)
    )
    return [PersonOut(id=u.id, email=u.email) for u in rows]


def find(
    session: Session,
    me: str,
    *,
    source: Source | None = None,
    dataset_id: str | None = None,
    scan_id: str | None = None,
    kinds: Collection[str] = (),
    statuses: Collection[str] = (),
    assignee: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> FollowupListOut:
    """Yang terakhir terlihat lebih dulu. `assignee`: `me`, `none`, atau ID akun."""
    where: list[ColumnElement[bool]] = []
    if source is not None:
        where.append(Followup.source == source)
    if dataset_id is not None:
        where.append(Followup.dataset_id == dataset_id)
    if scan_id is not None:
        scan = live_scan(session, scan_id)
        issues = select(Finding.issue_type).where(Finding.scan_id == scan_id)
        where += [
            Followup.source == "scan",
            Followup.dataset_id == scan.dataset_id,
            Followup.kind.in_(issues),
        ]
    if kinds:
        where.append(Followup.kind.in_(kinds))
    if statuses:
        where.append(Followup.status.in_(statuses))
    if assignee == "none":
        where.append(Followup.assignee_id.is_(None))
    elif assignee is not None:
        where.append(Followup.assignee_id == (me if assignee == "me" else assignee))
    total = session.scalar(select(func.count()).select_from(Followup).where(*where)) or 0
    order = (Followup.last_seen_at.desc(), Followup.created_at.desc(), Followup.id)
    rows = list(
        session.scalars(select(Followup).where(*where).order_by(*order).offset(offset).limit(limit))
    )
    return FollowupListOut(total=total, items=_out(session, rows))


def detail(session: Session, followup_id: str) -> FollowupDetailOut:
    row = _live(session, followup_id)
    events = list(
        session.scalars(
            select(FollowupEvent)
            .where(FollowupEvent.followup_id == followup_id)
            .order_by(FollowupEvent.at.desc(), FollowupEvent.id.desc())
        )
    )
    ids = {i for e in events for i in (e.actor_user_id, e.assignee_before, e.assignee_after) if i}
    people = {u.id: PersonOut(id=u.id, email=u.email) for u in _users(session, ids)}

    def person(user_id: str | None) -> PersonOut | None:
        return people.get(user_id) if user_id else None

    return FollowupDetailOut(
        **_out(session, [row])[0].model_dump(),
        events=[
            FollowupEventOut(
                at=e.at,
                actor=person(e.actor_user_id),
                status_before=cast("Status", e.status_before),
                status_after=cast("Status", e.status_after),
                assignee_before=person(e.assignee_before),
                assignee_after=person(e.assignee_after),
                note=e.note,
            )
            for e in events
        ],
    )


def _users(session: Session, ids: Collection[str]) -> list[User]:
    return list(session.scalars(select(User).where(User.id.in_(ids)))) if ids else []


def _names(session: Session, rows: Collection[Followup]) -> dict[tuple[str, str], str]:
    scans = {r.dataset_id for r in rows if r.source == "scan"}
    series = {r.dataset_id for r in rows if r.source == "series"}
    names: dict[tuple[str, str], str] = {}
    if scans:
        for dataset_id, name in session.execute(
            select(Dataset.id, Dataset.name).where(Dataset.id.in_(scans))
        ):
            names["scan", dataset_id] = name
    if series:  # nama isian pengunggah terbaru, seperti katalog
        named = (
            select(Assessment.source_dataset_id, Assessment.source_dataset_name)
            .where(
                Assessment.source_dataset_id.in_(series),
                Assessment.status == "done",
                Assessment.source_dataset_name.is_not(None),
            )
            .order_by(func.coalesce(Assessment.finished_at, Assessment.created_at))
        )
        for source_id, given in session.execute(named):
            if given:
                names["series", source_id] = given
    return names


def _out(session: Session, rows: Collection[Followup]) -> list[FollowupOut]:
    names = _names(session, rows)
    users = {u.id: u for u in _users(session, {r.assignee_id for r in rows if r.assignee_id})}
    scan_ids = {r.last_result_id for r in rows if r.source == "scan"}
    live = set(
        session.scalars(select(Scan.id).where(Scan.id.in_(scan_ids), Scan.deleted_at.is_(None)))
        if scan_ids
        else ()
    )

    def assignee(user_id: str | None) -> AssigneeOut | None:
        user = users.get(user_id) if user_id else None
        return AssigneeOut(id=user.id, email=user.email, can_act=_can_act(user)) if user else None

    return [
        FollowupOut(
            id=r.id,
            source=cast("Source", r.source),
            dataset_id=r.dataset_id,
            dataset_name=names.get((r.source, r.dataset_id)),
            kind=cast("Kind", r.kind),
            series=ReportSeriesKey(**r.series) if r.series else None,
            period=r.period,
            status=cast("Status", r.status),
            assignee=assignee(r.assignee_id),
            version=r.version,
            present=r.present,
            reopened=r.reopened_at is not None,
            rows_affected_pct=r.rows_affected_pct,
            last_seen_at=r.last_seen_at,
            last_scan_id=r.last_result_id if r.last_result_id in live else None,
            created_at=r.created_at,
            updated_at=r.updated_at,
        )
        for r in rows
    ]


# --- ukuran (BR-58) ---


def measures(session: Session, source: Source) -> dict[str, float | int | None]:
    counts = Counter(
        dict(
            session.execute(
                select(Followup.status, func.count())
                .where(Followup.source == source)
                .group_by(Followup.status)
            )
            .tuples()
            .all()
        )
    )
    total = counts.total()
    handled = sum(counts[status] for status in HANDLED)
    return {
        "followups": total,
        "handled": round(handled / total, 4) if total else None,
        "precision": round(1 - counts["false_alarm"] / handled, 4) if handled else None,
    }
