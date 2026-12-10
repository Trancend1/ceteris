"""Uji perbaikan audit G10 di sisi server: worker penilaian dan migrasi 0006–0007.

Keputusan: ADR 0035 K3.5 (berkas dihapus setelah dinilai); audit G10 (berkas tidak dihapus sebelum
status akhir tersimpan, sehingga job ulang bisa membacanya lagi). Fixture sintetis.
"""

from __future__ import annotations

from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text

import ceteris_server.db as db_module
from ceteris_server import assessments
from ceteris_server.db import Assessment, Database
from ceteris_server.worker import RecordingQueue
from tests.conftest import SmallPilot
from tests.test_server import _context, authed_client
from tests.test_server_phase18 import _pages, _post, _stored_keys


def _broken(*_: object, **__: object) -> str:
    raise RuntimeError("basis data terputus saat menulis hasil")


def test_g10_worker_keeps_files_for_a_retry(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    body = _post(authed_client(context), _pages()).json()
    monkeypatch.setattr(assessments, "_read_and_store", _broken)
    monkeypatch.setattr(assessments, "_retries_left", lambda: 1)
    with pytest.raises(RuntimeError):
        assessments.run_assessment(body["id"])
    assert _stored_keys(context) != []  # berkas tetap ada untuk job ulang
    monkeypatch.undo()
    assert assessments.run_assessment(body["id"]) == "done"
    assert _stored_keys(context) == []


def test_g10_worker_fails_and_purges_when_no_retry_is_left(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    body = _post(authed_client(context), _pages()).json()
    monkeypatch.setattr(assessments, "_read_and_store", _broken)
    monkeypatch.setattr(assessments, "_retries_left", lambda: 0)
    assert assessments.run_assessment(body["id"]) == "failed"
    with context.db.session() as session:
        row = session.get(Assessment, body["id"])
        assert row is not None and row.error is not None
        assert row.error["code"] == "internal" and row.error["message"] == "RuntimeError"
    assert _stored_keys(context) == []


def _alembic(engine_url: str) -> tuple[Config, object]:
    config = Config()
    config.set_main_option("script_location", str(Path(db_module.__file__).parent / "migrations"))
    return config, create_engine(engine_url)


def test_g10_migrations_0006_0007_upgrade_rows_and_downgrade(tmp_path: Path) -> None:
    url = f"sqlite:///{(tmp_path / 'g10.db').as_posix()}"
    config, engine = _alembic(url)
    with engine.begin() as connection:  # type: ignore[attr-defined]
        config.attributes["connection"] = connection
        command.upgrade(config, "0005")
        connection.execute(
            text(
                "INSERT INTO assessment (id, source_system, source_dataset_id, data_as_of,"
                " release_lag_days, coverage_confirmed, status, files, trace_id, created_at)"
                " VALUES ('asm_lama', 'terusan', 'ds', '2026-12-01', 30, 1, 'done', '[]', 't',"
                " '2026-12-01 00:00:00')"
            )
        )
    Database(url).migrate()
    inspector = inspect(engine)
    columns = {c["name"]: c for c in inspector.get_columns("assessment")}
    assert columns["release_lag_days"]["nullable"] is True
    assert "source_dataset_name" in columns
    assert "ix_assessment_status" in {i["name"] for i in inspector.get_indexes("assessment")}
    with engine.begin() as connection:  # type: ignore[attr-defined]
        row = connection.execute(
            text("SELECT release_lag_days, source_dataset_name FROM assessment")
        ).one()
        assert tuple(row) == (30, None)
        connection.execute(text("UPDATE assessment SET release_lag_days = NULL"))
        config.attributes["connection"] = connection
        command.downgrade(config, "0005")
        # Downgrade 0006 tidak bisa dibalik tanpa kehilangan: jeda kosong menjadi 0.
        assert connection.execute(text("SELECT release_lag_days FROM assessment")).scalar() == 0


def test_g10_stored_1_0_reports_are_served_without_an_invented_threshold(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    """AC-10, BR-97: laporan 1.0 tersaji apa adanya; `shift_threshold` tidak dikarang."""
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    body = _post(client, _pages()).json()
    with context.db.session() as session:
        row = session.get(Assessment, body["id"])
        assert row is not None and row.report is not None
        report = dict(row.report, schema_version="1.0")
        report["parameters"] = {
            k: v for k, v in report["parameters"].items() if k != "shift_threshold"
        }
        row.report = report
        session.commit()
    served = client.get(f"/v1/assessments/{body['id']}/report").json()
    assert served["schema_version"] == "1.0"
    assert "shift_threshold" not in served["parameters"]
    detail = client.get("/v1/source-datasets/swzg1g8k").json()
    assert "shift_threshold" not in detail["parameters"]
    assert all("shift_threshold" not in s["parameters"] for s in detail["series"])
