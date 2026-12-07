#!/bin/sh
# SeaweedFS satu node dengan gateway S3 (ADR 0019). Identitas S3 dibuat dari variabel lingkungan,
# sehingga kredensial tidak ditulis di repository.
# S-04: identitas aplikasi bukan Admin. Ia hanya boleh Read, Write, List, dan Tagging pada bucket
# miliknya (S3_BUCKET, ditambah S3_EXTRA_BUCKETS untuk uji integrasi). Bucket dibuat lebih dulu
# oleh layanan objectstore-init (init-buckets.sh), bukan oleh aplikasi.
set -eu
: "${S3_ACCESS_KEY:?S3_ACCESS_KEY kosong}"
: "${S3_SECRET_KEY:?S3_SECRET_KEY kosong}"
: "${S3_BUCKET:?S3_BUCKET kosong}"

actions=""
for bucket in $(echo "${S3_BUCKET} ${S3_EXTRA_BUCKETS:-}" | tr ',' ' '); do
  for action in Read Write List Tagging; do
    actions="${actions}\"${action}:${bucket}\", "
  done
done
actions="${actions%, }"

mkdir -p /etc/seaweedfs /data
umask 077
cat > /etc/seaweedfs/s3.json <<JSON
{"identities": [{"name": "ceteris",
  "credentials": [{"accessKey": "${S3_ACCESS_KEY}", "secretKey": "${S3_SECRET_KEY}"}],
  "actions": [${actions}]}]}
JSON
exec weed server -dir=/data -ip=objectstore -ip.bind=0.0.0.0 -volume.max=0 \
  -s3 -s3.port=8333 -s3.config=/etc/seaweedfs/s3.json
