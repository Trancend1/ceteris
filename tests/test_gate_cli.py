"""Klien CI `ceteris gate periksa` (US3.1, BR-53, BR-55; phase22-usulan.md bagian 6).

Uji pipeline lokal end-to-end: CLI berbicara HTTP ke API uji lewat adaptor `urllib` → TestClient.
"""

from __future__ import annotations

import hashlib
import io
import json
import urllib.error
import urllib.request
from email.message import Message
from pathlib import Path
from typing import Any

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from typer.testing import CliRunner

from ceteris import gate_client
from ceteris.cli import app
from tests.conftest import SmallPilot
from tests.test_scan import _dirty_frame
from tests.test_server import _context, authed_client

REJECTED = pd.DataFrame({"x": range(50), "class": ["a"] * 50})


class _Response(io.BytesIO):
    def __enter__(self) -> _Response:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()


def _via(client: TestClient) -> gate_client.Opener:
    """Teruskan permintaan `urllib` ke TestClient; galat HTTP menjadi `HTTPError`."""

    def opener(request: urllib.request.Request, timeout: float) -> Any:
        data = request.data
        body = data.read() if hasattr(data, "read") else data
        response = client.request(
            request.get_method(),
            request.full_url.removeprefix("http://ceteris.uji"),
            content=body,
            headers=dict(request.header_items()),
        )
        if response.status_code >= 400:
            raise urllib.error.HTTPError(
                request.full_url, response.status_code, "", Message(), io.BytesIO(response.content)
            )
        return _Response(response.content)

    return opener


def _run(monkeypatch: pytest.MonkeyPatch, token: str, *args: str) -> Any:
    monkeypatch.setenv("CETERIS_TOKEN", token)
    return CliRunner().invoke(app, ["gate", "periksa", *args, "--api", "http://ceteris.uji"])


def _parquet(frame: pd.DataFrame, path: Path) -> Path:
    frame.to_parquet(path, index=False)
    return path


def test_local_pipeline_uses_the_gate_end_to_end(
    small_pilot: SmallPilot, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    context = _context(tmp_path, small_pilot)
    client = authed_client(context)
    token = client.headers["Authorization"].removeprefix("Bearer ")
    monkeypatch.setattr(gate_client, "_open", _via(client))
    dataset_id = client.post("/v1/datasets", json={"name": "churn", "target": "class"}).json()["id"]
    frame, _ = _dirty_frame(small_pilot, 0)
    clean = _parquet(frame, tmp_path / "latih.parquet")
    before = hashlib.sha256(clean.read_bytes()).hexdigest()

    result = _run(monkeypatch, token, str(clean), "--dataset", dataset_id)
    assert result.exit_code == 0, result.output  # allow atau warn: pipeline lanjut
    assert "Keputusan gate:" in result.output and "Laporan: /scan/scn_" in result.output
    assert hashlib.sha256(clean.read_bytes()).hexdigest() == before  # BR-53: hanya dibaca

    rejected = _parquet(REJECTED, tmp_path / "ditolak.parquet")
    warned = _run(monkeypatch, token, str(rejected), "--dataset", dataset_id, "--json")
    assert warned.exit_code == 0 and json.loads(warned.output)["decision"] == "warn"
    client.put(f"/v1/datasets/{dataset_id}/gate-policy", json={"on_rejected": "block"})
    blocked = _run(monkeypatch, token, str(rejected), "--dataset", dataset_id)
    assert blocked.exit_code == gate_client.EXIT_BLOCK
    assert "input_contract" in blocked.output  # BR-56

    missing = _run(monkeypatch, token, str(clean), "--dataset", "ds_tidak_ada")
    assert missing.exit_code == gate_client.EXIT_USAGE and "404" in missing.output


def test_usage_errors_exit_2(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    no_token = _run(monkeypatch, "", str(tmp_path / "x.csv"), "--dataset", "ds_1")
    assert no_token.exit_code == gate_client.EXIT_USAGE and "CETERIS_TOKEN" in no_token.output
    no_file = _run(monkeypatch, "ctr_x", str(tmp_path / "x.csv"), "--dataset", "ds_1")
    assert no_file.exit_code == gate_client.EXIT_USAGE


def _down(request: urllib.request.Request, timeout: float) -> Any:
    raise urllib.error.URLError("connection refused")


def _five_hundred(request: urllib.request.Request, timeout: float) -> Any:
    body = io.BytesIO(b'{"error": {"code": "unavailable", "message": "antrian", "details": []}}')
    raise urllib.error.HTTPError(request.full_url, 503, "", Message(), body)


@pytest.mark.parametrize("opener", [_down, _five_hundred])
@pytest.mark.parametrize(("mode", "code"), [("warn", 0), ("block", 3)])
def test_br55_unavailable_gate_follows_fail_mode(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, opener: Any, mode: str, code: int
) -> None:
    monkeypatch.setattr(gate_client, "_open", opener)
    path = tmp_path / "x.csv"
    path.write_text("a,class\n1,0\n")
    result = _run(monkeypatch, "ctr_x", str(path), "--dataset", "ds_1", "--fail-mode", mode)
    assert result.exit_code == code, result.output
    assert "Gate tidak memberi keputusan" in result.output
    assert ("dilanjutkan" if mode == "warn" else "dihentikan") in result.output


def test_br55_timeout_and_error_decision_follow_fail_mode(tmp_path: Path) -> None:
    path = tmp_path / "x.csv"
    path.write_text("a,class\n1,0\n")
    pending = {"state": "pending"}
    replies = [{"status_url": "/v1/gate/gr_1"}, pending, pending, pending]

    def opener(request: urllib.request.Request, timeout: float) -> Any:
        return _Response(json.dumps(replies.pop(0) if replies else pending).encode())

    clock = iter(range(0, 10_000, 5))
    with pytest.raises(gate_client.GateUnavailable, match="setelah 10 detik"):
        gate_client.check(
            "http://h", "t", "ds_1", path, timeout=10, opener=opener,
            sleep=lambda _: None, clock=lambda: float(next(clock)),
        )  # fmt: skip
    error = {"decision": "error", "reasons": [{"code": "internal", "message": "m"}]}
    assert gate_client.outcome(error, "warn").code == gate_client.EXIT_PASS
    assert gate_client.outcome(error, "block").code == gate_client.EXIT_UNAVAILABLE
    assert gate_client.outcome({"decision": "block", "reasons": []}, "warn").code == 1
    assert gate_client.outcome({"decision": "allow", "reasons": []}, "block").code == 0
