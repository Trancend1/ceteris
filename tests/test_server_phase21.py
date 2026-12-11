"""Phase 21: prioritizer (F-L08, BR-43, BR-46) dan simulator what-if (F-L07, BR-44, BR-47)."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from ceteris.artifact import load_artifact
from ceteris.recovery import EFFORT, EFFORT_TABLE_VERSION, normalised
from ceteris.scan import CONDITION
from ceteris_server.db import Scan, ScanProfileRow
from ceteris_server.worker import RecordingQueue, ServerContext
from tests.conftest import SmallPilot
from tests.test_scan import _dirty_frame
from tests.test_server import _context, _upload, authed_client


def _done_scan(
    small_pilot: SmallPilot, tmp_path: Path
) -> tuple[ServerContext, TestClient, str, dict]:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    frame, _ = _dirty_frame(small_pilot, 0)
    scan_id = _upload(client, frame)["id"]
    report = client.get(f"/v1/scans/{scan_id}/report").json()
    assert report["findings"], "fixture harus punya temuan"
    return context, client, scan_id, report


def test_br43_br46_priorities_keep_the_report_order_and_add_effort(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    _, client, scan_id, report = _done_scan(small_pilot, tmp_path)
    body = client.get(f"/v1/scans/{scan_id}/priorities").json()
    assert body["effort_table_version"] == EFFORT_TABLE_VERSION
    assert [f["issue_type"] for f in body["findings"]] == [
        f["issue_type"] for f in report["findings"]
    ]
    for got, expected in zip(body["findings"], report["findings"], strict=True):
        assert got["effort"] == EFFORT[got["issue_type"]]
        assert got["recovery_potential"] == expected["recovery_potential"]  # BR-45 apa adanya
        assert got["rows_affected_pct"] == expected["rows_affected_pct"]
    assert "total" not in body  # BR-42


def test_br46_effort_filter_is_done_by_the_server_without_reordering(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    _, client, scan_id, report = _done_scan(small_pilot, tmp_path)
    for levels in (["rendah"], ["sedang"], ["tinggi"], ["rendah", "tinggi"]):
        query = "&".join(f"effort={level}" for level in levels)
        body = client.get(f"/v1/scans/{scan_id}/priorities?{query}").json()
        expected = [
            f["issue_type"] for f in report["findings"] if EFFORT[f["issue_type"]] in levels
        ]
        assert [f["issue_type"] for f in body["findings"]] == expected
    bad = client.get(f"/v1/scans/{scan_id}/priorities?effort=mudah")
    assert bad.status_code == 422


def test_br16_br47_simulation_without_change_equals_the_scan(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    _, client, scan_id, report = _done_scan(small_pilot, tmp_path)
    fixes = [{"issue_type": f["issue_type"], "fraction": 0.0} for f in report["findings"]]
    response = client.post(f"/v1/scans/{scan_id}/simulate", json={"fixes": fixes})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["estimate"]["delta"] == report["estimate"]["delta"]
    assert body["estimate"]["interval_90"] == report["estimate"]["interval_90"]
    assert body["estimate"]["ood_score"] == report["estimate"]["ood_score"]
    assert body["status"]["value"] == report["status"]["value"]
    assert body["status"]["reasons"] == report["status"]["reasons"]
    assert body["status"]["threshold"] == report["status"]["threshold"]
    # BR-44, BR-06: label, skor OOD, dan kalimat kondisi selalu ada.
    assert body["label"] == "simulasi" and body["condition"] == CONDITION
    assert body["experimental"] == report["model"]["experimental"]
    assert body["model_version"] == report["model"]["version"]
    assert body["baseline"] == {
        "delta": report["estimate"]["delta"],
        "interval_90": report["estimate"]["interval_90"],
        "status_value": report["status"]["value"],
    }


def test_br40_br47_full_fix_of_one_finding_matches_the_normalised_profile(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context, client, scan_id, report = _done_scan(small_pilot, tmp_path)
    issue = report["findings"][0]["issue_type"]
    fixes = {"fixes": [{"issue_type": issue, "fraction": 1.0}]}
    first = client.post(f"/v1/scans/{scan_id}/simulate", json=fixes).json()
    again = client.post(f"/v1/scans/{scan_id}/simulate", json=fixes).json()
    assert first == again  # AC-12
    artifact = load_artifact(small_pilot.artifact_dir)
    with context.db.session() as session:
        profile = session.get(ScanProfileRow, scan_id)
        assert profile is not None
        expected = artifact.predict(normalised(profile.features, issue))
    assert first["estimate"]["delta"] == pytest.approx(expected)


@pytest.mark.parametrize(
    "fixes",
    [
        [],
        [{"issue_type": "tidak_ada", "fraction": 0.5}],
        [{"issue_type": "__FIRST__", "fraction": 1.5}],
        [{"issue_type": "__FIRST__", "fraction": 0.5}, {"issue_type": "__FIRST__", "fraction": 1}],
    ],
)
def test_simulation_rejects_invalid_fixes_with_422(
    small_pilot: SmallPilot, tmp_path: Path, fixes: list[dict]
) -> None:
    _, client, scan_id, report = _done_scan(small_pilot, tmp_path)
    first = report["findings"][0]["issue_type"]
    body = [
        {**f, "issue_type": first if f["issue_type"] == "__FIRST__" else f["issue_type"]}
        for f in fixes
    ]
    response = client.post(f"/v1/scans/{scan_id}/simulate", json={"fixes": body})
    assert response.status_code == 422, response.text
    assert response.json()["error"]["code"] == "validation"


def test_simulation_errors_for_missing_scan_profile_and_model(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context, client, scan_id, report = _done_scan(small_pilot, tmp_path)
    fixes = {"fixes": [{"issue_type": report["findings"][0]["issue_type"], "fraction": 0.5}]}
    assert client.post("/v1/scans/scn_tidak_ada/simulate", json=fixes).status_code == 404
    assert client.get("/v1/scans/scn_tidak_ada/priorities").status_code == 404
    with context.db.session() as session:
        session.get(Scan, scan_id).model_version = "9.9.9-tidak-ada"  # type: ignore[union-attr]
    missing_model = client.post(f"/v1/scans/{scan_id}/simulate", json=fixes)
    assert missing_model.status_code == 503
    assert missing_model.json()["error"]["code"] == "model_unavailable"
    with context.db.session() as session:
        session.delete(session.get(ScanProfileRow, scan_id))
    no_profile = client.post(f"/v1/scans/{scan_id}/simulate", json=fixes)
    assert no_profile.status_code == 409
    assert no_profile.json()["error"]["code"] == "profile_unavailable"


def test_priorities_and_simulation_wait_for_a_finished_scan(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    frame, _ = _dirty_frame(small_pilot, 0)
    scan_id = _upload(client, frame)["id"]
    fixes = {"fixes": [{"issue_type": "missing", "fraction": 0.5}]}
    for response in (
        client.get(f"/v1/scans/{scan_id}/priorities"),
        client.post(f"/v1/scans/{scan_id}/simulate", json=fixes),
    ):
        assert response.status_code == 409
        assert response.json()["error"]["code"] == "not_ready"
