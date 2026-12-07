"""Hash SHA-256 bersama untuk berkas dan isi JSON (Q-04).

Satu implementasi dipakai artefak, eksperimen, validasi, dan registry server, sehingga hash yang
tercatat di manifest, run store, dan metadata artefak selalu dihitung dengan cara yang sama.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

CHUNK = 1 << 20


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(CHUNK), b""):
            digest.update(chunk)
    return digest.hexdigest()


def sha256_json(payload: Any) -> str:
    """Hash JSON kanonis (`sort_keys=True`), sama dengan hash yang tercatat sebelum Q-04."""
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()
