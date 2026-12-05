"""Uji Phase 10: daftar dan detail dataset untuk web UI R1 (ADR 0028 K4, `ui-design.md` K-15).

Aturan: cakupan instans (semua akun melihat semua dataset), hanya dataset yang punya scan yang
belum dihapus, urut scan terakhir menurun (W5-K7), detail 404 `not_found` bila tidak ada. Kontrak
`/v1` hanya bertambah (AC-10); snapshot OpenAPI diperbarui di `tests/contracts/openapi_v1.json`.
"""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

from fastapi.testclient import TestClient

from ceteris_server.api import create_app
from ceteris_server.db import Dataset, Scan, now
from ceteris_server.worker import RecordingQueue, ServerContext
from tests.conftest import SmallPilot
from tests.test_scan import _dirty_frame
from tests.test_server import _context, _upload, authed_client


def _set_created(context: ServerContext, scan_id: str, minutes_ago: int) -> None:
    with context.db.session() as session:
        scan = session.get(Scan, scan_id)
        assert scan is not None
        scan.created_at = now() - timedelta(minutes=minutes_ago)


def test_adr0028_dataset_list_is_instance_wide_sorted_by_last_scan_and_hides_empty(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    frame, _ = _dirty_frame(small_pilot, 0)

    older = _upload(client, frame)
    newer = _upload(client, frame)
    _set_created(context, older["id"], minutes_ago=30)
    _set_created(context, newer["id"], minutes_ago=5)
    # Scan kedua untuk dataset lama menjadikannya yang terbaru.
    again = client.post(
        "/v1/scans",
        data={"dataset_id": older["dataset_id"]},
        files={"file": ("data.parquet", frame.to_parquet(index=False), "application/octet-stream")},
    )
    assert again.status_code == 202, again.text

    empty = client.post("/v1/datasets", json={"name": "kosong", "target": "class"}).json()
    deleted_scan = _upload(client, frame)
    with context.db.session() as session:
        scan = session.get(Scan, deleted_scan["id"])
        assert scan is not None
        scan.deleted_at = now()

    other_user = authed_client(context, email="lain@example.com")
    for viewer in (client, other_user):
        response = viewer.get("/v1/datasets")
        assert response.status_code == 200
        rows = response.json()
        assert [r["id"] for r in rows] == [older["dataset_id"], newer["dataset_id"]]
        assert empty["id"] not in {r["id"] for r in rows}
        assert deleted_scan["dataset_id"] not in {r["id"] for r in rows}
        assert set(rows[0]) == {"id", "name", "target", "created_at", "last_scan_at"}
        assert rows[0]["last_scan_at"] is not None


def test_adr0028_dataset_detail_returns_last_scan_or_404(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    scan = _upload(client, _dirty_frame(small_pilot, 0)[0])

    detail = client.get(f"/v1/datasets/{scan['dataset_id']}")
    assert detail.status_code == 200
    body = detail.json()
    assert body["name"] == "churn" and body["target"] == "class"
    assert body["last_scan_at"] == scan["created_at"]

    empty = client.post("/v1/datasets", json={"name": "baru", "target": "y"}).json()
    no_scan = client.get(f"/v1/datasets/{empty['id']}")
    assert no_scan.status_code == 200 and no_scan.json()["last_scan_at"] is None

    missing = client.get("/v1/datasets/ds_tidak_ada")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "not_found"

    with context.db.session() as session:
        row = session.get(Dataset, empty["id"])
        assert row is not None
        row.deleted_at = now()
    assert client.get(f"/v1/datasets/{empty['id']}").status_code == 404


def test_adr0028_dataset_endpoints_require_a_bearer_token(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    anon = TestClient(create_app(context))
    for path in ("/v1/datasets", "/v1/datasets/ds_x"):
        response = anon.get(path)
        assert response.status_code == 401, path
        assert response.json()["error"]["code"] == "unauthorized"
