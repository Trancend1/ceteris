"""KPI produk R1 (`product.md` 6.2, U-7) dari metadata store.

Hanya membaca kolom agregat (status, kode galat, waktu, `report.status`, `scan_feedback`), tidak
pernah snapshot atau isi baris data (AC-6). Angka ini ukuran operasional produk, bukan hasil
eksperimen; jendela bawaan 30 hari.

    python -m ceteris_server.kpi [--days 30]
"""

from __future__ import annotations

import argparse
import json
import statistics
from collections import Counter
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ceteris_server.db import Database, Scan, ScanFeedback, User, now
from ceteris_server.followups import measures
from ceteris_server.settings import Settings


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def _share(part: int, whole: int) -> float | None:
    return round(part / whole, 4) if whole else None


def compute(session: Session, days: int = 30) -> dict[str, Any]:
    """Hitung KPI R1 untuk scan dan pengguna dalam `days` hari terakhir."""
    since = now() - timedelta(days=days)
    scans = list(session.scalars(select(Scan).where(Scan.created_at >= since)))
    finished = [s for s in scans if s.status in ("done", "failed")]
    done = [s for s in scans if s.status == "done" and s.report]

    feedback = list(session.scalars(select(ScanFeedback).where(ScanFeedback.answered_at >= since)))
    changed = sum(1 for f in feedback if f.changed_decision)

    new_users = list(session.scalars(select(User).where(User.created_at >= since)))
    finishers = {s.created_by for s in done if s.created_by}
    activated = sum(1 for u in new_users if u.id in finishers)

    per_user_dataset = Counter((s.created_by, s.dataset_id) for s in scans if s.created_by)
    users_with_scans = {user for user, _ in per_user_dataset}
    repeaters = {user for (user, _), n in per_user_dataset.items() if n >= 3}

    ood = sum(
        1 for s in done if "ood_high" in (s.report or {}).get("status", {}).get("reasons", [])
    )
    rejected = sum(1 for s in finished if (s.error or {}).get("code") == "input_contract")
    durations = [
        (_aware(s.finished_at) - _aware(s.created_at)).total_seconds()
        for s in done
        if s.finished_at is not None
    ]
    return {
        "window_days": days,
        "scans": len(scans),
        "north_star_changed_decision": _share(changed, len(feedback)),
        "feedback_answers": len(feedback),
        "activation": _share(activated, len(new_users)),
        "new_users": len(new_users),
        "repeat_usage": _share(len(repeaters), len(users_with_scans)),
        "ood_rate": _share(ood, len(done)),
        "input_rejection_rate": _share(rejected, len(finished)),
        "median_time_to_report_seconds": statistics.median(durations) if durations else None,
        # Status saat ini, tanpa jendela waktu (BR-58).
        "followups_series": measures(session, "series"),
        "followups_scan": measures(session, "scan"),
        "note": "scan sebelum Sprint E tidak punya created_by dan tidak dihitung di aktivasi",
    }


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m ceteris_server.kpi")
    parser.add_argument("--days", type=int, default=30)
    args = parser.parse_args(argv)
    db = Database(Settings().database_url)
    with db.session() as session:
        print(json.dumps(compute(session, args.days), indent=1, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
