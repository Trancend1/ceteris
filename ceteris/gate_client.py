"""Klien CI untuk gate Ceteris (F-L06, US3.1; Phase 22, phase22-usulan.md bagian 6).

Hanya pustaka standar Python, sehingga `ceteris gate periksa` berjalan tanpa paket `server`.
Klien mengunggah berkas ke `POST /v1/gate/check`, lalu polling `GET /v1/gate/{id}` sampai
keputusan tersedia. Token dibaca dari `CETERIS_TOKEN`, tidak pernah dari argumen.

BR-55: bila gate tidak memberi keputusan (layanan tidak terjangkau, waktu habis, 5xx atau 429,
atau keputusan `error`), `fail_mode` menentukan hasilnya: `warn` (bawaan) melanjutkan pipeline,
`block` menghentikannya. Berkas hanya dibaca (BR-53, BR-70).
"""

from __future__ import annotations

import http.client
import json
import mimetypes
import shutil
import tempfile
import time
import urllib.error
import urllib.request
import uuid
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import IO, Any, Literal

FailMode = Literal["warn", "block"]

EXIT_PASS = 0  # allow atau warn, termasuk gate tanpa keputusan dengan fail_mode warn
EXIT_BLOCK = 1  # keputusan block
EXIT_USAGE = 2  # pemakaian atau konfigurasi salah (konvensi Click), termasuk galat 4xx
EXIT_UNAVAILABLE = 3  # gate tanpa keputusan dengan fail_mode block (BR-55)

REQUEST_TIMEOUT = 60.0
POLL_START, POLL_FACTOR, POLL_MAX = 2.0, 1.5, 10.0


class GateUnavailable(Exception):
    """Gate tidak memberi keputusan karena sebab di sisi layanan (BR-55)."""


class GateUsageError(Exception):
    """Permintaan ditolak karena konfigurasi atau masukan klien (3xx, atau 4xx selain 429)."""


@dataclass(frozen=True)
class Outcome:
    code: int
    lines: list[str]
    body: dict[str, Any] | None


Opener = Callable[[urllib.request.Request, float], Any]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """Redirect menjadi `HTTPError`: `urllib` akan meneruskan token ke host tujuan."""

    def redirect_request(self, *_: Any, **__: Any) -> None:
        return None


def _open(request: urllib.request.Request, timeout: float) -> Any:
    return urllib.request.build_opener(NoRedirect).open(request, timeout=timeout)


def _error_text(body: bytes) -> str:
    try:
        error = json.loads(body)["error"]
        details = "; ".join(str(d) for d in error.get("details", []))
        return f"{error['code']}: {error['message']}" + (f" ({details})" if details else "")
    except (ValueError, KeyError, TypeError):
        return body[:200].decode("utf-8", "replace")


def _request(opener: Opener, request: urllib.request.Request) -> dict[str, Any]:
    try:
        with opener(request, REQUEST_TIMEOUT) as response:
            body = json.loads(response.read())
    except urllib.error.HTTPError as err:
        text = _error_text(err.read())
        if err.code >= 500 or err.code == 429:
            raise GateUnavailable(f"HTTP {err.code} {text}") from err
        if err.code < 400:
            text = f"redirect tidak diikuti; periksa --api ({err.headers.get('location', '?')})"
        raise GateUsageError(f"HTTP {err.code} {text}") from err
    except (OSError, http.client.HTTPException) as err:
        raise GateUnavailable(f"layanan gate tidak terjangkau: {err}") from err
    except ValueError as err:
        raise GateUnavailable("respons gate bukan JSON") from err
    if not isinstance(body, dict):
        raise GateUnavailable("respons gate bukan objek JSON")
    return body


def _multipart(dataset_id: str, path: Path, sink: IO[bytes]) -> str:
    boundary = f"ceteris-{uuid.uuid4().hex}"
    kind = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    head = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="dataset_id"\r\n\r\n'
        f"{dataset_id}\r\n"
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; '
        f'filename="{path.name.replace(chr(34), "")}"\r\nContent-Type: {kind}\r\n\r\n'
    )
    sink.write(head.encode())
    with path.open("rb") as source:
        shutil.copyfileobj(source, sink)
    sink.write(f"\r\n--{boundary}--\r\n".encode())
    return boundary


def _delays() -> Iterator[float]:
    delay = POLL_START
    while True:
        yield delay
        delay = min(delay * POLL_FACTOR, POLL_MAX)


def check(
    api: str,
    token: str,
    dataset_id: str,
    path: Path,
    *,
    timeout: float,
    opener: Opener | None = None,
    sleep: Callable[[float], None] = time.sleep,
    clock: Callable[[], float] = time.monotonic,
) -> dict[str, Any]:
    """Unggah lalu tunggu keputusan. Melempar `GateUnavailable` atau `GateUsageError`."""
    opener = opener or _open
    base = api.rstrip("/")
    auth = {"authorization": f"Bearer {token}", "accept": "application/json"}
    with tempfile.TemporaryFile() as body:
        boundary = _multipart(dataset_id, path, body)
        size = body.tell()
        body.seek(0)
        request = urllib.request.Request(
            f"{base}/v1/gate/check",
            data=body,
            method="POST",
            headers={
                **auth,
                "content-type": f"multipart/form-data; boundary={boundary}",
                "content-length": str(size),
            },
        )
        created = _request(opener, request)
    if "status_url" not in created:
        raise GateUnavailable("respons gate tanpa status_url; periksa --api")
    status_url = f"{base}{created['status_url']}"
    deadline = clock() + timeout
    for delay in _delays():
        run = _request(opener, urllib.request.Request(status_url, headers=auth))
        if run.get("state") == "decided":
            return run
        if clock() + delay > deadline:
            raise GateUnavailable(f"keputusan belum tersedia setelah {timeout:.0f} detik")
        sleep(delay)
    raise AssertionError("unreachable")  # pragma: no cover


def outcome(run: dict[str, Any] | None, fail_mode: FailMode, cause: str = "") -> Outcome:
    """Kode keluar dan baris keluaran untuk keputusan gate (US3.1, BR-55)."""
    if run is None or run.get("decision") == "error":
        reasons = [] if run is None else [r["code"] for r in run.get("reasons", [])]
        why = cause or ", ".join(reasons) or "tanpa keputusan"
        lines = [f"Gate tidak memberi keputusan: {why}."]
        if fail_mode == "block":
            return Outcome(EXIT_UNAVAILABLE, [*lines, "fail_mode block: pipeline dihentikan."], run)
        return Outcome(EXIT_PASS, [*lines, "fail_mode warn: pipeline dilanjutkan."], run)
    decision = str(run["decision"])
    lines = [f"Keputusan gate: {decision}"]
    if run.get("status"):
        lines.append(f"Status: {run['status']} (T_gate {run.get('threshold_gate')})")
    for reason in run.get("reasons", []):
        detail = "; ".join(reason.get("details", []))
        lines.append(
            f"- {reason['code']}: {reason['message']}" + (f" ({detail})" if detail else "")
        )
    if run.get("report_url"):
        lines.append(f"Laporan: {run['report_url']}")
    if run.get("experimental"):
        lines.append("Angka mode learned berlabel eksperimental.")
    return Outcome(EXIT_BLOCK if decision == "block" else EXIT_PASS, lines, run)
