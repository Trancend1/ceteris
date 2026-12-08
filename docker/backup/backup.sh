#!/bin/sh
# Cadangan Ceteris (D-04, KP-7): satu set berisi pg_dump metadata store dan salinan isi bucket
# object store, dikirim terenkripsi ke repository restic offsite. Panduan: docs/backup-restore.md.
#
#   backup.sh          satu putaran cadangan
#   backup.sh --loop   putaran berulang setiap BACKUP_INTERVAL_SECONDS (layanan compose `backup`)
#
# Urutan disengaja: pg_dump lebih dulu, lalu objek. Objek bersifat tulis-sekali, sehingga setiap
# objek yang dirujuk dump sudah ada saat bucket disalin; objek yang lebih baru hanya menjadi yatim
# setelah restore dan tidak merusak apa pun.
#
# Isi bucket disalin per objek lewat API HTTP filer SeaweedFS (bukan menyalin volume yang sedang
# ditulis), dan bertahap: objek yang ukuran dan mtime-nya tidak berubah tidak diunduh ulang.
set -eu
set -o pipefail

STATE_DIR=${BACKUP_STATE_DIR:-/var/lib/ceteris-backup}
STAGING="${STATE_DIR}/staging"
FILER=${BACKUP_FILER_URL:-http://objectstore:8888}
BUCKET=${CETERIS_BUCKET:-ceteris}
INTERVAL=${BACKUP_INTERVAL_SECONDS:-86400}
KEEP_WITHIN=${BACKUP_KEEP_WITHIN:-30d}
HOST_TAG=${BACKUP_HOST:-ceteris}
TAB=$(printf '\t')

log() {
  printf '{"time":"%s","level":"%s","logger":"ceteris.backup","message":"%s"}\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2"
}

if [ "${1:-}" = "--loop" ]; then
  log info "jadwal cadangan setiap ${INTERVAL} detik"
  while :; do
    # Putaran dijalankan sebagai proses terpisah agar `set -e` tetap berlaku di dalamnya.
    if "$0"; then :; else log error "cadangan gagal; lihat log di atas"; fi
    sleep "$INTERVAL"
  done
fi

: "${RESTIC_REPOSITORY:?RESTIC_REPOSITORY kosong: isi di .env (docs/backup-restore.md)}"
: "${RESTIC_PASSWORD:?RESTIC_PASSWORD kosong: isi di .env (docs/backup-restore.md)}"
: "${PGHOST:?PGHOST kosong}"
: "${PGUSER:?PGUSER kosong}"
: "${PGPASSWORD:?PGPASSWORD kosong}"
: "${PGDATABASE:?PGDATABASE kosong}"
if [ "${CETERIS_ENV:-production}" = "production" ]; then
  case "$RESTIC_PASSWORD" in
    *ceteris-dev*|*change-me*)
      log error "RESTIC_PASSWORD masih nilai pengembangan; ditolak di produksi"
      exit 1 ;;
  esac
fi

encode_path() {
  jq -rn --arg p "$1" '$p | split("/") | map(@uri) | join("/")'
}

# Daftar satu folder filer (dengan paginasi). Keluaran per baris: jenis, ukuran, mtime, path penuh.
list_dir() {
  last=""
  while :; do
    url="${FILER}$(encode_path "$1")/?limit=1000"
    if [ -n "$last" ]; then
      url="${url}&lastFileName=$(jq -rn --arg v "$last" '$v | @uri')"
    fi
    page=$(curl -fsS -H 'Accept: application/json' "$url")
    printf '%s' "$page" | jq -r '(.Entries // [])[]
      | [ (if ((.Mode / 2147483648) | floor) % 2 == 1 then "d" else "f" end),
          ((.FileSize // 0) | tostring), (.Mtime // "-"), .FullPath ] | @tsv'
    [ "$(printf '%s' "$page" | jq -r '.ShouldDisplayLoadMore // false')" = "true" ] || break
    last=$(printf '%s' "$page" | jq -r '.LastFileName // ""')
    [ -n "$last" ] || break
  done
}

mirror_bucket() {
  dest="${STAGING}/objects/${BUCKET}"
  index_old="${STATE_DIR}/objects.index"
  index_new="${STATE_DIR}/objects.index.new"
  queue="${STATE_DIR}/dirs.queue"
  listing="${STATE_DIR}/dir.listing"
  mkdir -p "$dest"
  touch "$index_old"
  : > "$index_new"
  printf '%s\n' "/buckets/${BUCKET}" > "$queue"
  fetched=0
  total=0
  while [ -s "$queue" ]; do
    dir=$(head -n 1 "$queue")
    sed -i '1d' "$queue"
    list_dir "$dir" > "$listing"
    while IFS="$TAB" read -r kind size mtime path; do
      case "$path" in */.uploads|*/.uploads/*) continue ;; esac  # unggahan multipart yang belum selesai
      if [ "$kind" = "d" ]; then
        printf '%s\n' "$path" >> "$queue"
        continue
      fi
      rel=${path#/buckets/"${BUCKET}"/}
      line="${rel}${TAB}${size}${TAB}${mtime}"
      printf '%s\n' "$line" >> "$index_new"
      total=$((total + 1))
      target="${dest}/${rel}"
      if [ -f "$target" ] && grep -Fxq -- "$line" "$index_old"; then
        continue
      fi
      mkdir -p "$(dirname "$target")"
      curl -fsS -o "${target}.part" "${FILER}$(encode_path "$path")"
      mv "${target}.part" "$target"
      fetched=$((fetched + 1))
    done < "$listing"
  done
  # Hapus salinan lokal objek yang sudah tidak ada di bucket (misalnya dihapus job retensi).
  cut -f1 "$index_new" | sort > "${STATE_DIR}/keep.lst"
  (cd "$dest" && find . -type f | sed 's|^\./||' | sort) > "${STATE_DIR}/local.lst"
  { grep -Fxv -f "${STATE_DIR}/keep.lst" "${STATE_DIR}/local.lst" || true; } |
    while IFS= read -r rel; do rm -f "${dest}/${rel}"; done
  find "$dest" -mindepth 1 -type d -empty -delete
  mv "$index_new" "$index_old"
  log info "bucket ${BUCKET}: ${total} objek, ${fetched} diunduh"
}

mkdir -p "${STAGING}/postgres"
log info "pg_dump ${PGDATABASE} dimulai"
pg_dump --format=custom --file="${STAGING}/postgres/ceteris.dump.part"
mv "${STAGING}/postgres/ceteris.dump.part" "${STAGING}/postgres/ceteris.dump"

mirror_bucket

if ! restic cat config > /dev/null 2>&1; then
  log info "repository restic belum ada; restic init"
  restic init
fi
restic backup --quiet --host "$HOST_TAG" --tag ceteris "$STAGING"
restic forget --quiet --host "$HOST_TAG" --tag ceteris --keep-within "$KEEP_WITHIN" --prune
restic check --quiet
date +%s > "${STATE_DIR}/last_success"
log info "cadangan selesai; snapshot lebih tua dari ${KEEP_WITHIN} dihapus"
