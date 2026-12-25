"""Metrik Prometheus untuk `/metrics` (D-12, ADR 0029 KP-4).

Endpoint ini internal: Caddy tidak meneruskannya ke luar. Isinya:

- `ceteris_http_request_duration_seconds{method,route,status}`: latensi per template rute
  (bukan path mentah, agar ID scan tidak menjadi label);
- `ceteris_scans{status}`: jumlah scan per status;
- `ceteris_scans_failed_total{code}`: scan gagal per kode galat dalam 24 jam terakhir;
- `ceteris_gate_webhooks{status}`: webhook gate per hasil pengiriman dalam 24 jam terakhir;
- `ceteris_queue_depth`: job yang menunggu di antrian RQ (bila Redis dipakai);
- `ceteris_scan_duration_seconds`: median durasi scan selesai dalam 24 jam terakhir.

Angka scan dibaca dari metadata store saat di-scrape, sehingga benar untuk semua proses worker
tanpa *multiprocess mode*. Tidak ada data mentah atau email di label (AC-6, NFR-5).
"""

from __future__ import annotations

import statistics
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

from prometheus_client import CollectorRegistry, Histogram, generate_latest
from prometheus_client.core import GaugeMetricFamily
from prometheus_client.registry import Collector
from sqlalchemy import func, select

from ceteris_server.db import SCAN_STATUSES, GateRun, Scan, now
from ceteris_server.worker import ServerContext

CONTENT_TYPE = "text/plain; version=0.0.4; charset=utf-8"


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=UTC)


class ScanCollector(Collector):
    def __init__(self, ctx: ServerContext) -> None:
        self.ctx = ctx

    def collect(self) -> Iterator[Any]:
        since = now() - timedelta(hours=24)
        by_status = GaugeMetricFamily("ceteris_scans", "scan per status", labels=["status"])
        failed = GaugeMetricFamily(
            "ceteris_scans_failed_total", "scan gagal per kode dalam 24 jam", labels=["code"]
        )
        duration = GaugeMetricFamily(
            "ceteris_scan_duration_seconds", "median durasi scan selesai dalam 24 jam"
        )
        webhooks = GaugeMetricFamily(
            "ceteris_gate_webhooks", "webhook gate per hasil dalam 24 jam", labels=["status"]
        )
        with self.ctx.db.session() as session:
            sent = dict(
                session.execute(
                    select(GateRun.webhook_status, func.count())
                    .where(GateRun.webhook_status.is_not(None), GateRun.decided_at >= since)
                    .group_by(GateRun.webhook_status)
                ).all()
            )
            for status in ("sent", "failed", "blocked"):
                webhooks.add_metric([status], float(sent.get(status, 0)))
            counts = dict(
                session.execute(
                    select(Scan.status, func.count())
                    .where(Scan.deleted_at.is_(None))
                    .group_by(Scan.status)
                ).all()
            )
            for status in SCAN_STATUSES:
                by_status.add_metric([status], float(counts.get(status, 0)))
            codes: dict[str, int] = {}
            for (error,) in session.execute(
                select(Scan.error).where(Scan.status == "failed", Scan.created_at >= since)
            ):
                code = str((error or {}).get("code", "unknown"))
                codes[code] = codes.get(code, 0) + 1
            for code, count in sorted(codes.items()):
                failed.add_metric([code], float(count))
            spans = [
                (_aware(end) - _aware(start)).total_seconds()
                for start, end in session.execute(
                    select(Scan.started_at, Scan.finished_at).where(
                        Scan.status == "done", Scan.created_at >= since
                    )
                )
                if start is not None and end is not None
            ]
        duration.add_metric([], statistics.median(spans) if spans else 0.0)
        yield by_status
        yield failed
        yield duration
        yield webhooks
        queue = getattr(self.ctx.queue, "queue", None)
        if queue is not None:
            depth = GaugeMetricFamily("ceteris_queue_depth", "job menunggu di antrian RQ")
            depth.add_metric([], float(queue.count))
            yield depth


class Metrics:
    def __init__(self, ctx: ServerContext) -> None:
        self.registry = CollectorRegistry()
        self.latency = Histogram(
            "ceteris_http_request_duration_seconds",
            "latensi permintaan HTTP per template rute",
            ["method", "route", "status"],
            registry=self.registry,
        )
        self.registry.register(ScanCollector(ctx))

    def observe(self, method: str, route: str, status: int, seconds: float) -> None:
        self.latency.labels(method, route, str(status)).observe(seconds)

    def render(self) -> bytes:
        return generate_latest(self.registry)
