"""REST API `/v1` (F-L01; architecture.md 6.4).

API hanya memvalidasi permintaan, menyimpan snapshot unggahan ke object store, membuat job, dan
menyajikan hasil. API tidak menghitung profil atau estimasi (tabel kontainer architecture.md 3).
Semua galat berbentuk `{"error": {"code", "message", "details"}}`. Alias endpoint draf awal tidak
ada (ADR 0016 K6). Semua endpoint kecuali `GET /v1/health` dan `POST /v1/auth/login` butuh token
bearer (US8.1, ADR 0020). Histori dan perbandingan antar-scan: `GET /v1/datasets/{id}/scans`
(US2.1, BR-61, BR-62). Daftar dan detail dataset untuk web UI R1 adalah penambahan non-merusak
(ADR 0028 K4): cakupan instans, hanya dataset yang punya scan, urut scan terakhir. Umpan balik
satu klik (`/v1/scans/{id}/feedback`) disimpan per pengguna per scan (ADR 0028 K4).

Penambahan Sprint E (ADR 0029, non-merusak, AC-10): `DELETE /v1/scans/{id}` (soft delete, U-1),
`dataset_name` di `ScanOut` (U-3), kode galat scan `unreadable` (U-4), `GET /v1/health/ready`
(D-05), parameter `limit`/`offset` pada daftar (B-11), respons 429 login (S-01) dan 503. Logika
tulis ada di `services.py` (B-10); route di sini hanya memvalidasi dan membentuk respons.

Penambahan Phase 18 (F-L16, ADR 0035 K3; non-merusak, AC-10): `POST /v1/assessments` (unggah
berkas halaman ekspor deret waktu satu dataset sumber), `GET /v1/assessments/{id}`, dan
`GET /v1/source-datasets/{dataset_id}/assessments`. Logika tulis dan job ada di `assessments.py`.

Penambahan Phase 23 (F-L09, BR-74–BR-76; non-merusak, AC-10): setiap endpoint punya peran minimum di
`access.MIN_ROLE` (`403 forbidden`), `role` di `GET /v1/me`, `GET /v1/users`,
`PATCH /v1/users/{id}`, dan `GET /v1/audit-events`.

Penambahan Phase 26 (F-L26, BR-57; non-merusak, AC-10): `/v1/followups`.
"""

from __future__ import annotations

import logging
import re
import time
import uuid
from collections.abc import Awaitable, Callable
from datetime import date, datetime
from pathlib import PurePosixPath
from typing import Annotated, Any, Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, FastAPI, File, Form, Query, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import update
from starlette.exceptions import HTTPException as StarletteHTTPException

from ceteris.scan import SCHEMA_VERSION, ScanReport
from ceteris.timeseries import AssessmentReport, Parameters, SeriesResult
from ceteris_server import access as permissions
from ceteris_server import assessments, audit, catalog, control, followups, gate, services
from ceteris_server.access import Role
from ceteris_server.audit import Actor
from ceteris_server.auth import (
    AuthError,
    LastAdminError,
    UserNotFound,
    authenticate,
    issue_token,
    resolve_token,
    update_user,
)
from ceteris_server.catalog import CatalogItem, CatalogType, StatusValue, TrustCounts
from ceteris_server.column_drift import DriftOut, drift
from ceteris_server.control import Priorities, SimulationIn, SimulationOut
from ceteris_server.db import ApiToken, Assessment, Dataset, User, as_utc, new_id, now
from ceteris_server.explain import ColumnsOut, ExplanationOut, columns_out, explanation
from ceteris_server.followups import (
    FollowupDetailOut,
    FollowupListOut,
    FollowupPatch,
    PersonOut,
)
from ceteris_server.gate import GateCheckOut, GatePolicyIn, GatePolicyOut, GateRunOut
from ceteris_server.history import DatasetHistory, dataset_history
from ceteris_server.metrics import CONTENT_TYPE, Metrics
from ceteris_server.ratelimit import LoginLimiter, login_limiter
from ceteris_server.services import ServiceError
from ceteris_server.worker import ServerContext, build_context

log = logging.getLogger("ceteris_server.api")
access = logging.getLogger("ceteris_server.access")

ALLOWED_SUFFIXES = {".csv", ".parquet", ".pq"}  # BR-10
TRACE_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")  # B-01: muat di `scan.trace_id String(64)`
MAX_PAGE = 500
Limit = Annotated[int | None, Query(ge=1, le=MAX_PAGE, description="jumlah maksimum butir")]
Offset = Annotated[int, Query(ge=0, description="lewati sejumlah butir pertama")]


class ErrorBody(BaseModel):
    code: str
    message: str
    details: list[Any] = Field(default_factory=list)


class ErrorResponse(BaseModel):
    error: ErrorBody


class DatasetIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=200)
    target: str = Field(min_length=1, max_length=200)


class DatasetOut(BaseModel):
    id: str
    name: str
    target: str
    created_at: datetime


class DatasetSummary(DatasetOut):
    """Dataset beserta waktu scan terakhirnya (ADR 0028 K4)."""

    last_scan_at: datetime | None = Field(
        description="`created_at` scan terbaru yang belum dihapus; kosong bila belum ada scan"
    )


class ScanOut(BaseModel):
    id: str
    dataset_id: str
    dataset_name: str = Field(description="nama dataset saat ini (U-3)")
    status: Literal["queued", "running", "done", "failed"]
    model_version: str | None
    report_schema_version: str = SCHEMA_VERSION
    error: ErrorBody | None
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None


class FeedbackIn(BaseModel):
    """Jawaban "apakah laporan ini mengubah keputusan Anda?" (ADR 0026 K2)."""

    model_config = ConfigDict(extra="forbid")

    changed_decision: bool


class FeedbackOut(BaseModel):
    """Jawaban pengguna saat ini untuk satu scan (ADR 0028 K4)."""

    changed_decision: bool
    answered_at: datetime


class LoginIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=1024)


class TokenIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=200)


class IssuedTokenOut(BaseModel):
    """Teks token hanya muncul di respons ini; simpan sekarang."""

    id: str
    token: str
    prefix: str
    kind: Literal["session", "api"]
    expires_at: datetime | None


class TokenOut(BaseModel):
    id: str
    name: str
    prefix: str
    kind: Literal["session", "api"]
    created_at: datetime
    expires_at: datetime | None
    last_used_at: datetime | None
    current: bool = Field(description="token yang dipakai permintaan ini")


class MeOut(BaseModel):
    id: str
    email: str
    role: Role = Field(description="peran akun saat ini (BR-74)")


class UserOut(BaseModel):
    id: str
    email: str
    role: Role
    created_at: datetime
    disabled_at: datetime | None = Field(description="kosong bila akun aktif")


class UserPatch(BaseModel):
    """Hanya field yang diisi yang berubah."""

    model_config = ConfigDict(extra="forbid")

    role: Role | None = None
    disabled: bool | None = Field(
        default=None, description="`true` juga mencabut semua token akun ini"
    )


class AuditActorOut(BaseModel):
    user_id: str
    email: str | None
    token_id: str | None


class AuditEventOut(BaseModel):
    """Satu tindakan (BR-75), tanpa data mentah, token, atau rahasia (AC-6, NFR-5)."""

    id: str
    at: datetime
    via: Literal["api", "cli"]
    actor: AuditActorOut | None = Field(description="kosong untuk tindakan lewat CLI")
    action: str
    target: str
    before: dict[str, Any] | None
    after: dict[str, Any] | None


class Principal(BaseModel):
    user_id: str
    email: str
    token_id: str
    role: str

    @property
    def actor(self) -> Actor:
        return Actor(self.user_id, self.token_id)


class AssessmentFileOut(BaseModel):
    name: str
    sha256: str | None = Field(description="diisi setelah worker membaca berkas (ADR 0035 K3.7)")
    rows: int | None = Field(description="observasi terbaca di berkas ini; kosong sebelum dibaca")


class AssessmentSourceOut(BaseModel):
    """Asal data yang dinilai (ADR 0035 K3.7, K3.8), sebentuk `AssessmentReport.source`."""

    system: str
    ingest: Literal["manual_upload"] = "manual_upload"
    dataset_id: str
    data_as_of: date
    release_lag_days: int | None = Field(description="kosong bila tidak diisi pengunggah")
    coverage_confirmed: bool
    uploaded_at: datetime
    files: list[AssessmentFileOut]
    duplicates_dropped: int | None


class SeriesKeyOut(BaseModel):
    indicator_id: str
    geo_id: str
    commodity_id: str | None
    unit: str


class SeriesSummaryOut(BaseModel):
    """Ringkasan satu seri tanpa nilai (BR-90, BR-97)."""

    series_key: SeriesKeyOut
    frequency: Literal["annual", "quarterly", "monthly", "daily"] | None
    frequency_source: Literal["period", "uploader"] | None
    n_obs: int
    n_missing: int = Field(description="observasi berstatus `missing` dari sumber")
    first_period: str
    last_period: str


class AssessmentOut(BaseModel):
    id: str
    status: Literal["queued", "running", "done", "failed"]
    source: AssessmentSourceOut
    frequency: Literal["annual", "quarterly", "monthly", "daily"] | None = Field(
        description="frekuensi isian pengunggah untuk seri yang frekuensinya tidak terbaca"
    )
    series: list[SeriesSummaryOut]
    error: ErrorBody | None
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None


class AssessmentPreviewFileOut(BaseModel):
    name: str
    sha256: str
    rows: int


class AssessmentPreviewOut(BaseModel):
    """Pratinjau layar 09: ringkasan seri tanpa nilai; tidak ada yang disimpan (AC-6)."""

    files: list[AssessmentPreviewFileOut]
    duplicates_dropped: int
    series: list[SeriesSummaryOut]


class SourceDatasetOut(BaseModel):
    """Satu baris katalog layar 07: penilaian terbaru per seri dari semua unggahan (K4)."""

    dataset_id: str
    name: str | None = Field(description="isian pengunggah terbaru; kosong bila tidak pernah diisi")
    source_url: str | None = Field(description="halaman dataset di sumber; kosong bila tak diatur")
    n_uploads: int = Field(description="unggahan selesai yang menyumbang minimal satu seri")
    n_series: int
    levels: TrustCounts
    n_terlambat: int
    last_assessed_at: datetime | None
    data_as_of: date | None = Field(description="tanggal data terbaru di antara unggahan selesai")


class DatasetSeriesOut(SeriesResult):
    """Hasil satu seri (`AssessmentReport`) beserta unggahan asal dan jejaknya (BR-97, K3.8)."""

    assessment_id: str
    data_as_of: date
    assessed_at: datetime
    rule_version: str | None = Field(None, description="versi aturan laporan asal seri ini")
    parameters: Parameters | None = Field(None, description="parameter laporan asal seri ini")
    first_period: str | None = Field(None, description="periode pertama yang diunggah")
    last_period: str | None = Field(None, description="periode terakhir yang diunggah")


class SourceDatasetDetailOut(SourceDatasetOut):
    """Layar 08; `rule_version` dan `parameters` dari unggahan dengan data terbaru; tiap seri
    membawa versi aturan dan parameternya sendiri."""

    rule_version: str | None
    parameters: Parameters | None
    experimental: bool
    series: list[DatasetSeriesOut]


class Health(BaseModel):
    status: Literal["ok"]
    report_schema_version: str


class Readiness(BaseModel):
    """D-05: setiap dependensi bernilai `ok` atau nama galatnya."""

    status: Literal["ready", "not_ready"]
    checks: dict[str, str]


# ID dataset diawali huruf atau angka: `.` dan `..` menjadi langkah path di URL (audit G10).
DATASET_ID_PATTERN = r"^[A-Za-z0-9][A-Za-z0-9._-]*$"
# Segmen tetap di bawah `/deret-waktu/` di Web UI yang akan menutupi halaman dataset ini.
RESERVED_DATASET_IDS = frozenset({"unggah"})


def _field_error(field: str, msg: str) -> ApiError:
    return ApiError(
        422, "validation", "permintaan tidak sah", [{"loc": ["body", field], "msg": msg}]
    )


def _check_upload_fields(dataset_id: str, dataset_name: str | None) -> None:
    if dataset_id in RESERVED_DATASET_IDS:
        raise _field_error("dataset_id", "ID dataset ini dipakai untuk halaman lain")
    if dataset_name and any(ord(ch) < 32 for ch in dataset_name):
        raise _field_error("dataset_name", "nama dataset memuat karakter kontrol")


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, details: list[Any] | None = None):
        super().__init__(message)
        self.status, self.code, self.message, self.details = status, code, message, details or []


def _error(status: int, code: str, message: str, details: list[Any] | None = None) -> JSONResponse:
    body = ErrorResponse(error=ErrorBody(code=code, message=message, details=details or []))
    return JSONResponse(status_code=status, content=body.model_dump())


ERRORS: dict[int | str, dict[str, Any]] = {
    code: {"model": ErrorResponse}
    for code in (400, 401, 403, 404, 409, 413, 415, 422, 500, 501, 503)
}
_BEARER = HTTPBearer(auto_error=False, description="Token `ctr_...` dari login atau token API")


def create_app(
    context: ServerContext | None = None, limiter: LoginLimiter | None = None
) -> FastAPI:
    """Pabrik aplikasi; uji menyuntikkan konteks sendiri (SQLite, object store lokal)."""
    ctx = context or build_context()
    cfg = ctx.settings
    attempts = limiter or login_limiter(
        cfg.redis_url, cfg.login_max_attempts, cfg.login_window_seconds
    )
    metrics = Metrics(ctx)
    app = FastAPI(
        title="Ceteris API",
        version="1",
        summary="Estimasi dampak kekotoran data pada ΔAUC model (eksperimental, BR-35).",
        dependencies=[Depends(_remember_route)],
    )

    @app.middleware("http")
    async def trace(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        """NFR-9: setiap permintaan punya `trace_id` yang diteruskan ke job scan.

        Satu baris log akses JSON per permintaan dan latensi per template rute (D-12). Path mentah,
        query, header, dan isi tidak dicatat (NFR-5).
        """
        incoming = request.headers.get("x-request-id", "")
        trace_id = incoming if TRACE_ID.fullmatch(incoming) else uuid.uuid4().hex
        request.state.trace_id = trace_id
        start = time.perf_counter()
        status = 500
        try:
            response = await call_next(request)
            status = response.status_code
        finally:
            elapsed = time.perf_counter() - start
            route = str(getattr(request.state, "route", "unmatched"))
            metrics.observe(request.method, route, status, elapsed)
            access.info(
                "request",
                extra={
                    "trace_id": trace_id,
                    "method": request.method,
                    "route": route,
                    "http_status": status,
                    "duration_ms": round(elapsed * 1000, 1),
                },
            )
        response.headers["x-request-id"] = trace_id
        return response

    @app.exception_handler(ApiError)
    async def api_error(_: Request, exc: ApiError) -> JSONResponse:
        return _error(exc.status, exc.code, exc.message, exc.details)

    @app.exception_handler(ServiceError)
    async def service_error(_: Request, exc: ServiceError) -> JSONResponse:
        return _error(exc.status, exc.code, exc.message, exc.details)

    @app.exception_handler(Exception)
    async def unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        """B-02: galat tak terduga tetap beramplop dan tercatat dengan `trace_id`."""
        trace_id = str(getattr(request.state, "trace_id", "")) or uuid.uuid4().hex
        log.error(
            "galat tak terduga",
            exc_info=(type(exc), exc, exc.__traceback__),
            extra={"trace_id": trace_id},
        )
        response = _error(500, "internal", "galat internal server", [trace_id])
        response.headers["x-request-id"] = trace_id
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        details = [
            {"loc": [str(p) for p in e.get("loc", ())], "msg": str(e.get("msg", ""))}
            for e in exc.errors()
        ]
        return _error(422, "validation", "permintaan tidak sah", details)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        response = _error(exc.status_code, "http", str(exc.detail))
        response.headers.update(exc.headers or {})
        if exc.status_code == 405:  # RFC 9110: `Allow` memuat semua metode untuk path ini
            response.headers["Allow"] = ", ".join(_allowed_methods(app, request))
        return response

    def current_user(
        credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_BEARER)],
    ) -> Principal:
        """US8.1: token bearer yang sah, belum dicabut, dan belum kedaluwarsa."""
        if credentials is None or credentials.scheme.lower() != "bearer":
            raise ApiError(401, "unauthorized", "butuh token bearer")
        with ctx.db.session() as session:
            try:
                user, token = resolve_token(session, credentials.credentials)
            except AuthError as err:
                raise ApiError(401, "unauthorized", str(err)) from err
            return Principal(user_id=user.id, email=user.email, token_id=token.id, role=user.role)

    def authorize(request: Request, me: Principal = Depends(current_user)) -> None:
        """BR-74: peran akun saat ini harus memenuhi peran minimum endpoint."""
        route = str(getattr(request.scope.get("route"), "path", ""))
        if not permissions.allowed(me.role, request.method, route):
            raise ApiError(403, "forbidden", "peran akun Anda tidak mengizinkan tindakan ini")

    @app.get("/v1/health", response_model=Health)
    def health() -> Health:
        """Liveness: proses API hidup. Tidak memeriksa dependensi."""
        return Health(status="ok", report_schema_version=SCHEMA_VERSION)

    @app.get("/metrics", include_in_schema=False)
    def prometheus() -> Response:
        """D-12: metrik internal; Caddy tidak meneruskan `/metrics` ke luar."""
        return Response(metrics.render(), media_type=CONTENT_TYPE)

    @app.get(
        "/v1/health/ready",
        response_model=Readiness,
        responses={503: {"model": Readiness, "description": "dependensi belum siap"}},
    )
    def ready() -> JSONResponse:
        """Readiness (D-05): basis data, object store, dan antrian terjangkau."""
        checks = services.readiness(ctx)
        ok = all(value == "ok" for value in checks.values())
        body = Readiness(status="ready" if ok else "not_ready", checks=checks)
        return JSONResponse(status_code=200 if ok else 503, content=body.model_dump())

    @app.post(
        "/v1/auth/login",
        response_model=IssuedTokenOut,
        status_code=201,
        responses={**ERRORS, 429: {"model": ErrorResponse, "description": "terlalu banyak gagal"}},
    )
    def login(body: LoginIn, request: Request) -> IssuedTokenOut:
        """Akun lokal → token sesi 12 jam (ADR 0016 K4, ADR 0020); login gagal dibatasi (S-01)."""
        client = request.client.host if request.client else "?"
        keys = [f"email:{body.email.strip().lower()}", f"ip:{client}"]
        wait = attempts.blocked(keys)
        if wait:
            raise ApiError(
                429,
                "rate_limited",
                "terlalu banyak percobaan login gagal; coba lagi nanti",
                [f"retry_after={wait}"],
            )
        with ctx.db.session() as session:
            try:
                user = authenticate(session, body.email, body.password)
            except AuthError as err:
                attempts.failed(keys)
                raise ApiError(401, "unauthorized", str(err)) from err
            attempts.reset(keys[0])
            issued = issue_token(session, user, "session", "login")
            actor = Actor(user.id, issued.id)
            audit.record(session, actor, "auth.login", f"user:{user.id}")
            return IssuedTokenOut(**issued.__dict__)

    # Endpoint yang memakai `me` mendapat Principal yang sama dari cache dependensi FastAPI,
    # sehingga token hanya diresolusi sekali per permintaan (B-09).
    v1 = APIRouter(prefix="/v1", dependencies=[Depends(authorize)], responses=ERRORS)

    @v1.post("/auth/logout", status_code=204)
    def logout(me: Principal = Depends(current_user)) -> Response:
        with ctx.db.session() as session:
            token = session.get(ApiToken, me.token_id)
            if token is not None:
                token.revoked_at = now()
        return Response(status_code=204)

    @v1.get("/me", response_model=MeOut)
    def whoami(me: Principal = Depends(current_user)) -> MeOut:
        return MeOut(id=me.user_id, email=me.email, role=me.role)  # type: ignore[arg-type]

    @v1.post("/tokens", response_model=IssuedTokenOut, status_code=201)
    def create_token(body: TokenIn, me: Principal = Depends(current_user)) -> IssuedTokenOut:
        with ctx.db.session() as session:
            user = session.get(User, me.user_id)
            if user is None:
                raise ApiError(401, "unauthorized", "pengguna tidak ada")
            issued = issue_token(session, user, "api", body.name, cfg.api_token_ttl_days)
            after = {"name": body.name, "kind": "api"}
            audit.record(session, me.actor, "token.create", f"token:{issued.id}", after=after)
            return IssuedTokenOut(**issued.__dict__)

    @v1.get("/tokens", response_model=list[TokenOut])
    def list_tokens(
        limit: Limit = None, offset: Offset = 0, me: Principal = Depends(current_user)
    ) -> list[TokenOut]:
        with ctx.db.session() as session:
            rows = (
                session.query(ApiToken)
                .filter(ApiToken.user_id == me.user_id, ApiToken.revoked_at.is_(None))
                .order_by(ApiToken.created_at, ApiToken.id)
                .offset(offset)
                .limit(limit)
            )
            return [
                TokenOut(
                    id=r.id,
                    name=r.name,
                    prefix=r.prefix,
                    kind=r.kind,  # type: ignore[arg-type]
                    created_at=as_utc(r.created_at),
                    expires_at=as_utc(r.expires_at) if r.expires_at else None,
                    last_used_at=as_utc(r.last_used_at) if r.last_used_at else None,
                    current=r.id == me.token_id,
                )
                for r in rows
            ]

    @v1.delete("/tokens/{token_id}", status_code=204)
    def revoke_token(token_id: str, me: Principal = Depends(current_user)) -> Response:
        with ctx.db.session() as session:
            token = session.get(ApiToken, token_id)
            if token is None or token.user_id != me.user_id or token.revoked_at is not None:
                raise ApiError(404, "not_found", f"token {token_id} tidak ada")
            # Bersyarat: dari dua pencabutan bersamaan hanya satu yang berlaku dan diaudit (BR-75).
            revoked = session.execute(
                update(ApiToken)
                .where(ApiToken.id == token_id, ApiToken.revoked_at.is_(None))
                .values(revoked_at=now())
            )
            if revoked.rowcount != 1:  # type: ignore[attr-defined]
                raise ApiError(404, "not_found", f"token {token_id} tidak ada")
            before = {"name": token.name, "kind": token.kind}
            audit.record(session, me.actor, "token.revoke", f"token:{token_id}", before=before)
        return Response(status_code=204)

    @v1.get("/datasets", response_model=list[DatasetSummary])
    def list_datasets(limit: Limit = None, offset: Offset = 0) -> list[DatasetSummary]:
        """ADR 0028 K4: semua dataset di instans yang punya minimal satu scan, scan terbaru dulu."""
        with ctx.db.session() as session:
            return [_summary(row) for row in services.dataset_rows(session, None, limit, offset)]

    @v1.get("/datasets/{dataset_id}", response_model=DatasetSummary)
    def get_dataset(dataset_id: str) -> DatasetSummary:
        with ctx.db.session() as session:
            found = services.dataset_rows(session, dataset_id)
            if not found:
                raise ApiError(404, "not_found", f"dataset {dataset_id} tidak ada")
            return _summary(found[0])

    @v1.get("/datasets/{dataset_id}/scans", response_model=DatasetHistory)
    def history(dataset_id: str, limit: Limit = None, offset: Offset = 0) -> DatasetHistory:
        """`limit`/`offset` hanya memotong daftar `scans`; perbandingan tetap dua scan terbaru."""
        with ctx.db.session() as session:
            if services.live_dataset(session, dataset_id) is None:
                raise ApiError(404, "not_found", f"dataset {dataset_id} tidak ada")
            result = dataset_history(session, ctx.registry, dataset_id)
        end = None if limit is None else offset + limit
        return result.model_copy(update={"scans": result.scans[offset:end]})

    @v1.post("/datasets", response_model=DatasetOut, status_code=201)
    def create_dataset(body: DatasetIn, me: Principal = Depends(current_user)) -> DatasetOut:
        with ctx.db.session() as session:
            row = services.create_dataset(session, body.name, body.target, me.actor)
            return DatasetOut(
                id=row.id, name=row.name, target=row.target, created_at=row.created_at
            )

    @v1.post("/scans", response_model=ScanOut, status_code=202)
    def create_scan(
        request: Request,
        dataset_id: Annotated[str, Form(min_length=1, max_length=40)],
        file: Annotated[UploadFile, File(description="CSV atau Parquet (BR-10), ≤ 500 MB")],
        me: Principal = Depends(current_user),
    ) -> ScanOut:
        """Route sinkron: salinan unggahan dan I/O store berjalan di threadpool (B-03)."""
        suffix = PurePosixPath(file.filename or "").suffix.lower()
        if suffix not in ALLOWED_SUFFIXES:
            raise ApiError(415, "input_contract", "BR-10 format_unsupported", [suffix or "?"])
        trace_id = str(request.state.trace_id)
        scan_id = services.create_scan(ctx, dataset_id, file.file, suffix, trace_id, me.actor)
        return _scan_out(ctx, scan_id)

    @v1.get("/scans/{scan_id}", response_model=ScanOut)
    def get_scan(scan_id: str) -> ScanOut:
        return _scan_out(ctx, scan_id)

    @v1.delete("/scans/{scan_id}", status_code=204)
    def delete_scan(scan_id: str, me: Principal = Depends(current_user)) -> Response:
        """U-1: soft delete. Scan hilang dari daftar dan histori; snapshot dihapus segera."""
        services.delete_scan(ctx, scan_id, me.actor)
        return Response(status_code=204)

    @v1.get(
        "/scans/{scan_id}/report",
        response_model=ScanReport,
        responses={409: {"model": ErrorResponse, "description": "scan belum selesai"}},
    )
    def get_report(
        scan_id: str, format: Annotated[Literal["json", "html"], Query()] = "json"
    ) -> dict[str, Any]:
        if format == "html":
            raise ApiError(501, "not_implemented", "ekspor HTML dibuat oleh web UI (ADR 0026 K6)")
        with ctx.db.session() as session:
            scan = services.live_scan(session, scan_id)
            if scan.status != "done" or scan.report is None:
                raise ApiError(409, "not_ready", f"scan berstatus {scan.status}")
            return dict(scan.report)

    @v1.post(
        "/scans/{scan_id}/feedback",
        response_model=FeedbackOut,
        responses={409: {"model": ErrorResponse, "description": "scan belum selesai"}},
    )
    def put_feedback(
        scan_id: str, body: FeedbackIn, me: Principal = Depends(current_user)
    ) -> FeedbackOut:
        """Idempoten per (pengguna, scan): jawaban kedua mengganti yang pertama."""
        with ctx.db.session() as session:
            row = services.upsert_feedback(session, me.user_id, scan_id, body.changed_decision)
            return FeedbackOut(changed_decision=row.changed_decision, answered_at=row.answered_at)

    @v1.get("/scans/{scan_id}/feedback", response_model=FeedbackOut)
    def get_feedback(scan_id: str, me: Principal = Depends(current_user)) -> FeedbackOut:
        with ctx.db.session() as session:
            services.live_scan(session, scan_id)
            row = services.feedback(session, me.user_id, scan_id)
            if row is None:
                raise ApiError(404, "not_found", f"umpan balik untuk scan {scan_id} belum ada")
            return FeedbackOut(changed_decision=row.changed_decision, answered_at=row.answered_at)

    @v1.get(
        "/scans/{scan_id}/priorities",
        response_model=Priorities,
        responses={409: {"model": ErrorResponse, "description": "scan belum selesai"}},
    )
    def get_priorities(
        scan_id: str,
        effort: Annotated[
            list[Literal["rendah", "sedang", "tinggi"]] | None,
            Query(description="saring menurut perkiraan effort; urutan tetap (BR-43, BR-46)"),
        ] = None,
    ) -> Priorities:
        """F-L08: temuan dalam urutan laporan dengan perkiraan effort (BR-46)."""
        with ctx.db.session() as session:
            return control.priorities(session, scan_id, set(effort) if effort else None)

    @v1.post(
        "/scans/{scan_id}/simulate",
        response_model=SimulationOut,
        responses={
            409: {"model": ErrorResponse, "description": "scan belum selesai atau tanpa profil"},
            503: {"model": ErrorResponse, "description": "model versi scan tidak bisa dimuat"},
        },
    )
    def simulate_scan(scan_id: str, body: SimulationIn) -> SimulationOut:
        """F-L07: simulasi what-if berlabel "simulasi"; tidak disimpan (BR-44, BR-47)."""
        with ctx.db.session() as session:
            return control.simulate(session, ctx.registry, scan_id, body)

    @v1.get(
        "/scans/{scan_id}/columns",
        response_model=ColumnsOut,
        responses={409: {"model": ErrorResponse, "description": "scan belum selesai"}},
    )
    def get_columns(scan_id: str) -> ColumnsOut:
        """F-L20: profil kolom; 404 `column_profile_unavailable` untuk scan tanpa profil (BR-18)."""
        with ctx.db.session() as session:
            return columns_out(session, scan_id)

    @v1.get(
        "/scans/{scan_id}/explanation",
        response_model=ExplanationOut,
        responses={409: {"model": ErrorResponse, "description": "scan belum selesai"}},
    )
    def get_explanation(scan_id: str) -> ExplanationOut:
        """F-L21: mengapa hasilnya begini, deterministik dari laporan tersimpan (BR-66)."""
        with ctx.db.session() as session:
            return explanation(session, scan_id)

    @v1.get(
        "/scans/{scan_id}/drift",
        response_model=DriftOut,
        responses={
            404: {"model": ErrorResponse, "description": "tanpa pembanding atau profil kolom"},
            409: {"model": ErrorResponse, "description": "scan belum selesai"},
            422: {"model": ErrorResponse, "description": "pembanding tidak sah"},
        },
    )
    def get_drift(
        scan_id: str,
        against: Annotated[
            str | None,
            Query(max_length=40, description="scan pembanding; bawaan scan selesai sebelumnya"),
        ] = None,
    ) -> DriftOut:
        """F-L24: kolom yang berubah sejak scan pembanding (BR-68)."""
        with ctx.db.session() as session:
            return drift(session, scan_id, against)

    @v1.get("/catalog", response_model=list[CatalogItem])
    def get_catalog(
        q: Annotated[str | None, Query(max_length=200, description="ID atau nama dataset")] = None,
        type: Annotated[CatalogType | None, Query(description="jenis dataset")] = None,
        mine: Annotated[bool, Query(description="hanya yang terakhir saya unggah")] = False,
        status: Annotated[StatusValue | None, Query(description="status scan")] = None,
        level: Annotated[
            Literal["perlu_ditinjau", "tidak_dinilai", "tanpa_temuan"] | None, Query()
        ] = None,
        freshness: Annotated[Literal["segar", "terlambat", "tidak_dinilai"] | None, Query()] = None,
        limit: Annotated[int, Query(ge=1, le=200)] = 50,
        offset: Offset = 0,
        me: Principal = Depends(current_user),
    ) -> list[CatalogItem]:
        """F-L22, layar 07: dataset scan dan deret waktu, terbaru lebih dulu (BR-67)."""
        with ctx.db.session() as session:
            return catalog.unified(
                session,
                user_id=me.user_id,
                q=q,
                kind=type,
                mine=mine,
                status=status,
                level=level,
                freshness=freshness,
                limit=limit,
                offset=offset,
            )

    @v1.get("/datasets/{dataset_id}/gate-policy", response_model=GatePolicyOut)
    def get_gate_policy(dataset_id: str) -> GatePolicyOut:
        """F-L06: kebijakan gate dataset; kebijakan bawaan bila belum pernah diatur."""
        with ctx.db.session() as session:
            return gate.get_policy(session, dataset_id)

    @v1.put("/datasets/{dataset_id}/gate-policy", response_model=GatePolicyOut)
    def put_gate_policy(
        dataset_id: str, body: GatePolicyIn, me: Principal = Depends(current_user)
    ) -> GatePolicyOut:
        """Ganti kebijakan (BR-50, BR-56); perubahan tercatat di audit (BR-54).

        Rahasia webhook tampil sekali, pada `PUT` yang pertama mengisi `webhook_url`.
        """
        with ctx.db.session() as session:
            return gate.put_policy(
                session,
                dataset_id,
                body,
                me.actor,
                ctx.settings.webhook_allow_private,
            )

    @v1.post("/gate/check", response_model=GateCheckOut, status_code=202)
    def gate_check(
        request: Request,
        dataset_id: Annotated[str, Form(min_length=1, max_length=40)],
        file: Annotated[UploadFile, File(description="CSV atau Parquet (BR-10), ≤ 500 MB")],
        me: Principal = Depends(current_user),
    ) -> GateCheckOut:
        """F-L06: buat scan dan gate run; keputusan dibaca lewat polling (architecture.md 5.2)."""
        suffix = PurePosixPath(file.filename or "").suffix.lower()
        if suffix not in ALLOWED_SUFFIXES:
            raise ApiError(415, "input_contract", "BR-10 format_unsupported", [suffix or "?"])
        run_id = new_id("gr")
        scan_id = services.create_scan(
            ctx,
            dataset_id,
            file.file,
            suffix,
            str(request.state.trace_id),
            me.actor,
            on_created=lambda session, sid: gate.create_run(
                session, run_id, dataset_id, sid, me.user_id
            ),
        )
        return GateCheckOut(gate_run_id=run_id, scan_id=scan_id, status_url=f"/v1/gate/{run_id}")

    @v1.get("/gate/{gate_run_id}", response_model=GateRunOut)
    def gate_run(gate_run_id: str) -> GateRunOut:
        """Keputusan gate dengan alasan dan tautan laporan (BR-51, BR-52, BR-55, BR-56)."""
        with ctx.db.session() as session:
            return gate.get_run(session, gate_run_id)

    @v1.post("/assessments", response_model=AssessmentOut, status_code=202)
    def create_assessment(
        request: Request,
        files: Annotated[
            list[UploadFile],
            File(description="Berkas halaman ekspor CSV dari satu dataset sumber (ADR 0035 K3.2)"),
        ],
        dataset_id: Annotated[str, Form(min_length=1, max_length=64, pattern=DATASET_ID_PATTERN)],
        data_as_of: Annotated[
            date, Form(description="tanggal data menurut halaman dataset sumber")
        ],
        coverage_confirmed: Annotated[
            bool, Form(description="unggahan memuat observasi terbaru setiap seri (K3.8)")
        ],
        release_lag_days: Annotated[
            int | None,
            Form(ge=0, le=3650, description="jeda rilis (hari); tanpa itu kesegaran tidak dinilai"),
        ] = None,
        frequency: Annotated[
            Literal["annual", "quarterly", "monthly", "daily"] | None,
            Form(description="hanya untuk seri yang frekuensinya tidak terbaca dari `period`"),
        ] = None,
        dataset_name: Annotated[
            str | None,
            Form(max_length=200, description="nama dataset di sumber (opsional, layar 07 dan 08)"),
        ] = None,
        me: Principal = Depends(current_user),
    ) -> AssessmentOut:
        """F-L16: unggah ekspor deret waktu. Route sinkron; I/O berjalan di threadpool (B-03)."""
        _check_upload_fields(dataset_id, dataset_name)
        meta = assessments.UploadMeta(
            dataset_id,
            data_as_of,
            release_lag_days,
            coverage_confirmed,
            frequency,
            (dataset_name or "").strip() or None,
        )
        uploads = [assessments.UploadFile(f.filename or "", f.file) for f in files]
        trace_id = str(request.state.trace_id)
        assessment_id = assessments.create_assessment(ctx, uploads, meta, trace_id, me.actor)
        with ctx.db.session() as session:
            return _assessment_out(assessments.live_assessment(session, assessment_id))

    @v1.post("/assessments/preview", response_model=AssessmentPreviewOut)
    def preview_assessment(
        files: Annotated[list[UploadFile], File(description="Berkas yang akan diunggah")],
        frequency: Annotated[
            Literal["annual", "quarterly", "monthly", "daily"] | None, Form()
        ] = None,
    ) -> dict[str, Any]:
        """Layar 09: baca berkas tanpa menyimpan apa pun dan kembalikan seri yang terdeteksi."""
        uploads = [assessments.UploadFile(f.filename or "", f.file) for f in files]
        return assessments.preview_upload(ctx, uploads, frequency)

    @v1.get("/source-datasets", response_model=list[SourceDatasetOut])
    def list_source_datasets(
        q: Annotated[str | None, Query(max_length=200, description="ID atau nama dataset")] = None,
        level: Annotated[
            Literal["perlu_ditinjau", "tidak_dinilai", "tanpa_temuan"] | None, Query()
        ] = None,
        freshness: Annotated[Literal["segar", "terlambat", "tidak_dinilai"] | None, Query()] = None,
        limit: Limit = None,
        offset: Offset = 0,
    ) -> list[SourceDatasetOut]:
        """Layar 07: dataset yang sudah dinilai, terbaru dinilai dulu (ADR 0035 K4)."""
        with ctx.db.session() as session:
            views = catalog.catalog(
                session, q=q, level=level, freshness=freshness, limit=limit, offset=offset
            )
            return [_source_dataset_out(view) for view in views]

    @v1.get("/source-datasets/{dataset_id}", response_model=SourceDatasetDetailOut)
    def get_source_dataset(dataset_id: str) -> SourceDatasetDetailOut:
        """Layar 08: penilaian terbaru per seri dari semua unggahan selesai (ADR 0035 K4)."""
        with ctx.db.session() as session:
            view = catalog.dataset_view(session, dataset_id)
            base = _source_dataset_out(view)
            return SourceDatasetDetailOut(
                **base.model_dump(),
                rule_version=view.rule_version,
                parameters=Parameters(**view.parameters) if view.parameters else None,
                experimental=view.experimental,
                series=[DatasetSeriesOut(**item) for item in view.series],
            )

    @v1.get("/assessments/{assessment_id}", response_model=AssessmentOut)
    def get_assessment(assessment_id: str) -> AssessmentOut:
        with ctx.db.session() as session:
            return _assessment_out(assessments.live_assessment(session, assessment_id))

    @v1.get(
        "/assessments/{assessment_id}/report",
        response_model=AssessmentReport,
        responses={409: {"model": ErrorResponse, "description": "penilaian belum selesai"}},
    )
    def get_assessment_report(assessment_id: str) -> dict[str, Any]:
        """`AssessmentReport` 1.0 (architecture.md 6.6); berlabel eksperimental (KT-01–KT-04)."""
        with ctx.db.session() as session:
            row = assessments.live_assessment(session, assessment_id)
            if row.status != "done" or row.report is None:
                raise ApiError(409, "not_ready", f"penilaian berstatus {row.status}")
            return dict(row.report)

    @v1.get("/source-datasets/{dataset_id}/assessments", response_model=list[AssessmentOut])
    def list_assessments(
        dataset_id: str, limit: Limit = None, offset: Offset = 0
    ) -> list[AssessmentOut]:
        """Semua unggahan untuk satu ID dataset sumber, terbaru dulu (ADR 0035 K4)."""
        with ctx.db.session() as session:
            rows = assessments.assessments_for(session, dataset_id, limit, offset)
            return [_assessment_out(row) for row in rows]

    @v1.get("/followups", response_model=FollowupListOut)
    def list_followups(
        source: Annotated[followups.Source | None, Query()] = None,
        dataset_id: Annotated[str | None, Query(max_length=64)] = None,
        scan_id: Annotated[
            str | None, Query(max_length=40, description="hanya temuan di scan ini")
        ] = None,
        kind: Annotated[list[followups.Kind] | None, Query()] = None,
        status: Annotated[list[followups.Status] | None, Query()] = None,
        assignee: Annotated[
            str | None, Query(max_length=40, description="`me`, `none`, atau ID akun")
        ] = None,
        limit: Annotated[int, Query(ge=1, le=MAX_PAGE)] = 50,
        offset: Offset = 0,
        me: Principal = Depends(current_user),
    ) -> FollowupListOut:
        """Tindak lanjut temuan, yang terakhir terlihat lebih dulu (F-L26, BR-57)."""
        with ctx.db.session() as session:
            return followups.find(
                session,
                me.user_id,
                source=source,
                dataset_id=dataset_id,
                scan_id=scan_id,
                kinds=kind or (),
                statuses=status or (),
                assignee=assignee,
                limit=limit,
                offset=offset,
            )

    @v1.get("/followups/assignees", response_model=list[PersonOut])
    def list_assignees() -> list[PersonOut]:
        """Akun aktif yang bisa menjadi penanggung jawab (BR-57)."""
        with ctx.db.session() as session:
            return followups.assignees(session)

    @v1.get("/followups/{followup_id}", response_model=FollowupDetailOut)
    def get_followup(followup_id: str) -> FollowupDetailOut:
        """Satu tindak lanjut beserta riwayat dan catatannya."""
        with ctx.db.session() as session:
            return followups.detail(session, followup_id)

    @v1.patch("/followups/{followup_id}", response_model=FollowupDetailOut)
    def patch_followup(
        followup_id: str, body: FollowupPatch, me: Principal = Depends(current_user)
    ) -> FollowupDetailOut:
        """Ubah status atau penanggung jawab, atau tambah catatan (BR-57).

        `409 followup_changed` bila `version` bukan yang terbaru.
        """
        with ctx.db.session() as session:
            followups.change(session, followup_id, body, me.actor)
        with ctx.db.session() as session:
            return followups.detail(session, followup_id)

    @v1.get("/users", response_model=list[UserOut])
    def list_users() -> list[UserOut]:
        """Layar 10 (admin): semua akun di instans."""
        with ctx.db.session() as session:
            rows = session.query(User).order_by(User.created_at, User.id)
            return [_user_out(row) for row in rows]

    @v1.patch("/users/{user_id}", response_model=UserOut)
    def patch_user(user_id: str, body: UserPatch, me: Principal = Depends(current_user)) -> UserOut:
        """Ubah peran atau status akun (admin); admin aktif terakhir dijaga (BR-76)."""
        with ctx.db.session() as session:
            try:
                user = update_user(session, user_id, me.actor, body.role, body.disabled)
            except UserNotFound as err:
                raise ApiError(404, "not_found", str(err)) from err
            except LastAdminError as err:
                raise ApiError(409, "last_admin", str(err)) from err
            return _user_out(user)

    @v1.get("/audit-events", response_model=list[AuditEventOut])
    def list_audit_events(
        action: Annotated[audit.Action | None, Query()] = None,
        actor_user_id: Annotated[str | None, Query(max_length=40)] = None,
        target: Annotated[
            str | None, Query(max_length=80, description="misalnya `dataset:ds_...`")
        ] = None,
        limit: Annotated[int, Query(ge=1, le=200)] = 50,
        offset: Offset = 0,
    ) -> list[AuditEventOut]:
        """Layar 11 (admin): peristiwa audit, terbaru lebih dulu (BR-75)."""
        with ctx.db.session() as session:
            rows = audit.events(session, action, actor_user_id, target, limit, offset)
            return [_audit_out(row) for row in rows]

    def _source_dataset_out(view: catalog.DatasetView) -> SourceDatasetOut:
        template = ctx.settings.source_dataset_url
        url = (
            template.replace("{dataset_id}", quote(view.dataset_id, safe="")) if template else None
        )
        return SourceDatasetOut(
            dataset_id=view.dataset_id,
            name=view.name,
            source_url=url,
            n_uploads=view.n_uploads,
            n_series=len(view.series),
            levels=TrustCounts(**view.levels),
            n_terlambat=view.n_terlambat,
            last_assessed_at=view.last_assessed_at,
            data_as_of=view.data_as_of,
        )

    app.include_router(v1)
    return app


def _user_out(row: User) -> UserOut:
    return UserOut(
        id=row.id,
        email=row.email,
        role=row.role,  # type: ignore[arg-type]
        created_at=row.created_at,
        disabled_at=row.disabled_at,
    )


def _audit_out(row: audit.EventRow) -> AuditEventOut:
    event = row.event
    actor = None
    if event.actor_user_id is not None:
        actor = AuditActorOut(
            user_id=event.actor_user_id, email=row.actor_email, token_id=event.actor_token_id
        )
    return AuditEventOut(
        id=event.id,
        at=event.at,
        via=event.via,  # type: ignore[arg-type]
        actor=actor,
        action=event.action,
        target=event.target,
        before=event.before,
        after=event.after,
    )


def _assessment_out(row: Assessment) -> AssessmentOut:
    summary = row.summary or {}
    return AssessmentOut(
        id=row.id,
        status=row.status,  # type: ignore[arg-type]
        source=AssessmentSourceOut(
            system=row.source_system,
            dataset_id=row.source_dataset_id,
            data_as_of=row.data_as_of,
            release_lag_days=row.release_lag_days,
            coverage_confirmed=row.coverage_confirmed,
            uploaded_at=row.created_at,
            files=[
                AssessmentFileOut(name=f["name"], sha256=f.get("sha256"), rows=f.get("rows"))
                for f in row.files
            ],
            duplicates_dropped=summary.get("duplicates_dropped"),
        ),
        frequency=row.frequency,  # type: ignore[arg-type]
        series=[SeriesSummaryOut(**item) for item in summary.get("series", [])],
        error=ErrorBody(**row.error) if row.error else None,
        created_at=row.created_at,
        started_at=row.started_at,
        finished_at=row.finished_at,
    )


def _remember_route(request: Request) -> None:
    """Simpan template rute (`/v1/scans/{scan_id}`) untuk label metrik dan log akses (D-12)."""
    request.state.route = getattr(request.scope.get("route"), "path", "unmatched")


def _allowed_methods(app: FastAPI, request: Request) -> list[str]:
    """Gabungan metode semua route yang cocok dengan path (Starlette hanya memakai yang pertama)."""
    from starlette.routing import Match, Route

    methods: set[str] = set()
    for route in app.router.routes:
        if isinstance(route, Route) and route.methods:
            match, _ = route.matches({"type": "http", "path": request.url.path, "method": ""})
            if match != Match.NONE:
                methods.update(route.methods)
    return sorted(methods)


def _summary(row: services.DatasetRow) -> DatasetSummary:
    dataset: Dataset = row.dataset
    return DatasetSummary(
        id=dataset.id,
        name=dataset.name,
        target=dataset.target,
        created_at=dataset.created_at,
        last_scan_at=row.last_scan_at,
    )


def _scan_out(ctx: ServerContext, scan_id: str) -> ScanOut:
    with ctx.db.session() as session:
        scan = services.live_scan(session, scan_id)
        dataset = session.get(Dataset, scan.dataset_id)
        return ScanOut(
            id=scan.id,
            dataset_id=scan.dataset_id,
            dataset_name=dataset.name if dataset is not None else "",
            status=scan.status,  # type: ignore[arg-type]
            model_version=scan.model_version,
            error=ErrorBody(**scan.error) if scan.error else None,
            created_at=scan.created_at,
            started_at=scan.started_at,
            finished_at=scan.finished_at,
        )
