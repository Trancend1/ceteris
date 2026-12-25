"""Perilaku HTTP nyata klien gate dan webhook: redirect dan respons rusak (BR-55, US3.3)."""

from __future__ import annotations

import contextlib
import threading
import time
from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest
from typer.testing import CliRunner

from ceteris import gate_client
from ceteris.cli import app
from ceteris_server import gate, webhook


class _Server(HTTPServer):
    mode = ""
    seen: list[tuple[str, str | None]]


class _Handler(BaseHTTPRequestHandler):
    server: _Server

    def _reply(self) -> None:
        self.rfile.read(int(self.headers.get("content-length") or 0))
        self.server.seen.append((self.path, self.headers.get("authorization")))
        if self.server.mode == "redirect" and self.path != "/lain":
            self.send_response(302)
            self.send_header("location", "/lain")
            self.send_header("content-length", "0")
            self.end_headers()
            return
        if self.server.mode == "drip":  # satu byte per 0,1 detik: tiap operasi soket lolos
            self.wfile.write(b"HTTP/1.1 200 OK\r\nx-lambat: ")
            with contextlib.suppress(OSError):
                for _ in range(80):
                    self.wfile.write(b"a")
                    time.sleep(0.1)
            return
        if self.server.mode == "garbage":
            self.wfile.write(b"bukan http\r\n\r\n")
            return
        body = b"{}"
        self.send_response(200)
        length = len(body) + (50 if self.server.mode == "truncated" else 0)
        self.send_header("content-length", str(length))
        self.end_headers()
        self.wfile.write(body)

    do_GET = do_POST = _reply

    def log_message(self, format: str, *args: object) -> None:
        pass


@pytest.fixture
def server() -> Iterator[_Server]:
    httpd = _Server(("127.0.0.1", 0), _Handler)
    httpd.seen = []
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    yield httpd
    httpd.shutdown()
    httpd.server_close()


def _url(server: _Server) -> str:
    return f"http://127.0.0.1:{server.server_port}"


@pytest.mark.parametrize("mode", ["garbage", "truncated", "tanpa_status_url"])
@pytest.mark.parametrize(("fail_mode", "code"), [("warn", 0), ("block", 3)])
def test_br55_broken_responses_follow_fail_mode(
    server: _Server,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    mode: str,
    fail_mode: str,
    code: int,
) -> None:
    """Respons rusak bukan `block`: kode 1 hanya untuk keputusan block."""
    server.mode = mode
    path = tmp_path / "x.csv"
    path.write_text("a,class\n1,0\n")
    monkeypatch.setenv("CETERIS_TOKEN", "ctr_x")
    args = ["gate", "periksa", str(path), "--dataset", "ds_1", "--api", _url(server)]
    result = CliRunner().invoke(app, [*args, "--fail-mode", fail_mode])
    assert result.exit_code == code, result.output
    assert "Gate tidak memberi keputusan" in result.output


def test_client_does_not_forward_the_token_through_redirects(
    server: _Server, tmp_path: Path
) -> None:
    server.mode = "redirect"
    path = tmp_path / "x.csv"
    path.write_text("a,class\n1,0\n")
    with pytest.raises(gate_client.GateUsageError, match="302"):
        gate_client.check(_url(server), "ctr_x", "ds_1", path, timeout=10)
    assert [p for p, _ in server.seen] == ["/v1/gate/check"]


def test_webhook_does_not_follow_redirects(server: _Server) -> None:
    """Redirect bisa mengarah ke http atau host lain, melewati validasi `webhook_url`."""
    server.mode = "redirect"
    headers = {"content-type": "application/json"}
    assert gate._post(f"{_url(server)}/hook", b"{}", headers, allow_private=True) == 302
    assert [p for p, _ in server.seen] == ["/hook"]


def test_webhook_broken_response_is_a_transport_error(server: _Server) -> None:
    """`notify` harus mencoba ulang, jadi respons rusak termasuk galat yang ditangkapnya."""
    server.mode = "garbage"
    with pytest.raises(gate.WEBHOOK_ERRORS):
        gate._post(f"{_url(server)}/hook", b"{}", {}, allow_private=True)


def test_webhook_timeout_bounds_the_whole_delivery(server: _Server) -> None:
    """Server yang mengirim sedikit demi sedikit tidak menahan worker melewati batas waktu."""
    server.mode = "drip"
    start = time.monotonic()
    with pytest.raises(TimeoutError):
        webhook.post(f"{_url(server)}/hook", b"{}", {}, allow_private=True, timeout=0.5)
    assert time.monotonic() - start < 3
