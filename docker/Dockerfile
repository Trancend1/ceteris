# Image tunggal untuk API, worker, migrate, dan maintenance Ceteris (ADR 0018; D-08, D-10).
# Dua tahap: `builder` memasang .venv dengan uv, `runtime` hanya membawa .venv dan kode.
# Base image dan uv dipin sampai digest (D-09); perbarui tag dan digest bersama-sama.
# Pembaruan keamanan Debian datang dari digest base yang baru, bukan `apt-get upgrade` (D-08).
ARG PYTHON_IMAGE=python:3.11.18-slim@sha256:7032841967d07aa3353905945dc186901c89b6b319c61425f4439f677a4a8a34
ARG UV_IMAGE=ghcr.io/astral-sh/uv:0.11.33@sha256:77280f2f771df71f90786c314fe1bbc1e023feac652969bbf139c280babf2eb7

FROM ${UV_IMAGE} AS uv

FROM ${PYTHON_IMAGE} AS builder
COPY --from=uv /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    UV_PYTHON=/usr/local/bin/python3.11 \
    UV_PROJECT_ENVIRONMENT=/app/.venv
WORKDIR /app
# Dependensi lebih dulu agar layer ini tetap di cache selama uv.lock tidak berubah.
COPY pyproject.toml uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-install-project --extra server --no-dev
COPY LICENSE AGENTS.md ./
COPY ceteris ./ceteris
COPY server ./server
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --extra server --no-dev

FROM ${PYTHON_IMAGE} AS runtime
# libgomp1 dibutuhkan LightGBM. setuptools dan wheel milik Python sistem dihapus: aplikasi berjalan
# dari .venv, sedangkan paket bawaan itu membawa dependensi rentan (NFR-6).
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && python -m pip uninstall -y setuptools wheel \
    && groupadd --gid 10001 ceteris \
    && useradd --create-home --uid 10001 --gid 10001 ceteris
WORKDIR /app
# Berkas milik root dan hanya-baca bagi proses; tanpa `chown -R` yang menggandakan layer (D-08).
# Satu-satunya tempat tulis adalah /tmp (cache artefak, CETERIS_ARTIFACT_CACHE).
COPY --from=builder /app /app
COPY configs ./configs
ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    FORWARDED_ALLOW_IPS=127.0.0.1
USER 10001:10001

EXPOSE 8000
# Healthcheck didefinisikan per layanan di compose.yaml, karena image ini juga dipakai worker,
# migrate, dan maintenance yang tidak membuka port.
# Log akses uvicorn dimatikan: log aplikasi sudah JSON (D-12). Proxy tepercaya diatur lewat
# FORWARDED_ALLOW_IPS dan jumlah proses lewat WEB_CONCURRENCY (D-10).
CMD ["uvicorn", "--factory", "ceteris_server.api:create_app", "--host", "0.0.0.0", "--port", "8000", \
     "--proxy-headers", "--no-access-log", "--no-server-header"]
