"""Uji Phase 19: worker menyusun `AssessmentReport` 1.0 dan API menyajikannya (F-L17–F-L19).

Aturan: BR-90–BR-97; kontrak `architecture.md` 6.6; AC-6 (tanpa nilai seri), AC-10 (`/v1` hanya
bertambah). Fixture `tests/fixtures/terusan/` sintetis.
"""

from __future__ import annotations

from datetime import UTC
from pathlib import Path

from ceteris.terusan import read_export_paths
from ceteris.timeseries import AssessmentReport, assess
from ceteris_server.db import Assessment
from ceteris_server.worker import RecordingQueue
from tests.conftest import SmallPilot
from tests.test_server import _context, authed_client
from tests.test_server_phase18 import _pages, _post
from tests.test_terusan import PAGES


def test_f_l17_report_is_built_by_the_worker_and_served(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    body = _post(client, _pages()).json()
    response = client.get(f"/v1/assessments/{body['id']}/report")
    assert response.status_code == 200, response.text
    report = AssessmentReport.model_validate(response.json())
    assert report.assessment_id == body["id"]
    assert report.schema_version == "1.0" and report.experimental is True
    assert report.source.dataset_id == "swzg1g8k"
    assert [f.sha256 for f in report.source.files] == [f["sha256"] for f in body["source"]["files"]]
    with context.db.session() as session:
        row = session.get(Assessment, body["id"])
        assert row is not None
        uploaded_at = row.created_at.replace(tzinfo=row.created_at.tzinfo or UTC)
    expected = assess(
        read_export_paths(PAGES),
        assessment_id=body["id"],
        dataset_id="swzg1g8k",
        data_as_of=report.source.data_as_of,
        uploaded_at=uploaded_at,
        release_lag_days=30,
        coverage_confirmed=True,
    )
    assert report == expected  # BR-97: worker dan pemanggilan langsung identik


def test_report_waits_for_the_worker(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot, queue=RecordingQueue()))
    body = _post(client, _pages()).json()
    response = client.get(f"/v1/assessments/{body['id']}/report")
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "not_ready"


def test_rejected_upload_has_no_report(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot))
    files = [("files", ("asing.csv", b"a,b\n1,2\n", "text/csv"))]
    body = _post(client, files).json()
    assert body["status"] == "failed"
    assert client.get(f"/v1/assessments/{body['id']}/report").status_code == 409
    assert client.get("/v1/assessments/asm_tidak_ada/report").status_code == 404
