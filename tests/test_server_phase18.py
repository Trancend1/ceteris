"""Uji Phase 18: impor ekspor deret waktu lewat API, worker, housekeeping, dan CLI (F-L16).

Keputusan dan aturan: ADR 0035 K3.2 (gabungan halaman, penolakan utuh), K3.3 (frekuensi dari
pengunggah), K3.5 (berkas dihapus setelah dibaca), K3.7 (hash berkas), K3.8 (pernyataan cakupan);
BR-90, BR-97 dan AC-6 (tanpa nilai seri di metadata store); AC-10 (`/v1` hanya bertambah).
Fixture `tests/fixtures/terusan/` sintetis.
"""

from __future__ import annotations

import hashlib
import json
from datetime import timedelta
from pathlib import Path
from typing import Any

import typer
from fastapi.testclient import TestClient
from typer.testing import CliRunner

from ceteris.cli import app as cli_app
from ceteris_server import assessments
from ceteris_server.db import Assessment, now
from ceteris_server.manage import housekeeping
from ceteris_server.worker import RecordingQueue, ServerContext
from tests.conftest import SmallPilot
from tests.test_server import _context, authed_client
from tests.test_terusan import HEADER, PAGES, _csv, _row

META = {
    "dataset_id": "swzg1g8k",
    "data_as_of": "2026-12-07",
    "release_lag_days": "30",
    "coverage_confirmed": "true",
}


def _pages() -> list[tuple[str, tuple[str, bytes, str]]]:
    return [("files", (p.name, p.read_bytes(), "text/csv")) for p in PAGES]


def _post(
    client: TestClient,
    files: list[tuple[str, tuple[str, bytes, str]]],
    **meta: str,
) -> Any:
    return client.post("/v1/assessments", data={**META, **meta}, files=files)


def _stored_keys(context: ServerContext) -> list[str]:
    root = Path(context.settings.object_store.removeprefix("local:")) / "assessments"
    return sorted(p.as_posix() for p in root.rglob("*") if p.is_file()) if root.exists() else []


def test_f_l16_upload_reads_pages_records_source_and_purges_files(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    response = _post(client, _pages())
    assert response.status_code == 202, response.text
    body = response.json()
    assert body["status"] == "done"  # antrian sinkron: job sudah berjalan
    source = body["source"]
    assert source["system"] == "terusan"
    assert source["ingest"] == "manual_upload"
    assert (source["dataset_id"], source["data_as_of"]) == ("swzg1g8k", "2026-12-07")
    assert (source["release_lag_days"], source["coverage_confirmed"]) == (30, True)
    assert source["duplicates_dropped"] == 3
    assert [(f["name"], f["rows"]) for f in source["files"]] == [
        ("observations-page-1.csv", 50),
        ("observations-page-2.csv", 25),
    ]
    assert source["files"][0]["sha256"] == hashlib.sha256(PAGES[0].read_bytes()).hexdigest()
    series = {
        (s["series_key"]["indicator_id"], s["series_key"]["geo_id"]): s for s in body["series"]
    }
    assert len(series) == 5
    pdb = series[("sint-pdb", "IDN")]
    assert (pdb["n_obs"], pdb["n_missing"], pdb["frequency"]) == (11, 1, "annual")
    assert (pdb["first_period"], pdb["last_period"]) == ("2010", "2021")
    assert body["error"] is None
    # K3.5: berkas unggahan sudah dihapus dari object store
    assert _stored_keys(context) == []
    with context.db.session() as session:
        row = session.get(Assessment, body["id"])
        assert row is not None and row.files_purged_at is not None
    assert client.get(f"/v1/assessments/{body['id']}").json() == body


def test_ac6_metadata_store_holds_no_series_values(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot)
    body = _post(authed_client(context), _pages()).json()
    with context.db.session() as session:
        row = session.get(Assessment, body["id"])
        assert row is not None
        stored = json.dumps([row.files, row.summary, row.report, row.error])
    for value in ("1035.00", "1035.0", "12000.00", "3.10"):
        assert value not in stored


def test_k3_2_one_bad_page_fails_the_whole_upload(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot)
    files = [*_pages(), ("files", ("asing.csv", b"a,b\n1,2\n", "text/csv"))]
    body = _post(authed_client(context), files).json()
    assert body["status"] == "failed"
    assert body["error"]["code"] == "input_contract"
    assert body["error"]["details"] == [
        "BR-90 missing_columns: asing.csv: observation_id, indicator_id, period, period_start, "
        "period_end, value, unit, status, geo_id"
    ]
    assert body["series"] == []
    assert body["source"]["duplicates_dropped"] is None
    assert _stored_keys(context) == []


def test_k3_2_conflicting_observation_is_rejected(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot)
    first = _csv(_row("o1", "2020", "2020-01-01", "2020-12-31", value="1.0"))
    second = _csv(_row("o1", "2020", "2020-01-01", "2020-12-31", value="2.0"))
    files = [("files", ("h1.csv", first, "text/csv")), ("files", ("h2.csv", second, "text/csv"))]
    body = _post(authed_client(context), files).json()
    assert body["error"]["details"] == ["BR-90 conflicting_observation: o1"]


def test_k3_3_uploader_frequency_fills_unknown_series(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot)
    content = _csv(_row("o1", "2020-S1", "2020-01-01", "2020-06-30"))
    files = [("files", ("semester.csv", content, "text/csv"))]
    body = _post(authed_client(context), files, frequency="monthly").json()
    assert body["frequency"] == "monthly"
    (series,) = body["series"]
    assert (series["frequency"], series["frequency_source"]) == ("monthly", "uploader")


def test_upload_rejects_non_csv_files_before_storing(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot)
    files = [("files", ("data.parquet", b"PAR1", "application/octet-stream"))]
    response = _post(authed_client(context), files)
    assert response.status_code == 415
    assert response.json()["error"]["code"] == "input_contract"
    assert _stored_keys(context) == []


def test_upload_validates_uploader_fields(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot))
    for bad in (
        {"dataset_id": "bukan id/../"},
        {"release_lag_days": "-1"},
        {"data_as_of": "07/12/2026"},
        {"frequency": "weekly"},
    ):
        response = _post(client, _pages(), **bad)
        assert response.status_code == 422, bad
        assert response.json()["error"]["code"] == "validation"
    response = client.post("/v1/assessments", data={"dataset_id": "x"}, files=_pages())
    assert response.status_code == 422


def test_total_upload_size_is_limited(small_pilot: SmallPilot, tmp_path: Path) -> None:
    size = sum(p.stat().st_size for p in PAGES)
    context = _context(tmp_path, small_pilot, max_upload_bytes=size - 1)
    response = _post(authed_client(context), _pages())
    assert response.status_code == 413
    assert _stored_keys(context) == []
    with context.db.session() as session:
        assert session.query(Assessment).count() == 0


def test_assessment_endpoints_require_a_bearer_token(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    from ceteris_server.api import create_app

    client = TestClient(create_app(_context(tmp_path, small_pilot, queue=RecordingQueue())))
    assert _post(client, _pages()).status_code == 401
    assert client.get("/v1/assessments/asm_x").status_code == 401
    assert client.get("/v1/source-datasets/swzg1g8k/assessments").status_code == 401


def test_unknown_assessment_is_404(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot, queue=RecordingQueue()))
    response = client.get("/v1/assessments/asm_tidak_ada")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_k4_uploads_are_listed_per_source_dataset_newest_first(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    first = _post(client, _pages()).json()
    second = _post(client, _pages()).json()
    _post(client, _pages(), dataset_id="lain")
    with context.db.session() as session:
        row = session.get(Assessment, first["id"])
        assert row is not None
        row.created_at = now() - timedelta(minutes=5)
    listed = client.get("/v1/source-datasets/swzg1g8k/assessments").json()
    assert [a["id"] for a in listed] == [second["id"], first["id"]]
    assert all(a["status"] == "queued" and a["series"] == [] for a in listed)
    paged = client.get("/v1/source-datasets/swzg1g8k/assessments?limit=1&offset=1").json()
    assert [a["id"] for a in paged] == [first["id"]]
    assert client.get("/v1/source-datasets/kosong/assessments").json() == []


def test_queue_failure_marks_failed_and_purges_files(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    class BrokenQueue(RecordingQueue):
        def enqueue_assessment(self, assessment_id: str, trace_id: str) -> None:
            raise ConnectionError("redis mati")

    context = _context(tmp_path, small_pilot, queue=BrokenQueue())
    response = _post(authed_client(context), _pages())
    assert response.status_code == 503
    with context.db.session() as session:
        (row,) = session.query(Assessment).all()
        assert row.status == "failed" and row.error is not None
        assert row.error["code"] == "internal"
        assert row.files_purged_at is not None
    assert _stored_keys(context) == []


def test_job_is_idempotent(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot)
    body = _post(authed_client(context), _pages()).json()
    assert assessments.run_assessment(body["id"]) == "done"
    assert assessments.run_assessment("asm_tidak_ada") == "missing"


def test_housekeeping_reaps_stuck_uploads_and_purges_their_files(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    body = _post(authed_client(context), _pages()).json()
    assert len(_stored_keys(context)) == 2  # menunggu worker: berkas masih ada
    with context.db.session() as session:
        row = session.get(Assessment, body["id"])
        assert row is not None
        row.created_at = now() - timedelta(days=1)
    result = housekeeping(context)
    assert result["stuck_assessments_failed"] == 1
    assert result["assessment_files_purged"] == 1
    assert _stored_keys(context) == []
    assert housekeeping(context)["assessment_files_purged"] == 0


# --- CLI (ceteris.cli) ---


def test_cli_checks_export_pages_and_prints_series_without_values() -> None:
    result = CliRunner().invoke(cli_app, ["deret-waktu", "periksa", *map(str, PAGES)])
    assert result.exit_code == 0, result.output
    payload = json.loads(result.output)
    assert payload["duplicates_dropped"] == 3
    assert [f["rows"] for f in payload["files"]] == [50, 25]
    assert len(payload["series"]) == 5
    assert "1035" not in result.output


def test_cli_rejects_an_unknown_file_with_exit_code_2(tmp_path: Path) -> None:
    bad = tmp_path / "asing.csv"
    bad.write_text("a,b\n1,2\n", encoding="utf-8")
    result = CliRunner().invoke(cli_app, ["deret-waktu", "periksa", str(bad)])
    assert result.exit_code == 2
    assert "missing_columns" in result.output


def test_cli_applies_uploader_frequency(tmp_path: Path) -> None:
    page = tmp_path / "semester.csv"
    page.write_bytes(_csv(_row("o1", "2020-S1", "2020-01-01", "2020-06-30"), header=HEADER))
    result = CliRunner().invoke(
        cli_app, ["deret-waktu", "periksa", str(page), "--frekuensi", "monthly"]
    )
    assert result.exit_code == 0, result.output
    (series,) = json.loads(result.output)["series"]
    assert series["frequency_source"] == "uploader"


def test_cli_keeps_the_scan_command() -> None:
    # Periksa dari definisi perintah, bukan teks bantuan: Rich di CI menyisipkan kode warna.
    command = typer.main.get_command(cli_app)
    assert isinstance(command, typer.core.TyperGroup)
    scan = command.commands["scan"]
    assert "target" in {p.name for p in scan.params}
    assert CliRunner().invoke(cli_app, ["scan", "--help"]).exit_code == 0
