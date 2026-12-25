# Runbook operasi

> **Diparkir sampai Sprint J ([ADR 0030](decisions/0030-fitur-dulu-produksi-di-sprint-akhir.md)).** Selama fase fitur (Sprint F–I) stack Compose yang dioperasikan runbook ini tidak dijalankan, tidak diuji di CI, dan tidak dirawat. Pengembangan berjalan lokal tanpa Docker ([development.md](development.md)). Isi di bawah diselaraskan lagi di Phase 27–29.

Gejala → diagnosis → tindakan untuk instans Ceteris self-host (Docker Compose, [ADR 0029](decisions/0029-paket-keputusan-pra-produksi.md) KP-1). Cara menjalankan stack ada di [self-host.md](self-host.md); cadangan dan restore di [backup-restore.md](backup-restore.md); rilis dan rollback di [release.md](release.md).

## 1. Sinyal yang tersedia **[F]**

| Sinyal | Sumber | Catatan |
| --- | --- | --- |
| Liveness | `GET /v1/health` | Proses API hidup; tidak memeriksa dependensi |
| Readiness | `GET /v1/health/ready` | 200 atau 503, dengan `checks.database`, `checks.object_store`, `checks.queue` berisi `ok` atau nama galatnya |
| Metrik | `GET /metrics` dari dalam jaringan Compose | Tidak diteruskan Caddy (404 dari luar). `ceteris_http_request_duration_seconds`, `ceteris_scans{status}`, `ceteris_scans_failed_total{code}`, `ceteris_queue_depth`, `ceteris_scan_duration_seconds`, `ceteris_gate_webhooks{status}` (`sent`, `failed`, `blocked`; 24 jam terakhir) |
| Log | `docker compose logs <layanan>` | JSON satu baris dengan `trace_id` dan `scan_id`. Tidak memuat kata sandi, token, atau isi data (NFR-5, AC-6) |
| Status kontainer | `docker compose ps` | Setiap layanan jangka panjang punya *healthcheck* |
| KPI produk | `docker compose exec api python -m ceteris_server.kpi` | Jendela 30 hari, hanya agregat |

Menelusuri satu scan: ambil `x-request-id` dari respons (atau `trace_id` di baris scan), lalu `docker compose logs api worker | grep <trace_id>`.

## 2. Alert minimum (KP-4)

Kanal pengiriman alert dan alat pemantaunya belum ditetapkan **[T]**. Aturan di bawah adalah kondisinya; profile Prometheus/Grafana opsional bisa memakainya langsung.

| Alert | Kondisi | Bagian |
| --- | --- | --- |
| API tidak siap | `/v1/health/ready` bukan 200 selama 2 menit (pemantau uptime dari luar VM) | 3.1 |
| Antrian menumpuk | `ceteris_queue_depth > 10` selama 15 menit | 3.2 |
| Laju gagal scan | `ceteris_scans_failed_total{code="internal"}` naik lebih dari 5 dalam 1 jam | 3.3 |
| Disk hampir penuh | Pemakaian disk VM > 80% | 3.4 |
| Sertifikat TLS | Kedaluwarsa < 14 hari (Caddy memperbarui otomatis; alert berarti pembaruan gagal) | 3.5 |
| Cadangan gagal | *Healthcheck* layanan `backup` `unhealthy`, atau cadangan terakhir > 26 jam | 3.6 |
| Login ditolak beruntun | Lonjakan log akses `route="/v1/auth/login"` dengan `http_status=429` | 3.7 |

## 3. Penanganan

### 3.1 API tidak siap

1. `curl -s https://<domain>/v1/health/ready` dan lihat pemeriksaan mana yang bukan `ok`.
2. `database`: `docker compose ps postgres`, `docker compose logs --tail 100 postgres`. Periksa disk (3.4).
3. `object_store`: `docker compose logs --tail 100 objectstore objectstore-init`. Bucket harus ada dan identitas S3 aplikasi harus berhak atasnya.
4. `queue`: `docker compose logs --tail 100 redis`. Periksa `REDIS_PASSWORD` di `.env` sama dengan yang dipakai Redis.
5. Bila semua `ok` tetapi Caddy memberi 502: `docker compose logs --tail 100 caddy api`.
6. Setelah perbaikan: `docker compose up -d`, lalu periksa readiness lagi.

### 3.2 Antrian menumpuk

1. `docker compose ps worker` dan `docker compose logs --tail 200 worker`.
2. Worker mati atau macet: `docker compose restart worker`. Job yang terputus, atau yang gagal mengambil artefak atau snapshot karena galat jaringan, dicoba ulang dua kali oleh RQ (log `job dicoba ulang`, `code=transient`). Job ulang tidak menghitung ulang scan yang sudah selesai.
3. Beban memang tinggi: tambah worker dengan `docker compose up -d --scale worker=2`, selama CPU dan RAM VM cukup (NFR-3 disesuaikan dengan satu VM, KP-1).
4. Layanan `maintenance` menutup scan macet sebagai `failed` (`internal`, "scan melewati batas waktu"). Scan `running` dihitung sejak mulai dan ditutup setelah `CETERIS_STUCK_SCAN_MINUTES` (bawaan 90, di atas batas job 60 menit). Scan `queued` dihitung sejak dibuat dan ditutup setelah empat kali batas itu. Hasil worker yang selesai setelah penutupan dibuang (log `hasil dibuang`), tidak menimpa status.
5. Penilaian deret waktu memakai antrian dan aturan waktu yang sama. Galat tak terduga dicoba ulang selama jatah ulang RQ masih ada (log `job dicoba ulang`); berkas unggahan tetap tersimpan sampai status akhir. Setelah jatah habis, penilaian ditutup `failed` (`internal`, nama kelas galat) dan berkasnya dihapus. `maintenance` melaporkan `stuck_assessments_failed` dan `assessment_files_purged` di log `housekeeping selesai`.

### 3.3 Laju gagal scan

1. Kelompokkan kode: `ceteris_scans_failed_total` per `code`.
2. `input_contract` dan `unreadable` adalah data pengguna yang ditolak, bukan insiden. Bandingkan dengan KPI tingkat penolakan input (< 15%, `product.md` 6.2).
3. `artifact`: registry kosong atau versi `CETERIS_ARTIFACT_VERSION` tidak ada. Periksa `docker compose exec api python -m ceteris_server.registry list`, lalu pasang artefak ([release.md](release.md) bagian 5).
4. `snapshot`: object store tidak bisa dibaca worker (lihat 3.1 butir 3).
5. `internal`: cari `scan gagal` di `docker compose logs worker` berdasarkan `scan_id`, lalu laporkan sebagai bug dengan `trace_id`.

### 3.4 Disk hampir penuh

1. `df -h` dan `docker system df`.
2. Snapshot lama dihapus layanan `maintenance` setiap jam setelah `CETERIS_RETENTION_DAYS` hari. Pastikan layanan itu berjalan: `docker compose logs --tail 20 maintenance` harus memuat `housekeeping selesai`.
3. Log Docker dirotasi (10 MB × 5 per kontainer). Image lama dapat dibersihkan dengan `docker image prune`.
4. Jangan menghapus volume `postgres`, `redis`, atau `objectstore` secara manual.

### 3.5 Sertifikat TLS

`docker compose logs caddy | grep -i acme`. Port 80 dan 443 harus terbuka dari internet dan DNS `CETERIS_DOMAIN` harus menunjuk ke VM.

### 3.6 Cadangan gagal

Ikuti [backup-restore.md](backup-restore.md). Sampai cadangan berhasil lagi, jangan men-deploy rilis yang memuat migrasi *contract*.

### 3.7 Login ditolak beruntun

1. Hitung 429 per menit di log akses. Batas berlaku per email dan per IP dalam `CETERIS_LOGIN_WINDOW_SECONDS`.
2. Bila satu akun diserang, nonaktifkan sementara: `docker compose exec api python -m ceteris_server.auth disable-user --email <email>` (semua tokennya ikut dicabut).
3. Bila semua pengguna web tertahan, periksa bahwa web meneruskan `X-Forwarded-For` dan `CETERIS_EDGE_SUBNET` cocok dengan jaringan Compose: tanpa itu semua login web tampak dari satu IP.

## 4. Pemeliharaan rutin

| Tugas | Frekuensi | Perintah |
| --- | --- | --- |
| Periksa readiness dan `docker compose ps` | Harian | Lihat bagian 1 |
| Laporan KPI | Bulanan | `python -m ceteris_server.kpi --days 30` |
| Uji restore | Lihat [backup-restore.md](backup-restore.md) | — |
| Tinjau PR Dependabot | Mingguan | GitHub |
| Daftar akun aktif | Bulanan | `python -m ceteris_server.auth list-users` |
