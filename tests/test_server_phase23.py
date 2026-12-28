"""Phase 23: peran, audit log, dan admin terakhir (F-L09, BR-74–BR-76; phase23-usulan.md)."""

from __future__ import annotations

import json
import logging
import threading
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from ceteris_server import api, audit, gate
from ceteris_server.api import create_app
from ceteris_server.audit import AuditEvent
from ceteris_server.auth import (
    AuthError,
    LastAdminError,
    create_user,
    issue_token,
    main,
    update_user,
)
from ceteris_server.db import ApiToken, Database, Dataset, GateRun, Scan, User, now
from ceteris_server.worker import RecordingQueue, ServerContext
from tests.conftest import SmallPilot
from tests.test_scan import _dirty_frame
from tests.test_server import PASSWORD, _context, _upload, authed_client
from tests.test_server_g10 import _alembic
from tests.test_server_phase18 import _pages, _post
from tests.test_server_phase22 import REJECTED, _check

# Tabel izin yang disetujui (usulan bagian 3), ditulis ulang di sini agar tidak menyalin kode.
VIEWER, EDITOR, ADMIN = "viewer", "editor", "admin"
MATRIX = {
    ("post", "/v1/auth/logout"): VIEWER,
    ("get", "/v1/me"): VIEWER,
    ("post", "/v1/tokens"): VIEWER,
    ("get", "/v1/tokens"): VIEWER,
    ("delete", "/v1/tokens/{token_id}"): VIEWER,
    ("get", "/v1/datasets"): VIEWER,
    ("get", "/v1/datasets/{dataset_id}"): VIEWER,
    ("get", "/v1/datasets/{dataset_id}/scans"): VIEWER,
    ("post", "/v1/datasets"): EDITOR,
    ("post", "/v1/scans"): EDITOR,
    ("get", "/v1/scans/{scan_id}"): VIEWER,
    ("delete", "/v1/scans/{scan_id}"): EDITOR,
    ("get", "/v1/scans/{scan_id}/report"): VIEWER,
    ("post", "/v1/scans/{scan_id}/feedback"): VIEWER,
    ("get", "/v1/scans/{scan_id}/feedback"): VIEWER,
    ("get", "/v1/scans/{scan_id}/priorities"): VIEWER,
    ("post", "/v1/scans/{scan_id}/simulate"): VIEWER,
    ("get", "/v1/scans/{scan_id}/columns"): VIEWER,  # Phase 24
    ("get", "/v1/scans/{scan_id}/explanation"): VIEWER,
    ("get", "/v1/scans/{scan_id}/drift"): VIEWER,
    ("get", "/v1/catalog"): VIEWER,
    ("get", "/v1/followups"): VIEWER,
    ("get", "/v1/followups/assignees"): EDITOR,
    ("get", "/v1/followups/{followup_id}"): VIEWER,
    ("patch", "/v1/followups/{followup_id}"): EDITOR,
    ("get", "/v1/datasets/{dataset_id}/gate-policy"): VIEWER,
    ("put", "/v1/datasets/{dataset_id}/gate-policy"): EDITOR,
    ("post", "/v1/gate/check"): EDITOR,
    ("get", "/v1/gate/{gate_run_id}"): VIEWER,
    ("post", "/v1/assessments"): EDITOR,
    ("post", "/v1/assessments/preview"): EDITOR,
    ("get", "/v1/assessments/{assessment_id}"): VIEWER,
    ("get", "/v1/assessments/{assessment_id}/report"): VIEWER,
    ("get", "/v1/source-datasets"): VIEWER,
    ("get", "/v1/source-datasets/{dataset_id}"): VIEWER,
    ("get", "/v1/source-datasets/{dataset_id}/assessments"): VIEWER,
    ("get", "/v1/users"): ADMIN,
    ("patch", "/v1/users/{user_id}"): ADMIN,
    ("get", "/v1/audit-events"): ADMIN,
}
PUBLIC = {("get", "/v1/health"), ("get", "/v1/health/ready"), ("post", "/v1/auth/login")}
RANK = {VIEWER: 0, EDITOR: 1, ADMIN: 2}


@pytest.fixture
def context(small_pilot: SmallPilot, tmp_path: Path) -> ServerContext:
    return _context(tmp_path, small_pilot, queue=RecordingQueue())


def _client(context: ServerContext, role: str) -> TestClient:
    return authed_client(context, f"{role}@example.com", role)


def _events(context: ServerContext, action: str | None = None) -> list[AuditEvent]:
    with context.db.session() as session:
        rows = session.query(AuditEvent).order_by(AuditEvent.at, AuditEvent.id).all()
    return [r for r in rows if action is None or r.action == action]


# --- BR-74: izin per peran ---


def test_br74_every_operation_has_a_declared_role(context: ServerContext) -> None:
    paths = create_app(context).openapi()["paths"]
    served = {(method, path) for path, item in paths.items() for method in item}
    assert served - PUBLIC == set(MATRIX)


@pytest.mark.parametrize("role", [VIEWER, EDITOR, ADMIN])
def test_br74_permission_matrix(context: ServerContext, role: str) -> None:
    client = _client(context, role)
    # Logout mencabut token klien, jadi diuji terakhir.
    operations = sorted(MATRIX.items(), key=lambda item: item[0][1] == "/v1/auth/logout")
    for (method, path), minimum in operations:
        url = path.replace("{", "").replace("}", "")
        response = client.request(method, url)
        if RANK[role] < RANK[minimum]:
            assert response.status_code == 403, (method, path)
            assert response.json()["error"]["code"] == "forbidden"
        else:
            assert response.status_code not in (401, 403), (method, path, response.text)


def test_br74_undeclared_route_is_denied_even_for_admin(
    context: ServerContext, monkeypatch: pytest.MonkeyPatch
) -> None:
    from ceteris_server import access

    monkeypatch.delitem(access.MIN_ROLE, ("GET", "/v1/datasets"))
    assert _client(context, ADMIN).get("/v1/datasets").status_code == 403


def test_br74_demotion_applies_to_tokens_already_issued(context: ServerContext) -> None:
    editor, admin = _client(context, EDITOR), _client(context, ADMIN)
    body = {"name": "churn", "target": "class"}
    assert editor.post("/v1/datasets", json=body).status_code == 201
    me = editor.get("/v1/me").json()
    assert me["role"] == EDITOR
    assert admin.patch(f"/v1/users/{me['id']}", json={"role": VIEWER}).status_code == 200
    assert editor.post("/v1/datasets", json=body).status_code == 403
    assert editor.get("/v1/me").json()["role"] == VIEWER


# --- pengguna ---


def test_users_list_has_no_secrets(context: ServerContext) -> None:
    client = _client(context, ADMIN)
    _client(context, VIEWER)
    users = client.get("/v1/users").json()
    assert [u["email"] for u in users] == ["admin@example.com", "viewer@example.com"]
    assert set(users[0]) == {"id", "email", "role", "created_at", "disabled_at"}


def test_disabling_a_user_revokes_tokens_and_is_audited_once(context: ServerContext) -> None:
    admin, viewer = _client(context, ADMIN), _client(context, VIEWER)
    user_id = viewer.get("/v1/me").json()["id"]
    for _ in range(2):  # permintaan kedua tidak mengubah apa pun
        body = admin.patch(f"/v1/users/{user_id}", json={"disabled": True}).json()
        assert body["disabled_at"] is not None
    assert viewer.get("/v1/me").status_code == 401
    (event,) = _events(context, "user.update")
    assert event.target == f"user:{user_id}" and event.via == "api"
    assert event.before == {"role": VIEWER, "disabled": False}
    assert event.after == {"role": VIEWER, "disabled": True}
    enabled = admin.patch(f"/v1/users/{user_id}", json={"disabled": False}).json()
    assert enabled["disabled_at"] is None
    assert viewer.get("/v1/me").status_code == 401  # token lama tetap dicabut


def test_patch_user_validates_input(context: ServerContext) -> None:
    client = _client(context, ADMIN)
    assert client.patch("/v1/users/usr_tidak_ada", json={"role": ADMIN}).status_code == 404
    me = client.get("/v1/me").json()["id"]
    for bad in ({"role": "owner"}, {"email": "x@y.z"}):
        assert client.patch(f"/v1/users/{me}", json=bad).status_code == 422
    assert client.patch(f"/v1/users/{me}", json={}).status_code == 200
    assert _events(context, "user.update") == []


# --- BR-76: admin terakhir ---


@pytest.mark.parametrize("change", [{"role": "editor"}, {"disabled": True}])
def test_br76_last_active_admin_is_kept(context: ServerContext, change: dict[str, Any]) -> None:
    client = _client(context, ADMIN)
    me = client.get("/v1/me").json()["id"]
    refused = client.patch(f"/v1/users/{me}", json=change)
    assert refused.status_code == 409 and refused.json()["error"]["code"] == "last_admin"
    assert _events(context, "user.update") == []
    second = authed_client(context, "admin2@example.com", ADMIN)
    assert client.patch(f"/v1/users/{me}", json=change).status_code == 200
    other = second.get("/v1/me").json()["id"]
    assert second.patch(f"/v1/users/{other}", json=change).status_code == 409


def test_br76_disabled_admin_does_not_count(context: ServerContext) -> None:
    client = _client(context, ADMIN)
    second = authed_client(context, "admin2@example.com", ADMIN).get("/v1/me").json()["id"]
    assert client.patch(f"/v1/users/{second}", json={"disabled": True}).status_code == 200
    me = client.get("/v1/me").json()["id"]
    assert client.patch(f"/v1/users/{me}", json={"role": VIEWER}).status_code == 409
    # Admin nonaktif boleh diturunkan: admin aktif tidak berkurang.
    assert client.patch(f"/v1/users/{second}", json={"role": VIEWER}).status_code == 200


def test_br76_concurrent_demotions_leave_one_admin(tmp_path: Path) -> None:
    db = Database(f"sqlite:///{(tmp_path / 'race.db').as_posix()}")
    db.migrate()
    for round_ in range(5):
        with db.session() as session:
            session.query(User).update({"role": VIEWER})
            ids = [
                create_user(session, f"{n}-{round_}@example.com", PASSWORD, ADMIN, audit.CLI).id
                for n in ("a", "b")
            ]
        barrier, outcomes = threading.Barrier(2), []

        def demote(user_id: str, barrier: Any = barrier, outcomes: list[str] = outcomes) -> None:
            try:
                with db.session() as session:
                    barrier.wait()
                    update_user(session, user_id, audit.CLI, role=VIEWER)
                outcomes.append("ok")
            except LastAdminError:
                outcomes.append("ditolak")

        threads = [threading.Thread(target=demote, args=(i,)) for i in ids]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        assert sorted(outcomes) == ["ditolak", "ok"]
        with db.session() as session:
            assert session.query(User).filter_by(role=ADMIN).count() == 1


# --- BR-75: audit ---


def test_br75_a_token_revoked_twice_at_once_writes_one_event(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Permintaan kedua masuk setelah yang pertama membaca token, sebelum ia menulis."""
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = _client(context, EDITOR)
    token = client.post("/v1/tokens", json={"name": "ci"}).json()
    inner: list[int] = []

    def racing_now() -> Any:
        if not inner:
            inner.append(0)
            inner[0] = client.delete(f"/v1/tokens/{token['id']}").status_code
        return now()

    monkeypatch.setattr(api, "now", racing_now)
    outer = client.delete(f"/v1/tokens/{token['id']}").status_code
    assert (inner, outer) == ([204], 404)
    assert len(_events(context, "token.revoke")) == 1


def test_br75_each_action_writes_one_event(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = _client(context, EDITOR)
    before = len(_events(context))
    scan = _upload(client, _dirty_frame(small_pilot, 0)[0])
    assessment = _post(client, _pages()).json()
    checked = _check(client, scan["dataset_id"], REJECTED)
    client.put(f"/v1/datasets/{scan['dataset_id']}/gate-policy", json={"threshold": 0.02})
    assert client.delete(f"/v1/scans/{scan['id']}").status_code == 204
    assert client.delete(f"/v1/scans/{scan['id']}").status_code == 404
    token = client.post("/v1/tokens", json={"name": "ci"}).json()
    assert client.delete(f"/v1/tokens/{token['id']}").status_code == 204
    events = _events(context)[before:]
    assert [(e.action, e.target) for e in events] == [
        ("dataset.create", f"dataset:{scan['dataset_id']}"),
        ("scan.create", f"scan:{scan['id']}"),
        ("assessment.create", f"assessment:{assessment['id']}"),
        ("scan.create", f"scan:{checked['scan_id']}"),
        ("gate_policy.update", f"dataset:{scan['dataset_id']}"),
        ("scan.delete", f"scan:{scan['id']}"),
        ("token.create", f"token:{token['id']}"),
        ("token.revoke", f"token:{token['id']}"),
    ]
    assert all(e.actor_user_id and e.actor_token_id and e.via == "api" for e in events)


def test_br75_reads_and_failed_logins_are_not_recorded(context: ServerContext) -> None:
    client = _client(context, VIEWER)
    before = len(_events(context))
    client.get("/v1/datasets")
    # Kata sandi yang salah ketik di kolom email tidak boleh masuk audit.
    wrong = {"email": "RahasiaSaya12345", "password": "x"}
    assert client.post("/v1/auth/login", json=wrong).status_code == 401
    assert len(_events(context)) == before
    good = {"email": "viewer@example.com", "password": PASSWORD}
    issued = client.post("/v1/auth/login", json=good).json()
    (event,) = _events(context)[before:]
    assert (event.action, event.actor_token_id) == ("auth.login", issued["id"])


def test_br75_audit_and_logs_hold_no_secrets(
    context: ServerContext, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    client = _client(context, ADMIN)
    login = {"email": "admin@example.com", "password": PASSWORD}
    session_token = client.post("/v1/auth/login", json=login).json()["token"]
    api_token = client.post("/v1/tokens", json={"name": "ci"}).json()["token"]
    dataset = client.post("/v1/datasets", json={"name": "Nama Rahasia", "target": "class"}).json()
    url = f"/v1/datasets/{dataset['id']}/gate-policy"
    secret = client.put(url, json={"webhook_url": "https://contoh.id/h"}).json()["webhook_secret"]
    with context.db.session() as session:
        stored = json.dumps(
            [[e.target, e.before, e.after] for e in session.query(AuditEvent).all()]
        )
    served = client.get("/v1/audit-events").text
    logged = "\n".join(str(r.__dict__) for r in caplog.records if r.name.startswith("ceteris"))
    for value in (PASSWORD, session_token, api_token, secret, "Nama Rahasia"):
        for place in (stored, served, logged):
            assert value not in place


def _broken(*_: Any, **__: Any) -> None:
    raise RuntimeError("audit tidak bisa ditulis")


def test_br75_action_is_undone_when_audit_fails(
    small_pilot: SmallPilot, context: ServerContext, monkeypatch: pytest.MonkeyPatch
) -> None:
    client = _client(context, ADMIN)
    client = TestClient(client.app, headers=client.headers, raise_server_exceptions=False)
    scan = _upload(client, _dirty_frame(small_pilot, 0)[0])
    me = client.get("/v1/me").json()["id"]
    other = _client(context, VIEWER).get("/v1/me").json()["id"]
    url = f"/v1/datasets/{scan['dataset_id']}/gate-policy"

    def state() -> tuple[Any, ...]:
        with context.db.session() as session:
            return (
                session.query(Dataset).count(),
                session.query(Scan).filter_by(deleted_at=None).count(),
                session.query(ApiToken).filter_by(revoked_at=None).count(),
                session.get(User, other).role,  # type: ignore[union-attr]
                gate.get_policy(session, scan["dataset_id"]).threshold,
            )

    before = state()
    token_id = client.get("/v1/tokens").json()[0]["id"]
    monkeypatch.setattr(audit, "record", _broken)
    login = {"email": "admin@example.com", "password": PASSWORD}
    files = {"file": ("a.csv", b"class\n1\n")}
    for response in (
        client.post("/v1/datasets", json={"name": "x", "target": "y"}),
        client.post("/v1/scans", data={"dataset_id": scan["dataset_id"]}, files=files),
        client.delete(f"/v1/scans/{scan['id']}"),
        client.post("/v1/tokens", json={"name": "ci"}),
        client.delete(f"/v1/tokens/{token_id}"),
        client.patch(f"/v1/users/{other}", json={"role": EDITOR}),
        client.put(url, json={"threshold": 0.02}),
        client.post("/v1/auth/login", json=login),
    ):
        assert response.status_code == 500, response.request.url
    assert state() == before
    assert me


def test_audit_endpoint_filters_and_pages(context: ServerContext) -> None:
    admin, editor = _client(context, ADMIN), _client(context, EDITOR)
    ids = [
        editor.post("/v1/datasets", json={"name": str(n), "target": "y"}).json()["id"]
        for n in range(3)
    ]
    user = editor.get("/v1/me").json()
    rows = admin.get("/v1/audit-events", params={"action": "dataset.create"}).json()
    assert [r["target"] for r in rows] == [f"dataset:{i}" for i in reversed(ids)]  # terbaru dulu
    assert rows[0]["actor"]["email"] == user["email"] and rows[0]["via"] == "api"
    page = {"action": "dataset.create", "limit": 1, "offset": 1}
    assert admin.get("/v1/audit-events", params=page).json() == rows[1:2]
    mine = admin.get("/v1/audit-events", params={"actor_user_id": user["id"]}).json()
    assert {r["actor"]["user_id"] for r in mine} == {user["id"]}
    one = admin.get("/v1/audit-events", params={"target": f"dataset:{ids[0]}"}).json()
    assert len(one) == 1
    assert admin.get("/v1/audit-events", params={"limit": 201}).status_code == 422
    assert admin.get("/v1/audit-events", params={"action": "tidak.ada"}).status_code == 422


# --- CLI ---


def test_cli_roles_last_admin_and_audit(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    url = f"sqlite:///{(tmp_path / 'c.db').as_posix()}"
    monkeypatch.setenv("CETERIS_DATABASE_URL", url)
    monkeypatch.setenv("CETERIS_NEW_USER_PASSWORD", PASSWORD)
    a, b = ["--email", "a@example.com"], ["--email", "b@example.com"]
    assert main(["create-user", *a]) == 0  # perintah lama: bawaan editor
    assert main(["create-user", *b, "--role", "viewer"]) == 0
    assert main(["list-users"]) == 0
    out = capsys.readouterr().out
    assert "a@example.com\taktif\teditor" in out and "b@example.com\taktif\tviewer" in out
    assert main(["set-role", *a, "--role", "admin"]) == 0
    assert main(["set-role", *a, "--role", "viewer"]) == 2
    assert main(["disable-user", *a]) == 2
    assert "admin aktif" in capsys.readouterr().err
    assert main(["reset-password", *a]) == 0
    assert main(["disable-user", *b]) == 0
    assert main(["set-role", "--email", "tidak@ada.id", "--role", "admin"]) == 2
    with Database(url).session() as session:
        events = session.query(AuditEvent).order_by(AuditEvent.at).all()
    assert [e.action for e in events] == [
        "user.create", "user.create", "user.update", "user.password_reset", "user.update",
    ]  # fmt: skip
    assert all(e.via == "cli" and e.actor_user_id is None for e in events)
    assert "example.com" not in json.dumps([[e.target, e.before, e.after] for e in events])


def test_create_user_rejects_unknown_role(tmp_path: Path) -> None:
    db = Database(f"sqlite:///{(tmp_path / 'r.db').as_posix()}")
    db.migrate()
    with db.session() as session, pytest.raises(AuthError):
        create_user(session, "a@example.com", PASSWORD, "owner", audit.CLI)  # type: ignore[arg-type]


# --- migrasi 0009 ---


def test_migration_0009_makes_existing_users_editors(tmp_path: Path) -> None:
    from alembic import command

    url = f"sqlite:///{(tmp_path / 'p23.db').as_posix()}"
    config, engine = _alembic(url)
    with engine.begin() as connection:  # type: ignore[attr-defined]
        config.attributes["connection"] = connection
        command.upgrade(config, "0008")
        connection.execute(
            text(
                "INSERT INTO app_user (id, email, password_hash, created_at)"
                " VALUES ('usr_lama', 'lama@example.com', 'x', '2026-12-01 00:00:00')"
            )
        )
        connection.execute(
            text(
                "INSERT INTO audit_event (id, at, actor_user_id, action, target) VALUES"
                " ('aud_lama', '2026-12-01 00:00:00', 'usr_lama', 'gate_policy.update', 'x')"
            )
        )
    db = Database(url)
    db.migrate()
    with db.session() as session:
        assert session.get(User, "usr_lama").role == "editor"  # type: ignore[union-attr]
        assert session.get(AuditEvent, "aud_lama").via == "api"  # type: ignore[union-attr]
        issue_token(session, session.get(User, "usr_lama"), "api", "ci")  # type: ignore[arg-type]
    with engine.begin() as connection:  # type: ignore[attr-defined]
        config.attributes["connection"] = connection
        command.downgrade(config, "0008")
        assert connection.execute(text("SELECT count(*) FROM app_user")).scalar() == 1
        assert connection.execute(text("SELECT count(*) FROM audit_event")).scalar() == 1


# --- status webhook (phase22-usulan I-5) ---


@pytest.mark.parametrize("outcome", ["sent", "failed", "blocked"])
def test_webhook_status_is_stored_and_counted(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch, outcome: str
) -> None:
    def fake_post(*_: Any, **__: Any) -> int:
        if outcome == "blocked":
            raise gate.WebhookBlocked("alamat privat")
        return 204 if outcome == "sent" else 500

    monkeypatch.setattr(gate, "_post", fake_post)
    monkeypatch.setattr(gate, "WEBHOOK_DELAYS", (0.0,))
    context = _context(tmp_path, small_pilot)
    client = _client(context, EDITOR)
    dataset = client.post("/v1/datasets", json={"name": "a", "target": "class"}).json()["id"]
    _check(client, dataset, REJECTED)  # tanpa webhook: status kosong, tidak dihitung
    client.put(f"/v1/datasets/{dataset}/gate-policy", json={"webhook_url": "https://h.id/x"})
    run_id = _check(client, dataset, REJECTED)["gate_run_id"]
    with context.db.session() as session:
        assert session.get(GateRun, run_id).webhook_status == outcome  # type: ignore[union-attr]
    metrics = client.get("/metrics").text
    for status in ("sent", "failed", "blocked"):
        expected = 1.0 if status == outcome else 0.0
        assert f'ceteris_gate_webhooks{{status="{status}"}} {expected}' in metrics


def test_webhook_that_cannot_be_queued_counts_as_failed(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    context = _context(tmp_path, small_pilot)
    client = _client(context, EDITOR)
    dataset = client.post("/v1/datasets", json={"name": "a", "target": "class"}).json()["id"]
    client.put(f"/v1/datasets/{dataset}/gate-policy", json={"webhook_url": "https://h.id/x"})
    monkeypatch.setattr(context.queue, "enqueue_webhook", _broken, raising=False)
    run_id = _check(client, dataset, REJECTED)["gate_run_id"]
    with context.db.session() as session:
        assert session.get(GateRun, run_id).webhook_status == "failed"  # type: ignore[union-attr]
