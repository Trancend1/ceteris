"""Uji Phase 26: tindak lanjut temuan (F-L26, BR-57, BR-58, BR-75).

Laporan di uji ini buatan (ilustrasi) dan hanya memuat bagian yang dibaca `followups`.
"""

from __future__ import annotations

import json
import logging
import subprocess
import sys
import threading
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text

from ceteris_server import followups, kpi
from ceteris_server.audit import AuditEvent
from ceteris_server.auth import create_user
from ceteris_server.db import Assessment, Dataset, Finding, Followup, FollowupEvent, Scan, User
from ceteris_server.worker import RecordingQueue, ServerContext, transition
from tests.conftest import SmallPilot
from tests.test_scan import _dirty_frame
from tests.test_server import PASSWORD, _context, _upload, authed_client
from tests.test_server_phase18 import _pages, _post

START = datetime(2026, 12, 1, tzinfo=UTC)
NOTE = "catatan-rahasia-uji"


@pytest.fixture()
def context(small_pilot: SmallPilot, tmp_path: Path) -> ServerContext:
    return _context(tmp_path, small_pilot, queue=RecordingQueue())


def _scan(
    context: ServerContext, scan_id: str, day: int, *issues: str, dataset: str = "ds_a"
) -> None:
    """Satu scan selesai yang diunggah pada hari ke-`day`, lalu diterapkan seperti worker."""
    with context.db.session() as session:
        if session.get(Dataset, dataset) is None:
            session.add(Dataset(id=dataset, name="churn", target="class"))
            session.flush()
        session.add(
            Scan(
                id=scan_id,
                dataset_id=dataset,
                status="done",
                snapshot_uri="",
                snapshot_key="",
                trace_id="t",
                created_at=START + timedelta(days=day),
            )
        )
        session.flush()
        for rank, issue in enumerate(issues):
            session.add(
                Finding(
                    id=f"{scan_id}_{rank}",
                    scan_id=scan_id,
                    issue_type=issue,
                    rows_affected_pct=float(day),
                    observed_or_estimated="observed",
                    rank=rank,
                )
            )
        followups.sync_scan(session, scan_id)


def _series(
    geo: str,
    recent: tuple[tuple[str, str], ...] = (),
    old: tuple[tuple[str, str], ...] = (),
    stale: str | None = None,
) -> dict[str, Any]:
    reasons = [{"code": k, "source": "ceteris", "period": p} for k, p in recent]
    if stale:
        reasons.append({"code": "stale", "source": "ceteris", "period": stale})
    reasons.append({"code": "release_lag_unknown", "source": "ceteris", "period": None})
    return {
        "series_key": {"indicator_id": "i", "geo_id": geo, "commodity_id": None, "unit": "%"},
        "findings": [{"kind": k, "period": p} for k, p in (*old, *recent)],
        "trust": {"level": "perlu_ditinjau", "reasons": reasons},
    }


def _assessment(
    context: ServerContext, assessment_id: str, as_of: int, created: int, *series: dict[str, Any]
) -> None:
    with context.db.session() as session:
        session.add(
            Assessment(
                id=assessment_id,
                source_system="terusan",
                source_dataset_id="src",
                source_dataset_name="Harga pangan",
                data_as_of=date(2026, 12, as_of),
                coverage_confirmed=True,
                status="done",
                files=[],
                report={"series": list(series)},
                trace_id="t",
                created_at=START + timedelta(days=created),
            )
        )
        followups.sync_assessment(session, assessment_id)


def _rows(context: ServerContext) -> dict[str, Followup]:
    with context.db.session() as session:
        rows = list(session.scalars(select(Followup)))
    return {
        r.kind if r.source == "scan" else f"{r.series['geo_id']}/{r.kind}/{r.period}": r
        for r in rows
    }  # type: ignore[index]


def _set(client: TestClient, row: Followup, **values: Any) -> Any:
    current = client.get(f"/v1/followups/{row.id}").json()
    return client.patch(f"/v1/followups/{row.id}", json={"version": current["version"], **values})


# --- BR-57: scan ---


def test_br57_contoh_11(context: ServerContext) -> None:
    client = authed_client(context)
    _scan(context, "s1", 1, "missing", "outlier")
    rows = _rows(context)
    assert {k: r.status for k, r in rows.items()} == {"missing": "open", "outlier": "open"}
    assert _set(client, rows["missing"], status="resolved").status_code == 200
    assert _set(client, rows["outlier"], status="accepted").status_code == 200
    _scan(context, "s2", 2, "missing", "outlier", "duplicate_exact")
    rows = _rows(context)
    assert {k: r.status for k, r in rows.items()} == {
        "missing": "open",
        "outlier": "accepted",
        "duplicate_exact": "open",
    }
    listed = {i["kind"]: i for i in client.get("/v1/followups").json()["items"]}
    assert {k: i["reopened"] for k, i in listed.items()} == {
        "missing": True,
        "outlier": False,
        "duplicate_exact": False,
    }
    assert listed["outlier"]["rows_affected_pct"] == 2.0  # porsi terbaru tetap tampil
    events = client.get(f"/v1/followups/{rows['missing'].id}").json()["events"]
    assert [(e["status_before"], e["status_after"], e["actor"] is None) for e in events] == [
        ("resolved", "open", True),
        ("open", "resolved", False),
    ]


@pytest.mark.parametrize("status", ["in_progress", "reported", "accepted", "false_alarm"])
def test_br57_other_statuses_stay_when_seen_again(context: ServerContext, status: str) -> None:
    client = authed_client(context)
    _scan(context, "s1", 1, "missing")
    _set(client, _rows(context)["missing"], status=status)
    _scan(context, "s2", 2, "missing")
    row = _rows(context)["missing"]
    assert (row.status, row.reopened_at, row.last_result_id) == (status, None, "s2")


def test_br57_absent_finding_is_flagged_and_never_closed(context: ServerContext) -> None:
    _scan(context, "s1", 1, "missing", "outlier")
    _scan(context, "s2", 2, "outlier")
    rows = _rows(context)
    assert (rows["missing"].status, rows["missing"].present) == ("open", False)
    assert rows["missing"].last_result_id == "s1"
    assert rows["outlier"].present
    _scan(context, "s3", 3)
    assert not any(r.present for r in _rows(context).values())
    _scan(context, "s4", 4, "missing")
    assert _rows(context)["missing"].present


def test_br57_an_older_scan_that_finishes_late_changes_nothing(context: ServerContext) -> None:
    client = authed_client(context)
    _scan(context, "s0", 0, "missing")
    _set(client, _rows(context)["missing"], status="resolved")
    _scan(context, "s2", 2)
    before = _rows(context)["missing"]
    _scan(context, "s1", 1, "missing", "outlier")
    rows = _rows(context)
    assert set(rows) == {"missing"}
    assert (rows["missing"].status, rows["missing"].present) == ("resolved", False)
    assert rows["missing"].version == before.version


def test_br57_datasets_do_not_share_followups(context: ServerContext) -> None:
    _scan(context, "s1", 1, "missing")
    _scan(context, "s2", 2, dataset="ds_b")
    assert _rows(context)["missing"].present
    _scan(context, "s3", 3, "missing", dataset="ds_b")
    with context.db.session() as session:
        assert len(list(session.scalars(select(Followup)))) == 2


def test_br57_a_deleted_newer_scan_does_not_block_an_older_one(context: ServerContext) -> None:
    client = authed_client(context)
    _scan(context, "s2", 2, "outlier")
    assert client.delete("/v1/scans/s2").status_code == 204
    _scan(context, "s1", 1, "missing")
    rows = _rows(context)
    assert (rows["missing"].present, rows["outlier"].present) == (True, False)


def test_br57_deleted_scan_keeps_the_followup_without_a_link(context: ServerContext) -> None:
    client = authed_client(context)
    _scan(context, "s1", 1, "missing")
    assert client.get("/v1/followups").json()["items"][0]["last_scan_id"] == "s1"
    assert client.delete("/v1/scans/s1").status_code == 204
    item = client.get("/v1/followups").json()["items"][0]
    assert (item["status"], item["last_scan_id"]) == ("open", None)
    assert client.get("/v1/followups", params={"scan_id": "s1"}).status_code == 404


def test_br57_two_workers_finish_scans_of_one_dataset_together(context: ServerContext) -> None:
    """Urutan selesai tidak penting: hasil akhir selalu dari unggahan terbaru, tanpa ganda."""
    _scan(context, "s0", 0, "missing")
    ids = {f"s{day}": day for day in range(1, 5)}
    with context.db.session() as session:
        for scan_id, day in ids.items():
            session.add(
                Scan(
                    id=scan_id,
                    dataset_id="ds_a",
                    status="running",
                    snapshot_uri="",
                    snapshot_key="",
                    trace_id="t",
                    created_at=START + timedelta(days=day),
                )
            )
    barrier = threading.Barrier(len(ids))
    errors: list[Exception] = []

    def finish(scan_id: str) -> None:
        try:
            barrier.wait()
            with context.db.session() as session:
                assert transition(session, scan_id, ("running",), status="done")
                session.add(
                    Finding(
                        id=f"{scan_id}_0",
                        scan_id=scan_id,
                        issue_type="outlier",
                        rows_affected_pct=float(ids[scan_id]),
                        observed_or_estimated="observed",
                        rank=0,
                    )
                )
                followups.sync_scan(session, scan_id)
        except Exception as err:
            errors.append(err)

    threads = [threading.Thread(target=finish, args=(scan_id,)) for scan_id in ids]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert errors == []
    rows = _rows(context)
    assert set(rows) == {"missing", "outlier"}
    assert (rows["outlier"].last_result_id, rows["outlier"].rows_affected_pct) == ("s4", 4.0)
    assert not rows["missing"].present


# --- BR-57: deret waktu ---


def test_br57_series_findings_need_the_recent_window(context: ServerContext) -> None:
    _assessment(
        context,
        "a1",
        1,
        1,
        _series("1", recent=(("spike", "2026-10"),), old=(("spike", "2019-01"),), stale="2026-11"),
        _series("2"),
    )
    assert set(_rows(context)) == {"1/spike/2026-10", "1/stale/None"}


def test_br57_stale_series_is_one_followup_across_periods(context: ServerContext) -> None:
    client = authed_client(context)
    _assessment(context, "a1", 1, 1, _series("1", stale="2026-10"))
    _set(client, _rows(context)["1/stale/None"], status="reported")
    _assessment(context, "a2", 2, 2, _series("1", stale="2026-11"))
    rows = _rows(context)
    assert {k: r.status for k, r in rows.items()} == {"1/stale/None": "reported"}


def test_br57_finding_that_left_the_window_is_present_but_not_reopened(
    context: ServerContext,
) -> None:
    client = authed_client(context)
    spike = (("spike", "2026-01"),)
    _assessment(context, "a1", 1, 1, _series("1", recent=spike))
    _set(client, _rows(context)["1/spike/2026-01"], status="resolved")
    _assessment(context, "a2", 2, 2, _series("1", old=spike))
    row = _rows(context)["1/spike/2026-01"]
    assert (row.status, row.present) == ("resolved", True)
    _assessment(context, "a3", 3, 3, _series("1", recent=spike))
    assert _rows(context)["1/spike/2026-01"].status == "open"


def test_br57_series_order_follows_the_data_date_per_series(context: ServerContext) -> None:
    """Unggahan susulan berdata lama hanya berlaku untuk seri yang belum punya data baru."""
    _assessment(context, "new", 9, 1, _series("1", recent=(("spike", "2026-09"),)))
    _assessment(
        context,
        "old",
        2,
        5,
        _series("1", recent=(("spike", "2026-02"),)),
        _series("2", recent=(("spike", "2026-02"),)),
    )
    rows = _rows(context)
    assert set(rows) == {"1/spike/2026-09", "2/spike/2026-02"}
    assert rows["1/spike/2026-09"].present


def test_br57_a_done_assessment_without_a_report_is_skipped(context: ServerContext) -> None:
    """Unggahan Phase 18 berstatus `done` tanpa laporan; penilaian baru tidak boleh gagal."""
    _assessment(context, "old", 9, 1)
    with context.db.session() as session:
        session.get_one(Assessment, "old").report = None
    _assessment(context, "new", 5, 2, _series("1", recent=(("spike", "2026-04"),)))
    assert set(_rows(context)) == {"1/spike/2026-04"}


# --- perubahan oleh pengguna ---


def test_br57_stale_version_is_refused(context: ServerContext) -> None:
    client = authed_client(context)
    _scan(context, "s1", 1, "missing")
    url = f"/v1/followups/{_rows(context)['missing'].id}"
    assert client.patch(url, json={"version": 1, "status": "in_progress"}).status_code == 200
    late = client.patch(url, json={"version": 1, "status": "resolved"})
    assert (late.status_code, late.json()["error"]["code"]) == (409, "followup_changed")
    assert client.get(url).json()["status"] == "in_progress"


def test_br57_concurrent_change_loses_cleanly(
    context: ServerContext, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Permintaan lain menang setelah baris dibaca: tanpa riwayat dan tanpa audit."""
    client = authed_client(context)
    _scan(context, "s1", 1, "missing")
    row = _rows(context)["missing"]
    real = followups._event

    def beaten(*args: Any) -> Any:
        args[0].version  # noqa: B018
        with context.db.engine.begin() as other:
            other.execute(text("UPDATE followup SET version = version + 1"))
        return real(*args)

    monkeypatch.setattr(followups, "_event", beaten)
    response = client.patch(f"/v1/followups/{row.id}", json={"version": 1, "status": "resolved"})
    assert response.status_code == 409
    with context.db.session() as session:
        assert not list(session.scalars(select(FollowupEvent)))
        assert not list(
            session.scalars(select(AuditEvent).where(AuditEvent.action == "followup.update"))
        )


def test_br57_assignee_must_be_an_active_editor(context: ServerContext) -> None:
    client = authed_client(context)
    _scan(context, "s1", 1, "missing")
    row = _rows(context)["missing"]
    with context.db.session() as session:
        ids = {
            name: create_user(session, f"{name}@example.com", PASSWORD, role).id  # type: ignore[arg-type]
            for name, role in (("ed", "editor"), ("vi", "viewer"), ("off", "editor"))
        }
        session.get_one(User, ids["off"]).disabled_at = START
    for bad in (ids["vi"], ids["off"], "usr_tidak_ada"):
        refused = _set(client, row, assignee_id=bad)
        assert (refused.status_code, refused.json()["error"]["code"]) == (422, "assignee_invalid")
    listed = {p["email"] for p in client.get("/v1/followups/assignees").json()}
    assert listed == {"uji@example.com", "ed@example.com"}
    assert _set(client, row, assignee_id=ids["ed"]).json()["assignee"]["can_act"] is True
    # Tanpa `assignee_id` penanggung jawab tetap; `null` mengosongkannya.
    assert _set(client, row, status="in_progress").json()["assignee"]["id"] == ids["ed"]
    with context.db.session() as session:
        session.get_one(User, ids["ed"]).role = "viewer"
    kept = _set(client, row, status="reported").json()
    assert (kept["assignee"]["id"], kept["assignee"]["can_act"]) == (ids["ed"], False)
    assert _set(client, row, assignee_id=None).json()["assignee"] is None


def test_br57_note_stays_out_of_audit_and_logs(
    context: ServerContext, caplog: pytest.LogCaptureFixture
) -> None:
    client = authed_client(context)
    _scan(context, "s1", 1, "missing")
    row = _rows(context)["missing"]
    with caplog.at_level(logging.DEBUG):
        _set(client, row, status="reported", note=f"  {NOTE}  ")
        assert _set(client, row, note=NOTE).status_code == 200  # hanya catatan
        assert _set(client, row, status="reported", note="  ").status_code == 200  # tanpa beda
    detail = client.get(f"/v1/followups/{row.id}").json()
    assert [e["note"] for e in detail["events"]] == [NOTE, NOTE]
    assert NOTE not in caplog.text
    with context.db.session() as session:
        events = list(
            session.scalars(select(AuditEvent).where(AuditEvent.action == "followup.update"))
        )
        assert [(e.before, e.after) for e in events] == [
            (
                {"status": "open", "assignee_id": None},
                {"status": "reported", "assignee_id": None},
            )
        ]
    assert _set(client, row, note="x" * 501).status_code == 422


def test_br57_note_stays_out_of_logs_when_the_database_fails(
    context: ServerContext, caplog: pytest.LogCaptureFixture
) -> None:
    client = authed_client(context)
    _scan(context, "s1", 1, "missing")
    row = _rows(context)["missing"]
    with context.db.engine.begin() as connection:
        connection.execute(text("DROP TABLE followup_event"))
    quiet = TestClient(client.app, headers=client.headers, raise_server_exceptions=False)
    response = quiet.patch(f"/v1/followups/{row.id}", json={"version": 1, "note": NOTE})
    assert response.status_code == 500
    logged = "".join(
        logging.Formatter().format(r) + str(r.exc_info and r.exc_info[1]) for r in caplog.records
    )
    assert "followup_event" in logged  # galatnya tetap tercatat
    assert NOTE not in logged and NOTE not in response.text


def test_br57_note_with_a_nul_character_is_refused(context: ServerContext) -> None:
    """Postgres menolak NUL di kolom teks, jadi ditolak sebagai 422, bukan galat 500."""
    client = authed_client(context)
    _scan(context, "s1", 1, "missing")
    response = _set(client, _rows(context)["missing"], note="a\x00b")
    assert response.status_code == 422


def test_br57_user_change_clears_the_reopened_mark(context: ServerContext) -> None:
    client = authed_client(context)
    _scan(context, "s1", 1, "missing")
    _set(client, _rows(context)["missing"], status="resolved")
    _scan(context, "s2", 2, "missing")
    row = _rows(context)["missing"]
    assert _set(client, row, note="dilihat").json()["reopened"] is True
    assert _set(client, row, status="in_progress").json()["reopened"] is False


# --- daftar ---


def test_f_l26_filters_and_total(context: ServerContext) -> None:
    client = authed_client(context)
    me = client.get("/v1/me").json()["id"]
    _scan(context, "s1", 1, "missing", "outlier")
    _scan(context, "s2", 2, "outlier")
    _assessment(context, "a1", 1, 3, _series("1", recent=(("spike", "2026-10"),)))
    _set(client, _rows(context)["outlier"], assignee_id=me, status="in_progress")

    def kinds(**params: Any) -> list[str]:
        body = client.get("/v1/followups", params=params).json()
        assert body["total"] >= len(body["items"])
        return [i["kind"] for i in body["items"]]

    assert kinds() == ["spike", "outlier", "missing"]  # terakhir terlihat lebih dulu
    assert kinds(assignee="me") == ["outlier"]
    assert kinds(assignee="none") == ["spike", "missing"]
    assert kinds(status=["in_progress", "resolved"]) == ["outlier"]
    assert kinds(source="series") == ["spike"]
    assert kinds(dataset_id="ds_a") == ["outlier", "missing"]
    assert kinds(scan_id="s2") == ["outlier"]
    assert kinds(kind=["missing", "spike"]) == ["spike", "missing"]
    page = client.get("/v1/followups", params={"limit": 1, "offset": 1}).json()
    assert (page["total"], [i["kind"] for i in page["items"]]) == (3, ["outlier"])
    names = {i["kind"]: i["dataset_name"] for i in client.get("/v1/followups").json()["items"]}
    assert names == {"spike": "Harga pangan", "outlier": "churn", "missing": "churn"}
    assert client.get("/v1/followups/fup_tidak_ada").status_code == 404


# --- jalur worker sebenarnya ---


def test_f_l26_real_scan_and_assessment_create_followups(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    frame, _ = _dirty_frame(small_pilot, 0)
    scan = _upload(client, frame)
    report = client.get(f"/v1/scans/{scan['id']}/report").json()
    body = client.get("/v1/followups", params={"scan_id": scan["id"]}).json()
    assert report["findings"]
    assert {i["kind"]: i["rows_affected_pct"] for i in body["items"]} == {
        f["issue_type"]: f["rows_affected_pct"] for f in report["findings"]
    }
    task = body["items"][0]
    url = f"/v1/followups/{task['id']}"
    changed = {"version": 1, "status": "false_alarm", "note": NOTE}
    assert client.patch(url, json=changed).status_code == 200
    # Tindak lanjut tidak mengubah laporan (BR-57).
    assert client.get(f"/v1/scans/{scan['id']}/report").json() == report
    done = _post(client, _pages())
    series = client.get(f"/v1/assessments/{done.json()['id']}/report").json()["series"]
    expected = {
        (s["series_key"]["indicator_id"], s["series_key"]["geo_id"], r["code"])
        for s in series
        for r in s["trust"]["reasons"]
        if r["code"] in followups.SERIES_KINDS
    }
    items = client.get("/v1/followups", params={"source": "series", "limit": 500}).json()["items"]
    assert {
        (i["series"]["indicator_id"], i["series"]["geo_id"], i["kind"]) for i in items
    } == expected


def test_f_l26_kinds_cover_every_finding() -> None:
    from typing import get_args

    from ceteris.recovery import FINDING_FEATURES
    from ceteris.timeseries import FindingKind

    assert set(get_args(followups.Kind)) == {
        *FINDING_FEATURES,
        *get_args(FindingKind),
        "stale",
    }


@pytest.mark.parametrize("module", ["worker", "assessments", "manage", "kpi", "api"])
def test_entry_modules_import_on_their_own(module: str) -> None:
    """Setiap modul yang dijalankan proses tersendiri bisa diimpor pertama kali."""
    command = [sys.executable, "-c", f"import ceteris_server.{module}"]
    done = subprocess.run(command, capture_output=True, text=True, timeout=60)
    assert done.returncode == 0, done.stderr


# --- BR-58 ---


def test_br58_contoh_12(context: ServerContext) -> None:
    statuses = ["open"] * 4 + ["in_progress", "reported", "accepted"]
    statuses += ["resolved"] * 2 + ["false_alarm"]
    with context.db.session() as session:
        for i, status in enumerate(statuses):
            session.add(
                Followup(
                    id=f"f{i}", key=f"k{i}", source="series", dataset_id="src", kind="spike",
                    status=status, last_result_id="a", last_seen_at=START,
                )
            )  # fmt: skip
    with context.db.session() as session:
        result = kpi.compute(session)
    assert result["followups_series"] == {"followups": 10, "handled": 0.5, "precision": 0.8}
    assert result["followups_scan"] == {"followups": 0, "handled": None, "precision": None}


# --- migrasi 0011 ---


def test_migration_0011_backfills_only_the_latest_results(context: ServerContext) -> None:
    """Kunci dan isi hasil migrasi sama dengan yang dibuat worker."""
    from alembic import command
    from alembic.config import Config

    from ceteris_server import db

    spike = (("spike", "2026-10"),)
    _scan(context, "s1", 1, "missing", "outlier")
    _scan(context, "s2", 2, "outlier")
    _assessment(context, "a1", 1, 1, _series("1", recent=(("spike", "2026-01"),)))
    _assessment(context, "a2", 2, 2, _series("1", recent=spike, stale="2026-11"))
    live = {
        r.key: (r.kind, json.dumps(r.series), r.period, r.last_result_id, r.rows_affected_pct)
        for r in _rows(context).values()
        if r.present
    }
    config = Config()
    config.set_main_option("script_location", str(Path(db.__file__).parent / "migrations"))
    with context.db.engine.begin() as connection:
        config.attributes["connection"] = connection
        command.downgrade(config, "0010")
    context.db.migrate()
    rows = _rows(context)
    assert {
        r.key: (r.kind, json.dumps(r.series), r.period, r.last_result_id, r.rows_affected_pct)
        for r in rows.values()
    } == live
    assert {r.status for r in rows.values()} == {"open"}
