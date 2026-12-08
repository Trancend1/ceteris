# Image cadangan Ceteris (D-04, KP-7): pg_dump dari image Postgres yang sama dengan server, ditambah
# biner restic. curl dan jq dipakai untuk menyalin isi bucket lewat API HTTP filer SeaweedFS.
# Base image dipin sampai digest (D-09); versi Postgres harus sama dengan layanan `postgres`.
ARG RESTIC_IMAGE=restic/restic:0.20.0@sha256:93999df80d4ac6cb148e82d2ef1fe6a81996f17ff535e772723538211b31555a
ARG POSTGRES_IMAGE=postgres:16.16-alpine@sha256:f2f98726820d0342055351c6e9d36e705f5bfffb3dd53ff556325114b08afb6d

FROM ${RESTIC_IMAGE} AS restic

FROM ${POSTGRES_IMAGE}
RUN apk add --no-cache curl jq \
    && install -d -o postgres -g postgres -m 0700 /var/lib/ceteris-backup
COPY --from=restic /usr/bin/restic /usr/local/bin/restic
COPY --chmod=0755 backup.sh restore.sh /usr/local/bin/
ENV BACKUP_STATE_DIR=/var/lib/ceteris-backup \
    RESTIC_CACHE_DIR=/var/lib/ceteris-backup/cache
USER postgres
WORKDIR /var/lib/ceteris-backup
ENTRYPOINT []
CMD ["backup.sh", "--loop"]
