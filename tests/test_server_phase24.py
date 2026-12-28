"""Phase 24: profil kolom, penjelasan, katalog gabungan, dan sesi (BR-18, BR-66, BR-67)."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect, text

from ceteris.scan import CONDITION
from ceteris_server.api import create_app
from ceteris_server.db import Assessment, Database, Scan, ScanColumnProfileRow, User, now
from ceteris_server.explain import explain
from ceteris_server.worker import RecordingQueue, ServerContext
from tests.conftest import SmallPilot
from tests.test_scan import _dirty_frame
from tests.test_server import PASSWORD, _context, _upload, authed_client
from tests.test_server_g10 import _alembic
from tests.test_server_phase18 import _pages, _post


@pytest.fixture
def context(small_pilot: SmallPilot, tmp_path: Path) -> ServerContext:
    return _context(tmp_path, small_pilot)


def _scan(context: ServerContext, small_pilot: SmallPilot, client: TestClient) -> str:
    frame, _ = _dirty_frame(small_pilot, 0)
    return str(_upload(client, frame)["id"])


# --- F-L20: GET /v1/scans/{id}/columns ---


def test_br18_columns_endpoint_serves_the_stored_profile(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    client = authed_client(context)
    frame, _ = _dirty_frame(small_pilot, 0)
    scan_id = _upload(client, frame)["id"]
    body = client.get(f"/v1/scans/{scan_id}/columns").json()
    assert body["scan_id"] == scan_id and body["version"] == "c2"
    assert [c["name"] for c in body["columns"]] == list(frame.columns)
    with context.db.session() as session:
        row = session.get(ScanColumnProfileRow, scan_id)
        assert row is not None and row.columns == body["columns"]


def test_br18_columns_errors(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    assert client.get("/v1/scans/scn_x/columns").status_code == 404
    waiting = client.get(f"/v1/scans/{_scan(context, small_pilot, client)}/columns")
    assert (waiting.status_code, waiting.json()["error"]["code"]) == (409, "not_ready")


def test_br61_old_scan_without_column_profile(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    client = authed_client(context)
    scan_id = _scan(context, small_pilot, client)
    with context.db.session() as session:
        session.delete(session.get(ScanColumnProfileRow, scan_id))
    response = client.get(f"/v1/scans/{scan_id}/columns")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "column_profile_unavailable"
    explanation = client.get(f"/v1/scans/{scan_id}/explanation").json()
    codes = [i["code"] for i in explanation["items"] if i["section"] == "columns"]
    assert codes == ["column_profile_unavailable"]


def test_failed_column_profile_does_not_fail_the_scan(
    context: ServerContext,
    small_pilot: SmallPilot,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    def broken(*_: object, **__: object) -> None:
        raise ValueError("NILAI-SEL-RAHASIA")

    monkeypatch.setattr("ceteris.scan.column_profile", broken)
    client = authed_client(context)
    with caplog.at_level(logging.WARNING):
        scan_id = _scan(context, small_pilot, client)
    assert client.get(f"/v1/scans/{scan_id}").json()["status"] == "done"
    assert client.get(f"/v1/scans/{scan_id}/columns").status_code == 404
    assert "profil kolom" in caplog.text and "NILAI-SEL-RAHASIA" not in caplog.text


# --- F-L21: penjelasan (BR-66) ---


def _report(**status: Any) -> dict[str, Any]:
    return {
        "schema_version": "1.0",
        "scan_id": "scn_1",
        "model": {"version": "v", "experimental": True, "profile_schema_version": "v1"},
        "estimate": {
            "metric": "auc",
            "delta": 0.015,
            "delta_relative": None,
            "interval_90": [0.004, 0.031],
            "ood_score": 1.0,
        },
        "status": {
            "value": "tidak_yakin",
            "threshold": 0.01,
            "noise_floor_estimated": 0.006,
            "reasons": ["interval_crosses_threshold"],
            **status,
        },
        "findings": [
            {
                "issue_type": "missing",
                "column": None,
                "rows_affected_pct": 12.4,
                "observed_or_estimated": "observed",
                "recovery_potential": None,
            }
        ],
        "input_warnings": [],
        "condition": CONDITION,
    }


def _column(name: str, missing: float, outlier: float | None, role: str = "feature") -> dict:
    return {"name": name, "role": role, "missing_pct": missing, "outlier_pct": outlier}


def test_br66_items_are_ordered_and_deterministic() -> None:
    columns = [
        _column("a", 1.0, 0.0),
        _column("b", 31.0, None),
        _column("c", 8.2, 2.5),
        _column("d", 1.0, None),
        _column("id", 90.0, None, role="dropped"),
        _column("y", 50.0, None, role="target"),
    ]
    items = explain(_report(), columns)
    assert items == explain(_report(), columns)
    assert [(i.section, i.code) for i in items] == [
        ("status", "interval_crosses_threshold"),
        ("threshold", "threshold_minimum"),
        ("findings", "top_finding"),
        ("columns", "most_missing"),
        ("columns", "most_outliers"),
    ]
    assert items[0].values.interval_90 == (0.004, 0.031)
    assert items[0].values.threshold == 0.01
    assert items[1].values.noise_floor == 0.006
    assert items[2].values.issue_type == "missing"
    assert items[2].values.observed_or_estimated == "observed"  # bukan estimasi
    assert items[2].values.recovery_potential is None  # BR-45 apa adanya
    # Tiga fitur teratas; nilai sama diurutkan menurut urutan berkas; target dan ID tidak ikut.
    assert [(c.name, c.pct) for c in items[3].values.columns or []] == [
        ("b", 31.0),
        ("c", 8.2),
        ("a", 1.0),
    ]
    assert [c.name for c in items[4].values.columns or []] == ["c"]


def test_br66_threshold_from_the_noise_floor() -> None:
    items = explain(_report(threshold=0.02, noise_floor_estimated=0.02), [])
    assert [i.code for i in items if i.section == "threshold"] == ["threshold_noise_floor"]


def test_br66_warnings_are_grouped_and_leakage_names_its_column() -> None:
    report = _report(reasons=["ood_high", "target_leakage"])
    report["findings"] = []
    report["input_warnings"] = [
        *[f"text_column_dropped: kolom{i}" for i in range(5)],
        "target_leakage_suspected: skor: akhir",
        "outside_corpus_range: n_rows=600 di luar 2000-50000",
    ]
    items = explain(report, [])
    by_code = {i.code: i for i in items}
    assert by_code["target_leakage"].values.column == "skor: akhir"
    assert "no_findings" in by_code
    dropped = by_code["text_column_dropped"].values
    assert dropped.count == 5 and dropped.details == ["kolom0", "kolom1", "kolom2"]
    assert by_code["outside_corpus_range"].values.details == ["n_rows=600 di luar 2000-50000"]
    assert "target_leakage_suspected" not in by_code


def test_br06_br35_explanation_endpoint(context: ServerContext, small_pilot: SmallPilot) -> None:
    client = authed_client(context)
    scan_id = _scan(context, small_pilot, client)
    report = client.get(f"/v1/scans/{scan_id}/report").json()
    body = client.get(f"/v1/scans/{scan_id}/explanation").json()
    assert body["condition"] == CONDITION
    assert body["experimental"] is report["model"]["experimental"] is True
    assert [i["code"] for i in body["items"] if i["section"] == "status"] == report["status"][
        "reasons"
    ]
    assert client.get("/v1/scans/scn_x/explanation").status_code == 404


# --- F-L22: katalog gabungan (BR-67) ---


def test_br67_catalog_merges_both_kinds_newest_first(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    ana = authed_client(context, "ana@example.com")
    budi = authed_client(context, "budi@example.com")
    scan_id = _scan(context, small_pilot, ana)
    assert _post(budi, _pages()).status_code == 202
    response = authed_client(context, "v@example.com", "viewer").get("/v1/catalog")
    assert response.status_code == 200, response.text
    series, scan = response.json()
    assert (series["type"], series["uploaded_by"]) == ("timeseries", "budi@example.com")
    assert series["scan"] is None and sum(series["timeseries"]["levels"].values()) == 5
    assert (scan["type"], scan["name"], scan["uploaded_by"]) == (
        "scan",
        "churn",
        "ana@example.com",
    )
    report = ana.get(f"/v1/scans/{scan_id}/report").json()
    assert scan["scan"] == {
        "scan_id": scan_id,
        "scan_status": "done",
        "status_value": report["status"]["value"],
    }
    assert scan["experimental"] is True and series["experimental"] is True
    assert "delta" not in json.dumps(scan) and "score" not in json.dumps(scan)


def test_br67_filters_search_and_pages(context: ServerContext, small_pilot: SmallPilot) -> None:
    ana = authed_client(context, "ana@example.com")
    budi = authed_client(context, "budi@example.com")
    scan_id = _scan(context, small_pilot, ana)
    _post(budi, _pages())
    status = ana.get(f"/v1/scans/{scan_id}/report").json()["status"]["value"]
    other = "material" if status != "material" else "tidak_material"

    def types(query: str, client: TestClient = ana) -> list[str]:
        response = client.get(f"/v1/catalog?{query}")
        assert response.status_code == 200, response.text
        return [row["type"] for row in response.json()]

    assert types("type=scan") == ["scan"]
    assert types("type=timeseries") == ["timeseries"]
    assert types("mine=true") == ["scan"]
    assert types("mine=true", budi) == ["timeseries"]
    assert types("q=CHUR") == ["scan"]
    assert types("q=tidak-ada") == []
    assert types(f"status={status}") == ["scan"]
    assert types(f"status={other}") == []
    levels = {s["trust"]["level"] for s in _series(ana)}
    freshness = {s["freshness"]["value"] for s in _series(ana)}
    assert levels and freshness
    for level in ("perlu_ditinjau", "tidak_dinilai", "tanpa_temuan"):
        assert types(f"level={level}") == (["timeseries"] if level in levels else [])
        assert types(f"level={level}&type=scan") == []
    for value in ("segar", "terlambat", "tidak_dinilai"):
        assert types(f"freshness={value}") == (["timeseries"] if value in freshness else [])
    assert types(f"status={status}&freshness=segar") == []
    assert types("limit=1") == ["timeseries"]
    assert types("limit=1&offset=1") == ["scan"]
    assert ana.get("/v1/catalog?limit=201").status_code == 422
    assert ana.get("/v1/catalog?type=lain").status_code == 422


def _series(client: TestClient) -> list[dict[str, Any]]:
    return list(client.get("/v1/source-datasets/swzg1g8k").json()["series"])


def test_br67_uploader_is_the_one_whose_data_is_shown(context: ServerContext) -> None:
    """Unggahan susulan berisi data lama tidak mengambil alih baris (ADR 0035 K4)."""
    ana = authed_client(context, "ana@example.com")
    budi = authed_client(context, "budi@example.com")
    shown = _post(ana, _pages()).json()["id"]
    assert _post(budi, _pages(), data_as_of="2026-12-06").json()["status"] == "done"
    assert {s["assessment_id"] for s in _series(ana)} == {shown}
    (row,) = ana.get("/v1/catalog").json()
    assert row["uploaded_by"] == "ana@example.com"
    assert len(ana.get("/v1/catalog?mine=true").json()) == 1
    assert budi.get("/v1/catalog?mine=true").json() == []


def test_br67_the_newest_of_two_finished_scans_is_shown(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    client = authed_client(context)
    first = _scan(context, small_pilot, client)
    with context.db.session() as session:
        old = session.get(Scan, first)
        assert old is not None and old.finished_at is not None
        values = {c.name: getattr(old, c.name) for c in Scan.__table__.columns}
        later = timedelta(hours=1)
        values |= {"id": "scn_baru", "created_at": old.created_at + later}
        session.add(Scan(**values | {"finished_at": old.finished_at + later}))
    (row,) = client.get("/v1/catalog").json()
    assert row["scan"]["scan_id"] == "scn_baru"


def test_us86_times_carry_their_zone_on_sqlite(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    """Tanpa zona, browser membaca UTC sebagai waktu lokal dan sesi aktif tampak kedaluwarsa."""
    client = authed_client(context)
    _scan(context, small_pilot, client)
    login = client.post("/v1/auth/login", json={"email": "uji@example.com", "password": PASSWORD})
    web = {"Authorization": f"Bearer {login.json()['token']}"}
    client.get("/v1/me", headers=web)
    (token,) = [t for t in client.get("/v1/tokens").json() if t["kind"] == "session"]
    (row,) = client.get("/v1/catalog").json()
    for value in (token["created_at"], token["expires_at"], token["last_used_at"]):
        assert datetime.fromisoformat(value).utcoffset() == timedelta(0)
    assert datetime.fromisoformat(row["updated_at"]).utcoffset() == timedelta(0)


def test_br67_latest_finished_scan_wins_and_deleted_scans_disappear(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    client = authed_client(context)
    first = _scan(context, small_pilot, client)
    with context.db.session() as session:
        done = session.get(Scan, first)
        assert done is not None
        session.add(
            Scan(
                id="scn_gagal",
                dataset_id=done.dataset_id,
                status="failed",
                snapshot_uri="local://x",
                snapshot_key="x",
                trace_id="t",
                created_at=now(),
            )
        )
    (row,) = client.get("/v1/catalog").json()
    assert row["scan"]["scan_id"] == first
    assert client.delete(f"/v1/scans/{first}").status_code == 204
    (row,) = client.get("/v1/catalog").json()
    assert row["scan"] == {"scan_id": "scn_gagal", "scan_status": "failed", "status_value": None}
    assert row["uploaded_by"] is None  # pembuat tidak tercatat
    assert client.delete("/v1/scans/scn_gagal").status_code == 204
    assert client.get("/v1/catalog").json() == []


def test_br67_disabled_uploader_is_still_shown(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    ana = authed_client(context, "ana@example.com")
    _scan(context, small_pilot, ana)
    with context.db.session() as session:
        session.query(User).filter_by(email="ana@example.com").one().disabled_at = now()
    (row,) = authed_client(context, "budi@example.com").get("/v1/catalog").json()
    assert row["uploaded_by"] == "ana@example.com"


def test_br67_unfinished_upload_is_not_a_timeseries_row(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    assert _post(client, _pages()).status_code == 202
    with context.db.session() as session:
        assert session.query(Assessment).count() == 1
    assert client.get("/v1/catalog").json() == []


# --- sesi web aktif (ADR 0032 D-8) ---


def test_tokens_mark_the_current_session(context: ServerContext) -> None:
    authed_client(context, "ana@example.com")
    client = TestClient(create_app(context))
    login = {"email": "ana@example.com", "password": PASSWORD}
    tokens = [client.post("/v1/auth/login", json=login).json() for _ in range(2)]
    headers = {"Authorization": f"Bearer {tokens[1]['token']}"}
    listed = client.get("/v1/tokens", headers=headers).json()
    sessions = {t["id"]: t["current"] for t in listed if t["kind"] == "session"}
    assert sessions == {tokens[0]["id"]: False, tokens[1]["id"]: True}
    assert client.delete(f"/v1/tokens/{tokens[0]['id']}", headers=headers).status_code == 204
    old = {"Authorization": f"Bearer {tokens[0]['token']}"}
    assert client.get("/v1/me", headers=old).status_code == 401


# --- migrasi 0010 ---


def test_migration_0010_upgrade_and_downgrade(tmp_path: Path) -> None:
    from alembic import command

    url = f"sqlite:///{(tmp_path / 'm.db').as_posix()}"
    config, engine = _alembic(url)
    with engine.begin() as connection:  # type: ignore[attr-defined]
        config.attributes["connection"] = connection
        command.upgrade(config, "0009")
        assert "scan_column_profile" not in inspect(connection).get_table_names()
        command.upgrade(config, "0010")
        names = {c["name"] for c in inspect(connection).get_columns("scan_column_profile")}
        assert names == {"scan_id", "version", "columns"}
        command.downgrade(config, "0009")
        assert "scan_column_profile" not in inspect(connection).get_table_names()
        assert connection.execute(text("SELECT version_num FROM alembic_version")).scalar() == (
            "0009"
        )
    Database(url).migrate()
