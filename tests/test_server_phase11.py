"""Uji Phase 11: umpan balik satu klik di laporan web (ADR 0026 K2, ADR 0028 K4).

Aturan: satu jawaban per (pengguna, scan), jawaban kedua mengganti yang pertama; 409 `not_ready`
bila scan belum `done`; GET 404 `not_found` bila pengguna belum menjawab. Kontrak `/v1` hanya
bertambah (AC-10); `ScanReport` tetap 1.0 (BR-60).
"""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from ceteris_server.api import create_app
from ceteris_server.db import Scan, ScanFeedback, now
from ceteris_server.worker import RecordingQueue, ServerContext
from tests.conftest import SmallPilot
from tests.test_scan import _dirty_frame
from tests.test_server import _context, _upload, authed_client


def _mark_done(context: ServerContext, scan_id: str) -> None:
    with context.db.session() as session:
        scan = session.get(Scan, scan_id)
        assert scan is not None
        scan.status = "done"
        scan.finished_at = now()


def test_adr0028_feedback_is_idempotent_per_user_and_scan(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    scan = _upload(client, _dirty_frame(small_pilot, 0)[0])
    path = f"/v1/scans/{scan['id']}/feedback"

    assert client.get(path).status_code == 404
    assert client.get(path).json()["error"]["code"] == "not_found"

    queued = client.post(path, json={"changed_decision": True})
    assert queued.status_code == 409
    assert queued.json()["error"]["code"] == "not_ready"

    _mark_done(context, scan["id"])
    first = client.post(path, json={"changed_decision": True})
    assert first.status_code == 200, first.text
    assert first.json()["changed_decision"] is True
    assert set(first.json()) == {"changed_decision", "answered_at"}

    second = client.post(path, json={"changed_decision": False})
    assert second.status_code == 200
    assert second.json()["changed_decision"] is False
    assert second.json()["answered_at"] >= first.json()["answered_at"]

    read = client.get(path)
    assert read.status_code == 200 and read.json()["changed_decision"] is False

    # Pengguna lain punya jawabannya sendiri.
    other = authed_client(context, email="lain@example.com")
    assert other.get(path).status_code == 404
    assert other.post(path, json={"changed_decision": True}).status_code == 200
    assert client.get(path).json()["changed_decision"] is False

    with context.db.session() as session:
        rows = session.execute(
            select(func.count()).select_from(ScanFeedback).where(ScanFeedback.scan_id == scan["id"])
        ).scalar_one()
    assert rows == 2


def test_adr0028_feedback_rejects_unknown_scans_and_bad_bodies(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)

    for method in ("get", "post"):
        kwargs = {"json": {"changed_decision": True}} if method == "post" else {}
        missing = getattr(client, method)("/v1/scans/scn_tidak_ada/feedback", **kwargs)
        assert missing.status_code == 404, method
        assert missing.json()["error"]["code"] == "not_found"

    scan = _upload(client, _dirty_frame(small_pilot, 0)[0])
    _mark_done(context, scan["id"])
    path = f"/v1/scans/{scan['id']}/feedback"
    for body in ({}, {"changed_decision": "mungkin"}, {"changed_decision": True, "x": 1}):
        response = client.post(path, json=body)
        assert response.status_code == 422, body
        assert response.json()["error"]["code"] == "validation"

    with context.db.session() as session:
        row = session.get(Scan, scan["id"])
        assert row is not None
        row.deleted_at = now()
    assert client.post(path, json={"changed_decision": True}).status_code == 404


def test_adr0028_feedback_requires_a_bearer_token(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    anon = TestClient(create_app(context))
    assert anon.get("/v1/scans/scn_x/feedback").status_code == 401
    response = anon.post("/v1/scans/scn_x/feedback", json={"changed_decision": True})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "unauthorized"
