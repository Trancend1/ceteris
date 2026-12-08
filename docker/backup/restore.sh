#!/bin/sh
# Pulihkan satu snapshot restic ke metadata store dan object store (D-04). Panduan dan latihan
# restore: docs/backup-restore.md.
#
#   RESTORE_CONFIRM=yes restore.sh [snapshot]      snapshot bawaan: latest
#
# Prasyarat: api, worker, maintenance, dan web sudah dihentikan (`docker compose stop ...`), sedangkan
# postgres, objectstore, dan objectstore-init sudah berjalan. Skrip ini menimpa isi basis data
# (pg_restore --clean) dan menulis ulang objek dengan kunci yang sama; objek lain di bucket dibiarkan.
# Setelah selesai, jalankan stack lagi: layanan migrate menaikkan skema bila dump lebih lama.
set -eu
set -o pipefail

STATE_DIR=${BACKUP_STATE_DIR:-/var/lib/ceteris-backup}
FILER=${BACKUP_FILER_URL:-http://objectstore:8888}
BUCKET=${CETERIS_BUCKET:-ceteris}
HOST_TAG=${BACKUP_HOST:-ceteris}
SNAPSHOT=${1:-latest}
TARGET="${STATE_DIR}/restore"

log() {
  printf '{"time":"%s","level":"%s","logger":"ceteris.restore","message":"%s"}\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2"
}

: "${RESTIC_REPOSITORY:?RESTIC_REPOSITORY kosong}"
: "${RESTIC_PASSWORD:?RESTIC_PASSWORD kosong}"
: "${PGHOST:?PGHOST kosong}"
: "${PGUSER:?PGUSER kosong}"
: "${PGPASSWORD:?PGPASSWORD kosong}"
: "${PGDATABASE:?PGDATABASE kosong}"
if [ "${RESTORE_CONFIRM:-}" != "yes" ]; then
  echo "restore menimpa basis data ${PGDATABASE} dan objek di bucket ${BUCKET}." >&2
  echo "Hentikan api, worker, maintenance, dan web, lalu ulangi dengan RESTORE_CONFIRM=yes." >&2
  exit 2
fi

encode_path() {
  jq -rn --arg p "$1" '$p | split("/") | map(@uri) | join("/")'
}

started=$(date +%s)
rm -rf "$TARGET"
mkdir -p "$TARGET"
log info "restic restore ${SNAPSHOT} dimulai"
if [ "$SNAPSHOT" = "latest" ]; then
  restic restore latest --host "$HOST_TAG" --tag ceteris --target "$TARGET"
else
  restic restore "$SNAPSHOT" --target "$TARGET"
fi
# Snapshot menyimpan path absolut STATE_DIR/staging.
SOURCE="${TARGET}${STATE_DIR}/staging"
DUMP="${SOURCE}/postgres/ceteris.dump"
OBJECTS="${SOURCE}/objects/${BUCKET}"
[ -f "$DUMP" ] || { log error "dump tidak ada di snapshot: ${DUMP}"; exit 1; }

log info "pg_restore ke ${PGDATABASE}"
pg_restore --clean --if-exists --no-owner --no-acl --single-transaction \
  --dbname="$PGDATABASE" "$DUMP"

count=0
if [ -d "$OBJECTS" ]; then
  find "$OBJECTS" -type f | sed "s|^${OBJECTS}/||" > "${STATE_DIR}/restore.lst"
  while IFS= read -r rel; do
    curl -fsS -o /dev/null -T "${OBJECTS}/${rel}" \
      "${FILER}/buckets/$(encode_path "${BUCKET}/${rel}")"
    count=$((count + 1))
  done < "${STATE_DIR}/restore.lst"
fi
log info "restore selesai: ${count} objek ditulis ke bucket ${BUCKET} dalam $(( $(date +%s) - started )) detik"
rm -rf "$TARGET"
