"""Uji Sprint E: debt backend dan operasi menuju produksi (ADR 0029).

ID debt di `docs/production-readiness-plan.md` bagian 2: B-01–B-11 (ketahanan API dan worker),
U-1 (soft delete), U-3 (`dataset_name`), U-4 (kode `unreadable`), D-03 (penjaga produksi), D-05
(readiness), D-11 (migrasi), D-12 (metrik dan log), D-13 (retensi), S-01–S-03 (login, akun,
token), U-7 (KPI). Kontrak `/v1` hanya bertambah (AC-10); `ScanReport` tetap 1.0 (BR-60).
"""

from __future__ import annotations

import inspect as pyinspect
import io
import logging
from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect, select

from ceteris_server import services, worker
from ceteris_server.api import create_app
from ceteris_server.auth import (
    LAST_USED_RESOLUTION,
    AuthError,
    authenticate,
    create_user,
    issue_token,
    purge_expired_tokens,
    reset_password,
    resolve_token,
    set_disabled,
)
from ceteris_server.db import ApiToken, Database, Scan, ScanFeedback, User, now
from ceteris_server.kpi import compute
from ceteris_server.objects import ObjectStoreError
from ceteris_server.ratelimit import MemoryLimiter
from ceteris_server.settings import ConfigError, Settings, check_production
from ceteris_server.worker import (
    RecordingQueue,
    RQQueue,
    ServerContext,
    get_context,
    run_scan,
    transition,
)
from tests.conftest import SmallPilot
from tests.test_scan import _dirty_frame
from tests.test_server import PASSWORD, _context, _upload, authed_client


def _scan_row(context: ServerContext, scan_id: str) -> Scan:
    with context.db.session() as session:
        scan = session.get(Scan, scan_id)
        assert scan is not None
        session.expunge(scan)
        return scan


def _age(context: ServerContext, scan_id: str, **delta: float) -> None:
    with context.db.session() as session:
        scan = session.get(Scan, scan_id)
        assert scan is not None
        scan.created_at = now() - timedelta(**delta)


# --- B-01, B-02: trace dan galat ---


def test_b01_invalid_or_long_request_id_is_replaced(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    kept = client.get("/v1/health", headers={"x-request-id": "trace-abc.1_2"})
    assert kept.headers["x-request-id"] == "trace-abc.1_2"
    for bad in ("x" * 65, "ada spasi", "<script>"):
        replaced = client.get("/v1/health", headers={"x-request-id": bad})
        assert replaced.headers["x-request-id"] != bad
        assert len(replaced.headers["x-request-id"]) == 32
    dataset = client.post("/v1/datasets", json={"name": "d", "target": "y"}).json()
    scan = client.post(
        "/v1/scans",
        data={"dataset_id": dataset["id"]},
        files={"file": ("d.csv", b"a,y\n1,0\n")},
        headers={"x-request-id": "z" * 200},
    )
    assert scan.status_code == 202
    assert len(_scan_row(context, scan.json()["id"]).trace_id) == 32


def test_b02_unexpected_error_keeps_the_envelope_and_trace(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    client = TestClient(client.app, raise_server_exceptions=False, headers=client.headers)

    def boom(*_: object, **__: object) -> None:
        raise RuntimeError("rahasia internal")

    monkeypatch.setattr(services, "dataset_rows", boom)
    response = client.get("/v1/datasets", headers={"x-request-id": "trace-500"})
    assert response.status_code == 500
    body = response.json()["error"]
    assert body["code"] == "internal" and "rahasia" not in body["message"]
    assert body["details"] == ["trace-500"]
    assert response.headers["x-request-id"] == "trace-500"


# --- B-03, B-04: unggahan dan kompensasi ---


def test_b03_upload_route_is_synchronous_and_streams_to_the_store(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue(), max_upload_bytes=64)
    app = create_app(context)
    nested = [getattr(r, "original_router", None) for r in app.routes]  # FastAPI ≥ 0.16x
    routes = list(app.routes) + [x for n in nested if n is not None for x in n.routes]
    route = next(
        r
        for r in routes
        if getattr(r, "path", "") in {"/scans", "/v1/scans"} and "POST" in getattr(r, "methods", ())
    )
    assert not pyinspect.iscoroutinefunction(route.endpoint)  # type: ignore[attr-defined]
    client = authed_client(context)
    dataset = client.post("/v1/datasets", json={"name": "d", "target": "y"}).json()
    too_big = client.post(
        "/v1/scans", data={"dataset_id": dataset["id"]}, files={"file": ("d.csv", b"a" * 65)}
    )
    assert too_big.status_code == 413
    assert not list((tmp_path / "objects" / "snapshots").glob("*"))


def test_b04_enqueue_failure_marks_failed_and_removes_snapshot(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    class DownQueue:
        def enqueue(self, scan_id: str, trace_id: str) -> None:
            raise ConnectionError("redis mati")

    context = _context(tmp_path, small_pilot, queue=DownQueue())
    client = authed_client(context)
    dataset = client.post("/v1/datasets", json={"name": "d", "target": "y"}).json()
    response = client.post(
        "/v1/scans", data={"dataset_id": dataset["id"]}, files={"file": ("d.csv", b"a,y\n1,0\n")}
    )
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "unavailable"
    with context.db.session() as session:
        scan = session.query(Scan).one()
        assert scan.status == "failed" and scan.error["code"] == "internal"
        assert scan.snapshot_purged_at is not None
        key = scan.snapshot_key
    assert not context.store.exists(key)


def test_b04_database_failure_removes_the_orphan_snapshot(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    client = TestClient(client.app, raise_server_exceptions=False, headers=client.headers)
    dataset = client.post("/v1/datasets", json={"name": "d", "target": "y"}).json()
    original = context.db.session
    calls = {"n": 0}

    def failing_session():  # type: ignore[no-untyped-def]
        calls["n"] += 1
        if calls["n"] == 2:  # sesi kedua di create_scan: penyimpanan baris scan
            raise RuntimeError("db mati")
        return original()

    monkeypatch.setattr(context.db, "session", failing_session)
    response = client.post(
        "/v1/scans", data={"dataset_id": dataset["id"]}, files={"file": ("d.csv", b"a,y\n1,0\n")}
    )
    monkeypatch.setattr(context.db, "session", original)
    assert response.status_code == 500
    assert not list((tmp_path / "objects" / "snapshots").glob("*"))


# --- B-05, B-06: worker ---


def test_b05_run_scan_is_idempotent_and_skips_deleted(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    scan = _upload(client, _dirty_frame(small_pilot, 0)[0])
    first = _scan_row(context, scan["id"])
    assert first.status == "done"
    assert run_scan(scan["id"]) == "done"  # job ulang tidak menghitung ulang
    assert _scan_row(context, scan["id"]).finished_at == first.finished_at
    assert client.delete(f"/v1/scans/{scan['id']}").status_code == 204
    assert run_scan(scan["id"]) == "deleted"


def test_b05_rq_jobs_retry_and_expire(tmp_path: Path) -> None:
    import fakeredis

    queue = RQQueue("", connection=fakeredis.FakeStrictRedis())
    queue.enqueue("scn_1", "trace-1")
    job = queue.queue.fetch_job("scn_1")
    assert job is not None
    assert job.retries_left == 2 and job.failure_ttl == RQQueue.FAILURE_TTL
    assert job.timeout == RQQueue.JOB_TIMEOUT
    queue.ping()


def test_b05_stuck_scans_are_reaped(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    old = _upload(client, _dirty_frame(small_pilot, 0)[0])
    fresh = _upload(client, _dirty_frame(small_pilot, 0)[0])
    _age(context, old["id"], minutes=120)
    # `queued` baru macet setelah QUEUED_STUCK_FACTOR × batas: antrian panjang bukan kegagalan.
    assert services.reap_stuck_scans(context, minutes=90) == 0
    _age(context, old["id"], minutes=90 * services.QUEUED_STUCK_FACTOR + 1)
    assert services.reap_stuck_scans(context, minutes=90) == 1
    reaped = _scan_row(context, old["id"])
    assert reaped.status == "failed" and reaped.error["code"] == "internal"
    assert _scan_row(context, fresh["id"]).status == "queued"


def test_b05_running_scan_is_measured_from_start_and_never_overwritten(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    """Scan lama di antrian yang baru mulai tidak ditutup; hasil worker tidak menimpa reaper."""
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    scan = _upload(client, _dirty_frame(small_pilot, 0)[0])
    _age(context, scan["id"], minutes=120)
    with context.db.session() as session:
        row = session.get(Scan, scan["id"])
        assert row is not None
        row.status, row.started_at = "running", now()
    assert services.reap_stuck_scans(context, minutes=90) == 0
    with context.db.session() as session:
        row = session.get(Scan, scan["id"])
        assert row is not None
        row.started_at = now() - timedelta(minutes=91)
    assert services.reap_stuck_scans(context, minutes=90) == 1
    # Worker yang terlambat selesai tidak mengubah scan yang sudah ditutup reaper.
    assert run_scan(scan["id"]) == "failed"
    with context.db.session() as session:
        assert not transition(session, scan["id"], ("running",), status="done")
    assert _scan_row(context, scan["id"]).error["message"] == "scan melewati batas waktu"


def test_b05_transient_fetch_errors_are_retried_then_failed(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Galat koneksi saat mengunduh snapshot dilempar ke RQ selama masih ada sisa percobaan."""
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    scan = _upload(client, _dirty_frame(small_pilot, 0)[0])

    def broken(key: str, path: Path) -> None:
        raise ConnectionResetError("koneksi object store putus")

    monkeypatch.setattr(context.store, "download", broken)
    monkeypatch.setattr(worker, "_retries_left", lambda: 1)
    with pytest.raises(worker.TransientError):
        run_scan(scan["id"])
    assert _scan_row(context, scan["id"]).status == "running"
    monkeypatch.setattr(worker, "_retries_left", lambda: 0)
    assert run_scan(scan["id"]) == "failed"
    error = _scan_row(context, scan["id"]).error
    assert error == {"code": "internal", "message": "ConnectionResetError", "details": []}


def test_b04_snapshot_delete_survives_connection_errors(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    scan = _upload(client, _dirty_frame(small_pilot, 0)[0])

    def broken(key: str) -> None:
        raise ConnectionRefusedError("object store tidak terjangkau")

    monkeypatch.setattr(context.store, "delete", broken)
    assert client.delete(f"/v1/scans/{scan['id']}").status_code == 204
    assert _scan_row(context, scan["id"]).snapshot_purged_at is None
    monkeypatch.undo()
    assert services.purge_snapshots(context) == 1


def test_feedback_upsert_is_a_single_row_per_user_and_scan(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    scan = _upload(client, _dirty_frame(small_pilot, 0)[0])
    with context.db.session() as session:
        user_id = session.scalars(select(User.id)).one()
        services.upsert_feedback(session, user_id, scan["id"], True)
        row = services.upsert_feedback(session, user_id, scan["id"], False)
        assert row.changed_decision is False
        assert len(session.scalars(select(ScanFeedback)).all()) == 1


def test_b06_forked_process_disposes_inherited_pool(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    context.pid = -1  # seolah konteks dibuat proses induk sebelum fork
    assert get_context() is context
    assert context.pid > 0


# --- B-07, D-11: migrasi ---


def test_b07_indexes_exist_after_migration(tmp_path: Path) -> None:
    db = Database(f"sqlite:///{(tmp_path / 'm.db').as_posix()}")
    db.migrate()
    names = {
        index["name"]
        for table in ("scan", "finding", "impact_estimate", "api_token", "scan_feedback")
        for index in inspect(db.engine).get_indexes(table)
    }
    assert {
        "ix_scan_dataset_id",
        "ix_scan_created_at",
        "ix_finding_scan_id",
        "ix_impact_estimate_scan_id",
        "ix_api_token_user_id",
        "ix_scan_feedback_scan_id",
    } <= names
    columns = {c["name"] for c in inspect(db.engine).get_columns("scan")}
    assert {"snapshot_purged_at", "created_by"} <= columns


def test_d11_migrate_cli_and_no_auto_migrate(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from ceteris_server.db import main
    from ceteris_server.worker import build_context

    url = f"sqlite:///{(tmp_path / 'cli.db').as_posix()}"
    settings = Settings(
        database_url=url,
        object_store=f"local:{(tmp_path / 'o').as_posix()}",
        auto_migrate=False,
    )
    build_context(settings, RecordingQueue())
    assert "scan" not in inspect(Database(url).engine).get_table_names()
    monkeypatch.setenv("CETERIS_DATABASE_URL", url)
    assert main(["migrate"]) == 0
    assert "scan" in inspect(Database(url).engine).get_table_names()


# --- B-09, B-11: auth dan paginasi ---


def test_b09_token_resolved_once_and_last_used_throttled(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import ceteris_server.api as api_module

    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    calls = {"n": 0}
    original = api_module.resolve_token

    def counting(*args, **kwargs):  # type: ignore[no-untyped-def]
        calls["n"] += 1
        return original(*args, **kwargs)

    monkeypatch.setattr(api_module, "resolve_token", counting)
    client = authed_client(context)  # app baru memakai fungsi yang dihitung
    calls["n"] = 0
    assert client.get("/v1/me").status_code == 200
    assert calls["n"] == 1
    with context.db.session() as session:
        token = session.query(ApiToken).filter(ApiToken.last_used_at.is_not(None)).first()
        assert token is not None
        stamp = token.last_used_at
        user = session.get(User, token.user_id)
        assert user is not None
    with context.db.session() as session:
        row = session.get(ApiToken, token.id)
        assert row is not None
        row.last_used_at = stamp
    assert client.get("/v1/me").status_code == 200
    with context.db.session() as session:
        assert session.get(ApiToken, token.id).last_used_at == stamp  # type: ignore[union-attr]
    assert LAST_USED_RESOLUTION >= timedelta(minutes=1)


def test_b11_lists_accept_limit_and_offset(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    for _ in range(3):
        _upload(client, _dirty_frame(small_pilot, 0)[0])
    everything = client.get("/v1/datasets").json()
    assert len(everything) == 3
    page = client.get("/v1/datasets", params={"limit": 2, "offset": 1}).json()
    assert [d["id"] for d in page] == [d["id"] for d in everything[1:3]]
    assert client.get("/v1/datasets", params={"limit": 0}).status_code == 422
    assert client.get("/v1/datasets", params={"limit": 501}).status_code == 422
    history = client.get(f"/v1/datasets/{everything[0]['id']}/scans", params={"limit": 1})
    assert history.status_code == 200 and len(history.json()["scans"]) == 1
    assert len(client.get("/v1/tokens", params={"limit": 1}).json()) == 1


# --- U-1, U-3, U-4: kontrak ---


def test_u1_delete_scan_is_a_soft_delete(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    scan = _upload(client, _dirty_frame(small_pilot, 0)[0])
    key = _scan_row(context, scan["id"]).snapshot_key
    assert context.store.exists(key)
    assert client.delete(f"/v1/scans/{scan['id']}").status_code == 204
    assert client.get(f"/v1/scans/{scan['id']}").status_code == 404
    assert client.get(f"/v1/scans/{scan['id']}/report").status_code == 404
    assert client.delete(f"/v1/scans/{scan['id']}").status_code == 404
    assert client.get("/v1/datasets").json() == []
    row = _scan_row(context, scan["id"])
    assert row.deleted_at is not None and row.report is not None  # laporan agregat tetap
    assert not context.store.exists(key)


def test_u3_scan_out_carries_the_dataset_name(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot, queue=RecordingQueue()))
    scan = _upload(client, _dirty_frame(small_pilot, 0)[0])
    assert scan["dataset_name"] == "churn"
    assert client.get(f"/v1/scans/{scan['id']}").json()["dataset_name"] == "churn"


def test_u4_unreadable_file_gets_its_own_code(small_pilot: SmallPilot, tmp_path: Path) -> None:
    client = authed_client(_context(tmp_path, small_pilot))
    dataset = client.post("/v1/datasets", json={"name": "rusak", "target": "class"}).json()
    response = client.post(
        "/v1/scans",
        data={"dataset_id": dataset["id"]},
        files={"file": ("rusak.csv", b"a,class\n1,0\n3,4,5,6\n")},
    )
    assert response.status_code == 202
    scan = client.get(f"/v1/scans/{response.json()['id']}").json()
    assert scan["status"] == "failed"
    assert scan["error"]["code"] == "unreadable"
    assert scan["error"]["message"] == "ParserError"
    assert scan["error"]["details"] == []  # teks galat pembaca bisa memuat nilai sel (AC-6)


# --- D-03, D-05, D-12, D-13 ---


def test_d03_production_rejects_development_defaults() -> None:
    with pytest.raises(ConfigError, match="SQLite"):
        check_production(Settings(env="production"))
    check_production(Settings(env="development"))
    good = Settings(
        env="production",
        database_url="postgresql+pg8000://ceteris:s3cr3t-panjang@db/ceteris",
        redis_url="redis://:s3cr3t@redis:6379/0",
        object_store="s3://ceteris",
        s3_secret_key="kunci-rahasia-panjang",
        auto_migrate=False,
    )
    check_production(good)
    leaked = Settings(**{**good.__dict__, "s3_secret_key": "ceteris-dev-secret"})
    with pytest.raises(ConfigError, match="rahasia pengembangan"):
        check_production(leaked)


def test_d05_readiness_reports_each_dependency(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = TestClient(create_app(context))  # tanpa token
    ready = client.get("/v1/health/ready")
    assert ready.status_code == 200
    assert ready.json() == {
        "status": "ready",
        "checks": {"database": "ok", "object_store": "ok"},
    }

    def down() -> None:
        raise ObjectStoreError("mati")

    monkeypatch.setattr(context.store, "ping", down)
    not_ready = client.get("/v1/health/ready")
    assert not_ready.status_code == 503
    assert not_ready.json()["checks"]["object_store"] == "ObjectStoreError"


def test_d12_metrics_and_access_log_without_secrets(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    records: list[logging.LogRecord] = []
    handler = logging.Handler()
    handler.emit = records.append  # type: ignore[method-assign]
    access = logging.getLogger("ceteris_server.access")
    access.addHandler(handler)
    try:
        scan = _upload(client, _dirty_frame(small_pilot, 0)[0])
        client.get(f"/v1/scans/{scan['id']}")
        client.post("/v1/auth/login", json={"email": "uji@example.com", "password": PASSWORD})
    finally:
        access.removeHandler(handler)
    routes = {getattr(r, "route", None) for r in records}
    assert "/v1/scans/{scan_id}" in routes and "/v1/auth/login" in routes
    token = client.headers["Authorization"].removeprefix("Bearer ")
    for record in records:
        text = str(record.__dict__)
        assert token not in text and PASSWORD not in text and scan["id"] not in text

    metrics = client.get("/metrics")
    assert metrics.status_code == 200
    body = metrics.text
    assert 'route="/v1/scans/{scan_id}"' in body
    assert 'ceteris_scans{status="queued"} 1.0' in body
    assert "/metrics" not in client.get("/openapi.json").json()["paths"]


def test_d13_retention_purges_old_and_deleted_snapshots_only(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    old = _upload(client, _dirty_frame(small_pilot, 0)[0])
    recent = _upload(client, _dirty_frame(small_pilot, 0)[0])
    _age(context, old["id"], days=31)
    assert services.purge_snapshots(context, days=30) == 1
    purged = _scan_row(context, old["id"])
    assert purged.snapshot_purged_at is not None and purged.report is not None
    assert not context.store.exists(purged.snapshot_key)
    assert context.store.exists(_scan_row(context, recent["id"]).snapshot_key)
    assert client.get(f"/v1/scans/{old['id']}/report").status_code == 200  # laporan tetap
    assert services.purge_snapshots(context, days=30) == 0  # idempoten


# --- S-01, S-02, S-03 ---


def test_s01_login_is_rate_limited_per_email(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    authed_client(context)  # membuat pengguna uji
    client = TestClient(create_app(context, limiter=MemoryLimiter(3, 60)))
    wrong = {"email": "uji@example.com", "password": "salah-salah-salah"}
    for _ in range(3):
        assert client.post("/v1/auth/login", json=wrong).status_code == 401
    blocked = client.post("/v1/auth/login", json={**wrong, "password": PASSWORD})
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "rate_limited"


def test_s01_successful_login_resets_the_email_counter() -> None:
    limiter = MemoryLimiter(2, 60)
    keys = ["email:a@b.c", "ip:1"]
    limiter.failed(keys)
    limiter.reset(keys[0])
    limiter.failed(keys)
    assert limiter.blocked(["email:a@b.c"]) == 0
    assert limiter.blocked(["ip:1"]) > 0


def test_s02_disable_and_password_reset_revoke_tokens(tmp_path: Path) -> None:
    db = Database(f"sqlite:///{(tmp_path / 'u.db').as_posix()}")
    db.migrate()
    with db.session() as session:
        user = create_user(session, "a@example.com", PASSWORD)
        token = issue_token(session, user, "api", "ci").token
    with db.session() as session:
        set_disabled(session, "a@example.com", True)
    with db.session() as session, pytest.raises(AuthError):
        resolve_token(session, token)
    with db.session() as session:
        set_disabled(session, "a@example.com", False)
        user = authenticate(session, "a@example.com", PASSWORD)
        token = issue_token(session, user, "api", "ci").token
    with db.session() as session:
        reset_password(session, "a@example.com", "kata-sandi-baru-123")
    with db.session() as session:
        with pytest.raises(AuthError):
            resolve_token(session, token)
        authenticate(session, "a@example.com", "kata-sandi-baru-123")


def test_s03_api_tokens_can_expire_and_old_rows_are_purged(tmp_path: Path) -> None:
    db = Database(f"sqlite:///{(tmp_path / 't.db').as_posix()}")
    db.migrate()
    with db.session() as session:
        user = create_user(session, "b@example.com", PASSWORD)
        forever = issue_token(session, user, "api", "lama")
        limited = issue_token(session, user, "api", "baru", api_ttl_days=7)
    assert forever.expires_at is None
    assert limited.expires_at is not None
    assert timedelta(days=6) < limited.expires_at - now() <= timedelta(days=7)
    with db.session() as session:
        row = session.get(ApiToken, limited.id)
        assert row is not None
        row.expires_at = now() - timedelta(days=40)
    with db.session() as session:
        assert purge_expired_tokens(session) == 1
        assert session.get(ApiToken, forever.id) is not None


def test_s02_user_cli_lists_disables_and_enables(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    from ceteris_server.auth import main

    monkeypatch.setenv("CETERIS_DATABASE_URL", f"sqlite:///{(tmp_path / 'c.db').as_posix()}")
    monkeypatch.setenv("CETERIS_NEW_USER_PASSWORD", PASSWORD)
    assert main(["create-user", "--email", "c@example.com"]) == 0
    assert main(["disable-user", "--email", "c@example.com"]) == 0
    assert main(["list-users"]) == 0
    assert "c@example.com\tnonaktif" in capsys.readouterr().out
    assert main(["enable-user", "--email", "c@example.com"]) == 0
    assert main(["disable-user", "--email", "tidak@ada.id"]) == 2


# --- U-7: KPI ---


def test_u7_kpi_reads_aggregates_only(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    scan = _upload(client, _dirty_frame(small_pilot, 0)[0])
    client.post(f"/v1/scans/{scan['id']}/feedback", json={"changed_decision": True})
    bad = client.post(
        "/v1/scans",
        data={"dataset_id": scan["dataset_id"]},
        files={"file": ("x.csv", io.BytesIO(b"tanpa_target\n1\n").getvalue())},
    )
    assert bad.status_code == 202
    with context.db.session() as session:
        result = compute(session, days=30)
    assert result["scans"] == 2
    assert result["north_star_changed_decision"] == 1.0
    assert result["activation"] == 1.0
    assert result["input_rejection_rate"] == 0.5
    assert result["median_time_to_report_seconds"] is not None


# --- D-14 / KP-5: bundel artefak ---


def test_d14_bundle_is_checked_before_publishing(small_pilot: SmallPilot, tmp_path: Path) -> None:
    import tarfile

    from ceteris.hashing import sha256_file
    from ceteris_server.objects import LocalObjectStore
    from ceteris_server.registry import RegistryError, RegistryPublisher, unpack_bundle
    from tests.test_server import ACCURACY

    bundle = tmp_path / "artifact.tar.gz"
    with tarfile.open(bundle, "w:gz") as archive:
        archive.add(small_pilot.artifact_dir, arcname="0.0.1-test")
    with pytest.raises(RegistryError, match="checksum"):
        unpack_bundle(bundle, "0" * 64, tmp_path / "x")
    folder = unpack_bundle(bundle, sha256_file(bundle), tmp_path / "ok")
    publisher = RegistryPublisher(LocalObjectStore(tmp_path / "objects"), tmp_path / "cache")
    assert publisher.publish(folder, ACCURACY).version == "0.0.1-test"
