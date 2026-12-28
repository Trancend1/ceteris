"""Audit log (F-L09, BR-54, BR-75; docs/design/reviews/phase23-usulan.md bagian 5).

`record` menambah satu baris `audit_event` ke sesi pemanggil, sehingga baris itu dan tindakannya
tersimpan atau batal bersama. Isi `before` dan `after` hanya ID, peran, nama token, dan nilai
kebijakan: tidak pernah data mentah, nama berkas, email, kata sandi, atau rahasia (AC-6, NFR-5).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from ceteris_server.db import AuditEvent, User, new_id, now

Via = Literal["api", "cli"]
Action = Literal[
    "dataset.create",
    "scan.create",
    "scan.delete",
    "assessment.create",
    "gate_policy.update",
    "followup.update",
    "token.create",
    "token.revoke",
    "user.create",
    "user.update",
    "user.password_reset",
    "auth.login",
]


@dataclass(frozen=True)
class Actor:
    """Pelaku tindakan; tindakan CLI tidak punya pengguna."""

    user_id: str | None
    token_id: str | None
    via: Via = "api"


CLI = Actor(None, None, "cli")


def record(
    session: Session,
    actor: Actor,
    action: Action,
    target: str,
    before: dict[str, Any] | None = None,
    after: dict[str, Any] | None = None,
) -> None:
    session.add(
        AuditEvent(
            id=new_id("aud"),
            at=now(),
            actor_user_id=actor.user_id,
            actor_token_id=actor.token_id,
            via=actor.via,
            action=action,
            target=target,
            before=before,
            after=after,
        )
    )


@dataclass(frozen=True)
class EventRow:
    event: AuditEvent
    actor_email: str | None


def events(
    session: Session,
    action: str | None = None,
    actor_user_id: str | None = None,
    target: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> list[EventRow]:
    """Peristiwa terbaru lebih dulu."""
    query = select(AuditEvent, User.email).outerjoin(User, User.id == AuditEvent.actor_user_id)
    if action is not None:
        query = query.where(AuditEvent.action == action)
    if actor_user_id is not None:
        query = query.where(AuditEvent.actor_user_id == actor_user_id)
    if target is not None:
        query = query.where(AuditEvent.target == target)
    query = query.order_by(AuditEvent.at.desc(), AuditEvent.id.desc()).offset(offset).limit(limit)
    return [EventRow(event, email) for event, email in session.execute(query)]
