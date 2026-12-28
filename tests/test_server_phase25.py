"""Phase 25: drift antar-versi dan tanda PII lewat API (BR-68, BR-77). Nilai PII di sini buatan."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from ceteris_server.db import Scan, ScanColumnProfileRow
from ceteris_server.worker import RecordingQueue, ServerContext
from tests.conftest import SmallPilot
from tests.test_scan import _dirty_frame
from tests.test_server import _context, _upload, authed_client

PLANTED = "111111"


@pytest.fixture
def context(small_pilot: SmallPilot, tmp_path: Path) -> ServerContext:
    return _context(tmp_path, small_pilot)


def _with_pii(frame: pd.DataFrame) -> pd.DataFrame:
    """Tiga kolom sensitif dengan sedikit nilai unik, agar tidak dikeluarkan sebagai kolom ID."""
    n = len(frame)
    niks = [f"{PLANTED}{1 + i % 28:02d}0190{1 + i % 28:04d}" for i in range(n)]
    return frame.assign(
        kode=pd.Series(niks, index=frame.index).astype("int64"),
        kontak=[f"rahasia{i % 9}@contoh.test" for i in range(n)],
        nama_lengkap=["Orang Rahasia" if i % 2 else "Rahasia Lain" for i in range(n)],
    )


def _rescan(client: TestClient, frame: pd.DataFrame, dataset_id: str) -> str:
    response = client.post(
        "/v1/scans",
        data={"dataset_id": dataset_id},
        files={"file": ("data.parquet", frame.to_parquet(index=False))},
    )
    assert response.status_code == 202, response.text
    return str(response.json()["id"])


def _pair(
    context: ServerContext, small_pilot: SmallPilot, client: TestClient
) -> tuple[str, str, str, pd.DataFrame]:
    frame, _ = _dirty_frame(small_pilot, 0)
    first = _upload(client, frame)
    second = _rescan(client, frame.assign(baru=range(len(frame))), first["dataset_id"])
    return first["dataset_id"], first["id"], second, frame


def _error(response: Any) -> tuple[int, str]:
    return response.status_code, response.json()["error"]["code"]


def _downgrade(context: ServerContext, scan_id: str) -> None:
    """Jadikan profil tersimpan seperti buatan Phase 24."""
    with context.db.session() as session:
        row = session.get(ScanColumnProfileRow, scan_id)
        assert row is not None
        row.version = "c1"
        row.columns = [{k: v for k, v in c.items() if k != "pii"} for c in row.columns]


# --- F-L25: tanda PII ---


def test_br77_columns_carry_marks_without_values(
    context: ServerContext, small_pilot: SmallPilot, caplog: pytest.LogCaptureFixture
) -> None:
    client = authed_client(context)
    frame, _ = _dirty_frame(small_pilot, 0)
    with caplog.at_level(logging.DEBUG):
        scan_id = _upload(client, _with_pii(frame))["id"]
        responses = [
            client.get(f"/v1/scans/{scan_id}{path}").text
            for path in ("", "/columns", "/explanation", "/report", "/priorities")
        ] + [client.get("/v1/catalog").text]
    columns = {c["name"]: c for c in client.get(f"/v1/scans/{scan_id}/columns").json()["columns"]}
    assert columns["kode"]["pii"] == [{"kind": "nik", "basis": "content"}]
    assert columns["kode"]["stats_hidden"] == "pii" and columns["kode"]["median"] is None
    assert columns["kontak"]["pii"] == [{"kind": "email", "basis": "content"}]
    assert columns["nama_lengkap"]["pii"] == [{"kind": "person_name", "basis": "name"}]
    with context.db.session() as session:
        names = session.execute(text("SELECT name FROM sqlite_master WHERE type = 'table'"))
        tables = list(names.scalars())
        stored = [str(session.execute(text(f'SELECT * FROM "{t}"')).all()) for t in tables]
    for output in (*responses, *stored, caplog.text):
        for value in (PLANTED, "rahasia", "Rahasia"):
            assert value not in output


def test_br77_drift_does_not_bring_back_numbers_of_a_phase_24_scan(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    client = authed_client(context)
    frame, _ = _dirty_frame(small_pilot, 0)
    first = _upload(client, _with_pii(frame))
    _downgrade(context, first["id"])
    with context.db.session() as session:
        row = session.get(ScanColumnProfileRow, first["id"])
        assert row is not None
        number = {"q1": 1.11111e15, "median": 1.11111e15, "q3": 1.11112e15, "stats_hidden": None}
        row.columns = [{**c, **number} if c["name"] == "kode" else c for c in row.columns]
    second = _rescan(client, _with_pii(frame), first["dataset_id"])
    response = client.get(f"/v1/scans/{second}/drift")
    kode = next(c for c in response.json()["columns"] if c["name"] == "kode")
    assert kode["before"]["median"] is None and "distribution_unavailable" in kode["notes"]
    for value in (PLANTED, "rahasia", "Rahasia"):
        assert value not in response.text


def test_br77_failed_detection_stores_no_column_profile(
    context: ServerContext,
    small_pilot: SmallPilot,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    def broken(_: str, column: pd.Series) -> None:
        raise ValueError(str(column.iloc[0]))

    monkeypatch.setattr("ceteris.dqprofile.detect", broken)
    client = authed_client(context)
    frame, _ = _dirty_frame(small_pilot, 0)
    with caplog.at_level(logging.DEBUG):
        scan_id = _upload(client, _with_pii(frame)[["kode", *frame.columns]])["id"]
    assert client.get(f"/v1/scans/{scan_id}").json()["status"] == "done"
    assert _error(client.get(f"/v1/scans/{scan_id}/columns")) == (404, "column_profile_unavailable")
    assert "profil kolom" in caplog.text and PLANTED not in caplog.text


def test_br61_profiles_from_phase_24_are_not_checked(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    client = authed_client(context)
    frame, _ = _dirty_frame(small_pilot, 0)
    scan_id = _upload(client, frame)["id"]
    _downgrade(context, scan_id)
    body = client.get(f"/v1/scans/{scan_id}/columns").json()
    assert body["version"] == "c1" and all(c["pii"] is None for c in body["columns"])


def test_br73_explanation_tells_which_columns_are_marked(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    """Ekspor HTML memakai tanda ini untuk tidak menyebut kolom PII."""
    client = authed_client(context)
    frame, _ = _dirty_frame(small_pilot, 0)
    marked = _with_pii(frame).assign(kosong=1.5)
    first = marked.index[: len(marked) * 9 // 10]
    marked.loc[first, "kontak"] = None
    marked.loc[first, "kosong"] = None
    scan_id = _upload(client, marked)["id"]
    items = client.get(f"/v1/scans/{scan_id}/explanation").json()["items"]
    shares = next(i for i in items if i["code"] == "most_missing")["values"]["columns"]
    flags = {s["name"]: s["pii"] for s in shares}
    assert flags["kontak"] is True and flags["kosong"] is False


# --- F-L24: GET /v1/scans/{id}/drift ---


def test_br68_drift_compares_with_the_previous_scan(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    client = authed_client(context)
    dataset_id, first, second, frame = _pair(context, small_pilot, client)
    body = client.get(f"/v1/scans/{second}/drift").json()
    assert body["drift_version"] == "d1" and body["dataset_id"] == dataset_id
    assert (body["before"]["scan_id"], body["after"]["scan_id"]) == (first, second)
    assert body["before"]["n_rows"] == body["after"]["n_rows"] == len(frame)
    assert body["columns"][0]["name"] == "baru"
    assert body["columns"][0]["changes"] == ["column_added"]
    assert body["n_changed"] == 1 and len(body["columns"]) == frame.shape[1] + 1


def test_br68_the_other_scan_can_be_chosen(context: ServerContext, small_pilot: SmallPilot) -> None:
    client = authed_client(context)
    dataset_id, first, second, frame = _pair(context, small_pilot, client)
    third = _rescan(client, frame, dataset_id)
    assert client.get(f"/v1/scans/{third}/drift").json()["before"]["scan_id"] == second
    chosen = client.get(f"/v1/scans/{third}/drift", params={"against": first}).json()
    assert chosen["before"]["scan_id"] == first and chosen["n_changed"] == 0


def test_br68_deleted_and_unfinished_scans_are_skipped(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    client = authed_client(context)
    dataset_id, first, second, frame = _pair(context, small_pilot, client)
    third = _rescan(client, frame, dataset_id)
    fourth = _rescan(client, frame, dataset_id)
    assert client.delete(f"/v1/scans/{third}").status_code == 204
    with context.db.session() as session:
        failed = session.get(Scan, second)
        assert failed is not None
        failed.status, failed.report = "failed", None
    assert client.get(f"/v1/scans/{fourth}/drift").json()["before"]["scan_id"] == first
    unfinished = client.get(f"/v1/scans/{fourth}/drift", params={"against": second})
    assert _error(unfinished) == (422, "drift_not_comparable")


def test_br68_errors(context: ServerContext, small_pilot: SmallPilot) -> None:
    client = authed_client(context)
    _, first, second, frame = _pair(context, small_pilot, client)
    other = _upload(client, frame)["id"]

    def drift(scan: str, against: str | None = None) -> tuple[int, str]:
        params = {"against": against} if against else {}
        return _error(client.get(f"/v1/scans/{scan}/drift", params=params))

    assert drift("scn_x") == (404, "not_found")
    assert drift(first) == (404, "drift_no_previous")
    assert drift(second, other) == (422, "drift_not_comparable")
    assert drift(second, second) == (422, "drift_not_comparable")
    assert drift(second, "scn_x") == (404, "not_found")
    with context.db.session() as session:
        session.delete(session.get(ScanColumnProfileRow, first))
    assert drift(second) == (404, "column_profile_unavailable")


def test_br68_unfinished_scan_has_no_drift(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot, queue=RecordingQueue()))
    frame, _ = _dirty_frame(small_pilot, 0)
    scan_id = _upload(client, frame)["id"]
    assert _error(client.get(f"/v1/scans/{scan_id}/drift")) == (409, "not_ready")


def test_br68_phase_24_profiles_can_be_compared(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    client = authed_client(context)
    _, first, second, _ = _pair(context, small_pilot, client)
    _downgrade(context, first)
    assert client.get(f"/v1/scans/{second}/drift").json()["n_changed"] == 1


def test_br73_unchecked_columns_are_not_reported_as_free_of_pii(
    context: ServerContext, small_pilot: SmallPilot
) -> None:
    """Profil `c1` belum diperiksa: `pii` null, bukan false, agar ekspor bisa mengeluarkannya."""
    client = authed_client(context)
    frame, _ = _dirty_frame(small_pilot, 0)
    scan = _upload(client, _with_pii(frame))

    def marks() -> set[bool | None]:
        items = client.get(f"/v1/scans/{scan['id']}/explanation").json()["items"]
        return {c["pii"] for item in items for c in item["values"]["columns"] or []}

    checked = marks()
    assert checked and None not in checked
    _downgrade(context, scan["id"])
    assert marks() == {None}
