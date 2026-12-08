#!/bin/sh
# Layanan satu kali `objectstore-init`: membuat bucket aplikasi lewat `weed shell`, karena identitas
# S3 aplikasi sengaja tidak berhak Admin dan tidak bisa membuat bucket sendiri (S-04).
# Idempoten: bucket yang sudah ada dilewati. Bucket di SeaweedFS adalah folder /buckets/<nama> di filer.
set -eu
: "${S3_BUCKET:?S3_BUCKET kosong}"
MASTER=${SEAWEED_MASTER:-objectstore:9333}
FILER=${SEAWEED_FILER:-objectstore:8888}

bucket_exists() {
  wget -q -O /dev/null --header 'Accept: application/json' "http://${FILER}/buckets/$1/"
}

for bucket in $(echo "${S3_BUCKET} ${S3_EXTRA_BUCKETS:-}" | tr ',' ' '); do
  if bucket_exists "$bucket"; then
    echo "objectstore-init: bucket ${bucket} sudah ada"
    continue
  fi
  echo "s3.bucket.create -name ${bucket}" | weed shell -master="${MASTER}" -filer="${FILER}"
  if ! bucket_exists "$bucket"; then
    echo "objectstore-init: bucket ${bucket} gagal dibuat" >&2
    exit 1
  fi
  echo "objectstore-init: bucket ${bucket} dibuat"
done
