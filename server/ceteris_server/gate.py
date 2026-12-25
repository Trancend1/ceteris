"""Gate CI dan kebijakan per dataset (F-L06; Phase 22, docs/design/reviews/phase22-usulan.md).

Aturan:
- BR-50: status gate memakai `decide_status` scan dengan `T_gate = max(T, ambang kebijakan)`.
  Ambang kebijakan di bawah 0,01 (batas bawah BR-05) ditolak saat disimpan.
- BR-51: `tidak_material` → allow; `tidak_yakin` → warn; `material` → warn selama KL-02 dan
  KL-04 belum dibuka di register klaim.
- BR-52: setiap keputusan membawa alasan dan, bila scan selesai, tautan laporan.
- BR-53: gate tidak menulis ke data sumber; hanya membaca hasil scan.
- BR-54: perubahan kebijakan menulis satu baris `audit_event` tanpa rahasia webhook.
- BR-55: galat di sisi Ceteris (scan `failed` selain `input_contract`, scan dihapus) memberi
  keputusan `error`; klien CI menerapkan `fail_mode`.
- BR-56: scan ditolak kontrak input → warn, atau block bila kebijakan `on_rejected: block`.

Keputusan ditulis sekali (idempoten) saat scan berakhir, lalu webhook dikirim lewat job antrian.
Webhook tidak memuat data mentah, profil, atau token (AC-6).
"""

from __future__ import annotations

import hashlib
import hmac
import http.client
import json
import logging
import secrets
import time
from collections.abc import Sequence
from datetime import datetime
from typing import Any, Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from ceteris.scan import MIN_THRESHOLD, decide_status
from ceteris_server import audit
from ceteris_server.audit import Actor
from ceteris_server.db import GatePolicy, GateRun, Scan, now
from ceteris_server.services import ServiceError, live_dataset
from ceteris_server.webhook import LOCAL_HOSTS, WebhookBlocked, check_target, post

log = logging.getLogger("ceteris_server.gate")

Decision = Literal["allow", "warn", "block", "error"]
OnRejected = Literal["warn", "block"]
Notifiable = Literal["allow", "warn", "block"]
WebhookStatus = Literal["sent", "failed", "blocked"]
DEFAULT_NOTIFY: list[Notifiable] = ["warn", "block"]
WEBHOOK_TIMEOUT = 5.0
WEBHOOK_DELAYS: Sequence[float] = (0.0, 2.0, 4.0)  # 3 percobaan dengan jeda bertambah
# Respons HTTP yang rusak memberi `HTTPException`, bukan turunan `OSError`.
WEBHOOK_ERRORS = (OSError, ValueError, http.client.HTTPException)

STATUS_TEXT = {
    "tidak_material": "Interval seluruhnya di bawah ambang gate.",
    "tidak_yakin": "Interval menyentuh ambang gate, atau OOD atau kebocoran target terdeteksi.",
    "material": "Interval seluruhnya di atas ambang gate.",
}
CLAIMS_NOT_OPEN = (
    "Status material tetap warn sampai klaim interval (KL-02) dan status (KL-04) dibuka (BR-51)."
)


# --- kontrak ---


class GatePolicyIn(BaseModel):
    """Isi lengkap kebijakan (`PUT` mengganti seluruhnya); field yang tidak diisi memakai bawaan."""

    threshold: float | None = Field(
        default=None,
        ge=MIN_THRESHOLD,
        le=1.0,
        description="ambang ΔAUC kebijakan; kosong berarti `T` scan (BR-50: ≥ 0.01)",
    )
    on_rejected: OnRejected = Field(
        default="warn", description="keputusan untuk scan yang ditolak kontrak input (BR-56)"
    )
    webhook_url: str | None = Field(default=None, max_length=2000)
    notify_on: list[Notifiable] = Field(
        default_factory=lambda: list(DEFAULT_NOTIFY),
        description="keputusan yang dikirim ke webhook; `error` selalu dikirim",
    )

    @field_validator("webhook_url")
    @classmethod
    def _https_only(cls, value: str | None) -> str | None:
        if value is None or value == "":
            return None
        parts = urlsplit(value)
        local = parts.hostname in LOCAL_HOSTS
        if parts.scheme != "https" and not (parts.scheme == "http" and local):
            raise ValueError("webhook harus https (http hanya untuk localhost)")
        if not parts.hostname or parts.username or parts.password:
            raise ValueError("webhook harus punya host dan tanpa kredensial di URL")
        return value

    @field_validator("notify_on")
    @classmethod
    def _unique(cls, value: list[Notifiable]) -> list[Notifiable]:
        if len(set(value)) != len(value):
            raise ValueError("notify_on tidak boleh berulang")
        return value


class GatePolicyOut(BaseModel):
    dataset_id: str
    threshold: float | None
    on_rejected: OnRejected
    webhook_url: str | None
    notify_on: list[Notifiable]
    updated_at: datetime | None = Field(description="kosong bila dataset memakai kebijakan bawaan")
    updated_by: str | None
    webhook_secret: str | None = Field(
        default=None,
        description="rahasia HMAC; hanya tampil sekali, pada `PUT` yang pertama mengisi webhook",
    )


class GateCheckOut(BaseModel):
    gate_run_id: str
    scan_id: str
    status_url: str


class GateReason(BaseModel):
    code: str
    message: str
    details: list[str] = Field(default_factory=list)


class GatePolicySnapshot(BaseModel):
    threshold: float | None
    on_rejected: OnRejected
    notify_on: list[Notifiable]


class GateRunOut(BaseModel):
    id: str
    dataset_id: str
    scan_id: str
    state: Literal["pending", "decided"]
    decision: Decision | None
    reasons: list[GateReason]
    status: Literal["material", "tidak_material", "tidak_yakin"] | None
    threshold_gate: float | None
    policy: GatePolicySnapshot
    report_url: str | None
    experimental: bool = Field(description="angka mode learned berlabel eksperimental (BR-35)")
    created_at: datetime
    decided_at: datetime | None


# --- kebijakan (BR-50, BR-54, BR-56) ---


def _policy_values(row: GatePolicy | None) -> dict[str, Any]:
    if row is None:
        return {
            "threshold": None,
            "on_rejected": "warn",
            "webhook_url": None,
            "notify_on": list(DEFAULT_NOTIFY),
        }
    return {
        "threshold": row.threshold,
        "on_rejected": row.on_rejected,
        "webhook_url": row.webhook_url,
        "notify_on": list(row.notify_on),
    }


def _policy_out(
    dataset_id: str, row: GatePolicy | None, secret: str | None = None
) -> GatePolicyOut:
    return GatePolicyOut(
        dataset_id=dataset_id,
        **_policy_values(row),
        updated_at=row.updated_at if row else None,
        updated_by=row.updated_by if row else None,
        webhook_secret=secret,
    )


def _live(session: Session, dataset_id: str) -> None:
    if live_dataset(session, dataset_id) is None:
        raise ServiceError(404, "not_found", f"dataset {dataset_id} tidak ada")


def get_policy(session: Session, dataset_id: str) -> GatePolicyOut:
    _live(session, dataset_id)
    return _policy_out(dataset_id, session.get(GatePolicy, dataset_id))


def put_policy(
    session: Session,
    dataset_id: str,
    body: GatePolicyIn,
    actor: Actor,
    allow_private: bool = False,
) -> GatePolicyOut:
    """Ganti kebijakan. Perubahan nyata menulis satu baris audit; nilai sama tidak (BR-54)."""
    _live(session, dataset_id)
    if body.webhook_url is not None:
        try:
            check_target(body.webhook_url, allow_private)
        except WebhookBlocked as err:
            raise ServiceError(422, "webhook_blocked", str(err)) from err
    row = session.get(GatePolicy, dataset_id)
    before = _policy_values(row)
    after = body.model_dump()
    if row is not None and before == after:
        return _policy_out(dataset_id, row)
    issued: str | None = None
    existed = row is not None
    if row is None:
        row = GatePolicy(dataset_id=dataset_id, notify_on=[])
        session.add(row)
    if body.webhook_url is None:
        row.webhook_secret = None
    elif row.webhook_secret is None:
        issued = secrets.token_urlsafe(32)
        row.webhook_secret = issued
    row.threshold = body.threshold
    row.on_rejected = body.on_rejected
    row.webhook_url = body.webhook_url
    row.notify_on = list(body.notify_on)
    row.updated_at = now()
    row.updated_by = actor.user_id
    target = f"dataset:{dataset_id}"
    audit.record(session, actor, "gate_policy.update", target, before if existed else None, after)
    session.flush()
    return _policy_out(dataset_id, row, issued)


def snapshot(session: Session, dataset_id: str) -> dict[str, Any]:
    """Kebijakan yang berlaku saat gate run dibuat; perubahan kemudian tidak mengubahnya."""
    values = _policy_values(session.get(GatePolicy, dataset_id))
    return {key: values[key] for key in ("threshold", "on_rejected", "notify_on")}


def create_run(
    session: Session, run_id: str, dataset_id: str, scan_id: str, user_id: str | None
) -> None:
    session.add(
        GateRun(
            id=run_id,
            dataset_id=dataset_id,
            scan_id=scan_id,
            policy=snapshot(session, dataset_id),
            created_by=user_id,
        )
    )


# --- keputusan (BR-50, BR-51, BR-55, BR-56) ---


Outcome = tuple[Decision, list[GateReason], str | None, float | None]


def decide(scan: Scan, policy: dict[str, Any]) -> Outcome:
    """Tabel keputusan bagian 4 usulan. Mengembalikan keputusan, alasan, status, dan `T_gate`."""
    if scan.deleted_at is not None:
        deleted = GateReason(code="scan_deleted", message="Scan dihapus sebelum selesai.")
        return "error", [deleted], None, None
    if scan.status == "failed":
        error = scan.error or {}
        code = str(error.get("code", "internal"))
        reason = GateReason(
            code=code,
            message=str(error.get("message", "")),
            details=[str(d) for d in error.get("details", [])],
        )
        if code == "input_contract":  # BR-56
            decision: Decision = "block" if policy.get("on_rejected") == "block" else "warn"
            return decision, [reason], None, None
        return "error", [reason], None, None  # BR-55
    report = scan.report or {}
    status = report["status"]
    lo, hi = report["estimate"]["interval_90"]
    threshold = float(status["threshold"])
    gate_threshold = max(threshold, float(policy.get("threshold") or threshold))
    value, why = decide_status(
        float(lo),
        float(hi),
        gate_threshold,
        ood_high="ood_high" in status["reasons"],
        leakage_flagged="target_leakage" in status["reasons"],
    )
    reasons = [GateReason(code=f"status_{value}", message=STATUS_TEXT[value], details=why)]
    if value == "tidak_material":
        return "allow", reasons, value, gate_threshold
    if value == "material":
        reasons.append(GateReason(code="claims_not_open", message=CLAIMS_NOT_OPEN))
    return "warn", reasons, value, gate_threshold


def _out(run: GateRun, scan: Scan | None) -> GateRunOut:
    terminal = scan is not None and (scan.status in ("done", "failed") or scan.deleted_at)
    decision, reasons, status, gate_threshold = (
        run.decision,
        [GateReason.model_validate(r) for r in run.reasons or []],
        run.status,
        run.threshold_gate,
    )
    decided_at = run.decided_at
    if decision is None and terminal and scan is not None:
        # Worker belum menulis keputusan (atau scan ditutup reaper): hitung tanpa menyimpan,
        # agar polling tidak menunggu. Penulisan dan webhook tetap tugas `settle`.
        decision, reasons, status, gate_threshold = decide(scan, run.policy)
        decided_at = now()
    report = (scan.report or {}) if scan is not None else {}
    done = scan is not None and scan.status == "done" and scan.deleted_at is None
    return GateRunOut(
        id=run.id,
        dataset_id=run.dataset_id,
        scan_id=run.scan_id,
        state="decided" if decision else "pending",
        decision=decision,  # type: ignore[arg-type]
        reasons=reasons,
        status=status,  # type: ignore[arg-type]
        threshold_gate=gate_threshold,
        policy=GatePolicySnapshot.model_validate(run.policy),
        report_url=f"/scan/{run.scan_id}" if done else None,
        experimental=bool(report.get("model", {}).get("experimental", True)),
        created_at=run.created_at,
        decided_at=decided_at,
    )


def get_run(session: Session, run_id: str) -> GateRunOut:
    run = session.get(GateRun, run_id)
    if run is None:
        raise ServiceError(404, "not_found", f"gate run {run_id} tidak ada")
    return _out(run, session.get(Scan, run.scan_id))


def settle(session: Session, scan_id: str) -> list[str]:
    """Tulis keputusan semua gate run scan ini yang belum diputuskan; mengembalikan ID-nya.

    Penulisan bersyarat (`decision IS NULL`): pihak yang kalah balapan tidak menimpa.
    """
    scan = session.get(Scan, scan_id)
    if scan is None or (scan.status not in ("done", "failed") and scan.deleted_at is None):
        return []
    settled = []
    runs = session.scalars(
        select(GateRun).where(GateRun.scan_id == scan_id, GateRun.decision.is_(None))
    ).all()
    for run in runs:
        decision, reasons, status, gate_threshold = decide(scan, run.policy)
        result = session.execute(
            update(GateRun)
            .where(GateRun.id == run.id, GateRun.decision.is_(None))
            .values(
                decision=decision,
                reasons=[r.model_dump() for r in reasons],
                status=status,
                threshold_gate=gate_threshold,
                decided_at=now(),
            )
        )
        if getattr(result, "rowcount", 0) == 1:
            settled.append(run.id)
    return settled


# --- webhook (US3.3) ---


def _post(url: str, body: bytes, headers: dict[str, str], allow_private: bool) -> int:
    return post(url, body, headers, allow_private=allow_private, timeout=WEBHOOK_TIMEOUT)


def payload(run: GateRun, public_url: str) -> dict[str, Any]:
    base = public_url.rstrip("/")
    return {
        "event": "gate.decided",
        "gate_run_id": run.id,
        "dataset_id": run.dataset_id,
        "scan_id": run.scan_id,
        "decision": run.decision,
        "reasons": [r["code"] for r in run.reasons or []],
        "status": run.status,
        "report_url": f"{base}/scan/{run.scan_id}" if run.status else None,
        "decided_at": run.decided_at.isoformat() if run.decided_at else None,
    }


def signature(secret: str, body: bytes) -> str:
    return "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


def _webhook(session: Session, run: GateRun) -> tuple[str, str] | None:
    """URL dan rahasia bila keputusan run ini perlu dikirim; `None` bila tidak."""
    if run.decision is None or run.notified_at is not None:
        return None
    if run.decision != "error" and run.decision not in run.policy.get("notify_on", []):
        return None
    policy = session.get(GatePolicy, run.dataset_id)
    if policy is None or not policy.webhook_url or not policy.webhook_secret:
        return None
    return policy.webhook_url, policy.webhook_secret


def _webhook_result(session_factory: Any, run_id: str, status: WebhookStatus) -> None:
    values: dict[str, Any] = {"webhook_status": status}
    if status == "sent":
        values["notified_at"] = now()
    with session_factory() as session:
        session.execute(update(GateRun).where(GateRun.id == run_id).values(**values))


def notify(session_factory: Any, run_id: str, public_url: str, allow_private: bool = False) -> bool:
    """Kirim webhook untuk satu run yang sudah diputuskan. Kegagalan hanya dicatat (US3.3)."""
    with session_factory() as session:
        run = session.get(GateRun, run_id)
        target = _webhook(session, run) if run is not None else None
        if run is None or target is None:
            return False
        url, secret = target
        body = json.dumps(payload(run, public_url), sort_keys=True).encode()
    headers = {
        "content-type": "application/json",
        "user-agent": "ceteris-gate",
        "x-ceteris-signature": signature(secret, body),
    }
    extra = {"gate_run_id": run_id}
    outcome: WebhookStatus = "failed"
    for attempt, delay in enumerate(WEBHOOK_DELAYS, start=1):
        if delay:
            time.sleep(delay)
        try:
            status = _post(url, body, headers, allow_private)
        except WebhookBlocked:
            log.warning("webhook gate diblokir", extra={**extra, "code": "webhook_blocked"})
            outcome = "blocked"
            break
        except WEBHOOK_ERRORS as err:
            code = type(err).__name__
            log.warning("webhook gate gagal", extra={**extra, "code": code, "attempt": attempt})
            continue
        if 200 <= status < 300:
            _webhook_result(session_factory, run_id, "sent")
            return True
        rejected = {**extra, "code": str(status), "attempt": attempt}
        log.warning("webhook gate ditolak", extra=rejected)
    log.error("webhook gate tidak terkirim", extra=extra)
    _webhook_result(session_factory, run_id, outcome)
    return False


def deliver_webhook(run_id: str) -> bool:
    """Job antrian: kirim webhook satu gate run."""
    from ceteris_server.worker import get_context

    ctx = get_context()
    return notify(
        ctx.db.session, run_id, ctx.settings.public_url, ctx.settings.webhook_allow_private
    )


def settle_and_notify(ctx: Any, scan_id: str) -> None:
    """Tulis keputusan, lalu antrekan webhook. Tidak pernah menggagalkan pemanggilnya.

    Dipanggil worker, reaper, dan penghapusan scan. Pengiriman ke alamat pilihan pengguna tidak
    berjalan di sini, sehingga request API dan reaper tidak menunggu server webhook.
    """
    try:
        with ctx.db.session() as session:
            wanted = []
            for run_id in settle(session, scan_id):
                run = session.get(GateRun, run_id, populate_existing=True)
                if run is not None and _webhook(session, run) is not None:
                    wanted.append(run_id)
    except Exception:
        log.exception("keputusan gate gagal ditulis", extra={"scan_id": scan_id})
        return
    for run_id in wanted:
        try:
            ctx.queue.enqueue_webhook(run_id)
        except Exception:
            log.exception("webhook gate gagal diantrekan", extra={"gate_run_id": run_id})
            try:
                _webhook_result(ctx.db.session, run_id, "failed")
            except Exception:
                log.exception("status webhook gagal ditulis", extra={"gate_run_id": run_id})
