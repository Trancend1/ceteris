#!/usr/bin/env sh
# Contoh langkah pipeline: minta keputusan gate Ceteris sebelum melatih model (F-L06, US3.1).
#
#   CETERIS_TOKEN=ctr_... ./gate.sh data/latih.parquet ds_...
#
# Kode keluar `ceteris gate periksa`:
#   0  allow atau warn (pipeline lanjut; alasan dicetak)
#   1  block
#   2  pemakaian atau konfigurasi salah (token kosong, berkas tidak ada, dataset tidak ada)
#   3  gate tidak memberi keputusan dan --fail-mode block (BR-55)
set -eu

DATA="${1:?berkas data latih}"
DATASET="${2:?ID dataset Ceteris}"
API="${CETERIS_API:-http://127.0.0.1:8000}"
FAIL_MODE="${CETERIS_FAIL_MODE:-warn}"

ceteris gate periksa "$DATA" --dataset "$DATASET" --api "$API" --fail-mode "$FAIL_MODE"
echo "Gate lulus; lanjut melatih model."
