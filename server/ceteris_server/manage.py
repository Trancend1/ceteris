"""CLI pemeliharaan untuk layanan `maintenance` di Docker Compose (B-05, D-13, S-03).

    python -m ceteris_server.manage housekeeping   # sekali jalan
    python -m ceteris_server.manage loop --every 3600

`housekeeping` menutup scan dan penilaian macet, menghapus snapshot yang melewati retensi atau
milik scan terhapus, menghapus berkas unggahan penilaian yang tertinggal (ADR 0035 K3.5), dan
membersihkan baris token kedaluwarsa atau dicabut lebih dari 30 hari. Setiap langkah idempoten,
sehingga aman dijalankan berulang atau bersamaan dengan API dan worker.
"""

from __future__ import annotations

import argparse
import json
import logging
import time
from collections.abc import Sequence

from ceteris_server import assessments, services
from ceteris_server.auth import purge_expired_tokens
from ceteris_server.worker import RecordingQueue, ServerContext, build_context

log = logging.getLogger("ceteris_server.manage")


def housekeeping(ctx: ServerContext) -> dict[str, int]:
    result = {
        "stuck_scans_failed": services.reap_stuck_scans(ctx),
        "snapshots_purged": services.purge_snapshots(ctx),
        "stuck_assessments_failed": assessments.reap_stuck_assessments(ctx),
        "assessment_files_purged": assessments.purge_finished_files(ctx),
    }
    with ctx.db.session() as session:
        result["tokens_purged"] = purge_expired_tokens(session)
    log.info("housekeeping selesai: %s", json.dumps(result))
    return result


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m ceteris_server.manage")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("housekeeping", help="satu putaran pemeliharaan")
    loop = sub.add_parser("loop", help="pemeliharaan berkala")
    loop.add_argument("--every", type=int, default=3600, help="jeda antarputaran (detik)")
    args = parser.parse_args(argv)
    ctx = build_context(queue=RecordingQueue())  # pemeliharaan tidak pernah mengantrekan job
    if args.command == "housekeeping":
        print(json.dumps(housekeeping(ctx)))
        return 0
    while True:  # pragma: no cover - dijalankan sebagai layanan
        try:
            housekeeping(ctx)
        except Exception:
            log.exception("housekeeping gagal")
        time.sleep(args.every)


if __name__ == "__main__":
    raise SystemExit(main())
