"""Login R1: akun lokal dan token bearer (F-L05, US8.1; ADR 0016 K4, ADR 0020).

- Kata sandi disimpan sebagai hash Argon2id (`argon2-cffi`); panjang minimum 12 karakter.
- Token berbentuk `ctr_<acak>`. Yang disimpan hanya hash SHA-256-nya dan awalan untuk ditampilkan;
  teks token hanya muncul sekali saat dibuat.
- Token `session` (hasil login Web UI) kedaluwarsa 12 jam. Token `api` (SDK, CI) berlaku sampai
  dicabut pemiliknya, atau selama `CETERIS_API_TOKEN_TTL_DAYS` hari bila diisi (S-03).
- `last_used_at` ditulis paling sering sekali per `LAST_USED_RESOLUTION` (B-09).
- Siklus hidup akun lewat CLI admin: buat, daftar, atur peran, nonaktifkan, aktifkan, atur ulang
  kata sandi. Peran dan status akun juga bisa diubah admin lewat `/v1/users` (F-L09).
  Menonaktifkan akun atau mengganti kata sandi mencabut semua token aktifnya (S-02).
- Kata sandi dan token tidak pernah ditulis ke log (NFR-5, NFR-9).
- Peran akun (BR-74): `viewer`, `editor`, `admin`; bawaan `editor`. Admin aktif terakhir tidak bisa
  diturunkan atau dinonaktifkan (BR-76). Perubahan akun dan token dicatat di audit (BR-75).
"""

from __future__ import annotations

import argparse
import getpass
import hashlib
import os
import secrets
import sys
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Literal

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from sqlalchemy import and_, exists, or_, select, update
from sqlalchemy.orm import Session, aliased

from ceteris_server import audit
from ceteris_server.access import ROLES, Role
from ceteris_server.audit import CLI, Actor
from ceteris_server.db import ApiToken, Database, User, new_id, now
from ceteris_server.settings import Settings

SESSION_TTL = timedelta(hours=12)
LAST_USED_RESOLUTION = timedelta(minutes=5)
MIN_PASSWORD = 12
TOKEN_PREFIX = "ctr_"
_HASHER = PasswordHasher()  # parameter bawaan argon2-cffi: Argon2id
# Hash tiruan agar verifikasi email yang tidak ada memakan waktu yang sama (hindari enumerasi).
_DUMMY_HASH = _HASHER.hash(secrets.token_urlsafe(16))

TokenKind = Literal["session", "api"]


class AuthError(RuntimeError):
    """Kredensial salah, token tidak sah, atau kata sandi terlalu lemah."""


class UserNotFound(AuthError):
    """Akun yang dirujuk tidak ada."""


class LastAdminError(AuthError):
    """BR-76: perubahan ini akan menghilangkan admin aktif terakhir."""


@dataclass(frozen=True)
class IssuedToken:
    id: str
    token: str
    prefix: str
    kind: TokenKind
    expires_at: datetime | None


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def hash_password(password: str) -> str:
    if len(password) < MIN_PASSWORD:
        raise AuthError(f"kata sandi minimal {MIN_PASSWORD} karakter")
    return _HASHER.hash(password)


def _aware(value: datetime) -> datetime:
    """SQLite mengembalikan waktu tanpa zona; semua waktu disimpan dalam UTC."""
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def create_user(
    session: Session, email: str, password: str, role: Role = "editor", actor: Actor = CLI
) -> User:
    address = email.strip().lower()
    if role not in ROLES:
        raise AuthError("peran tidak dikenal")
    if "@" not in address:
        raise AuthError("email tidak sah")
    if session.scalar(select(User).where(User.email == address)) is not None:
        raise AuthError("email sudah terdaftar")
    user = User(id=new_id("usr"), email=address, password_hash=hash_password(password), role=role)
    session.add(user)
    session.flush()
    audit.record(session, actor, "user.create", f"user:{user.id}", after={"role": role})
    return user


def authenticate(session: Session, email: str, password: str) -> User:
    """Periksa email dan kata sandi; pesan galat sama untuk semua kegagalan."""
    user = session.scalar(select(User).where(User.email == email.strip().lower()))
    try:
        _HASHER.verify(user.password_hash if user else _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError) as err:
        raise AuthError("email atau kata sandi salah") from err
    if user is None or user.disabled_at is not None:
        raise AuthError("email atau kata sandi salah")
    if _HASHER.check_needs_rehash(user.password_hash):
        user.password_hash = _HASHER.hash(password)
    return user


def issue_token(
    session: Session, user: User, kind: TokenKind, name: str, api_ttl_days: int = 0
) -> IssuedToken:
    token = TOKEN_PREFIX + secrets.token_urlsafe(32)
    if kind == "session":
        expires: datetime | None = now() + SESSION_TTL
    else:
        expires = now() + timedelta(days=api_ttl_days) if api_ttl_days > 0 else None
    row = ApiToken(
        id=new_id("tok"),
        user_id=user.id,
        kind=kind,
        name=name,
        prefix=token[:12],
        token_hash=hash_token(token),
        expires_at=expires,
    )
    session.add(row)
    session.flush()
    return IssuedToken(row.id, token, row.prefix, kind, expires)


def resolve_token(session: Session, token: str) -> tuple[User, ApiToken]:
    """Token bearer → pengguna; menolak token tak dikenal, dicabut, atau kedaluwarsa."""
    if not token.startswith(TOKEN_PREFIX):
        raise AuthError("token tidak sah")
    row = session.scalar(select(ApiToken).where(ApiToken.token_hash == hash_token(token)))
    if row is None or row.revoked_at is not None:
        raise AuthError("token tidak sah")
    if row.expires_at is not None and _aware(row.expires_at) <= now():
        raise AuthError("token kedaluwarsa")
    user = session.get(User, row.user_id)
    if user is None or user.disabled_at is not None:
        raise AuthError("token tidak sah")
    moment = now()
    if row.last_used_at is None or moment - _aware(row.last_used_at) >= LAST_USED_RESOLUTION:
        row.last_used_at = moment
    return user, row


def revoke_all_tokens(session: Session, user_id: str) -> int:
    """Cabut semua token aktif pengguna; mengembalikan jumlah token yang dicabut (S-02)."""
    result = session.execute(
        update(ApiToken)
        .where(ApiToken.user_id == user_id, ApiToken.revoked_at.is_(None))
        .values(revoked_at=now())
    )
    return int(result.rowcount or 0)  # type: ignore[attr-defined]


def _user(session: Session, email: str) -> User:
    user = session.scalar(select(User).where(User.email == email.strip().lower()))
    if user is None:
        raise UserNotFound(f"pengguna {email} tidak ada")
    return user


def update_user(
    session: Session,
    user_id: str,
    actor: Actor,
    role: Role | None = None,
    disabled: bool | None = None,
) -> User:
    """Ubah peran dan status akun; nilai yang sama tidak ditulis dan tidak diaudit (BR-75).

    BR-76 dijaga dua lapis agar dua permintaan bersamaan tidak menghapus admin terakhir: kunci
    baris akun ini dan semua admin aktif (Postgres), dan `UPDATE` bersyarat bahwa admin aktif lain
    masih ada (cukup sendiri di SQLite, yang mengabaikan `FOR UPDATE`).
    """
    active_admin = and_(User.role == "admin", User.disabled_at.is_(None))
    locked = session.scalars(
        select(User)
        .where(or_(User.id == user_id, active_admin))
        .order_by(User.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).all()
    user = next((row for row in locked if row.id == user_id), None)
    if user is None:
        raise UserNotFound(f"pengguna {user_id} tidak ada")
    before = {"role": user.role, "disabled": user.disabled_at is not None}
    after = {
        "role": before["role"] if role is None else role,
        "disabled": before["disabled"] if disabled is None else disabled,
    }
    if after == before:
        return user
    statement = update(User).where(User.id == user_id)
    if before == {"role": "admin", "disabled": False}:
        other = aliased(User)
        statement = statement.where(
            exists().where(other.id != user_id, other.role == "admin", other.disabled_at.is_(None))
        )
    values: dict[str, object] = {"role": after["role"]}
    if after["disabled"] != before["disabled"]:
        values["disabled_at"] = now() if after["disabled"] else None
    result = session.execute(
        statement.values(**values).execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:  # type: ignore[attr-defined]
        raise LastAdminError("instans harus punya minimal satu admin aktif")
    if after["disabled"] and not before["disabled"]:
        revoke_all_tokens(session, user_id)
    audit.record(session, actor, "user.update", f"user:{user_id}", before, after)
    session.refresh(user)
    return user


def set_disabled(session: Session, email: str, disabled: bool, actor: Actor = CLI) -> User:
    return update_user(session, _user(session, email).id, actor, disabled=disabled)


def reset_password(session: Session, email: str, password: str, actor: Actor = CLI) -> User:
    user = _user(session, email)
    user.password_hash = hash_password(password)
    revoke_all_tokens(session, user.id)
    audit.record(session, actor, "user.password_reset", f"user:{user.id}")
    return user


def purge_expired_tokens(session: Session, older_than: timedelta = timedelta(days=30)) -> int:
    """Hapus baris token yang sudah kedaluwarsa atau dicabut lebih dari `older_than` lalu."""
    from sqlalchemy import delete

    cutoff = now() - older_than
    result = session.execute(
        delete(ApiToken).where(or_(ApiToken.revoked_at < cutoff, ApiToken.expires_at < cutoff))
    )
    return int(result.rowcount or 0)  # type: ignore[attr-defined]


def _password(env_name: str) -> str:
    return os.environ.get(env_name) or getpass.getpass("Kata sandi: ")


def main(argv: Sequence[str] | None = None) -> int:
    """Admin CLI akun lokal (S-02). Tidak ada pendaftaran publik di R1."""
    parser = argparse.ArgumentParser(prog="python -m ceteris_server.auth")
    sub = parser.add_subparsers(dest="command", required=True)
    password_help = (
        "variabel lingkungan berisi kata sandi; bila kosong, kata sandi diminta interaktif"
    )
    create = sub.add_parser("create-user", help="buat akun lokal")
    create.add_argument("--email", required=True)
    create.add_argument("--password-env", default="CETERIS_NEW_USER_PASSWORD", help=password_help)
    create.add_argument("--role", choices=ROLES, default="editor", help="peran akun (BR-74)")
    set_role = sub.add_parser("set-role", help="ubah peran akun, termasuk menunjuk admin pertama")
    set_role.add_argument("--email", required=True)
    set_role.add_argument("--role", choices=ROLES, required=True)
    sub.add_parser("list-users", help="daftar akun, status, dan perannya")
    for name, text in (
        ("disable-user", "nonaktifkan akun dan cabut tokennya"),
        ("enable-user", "aktifkan kembali akun"),
    ):
        cmd = sub.add_parser(name, help=text)
        cmd.add_argument("--email", required=True)
    reset = sub.add_parser("reset-password", help="ganti kata sandi dan cabut semua token")
    reset.add_argument("--email", required=True)
    reset.add_argument("--password-env", default="CETERIS_NEW_USER_PASSWORD", help=password_help)
    args = parser.parse_args(argv)
    settings = Settings()
    db = Database(settings.database_url)
    if settings.auto_migrate:
        db.migrate()
    try:
        with db.session() as session:
            if args.command == "create-user":
                user = create_user(session, args.email, _password(args.password_env), args.role)
                print(f"pengguna dibuat: {user.email} ({user.id}), peran {user.role}")
            elif args.command == "set-role":
                user = update_user(session, _user(session, args.email).id, CLI, role=args.role)
                print(f"{user.email}: peran {user.role}")
            elif args.command == "list-users":
                for row in session.scalars(select(User).order_by(User.created_at)):
                    state = "nonaktif" if row.disabled_at else "aktif"
                    print(f"{row.email}\t{state}\t{row.role}\t{row.id}")
            elif args.command in {"disable-user", "enable-user"}:
                user = set_disabled(session, args.email, args.command == "disable-user")
                print(f"{user.email}: {'nonaktif' if user.disabled_at else 'aktif'}")
            else:
                user = reset_password(session, args.email, _password(args.password_env))
                print(f"kata sandi {user.email} diganti; semua token dicabut")
    except AuthError as err:
        print(f"gagal: {err}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
