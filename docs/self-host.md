# Self-host Ceteris R1

> **Diparkir sampai Sprint I ([ADR 0030](decisions/0030-fitur-dulu-produksi-di-sprint-akhir.md)).** Selama fase fitur (Sprint F–H) Docker Compose dan image tidak dijalankan, tidak diuji di CI, dan tidak dirawat. Pengembangan berjalan lokal tanpa Docker ([development.md](development.md)). Isi di bawah diselaraskan lagi di Phase 24–26.

Panduan menjalankan Ceteris R1 (API, worker, dan Web UI) di satu VM dengan Docker Compose (F-L05, US8.3). Bentuk produksinya satu instans di VM plus satu instans staging yang sama (KP-1, ADR 0029). Keputusan di balik paket ini ada di [ADR 0016](decisions/0016-paket-keputusan-pra-r1.md) (tanpa hosted), [ADR 0018](decisions/0018-phase-7-api-worker-registry.md), [ADR 0019](decisions/0019-object-store-seaweedfs.md), dan [ADR 0020](decisions/0020-phase-8-histori-login-self-host.md). Cadangan dan pemulihan dibahas di [backup-restore.md](backup-restore.md).

Semua angka mode learned berlabel eksperimental (BR-35). Interval dan status belum boleh dipakai sebagai keputusan tanpa label itu (register klaim KL-02, KL-04).

## Isi paket

| Layanan | Peran | Jaringan |
| --- | --- | --- |
| `caddy` | Reverse proxy TLS; satu-satunya layanan yang membuka port (80, 443 TCP dan UDP) | `edge` |
| `web` | Web UI Next.js (layar 00–05) dan BFF `/api/*` | `edge` |
| `api` | REST API `/v1`, readiness, dan `/metrics` internal | `edge`, `backend` |
| `worker` | Menjalankan scan dari antrian Redis | `backend` |
| `maintenance` | Setiap jam: menutup scan macet, menghapus snapshot lewat retensi, membersihkan token | `backend` |
| `migrate` | Satu kali per `up`: migrasi skema sampai head, lalu berhenti | `backend` |
| `postgres` | Metadata store (tanpa data mentah, AC-6) | `backend` |
| `redis` | Antrian scan; AOF aktif, volume tetap, dan kata sandi | `backend` |
| `objectstore` | Object store S3 (SeaweedFS): snapshot data yang dipindai dan registry artefak | `backend` |
| `objectstore-init` | Satu kali: membuat bucket aplikasi | `backend` |
| `backup` | Opsional, profile `backup`: cadangan restic terjadwal ([backup-restore.md](backup-restore.md)) | `backend`, `egress` |

- **[K]** Jaringan `backend` bersifat internal: Postgres, Redis, object store, dan worker tidak punya akses keluar dan tidak bisa dicapai dari luar host. Data mentah yang Anda unggah tidak meninggalkan mesin ini (BR-71), dan scan tidak membutuhkan akses jaringan keluar.
- **[K]** Image pihak ketiga dipin sampai digest (D-09). Memperbarui image berarti mengganti tag dan digest bersama-sama di `compose.yaml`, `docker/Dockerfile`, `web/Dockerfile`, atau `docker/backup/Dockerfile`.
- **[K]** Log semua layanan berformat Docker `json-file` dengan rotasi 10 MB × 5 berkas per kontainer.

## Langkah

### 1. Siapkan konfigurasi

Salin templat konfigurasi, lalu sunting `.env` (berkas ini diabaikan git; jangan di-commit):

```bash
cp .env.example .env
```

`compose.yaml` tidak punya nilai bawaan untuk rahasia: `docker compose` berhenti dengan pesan "isi ... di .env" bila satu variabel wajib kosong (D-03). Setiap variabel dijelaskan di `.env.example`. Yang wajib diubah untuk produksi dan staging:

| Variabel | Isi |
| --- | --- |
| `CETERIS_ENV` | `production` |
| `CETERIS_DOMAIN` | Domain server, misalnya `ceteris.contoh.id`. Domain produksi masih hal terbuka KP-2 **[T]** |
| `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `S3_SECRET_KEY` | Nilai acak, misalnya hasil `openssl rand -hex 32`. Nilai heksadesimal aman di dalam URL koneksi |
| `RESTIC_REPOSITORY`, `RESTIC_PASSWORD` | Bila cadangan diaktifkan ([backup-restore.md](backup-restore.md)) |

Dengan `CETERIS_ENV=production`, `migrate`, `api`, `worker`, dan `maintenance` menolak start bila konfigurasi masih memakai SQLite, Redis kosong, migrasi otomatis, atau rahasia pengembangan (nilai yang mengandung `ceteris-dev` atau `change-me`). Nilai rahasia di `.env.example` sengaja memakai penanda itu, sehingga lupa menggantinya membuat stack gagal start, bukan berjalan dengan kata sandi yang diketahui umum.

Untuk mesin pengembang, `.env.example` apa adanya (`CETERIS_ENV=development`) sudah cukup.

### 2. Jalankan

Dengan image rilis dari GHCR (`ghcr.io/trancend1/ceteris/api` dan `ghcr.io/trancend1/ceteris/web`, tag sesuai `CETERIS_VERSION` di `.env`):

```bash
docker compose pull
```

```bash
docker compose up -d
```

Di mesin pengembang (`CETERIS_VERSION=dev`), image dibangun dari kode lokal:

```bash
docker compose up -d --build
```

Urutan start diatur `depends_on` berbasis kesehatan (D-05): `postgres`, `redis`, dan `objectstore` sehat → `objectstore-init` dan `migrate` selesai → `api`, `worker`, dan `maintenance` → `web` → `caddy`. Migrasi hanya dijalankan layanan `migrate` dengan kunci advisory Postgres; proses lain berjalan dengan `CETERIS_AUTO_MIGRATE=false` (D-11).

Periksa status:

```bash
docker compose ps
```

Semua layanan jangka panjang harus `healthy`; `migrate` dan `objectstore-init` berstatus `exited (0)`.

### 3. Periksa kesehatan

| Endpoint | Arti | Dari luar |
| --- | --- | --- |
| `GET /v1/health` | Liveness: proses API hidup | Ya |
| `GET /v1/health/ready` | Readiness: basis data, object store, dan Redis terjangkau. 200 bila siap, 503 beserta nama pemeriksaan yang gagal bila tidak | Ya |
| `GET /metrics` | Metrik Prometheus | **Tidak.** Caddy selalu menjawab 404 (KP-4) |

```bash
curl -s https://localhost/v1/health/ready
```

Metrik dibaca dari dalam jaringan Compose, misalnya:

```bash
docker compose exec api python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/metrics').read().decode())"
```

### 4. Memasang artefak model

**[K]** Artefak meta-model didistribusikan sebagai bundel `.tar.gz` berversi beserta checksum SHA-256 di aset rilis GitHub (KP-5, D-14). Cara membuat rilisnya ada di [release.md](release.md). Unduh bundel, checksum, dan laporan akurasinya ke VM, lalu pasang lewat kontainer `api` sekali pakai. Berkas di host dipasang hanya-baca ke `/tmp` kontainer:

```bash
docker compose run --rm -v "$PWD/metamodel.tar.gz:/tmp/a.tar.gz:ro" -v "$PWD/accuracy.json:/tmp/accuracy.json:ro" api python -m ceteris_server.registry publish-bundle --bundle /tmp/a.tar.gz --sha256 <hex> --accuracy /tmp/accuracy.json
```

`publish-bundle` menolak bundel yang checksum-nya tidak cocok, lalu menjalankan gerbang yang sama dengan `publish`: registry menolak artefak yang lebih buruk dari rilis sebelumnya pada set regresi yang sama (BR-63). Daftar rilis yang terpasang:

```bash
docker compose run --rm api python -m ceteris_server.registry list
```

### 5. Kelola akun

R1 tidak punya pendaftaran publik. Admin membuat akun lewat CLI; kata sandi diminta secara interaktif dan minimal 12 karakter:

```bash
docker compose exec api python -m ceteris_server.auth create-user --email anda@contoh.id
```

Subperintah lain dari CLI yang sama:

| Perintah | Fungsi |
| --- | --- |
| `list-users` | Daftar akun dan statusnya |
| `disable-user --email ...` | Menonaktifkan akun dan mencabut tokennya |
| `enable-user --email ...` | Mengaktifkan kembali akun |
| `reset-password --email ...` | Mengganti kata sandi dan mencabut semua token sesi akun itu |

Login gagal dibatasi per email dan per IP: `CETERIS_LOGIN_MAX_ATTEMPTS` kali dalam `CETERIS_LOGIN_WINDOW_SECONDS` detik (bawaan 10 kali dalam 900 detik) (S-01).

### 6. Pakai

Buka `https://<CETERIS_DOMAIN>/` untuk Web UI. Untuk SDK atau CI, login dan buat token API:

```bash
curl -s https://localhost/v1/auth/login -H 'content-type: application/json' -d '{"email":"anda@contoh.id","password":"..."}'
```

Respons berisi token sesi yang berlaku 12 jam. Token API berlaku sampai dicabut, kecuali `CETERIS_API_TOKEN_TTL_DAYS` diisi lebih dari 0. Teks token hanya ditampilkan sekali:

```bash
curl -s https://localhost/v1/tokens -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"name":"ci"}'
```

Scan satu berkas (CSV atau Parquet, maksimal 500 MB):

```bash
curl -s https://localhost/v1/datasets -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"name":"churn","target":"class"}'
```

```bash
curl -s https://localhost/v1/scans -H "Authorization: Bearer $TOKEN" -F dataset_id=$DATASET_ID -F file=@data.parquet
```

Status dan laporan: `GET /v1/scans/{id}` dan `GET /v1/scans/{id}/report`. Daftar dan detail dataset: `GET /v1/datasets` dan `GET /v1/datasets/{id}` (ADR 0028). Histori dan perbandingan: `GET /v1/datasets/{id}/scans`. Umpan balik satu klik dari laporan web: `POST` dan `GET /v1/scans/{id}/feedback` (ADR 0028). Spesifikasi lengkapnya ada di `https://<host>/docs`.

## Operasi

### Retensi data

**[K]** Snapshot data yang dipindai dihapus otomatis oleh layanan `maintenance` setelah `CETERIS_RETENTION_DAYS` hari (bawaan 30 hari, KP-8), bersama snapshot milik scan yang dihapus. Laporan, estimasi, dan profil agregat tetap disimpan (AC-6, `architecture.md` 6.3). Nilai yang sama diteruskan ke layanan `web` agar kebijakan bisa ditampilkan di layar unggah. `CETERIS_RETENTION_DAYS=0` mematikan penghapusan otomatis di server. **[T]** Web saat ini hanya menerima bilangan bulat positif untuk variabel ini, sehingga nilai 0 membuat web gagal start.

Pemeliharaan juga menandai gagal scan yang `queued` atau `running` lebih lama dari `CETERIS_STUCK_SCAN_MINUTES` menit (bawaan 90), dan membersihkan token kedaluwarsa atau dicabut. Satu putaran manual:

```bash
docker compose exec maintenance python -m ceteris_server.manage housekeeping
```

### KPI R1

KPI `product.md` 6.2 dihitung dari metadata store tanpa membaca data mentah (AC-6). Jendela waktunya diatur dengan `--days` (bawaan 30):

```bash
docker compose exec api python -m ceteris_server.kpi --days 30
```

### Log

Log aplikasi berformat JSON per baris; log akses uvicorn dimatikan (D-12). Baca dengan:

```bash
docker compose logs -f api worker maintenance
```

### Skala API

`CETERIS_API_WORKERS` mengatur jumlah proses uvicorn (D-10). **[K]** Biarkan 1 sampai metrik mendukung mode multiproses, karena tiap proses menghitung `/metrics` sendiri. Skala scan diatur dengan jumlah kontainer worker:

```bash
docker compose up -d --scale worker=2
```

## Keamanan (NFR-5)

- **TLS:** Caddy memakai TLS 1.2 sebagai versi minimum.
  - Dengan `CETERIS_DOMAIN=localhost`, sertifikat diterbitkan CA internal Caddy. Pasang sertifikat akar dari volume `caddy-data` (`/data/caddy/pki/authorities/local/root.crt`) di klien, atau pakai `curl --cacert`.
  - Dengan domain publik, sertifikat diterbitkan otomatis lewat ACME; port 80 dan 443 harus terbuka dari internet.
- **Header (D-07):** Caddy menambahkan `Strict-Transport-Security` ke semua respons (umur dari `CETERIS_HSTS_MAX_AGE`, bawaan satu tahun) dan membuang header `Server` dan `X-Powered-By`. Untuk respons API, Caddy juga memasang `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`, dan CSP ketat. Halaman web memasang header itu dan CSP-nya sendiri (`web/next.config.ts`, `web/src/proxy.ts`), sehingga tidak ada header ganda.
- **Proxy tepercaya (D-10):** API hanya memercayai `X-Forwarded-For` dari subnet jaringan `edge` (`CETERIS_EDGE_SUBNET`), yaitu Caddy dan web.
- **Object store (S-04):** identitas S3 aplikasi tidak berhak Admin; ia hanya boleh membaca, menulis, dan mendaftar objek di bucket `CETERIS_BUCKET`. Bucket dibuat oleh `objectstore-init`. **[K]** Lalu lintas S3 di dalam jaringan internal `backend` tetap HTTP polos, dan API HTTP filer SeaweedFS (port 8888) tidak berautentikasi; keduanya hanya terjangkau dari layanan di jaringan `backend`.
- **Enkripsi at-rest adalah tanggung jawab operator.** Simpan volume Docker (`postgres-data`, `redis-data`, `objectstore-data`, `caddy-data`, `backup-state`) di disk terenkripsi: LUKS di Linux, BitLocker di Windows, atau disk terenkripsi penyedia awan. Paket ini tidak mengenkripsi volume sendiri; cadangan restic selalu terenkripsi.
- **Rahasia:** hanya di `.env` atau secret manager, tidak pernah di repository. Kata sandi disimpan sebagai hash Argon2id; token hanya sebagai hash SHA-256. Keduanya tidak pernah ditulis ke log.
- **Kontainer:** image API dan web berjalan sebagai pengguna non-root (uid 10001 dan `node`), dengan kode milik root yang hanya bisa dibaca proses.

## Cadangan

Cadangkan metadata store dan object store bersama-sama, karena metadata merujuk objek di object store. Layanan `backup` (profile `backup`) melakukannya dengan restic ke lokasi offsite. Jadwal, prosedur restore, dan latihan restore ada di [backup-restore.md](backup-restore.md).

## Pembaruan

Staging dan produksi diperbarui oleh workflow `deploy` ([release.md](release.md)): ganti `CETERIS_VERSION` di `.env`, lalu:

```bash
docker compose pull
```

```bash
docker compose up -d
```

Workflow itu lalu menunggu readiness dari dalam kontainer `api` (`docker compose exec -T api ...` ke `http://localhost:8000/v1/health/ready`). Rollback berarti mengembalikan `CETERIS_VERSION` ke versi sebelumnya dan mengulang dua perintah di atas, selama migrasi mengikuti aturan *expand–contract* di [release.md](release.md).

`migrate` berjalan lebih dulu dan menaikkan skema; `api`, `worker`, dan `maintenance` baru mulai setelah migrasi berhasil. Bila migrasi gagal, layanan lama tetap berhenti dan galatnya terbaca di `docker compose logs migrate`. Ambil cadangan sebelum pembaruan yang mengubah skema. Scan lama tidak dihitung ulang saat artefak naik versi (BR-61).

## Yang belum ada di R1

Helm chart dan Kubernetes (ADR 0020), OIDC dan RBAC (R2), mode hosted (ADR 0016 K2), dan alert (Phase 17).
