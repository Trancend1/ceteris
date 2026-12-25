"""Phase 22: gate CI dan kebijakan per dataset (F-L06, BR-50–BR-56; phase22-usulan.md)."""

from __future__ import annotations

import hashlib
import hmac
import io
import json
from datetime import timedelta
from pathlib import Path
from typing import Any

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from ceteris_server import gate, services
from ceteris_server.db import AuditEvent, GateRun, Scan, now
from ceteris_server.worker import RecordingQueue, ServerContext
from tests.conftest import SmallPilot
from tests.test_scan import _dirty_frame
from tests.test_server import _context, authed_client

REJECTED = pd.DataFrame({"x": range(50), "class": ["a"] * 50})  # satu kelas: BR-11


def _report(lo: float, hi: float, threshold: float = 0.010, reasons: list[str] | None = None):
    return {
        "model": {"experimental": True},
        "estimate": {"interval_90": [lo, hi]},
        "status": {"threshold": threshold, "reasons": reasons or ["interval_above_threshold"]},
    }


def _done(lo: float, hi: float, **kw: Any) -> Scan:
    return Scan(status="done", report=_report(lo, hi, **kw), error=None, deleted_at=None)


def _failed(code: str) -> Scan:
    error = {"code": code, "message": "pesan", "details": ["BR-11 alasan"]}
    return Scan(status="failed", report=None, error=error, deleted_at=None)


POLICY = {"threshold": None, "on_rejected": "warn", "notify_on": ["warn", "block"]}


# --- tabel keputusan (bagian 4 usulan) ---


def test_br50_br51_contoh_5_decisions_before_claims_open() -> None:
    """Contoh 5: interval [0,012; 0,050], T = 0,010."""
    scan = _done(0.012, 0.050)
    decision, reasons, status, t_gate = gate.decide(scan, POLICY)
    assert (decision, status, t_gate) == ("warn", "material", 0.010)
    assert [r.code for r in reasons] == ["status_material", "claims_not_open"]  # BR-51
    decision, reasons, status, t_gate = gate.decide(scan, {**POLICY, "threshold": 0.020})
    assert (decision, status, t_gate) == ("warn", "tidak_yakin", 0.020)
    assert reasons[0].details == ["interval_crosses_threshold"]


def test_br50_policy_threshold_below_t_keeps_t() -> None:
    _, _, status, t_gate = gate.decide(_done(0.012, 0.050, threshold=0.015), POLICY)
    assert (status, t_gate) == ("tidak_yakin", 0.015)
    _, _, _, t_gate = gate.decide(_done(0.0, 0.004, threshold=0.015), {**POLICY, "threshold": 0.01})
    assert t_gate == 0.015


def test_br51_tidak_material_allows_and_ood_or_leakage_warn() -> None:
    decision, reasons, status, _ = gate.decide(_done(-0.004, 0.006), POLICY)
    assert (decision, status, reasons[0].code) == (
        "allow",
        "tidak_material",
        "status_tidak_material",
    )
    for flag in ("ood_high", "target_leakage"):
        decision, reasons, status, _ = gate.decide(_done(-0.004, 0.006, reasons=[flag]), POLICY)
        assert (decision, status) == ("warn", "tidak_yakin")
        assert reasons[0].details == [flag]  # BR-33, BR-15: dipaksa sebelum interval dibaca


def test_br56_rejected_scan_warns_or_blocks_by_policy() -> None:
    decision, reasons, status, t_gate = gate.decide(_failed("input_contract"), POLICY)
    assert (decision, status, t_gate) == ("warn", None, None)
    assert reasons[0].code == "input_contract" and reasons[0].details == ["BR-11 alasan"]
    blocked = gate.decide(_failed("input_contract"), {**POLICY, "on_rejected": "block"})
    assert blocked[0] == "block"


@pytest.mark.parametrize("code", ["internal", "artifact", "snapshot", "unreadable"])
def test_br55_ceteris_side_failures_give_error(code: str) -> None:
    for on_rejected in ("warn", "block"):
        decision, reasons, _, _ = gate.decide(_failed(code), {**POLICY, "on_rejected": on_rejected})
        assert (decision, reasons[0].code) == ("error", code)
    deleted = _done(0.0, 0.1)
    deleted.deleted_at = now()
    assert gate.decide(deleted, POLICY)[1][0].code == "scan_deleted"


# --- kebijakan (BR-50, BR-54) ---


def _dataset(client: TestClient) -> str:
    return str(client.post("/v1/datasets", json={"name": "churn", "target": "class"}).json()["id"])


def _audit(context: ServerContext) -> list[AuditEvent]:
    with context.db.session() as session:
        rows = session.query(AuditEvent).filter_by(action="gate_policy.update")
        return list(rows.order_by(AuditEvent.at).all())


def test_br50_policy_defaults_and_rejects_threshold_below_0_01(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    dataset_id = _dataset(client)
    body = client.get(f"/v1/datasets/{dataset_id}/gate-policy").json()
    assert body["threshold"] is None and body["on_rejected"] == "warn"
    assert body["notify_on"] == ["warn", "block"] and body["updated_at"] is None
    for bad in (
        {"threshold": 0.005},
        {"threshold": 1.5},
        {"on_rejected": "allow"},
        {"notify_on": ["warn", "warn"]},
        {"webhook_url": "http://contoh.id/hook"},
        {"webhook_url": "https://user:pw@contoh.id/hook"},
    ):
        response = client.put(f"/v1/datasets/{dataset_id}/gate-policy", json=bad)
        assert response.status_code == 422, bad
    assert client.get("/v1/datasets/ds_tidak_ada/gate-policy").status_code == 404
    assert _audit(context) == []


def test_br54_policy_change_is_audited_without_the_webhook_secret(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    dataset_id = _dataset(client)
    url = f"/v1/datasets/{dataset_id}/gate-policy"
    first = client.put(url, json={"threshold": 0.02, "webhook_url": "https://contoh.id/h"}).json()
    secret = first["webhook_secret"]
    assert secret and first["threshold"] == 0.02
    again = client.put(url, json={"threshold": 0.02, "webhook_url": "https://contoh.id/h"})
    assert again.json()["webhook_secret"] is None  # tampil sekali
    assert len(_audit(context)) == 1  # nilai sama: tidak ada baris baru
    client.put(url, json={"threshold": 0.03, "webhook_url": "https://contoh.id/h"})
    events = _audit(context)
    assert len(events) == 2
    assert events[0].before is None and events[0].after["threshold"] == 0.02
    assert events[1].before["threshold"] == 0.02 and events[1].after["threshold"] == 0.03
    assert all(e.actor_user_id and e.actor_token_id for e in events)
    assert all(e.action == "gate_policy.update" for e in events)
    assert secret not in json.dumps([[e.before, e.after] for e in events])
    assert client.get(url).json()["webhook_secret"] is None


# --- gate end-to-end ---


def _check(client: TestClient, dataset_id: str, frame: pd.DataFrame) -> dict[str, Any]:
    buffer = io.BytesIO()
    frame.to_parquet(buffer, index=False)
    response = client.post(
        "/v1/gate/check",
        data={"dataset_id": dataset_id},
        files={"file": ("data.parquet", buffer.getvalue(), "application/octet-stream")},
    )
    assert response.status_code == 202, response.text
    return dict(response.json())


def test_br52_gate_run_decides_with_reasons_and_report_link(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    dataset_id = _dataset(client)
    frame, _ = _dirty_frame(small_pilot, 0)
    created = _check(client, dataset_id, frame)
    assert created["status_url"] == f"/v1/gate/{created['gate_run_id']}"
    run = client.get(created["status_url"]).json()
    report = client.get(f"/v1/scans/{created['scan_id']}/report").json()
    assert run["state"] == "decided" and run["reasons"]
    assert run["report_url"] == f"/scan/{created['scan_id']}"
    assert run["status"] == report["status"]["value"]  # tanpa ambang kebijakan: status scan
    assert run["threshold_gate"] == report["status"]["threshold"]
    assert run["decision"] == {"tidak_material": "allow"}.get(run["status"], "warn")
    assert run["experimental"] is True
    with context.db.session() as session:
        stored = session.get(GateRun, created["gate_run_id"])
        assert stored is not None and stored.decision == run["decision"]  # ditulis worker
    assert client.get("/v1/gate/gr_tidak_ada").status_code == 404


def test_br56_rejected_upload_and_policy_snapshot(small_pilot: SmallPilot, tmp_path: Path) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    dataset_id = _dataset(client)
    warned = client.get(_check(client, dataset_id, REJECTED)["status_url"]).json()
    assert warned["decision"] == "warn" and warned["reasons"][0]["code"] == "input_contract"
    assert warned["report_url"] is None
    client.put(f"/v1/datasets/{dataset_id}/gate-policy", json={"on_rejected": "block"})
    blocked = client.get(_check(client, dataset_id, REJECTED)["status_url"]).json()
    assert blocked["decision"] == "block" and blocked["policy"]["on_rejected"] == "block"
    # Kebijakan disalin saat check: run lama tidak berubah.
    assert client.get(f"/v1/gate/{warned['id']}").json()["decision"] == "warn"


def test_pending_run_then_delete_and_reaper_give_error(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    context = _context(tmp_path, small_pilot, queue=RecordingQueue())
    client = authed_client(context)
    dataset_id = _dataset(client)
    frame, _ = _dirty_frame(small_pilot, 0)
    first = _check(client, dataset_id, frame)
    pending = client.get(first["status_url"]).json()
    assert pending["state"] == "pending" and pending["decision"] is None
    client.delete(f"/v1/scans/{first['scan_id']}")
    deleted = client.get(first["status_url"]).json()
    assert (deleted["decision"], deleted["reasons"][0]["code"]) == ("error", "scan_deleted")
    second = _check(client, dataset_id, frame)
    with context.db.session() as session:
        scan = session.get(Scan, second["scan_id"])
        assert scan is not None
        scan.created_at = now() - timedelta(days=2)
    assert services.reap_stuck_scans(context, minutes=1) == 1
    reaped = client.get(second["status_url"]).json()
    assert (reaped["decision"], reaped["reasons"][0]["code"]) == ("error", "internal")
    with context.db.session() as session:
        assert all(r.decision == "error" for r in session.query(GateRun).all())


# --- webhook (US3.3) ---


@pytest.fixture
def sent(monkeypatch: pytest.MonkeyPatch) -> list[dict[str, Any]]:
    calls: list[dict[str, Any]] = []

    def fake_post(url: str, body: bytes, headers: dict[str, str], allow_private: bool) -> int:
        calls.append({"url": url, "body": body, "headers": headers})
        return 204

    monkeypatch.setattr(gate, "_post", fake_post)
    monkeypatch.setattr(gate, "WEBHOOK_DELAYS", (0.0, 0.0, 0.0))
    return calls


def test_webhook_is_signed_and_carries_no_raw_data(
    small_pilot: SmallPilot, tmp_path: Path, sent: list[dict[str, Any]]
) -> None:
    context = _context(tmp_path, small_pilot, public_url="https://ceteris.contoh/")
    client = authed_client(context)
    dataset_id = _dataset(client)
    url = f"/v1/datasets/{dataset_id}/gate-policy"
    secret = client.put(url, json={"webhook_url": "https://hook.contoh/x"}).json()["webhook_secret"]
    created = _check(client, dataset_id, REJECTED)
    assert len(sent) == 1
    body = sent[0]["body"]
    expected = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    assert sent[0]["headers"]["x-ceteris-signature"] == expected
    payload = json.loads(body)
    assert set(payload) == {
        "event", "gate_run_id", "dataset_id", "scan_id", "decision", "reasons", "status",
        "report_url", "decided_at",
    }  # fmt: skip
    assert payload["decision"] == "warn" and payload["reasons"] == ["input_contract"]
    assert payload["gate_run_id"] == created["gate_run_id"]
    with context.db.session() as session:
        run = session.get(GateRun, created["gate_run_id"])
        assert run is not None and run.notified_at is not None
    # `allow` tidak ada di notify_on bawaan: tidak dikirim.
    client.put(url, json={"webhook_url": "https://hook.contoh/x", "notify_on": ["block"]})
    _check(client, dataset_id, REJECTED)
    assert len(sent) == 1


def test_webhook_failure_retries_three_times_and_keeps_the_decision(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    attempts: list[int] = []

    def failing(url: str, body: bytes, headers: dict[str, str], allow_private: bool) -> int:
        attempts.append(1)
        raise OSError("down")

    monkeypatch.setattr(gate, "_post", failing)
    monkeypatch.setattr(gate, "WEBHOOK_DELAYS", (0.0, 0.0, 0.0))
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    dataset_id = _dataset(client)
    client.put(f"/v1/datasets/{dataset_id}/gate-policy", json={"webhook_url": "https://h.id/x"})
    run = client.get(_check(client, dataset_id, REJECTED)["status_url"]).json()
    assert len(attempts) == 3 and run["decision"] == "warn"
    with context.db.session() as session:
        stored = session.get(GateRun, run["id"])
        assert stored is not None and stored.notified_at is None


def test_migration_0008_creates_and_drops_gate_tables(tmp_path: Path) -> None:
    from alembic import command
    from sqlalchemy import inspect

    from ceteris_server.db import Database
    from tests.test_server_g10 import _alembic

    url = f"sqlite:///{(tmp_path / 'p22.db').as_posix()}"
    Database(url).migrate()
    config, engine = _alembic(url)
    tables = set(inspect(engine).get_table_names())
    assert {"gate_policy", "gate_run", "audit_event"} <= tables
    with engine.begin() as connection:  # type: ignore[attr-defined]
        config.attributes["connection"] = connection
        command.downgrade(config, "0007")
    assert not {"gate_policy", "gate_run", "audit_event"} & set(inspect(engine).get_table_names())
