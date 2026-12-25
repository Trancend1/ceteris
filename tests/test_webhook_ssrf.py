"""Webhook gate tidak bisa diarahkan ke jaringan internal (F-L06, Phase 22 I-9)."""

from __future__ import annotations

import socket
from datetime import timedelta
from pathlib import Path
from typing import Any

import pytest

from ceteris_server import gate, services, webhook
from ceteris_server.db import GatePolicy, Scan, now
from ceteris_server.settings import Settings
from ceteris_server.worker import RecordingQueue, RQQueue
from tests.conftest import SmallPilot
from tests.test_server import _context, authed_client
from tests.test_server_phase22 import REJECTED, _check, _dataset

PUBLIC = "93.184.215.14"


def _resolver(monkeypatch: pytest.MonkeyPatch, *answers: list[str]) -> None:
    """Jawaban DNS berurutan; jawaban terakhir dipakai seterusnya."""
    queue = list(answers)

    def fake(host: str, port: int, *_: Any, **__: Any) -> list[Any]:
        ips = queue.pop(0) if len(queue) > 1 else queue[0]
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, port)) for ip in ips]

    monkeypatch.setattr(webhook.socket, "getaddrinfo", fake)


@pytest.mark.parametrize(
    "ip",
    [
        "127.0.0.1", "10.0.0.5", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1",
        "0.0.0.0", "224.0.0.1", "::1", "fd00::1", "fe80::1", "fec0::1", "::ffff:127.0.0.1",
        "64:ff9b::7f00:1", "2002:7f00:1::",
    ],
)  # fmt: skip
def test_non_public_addresses_are_blocked(monkeypatch: pytest.MonkeyPatch, ip: str) -> None:
    _resolver(monkeypatch, [ip])
    with pytest.raises(webhook.WebhookBlocked):
        webhook.resolve("hook.contoh", 443, allow_private=False)
    assert webhook.resolve("hook.contoh", 443, allow_private=True) == [ip]


def test_one_private_answer_blocks_the_whole_host(monkeypatch: pytest.MonkeyPatch) -> None:
    _resolver(monkeypatch, [PUBLIC, "10.0.0.5"])
    with pytest.raises(webhook.WebhookBlocked):
        webhook.resolve("hook.contoh", 443, allow_private=False)


def test_connection_is_pinned_to_the_checked_address(monkeypatch: pytest.MonkeyPatch) -> None:
    """DNS rebinding: jawaban kedua yang privat tidak pernah dipakai; TLS tetap atas nama host."""
    _resolver(monkeypatch, [PUBLIC], ["127.0.0.1"])
    connected: list[tuple[str, int]] = []
    names: list[str] = []

    class FakeContext:
        def wrap_socket(self, sock: Any, server_hostname: str, **_: Any) -> Any:
            names.append(server_hostname)
            raise OSError("berhenti di sini")

    class FakeSocket:
        def close(self) -> None:
            pass

    def connect(address: tuple[str, int], timeout: float) -> Any:
        connected.append(address)
        return FakeSocket()

    monkeypatch.setattr(webhook.socket, "create_connection", connect)
    monkeypatch.setattr(webhook.ssl, "create_default_context", FakeContext)
    with pytest.raises(OSError, match="berhenti"):
        webhook.post("https://hook.contoh/x", b"{}", {}, allow_private=False, timeout=1)
    assert connected == [(PUBLIC, 443)] and names == ["hook.contoh"]


def test_private_hooks_are_off_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("CETERIS_WEBHOOK_ALLOW_PRIVATE", raising=False)
    assert Settings().webhook_allow_private is False
    monkeypatch.setenv("CETERIS_WEBHOOK_ALLOW_PRIVATE", "true")
    assert Settings().webhook_allow_private is True


def test_policy_rejects_local_targets_unless_allowed(
    small_pilot: SmallPilot, tmp_path: Path
) -> None:
    urls = [
        "http://localhost:9000/h",
        "https://localhost/h",
        "https://10.0.0.5/h",
        "https://[::1]/",
    ]
    for allowed, status in ((False, 422), (True, 200)):
        context = _context(tmp_path / str(allowed), small_pilot, webhook_allow_private=allowed)
        client = authed_client(context)
        path = f"/v1/datasets/{_dataset(client)}/gate-policy"
        for url in urls:
            response = client.put(path, json={"webhook_url": url})
            assert response.status_code == status, (url, response.text)


def test_blocked_target_is_not_retried_and_keeps_the_decision(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Kebijakan yang tersimpan sebelum aturan ini tetap diperiksa saat pengiriman."""
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    dataset_id = _dataset(client)
    with context.db.session() as session:
        session.add(
            GatePolicy(
                dataset_id=dataset_id,
                webhook_url="https://127.0.0.1/h",
                webhook_secret="s",
                notify_on=["warn"],
            )
        )
    calls: list[str] = []
    real = gate._post

    def counting(url: str, *args: Any, **kwargs: Any) -> int:
        calls.append(url)
        return real(url, *args, **kwargs)

    monkeypatch.setattr(gate, "_post", counting)
    run = client.get(_check(client, dataset_id, REJECTED)["status_url"]).json()
    assert run["decision"] == "warn" and len(calls) == 1


def test_delete_and_reaper_queue_the_webhook_instead_of_sending_it(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Request API dan reaper tidak menunggu server webhook; `manage` memakai antrian nyata."""
    sent: list[str] = []
    monkeypatch.setattr(gate, "_post", lambda url, *_: sent.append(url) or 204)
    queue = RecordingQueue()
    context = _context(tmp_path, small_pilot, queue=queue)
    client = authed_client(context)
    dataset_id = _dataset(client)
    path = f"/v1/datasets/{dataset_id}/gate-policy"
    assert client.put(path, json={"webhook_url": "https://hook.contoh/x"}).status_code == 200
    deleted = _check(client, dataset_id, REJECTED)
    client.delete(f"/v1/scans/{deleted['scan_id']}")
    reaped = _check(client, dataset_id, REJECTED)
    with context.db.session() as session:
        scan = session.get(Scan, reaped["scan_id"])
        assert scan is not None
        scan.created_at = now() - timedelta(days=2)
    assert services.reap_stuck_scans(context, minutes=1) == 1
    queued = [run_id for run_id, kind in queue.jobs if kind == "webhook"]
    assert queued == [deleted["gate_run_id"], reaped["gate_run_id"]] and sent == []
    assert gate.deliver_webhook(queued[0]) is True and len(sent) == 1
    assert gate.deliver_webhook(queued[0]) is False and len(sent) == 1  # sekali saja


def test_unwanted_decisions_are_not_queued(small_pilot: SmallPilot, tmp_path: Path) -> None:
    queue = RecordingQueue()
    context = _context(tmp_path, small_pilot, queue=queue)
    client = authed_client(context)
    created = _check(client, _dataset(client), REJECTED)  # tanpa webhook di kebijakan
    client.delete(f"/v1/scans/{created['scan_id']}")
    assert not [job for job in queue.jobs if job[1] == "webhook"]


def test_rq_webhook_job_has_a_short_timeout() -> None:
    import fakeredis

    queue = RQQueue("", connection=fakeredis.FakeStrictRedis())
    queue.enqueue_webhook("gr_1")
    job = queue.queue.fetch_job("webhook-gr_1")
    assert job is not None and job.timeout == RQQueue.WEBHOOK_JOB_TIMEOUT
    assert job.func is gate.deliver_webhook
    worst = len(gate.WEBHOOK_DELAYS) * gate.WEBHOOK_TIMEOUT + sum(gate.WEBHOOK_DELAYS)
    assert worst < job.timeout
