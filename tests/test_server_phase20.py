"""Uji Phase 20: pratinjau unggahan, katalog dataset, dan penilaian per dataset (layar 07–09).

Keputusan: ADR 0035 K4 (G9-18, penilaian terbaru per seri dari semua unggahan), K5 (netral
sumber); persetujuan pemilik repo 10/12/2026 atas tiga endpoint, nama dataset opsional, dan templat
tautan sumber. Aturan: BR-95 (tidak ada tingkat gabungan), AC-6, AC-10. Fixture sintetis.
"""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from ceteris_server.api import create_app
from ceteris_server.db import Assessment
from ceteris_server.worker import RecordingQueue
from tests.conftest import SmallPilot
from tests.test_server import _context, authed_client
from tests.test_server_phase18 import _pages, _post, _stored_keys
from tests.test_terusan import _csv, _row

URL = "https://sumber.contoh/dataset/{dataset_id}"


def _extra_series() -> list[tuple[str, tuple[str, bytes, str]]]:
    rows = [
        _row(
            f"x{i}", f"{2010 + i}", f"{2010 + i}-01-01", f"{2010 + i}-12-31", value=str(10 + i % 3)
        )
        for i in range(10)
    ]
    return [("files", ("tambahan.csv", _csv(*rows), "text/csv"))]


# --- pratinjau (layar 09) ---


def test_preview_lists_series_without_storing_anything(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    response = client.post("/v1/assessments/preview", files=_pages())
    assert response.status_code == 200, response.text
    body = response.json()
    assert [(f["name"], f["rows"]) for f in body["files"]] == [
        ("observations-page-1.csv", 50),
        ("observations-page-2.csv", 25),
    ]
    assert body["duplicates_dropped"] == 3
    assert len(body["series"]) == 5
    assert "1035" not in response.text  # AC-6: tanpa nilai observasi
    assert _stored_keys(context) == []
    with context.db.session() as session:
        assert session.query(Assessment).count() == 0


def test_preview_reports_rejection_reasons(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot))
    files = [("files", ("asing.csv", b"a,b\n1,2\n", "text/csv"))]
    response = client.post("/v1/assessments/preview", files=files)
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "input_contract"
    assert error["details"][0].startswith("BR-90 missing_columns: asing.csv")
    parquet = [("files", ("data.parquet", b"PAR1", "application/octet-stream"))]
    assert client.post("/v1/assessments/preview", files=parquet).status_code == 415


def test_preview_applies_uploader_frequency(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot))
    content = _csv(_row("o1", "2020-S1", "2020-01-01", "2020-06-30"))
    files = [("files", ("semester.csv", content, "text/csv"))]
    body = client.post("/v1/assessments/preview", files=files, data={"frequency": "monthly"}).json()
    assert body["series"][0]["frequency_source"] == "uploader"


# --- katalog (layar 07) ---


def test_catalog_is_empty_before_any_finished_assessment(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    client = authed_client(_context(tmp_path, small_pilot, queue=RecordingQueue()))
    assert client.get("/v1/source-datasets").json() == []
    _post(client, _pages())  # masih antre
    assert client.get("/v1/source-datasets").json() == []


def test_catalog_row_counts_series_per_level(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot, source_dataset_url=URL)
    client = authed_client(context)
    _post(client, _pages(), dataset_name="  Harga sintetis  ")
    (row,) = client.get("/v1/source-datasets").json()
    assert row["dataset_id"] == "swzg1g8k"
    assert row["name"] == "Harga sintetis"
    assert row["source_url"] == "https://sumber.contoh/dataset/swzg1g8k"
    assert row["n_uploads"] == 1 and row["n_series"] == 5
    assert sum(row["levels"].values()) == 5
    assert row["data_as_of"] == "2026-12-07"
    assert row["last_assessed_at"] is not None


def test_catalog_filters_and_pages(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot))
    _post(client, _pages(), dataset_id="aaa", dataset_name="Inflasi daerah")
    _post(client, _pages(), dataset_id="bbb")
    ids = [r["dataset_id"] for r in client.get("/v1/source-datasets").json()]
    assert sorted(ids) == ["aaa", "bbb"]
    assert [r["dataset_id"] for r in client.get("/v1/source-datasets?q=INFLASI").json()] == ["aaa"]
    assert [r["dataset_id"] for r in client.get("/v1/source-datasets?q=bb").json()] == ["bbb"]
    assert len(client.get("/v1/source-datasets?limit=1").json()) == 1
    assert len(client.get("/v1/source-datasets?limit=1&offset=1").json()) == 1
    rows = client.get("/v1/source-datasets").json()
    present = {level for r in rows for level, n in r["levels"].items() if n}
    for level in ("perlu_ditinjau", "tidak_dinilai", "tanpa_temuan"):
        filtered = client.get(f"/v1/source-datasets?level={level}").json()
        assert (len(filtered) == 2) == (level in present)
    assert client.get("/v1/source-datasets?level=benar").status_code == 422
    assert client.get("/v1/source-datasets?freshness=terlambat").status_code == 200


def test_source_link_is_absent_without_template(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot))
    _post(client, _pages())
    (row,) = client.get("/v1/source-datasets").json()
    assert row["source_url"] is None and row["name"] is None


# --- penilaian dataset (layar 08) ---


def test_k4_dataset_view_merges_uploads_newest_series_first(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    client = authed_client(_context(tmp_path, small_pilot))
    first = _post(client, _pages()).json()
    second = _post(client, _pages()).json()
    third = _post(client, _extra_series()).json()
    assert third["status"] == "done"
    detail = client.get("/v1/source-datasets/swzg1g8k").json()
    # Hanya unggahan yang menyumbang seri yang dihitung (audit G10): yang pertama tertimpa semua.
    assert detail["n_uploads"] == 2 and detail["n_series"] == 6
    origins = {s["series_key"]["indicator_id"]: s["assessment_id"] for s in detail["series"]}
    assert origins.pop("ind") == third["id"]
    assert set(origins.values()) == {second["id"]}
    assert first["id"] not in origins.values()
    assert detail["rule_version"] == "ts-0.2" and detail["experimental"] is True
    assert detail["parameters"]["min_obs"] == 8
    order = ["perlu_ditinjau", "tidak_dinilai", "tanpa_temuan"]
    levels = [order.index(s["trust"]["level"]) for s in detail["series"]]
    assert levels == sorted(levels)
    assert sum(detail["levels"].values()) == detail["n_series"]


def test_dataset_view_before_the_worker_finishes(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot, queue=RecordingQueue()))
    _post(client, _pages(), dataset_name="Antre")
    detail = client.get("/v1/source-datasets/swzg1g8k").json()
    assert detail["series"] == [] and detail["n_uploads"] == 0
    # Nama hanya dari unggahan selesai (audit G10): unggahan yang antre atau ditolak tidak dipakai.
    assert detail["name"] is None and detail["last_assessed_at"] is None
    assert client.get("/v1/source-datasets/tidak-ada").status_code == 404


def test_platform_endpoints_require_a_bearer_token(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = TestClient(create_app(_context(tmp_path, small_pilot, queue=RecordingQueue())))
    assert client.post("/v1/assessments/preview", files=_pages()).status_code == 401
    assert client.get("/v1/source-datasets").status_code == 401
    assert client.get("/v1/source-datasets/swzg1g8k").status_code == 401


def test_release_lag_is_optional_and_leaves_freshness_unassessed(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    client = authed_client(_context(tmp_path, small_pilot))
    data = {"dataset_id": "tanpa-jeda", "data_as_of": "2026-12-07", "coverage_confirmed": "true"}
    body = client.post("/v1/assessments", data=data, files=_pages()).json()
    assert body["status"] == "done" and body["source"]["release_lag_days"] is None
    detail = client.get("/v1/source-datasets/tanpa-jeda").json()
    for series in detail["series"]:
        assert series["freshness"]["value"] == "tidak_dinilai"
        assert "release_lag_unknown" in [r["code"] for r in series["trust"]["reasons"]]


# --- audit G10 ---


def test_g10_backfilled_older_data_does_not_replace_newer_series(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    """ADR 0035 K4 (keputusan G10): terbaru = tanggal data terbaru, lalu waktu unggah."""
    client = authed_client(_context(tmp_path, small_pilot))
    newer = _post(client, _pages(), data_as_of="2026-12-07").json()
    older = _post(client, _pages(), data_as_of="2026-01-01").json()
    detail = client.get("/v1/source-datasets/swzg1g8k").json()
    assert {s["assessment_id"] for s in detail["series"]} == {newer["id"]}
    assert older["id"] != newer["id"]
    assert detail["data_as_of"] == "2026-12-07" and detail["n_uploads"] == 1


def test_g10_series_carry_their_own_trace_and_uploaded_range(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    client = authed_client(_context(tmp_path, small_pilot))
    _post(client, _pages())
    series = client.get("/v1/source-datasets/swzg1g8k").json()["series"]
    for item in series:
        assert item["rule_version"] == "ts-0.2"
        assert item["parameters"]["shift_threshold"] == 3.0
        assert item["first_period"] and item["last_period"]
        assert item["first_period"] <= item["last_period"]


def test_g10_name_comes_from_finished_uploads_only(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot))
    _post(client, _pages(), dataset_name="Inflasi")
    rejected = [("files", ("asing.csv", b"a,b\n1,2\n", "text/csv"))]
    _post(client, rejected, dataset_name="Infalsi")
    assert client.get("/v1/source-datasets/swzg1g8k").json()["name"] == "Inflasi"


def test_g10_preview_is_capped_below_the_upload_limit(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    """K-d: pratinjau di proses API dibatasi (pengecualian AC-6); unggahan tetap bisa dikirim."""
    context = _context(tmp_path, small_pilot, preview_max_bytes=1000)
    client = authed_client(context)
    response = client.post("/v1/assessments/preview", files=_pages())
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "preview_too_large"
    assert _post(client, _pages()).status_code == 202


def test_g10_upload_size_error_names_the_total_limit(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    client = authed_client(_context(tmp_path, small_pilot, max_upload_bytes=3 * 1024 * 1024))
    big = [("files", (f"h{i}.csv", b"x" * (2 * 1024 * 1024), "text/csv")) for i in range(2)]
    response = _post(client, big)
    assert response.status_code == 413
    assert response.json()["error"]["message"] == "ukuran seluruh berkas melebihi 3 MB"


def test_g10_dataset_id_and_name_are_validated(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot))
    for bad in ("..", ".", ".rahasia", "unggah"):
        response = _post(client, _pages(), dataset_id=bad)
        assert response.status_code == 422, bad
        assert response.json()["error"]["details"][0]["loc"][-1] == "dataset_id"
    response = _post(client, _pages(), dataset_name="a\x00b")
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["loc"][-1] == "dataset_name"


def test_g10_rejected_upload_stores_no_cell_value(small_pilot: SmallPilot, tmp_path: Path) -> None:
    """AC-6, G9-26: alasan penolakan tidak mengutip isi sel."""
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    row = _row("o1", "2020", "2020-01-01", "2020-12-31", value="98765x4")
    files = [("files", ("a.csv", _csv(row), "text/csv"))]
    body = _post(client, files).json()
    assert body["status"] == "failed"
    assert "98765x4" not in str(body)
    preview = client.post("/v1/assessments/preview", files=files)
    assert preview.status_code == 422 and "98765x4" not in preview.text
