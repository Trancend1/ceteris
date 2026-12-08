# ADR 0029: Paket keputusan pra-produksi R1 dan penambahan `/v1` Sprint E

- **Status:** Diterima **[K]**. KP-1 dan KP-3 sampai KP-8 serta empat penambahan kontrak disetujui pemilik repo 07/12/2026. KP-2 tetap **[T]**. Implementasi di branch `chore/sprint-e-production-debt` **[F]** (lihat bagian "Implementasi"). **Urutan diubah [ADR 0030](0030-fitur-dulu-produksi-di-sprint-akhir.md) 08/12/2026:** keputusan di sini tetap berlaku, tetapi paket deploy, rilis, dan operasi dijalankan di sprint akhir (Sprint I).
- **Tanggal:** 07/12/2026
- **Rilis terdampak:** R1 produksi, Sprint E–H (Phase 12–21)
- **Rujukan:** [production-readiness-plan.md](../production-readiness-plan.md) bagian 2 dan 3.4; [execution-plan.md](../execution-plan.md) bagian 4; ADR 0016 K2, K4, K5; ADR 0018; ADR 0019; ADR 0020; ADR 0026 K5, K6; ADR 0028 D-4; AC-6, AC-10; BR-60, BR-72

## Konteks

- G7 disetujui 07/12/2026: Web UI R1 selesai dan tervalidasi terhadap API tiruan **[F]**.
- Audit pasca-G7 menemukan bahwa paket deploy belum memuat web, belum ada jalur rilis, cadangan, retensi, metrik, maupun pembatasan login. Ada juga debt ketahanan di API dan worker **[F]** (`production-readiness-plan.md` bagian 2).
- Delapan keputusan (KP-1 sampai KP-8) dan empat penambahan kontrak `/v1` dibutuhkan sebelum debt itu bisa ditutup. Menurut AGENTS.md bagian 8, perubahan kontrak harus disetujui pemilik repo lebih dulu.

## Keputusan **[K]**

| ID | Keputusan | Alternatif yang ditolak |
| --- | --- | --- |
| KP-1 | Produksi R1 adalah **satu instans CSIS dengan Docker Compose di satu VM, ditambah satu VM staging**. ADR 0016 K2 (default self-host) tetap berlaku. Target NFR-3 disesuaikan dengan jumlah worker di satu VM (`architecture.md` 8) | Kubernetes/Helm: terlalu berat untuk satu instans. Hosted multi-tenant: butuh BR-72 dan isolasi tenant, di luar R1 |
| KP-2 | **[T] Masih terbuka:** domain, penyedia VM, lokasi data, operator, dan jaringan publik atau internal. Domain diatur `CETERIS_DOMAIN`, sehingga kode tidak bergantung pada jawabannya | — |
| KP-3 | Sebagian F-L09 ditarik ke R1 sebagai kebutuhan keamanan minimum: **batas login gagal** (per email dan per IP, Redis) serta **CLI siklus hidup akun** (`list-users`, `disable-user`, `enable-user`, `reset-password`; menonaktifkan akun atau mengganti kata sandi mencabut semua token). Umur token API bisa diatur (`CETERIS_API_TOKEN_TTL_DAYS`, bawaan 0 = sampai dicabut). RBAC, OIDC, dan audit log tetap R2 | Menunda ke R2: produksi terbuka terhadap tebakan kata sandi |
| KP-4 | Observabilitas minimum: readiness `GET /v1/health/ready`, log JSON di semua proses, `/metrics` Prometheus internal (tidak diteruskan Caddy), alert uptime dan disk. Grafana/Prometheus hanya *profile* opsional | Stack observabilitas penuh di R1 |
| KP-5 | Artefak model didistribusikan sebagai **bundel `.tar.gz` plus checksum SHA-256 di aset rilis GitHub**, lalu dipasang dengan `python -m ceteris_server.registry publish-bundle`, yang memeriksa checksum sebelum menjalankan gerbang BR-63 yang sama | Mount folder `./artifacts` di Compose: tidak terlacak dan tidak terverifikasi |
| KP-6 | `notebooks/` NB00–NB10 **dihapus dari rencana**. Riset reprodusibel lewat `python -m ceteris.*` dan run store; grup dependensi `notebook` tetap untuk eksplorasi lokal | Membuat notebook tanpa pemakai: dokumen ganda dari run store |
| KP-7 | Dependensi baru disetujui: `prometheus-client` (Apache-2.0, server), `clsx` dan `tailwind-merge` (MIT, web; menggantikan paket `cn`), restic (BSD-2-Clause, image operasi), Locust (MIT, grup `load`). `polars` dihapus karena tidak diimpor; `statsmodels` pindah ke extra `research` dan grup dev, sehingga keluar dari image produksi | Menulis pengganti sendiri |
| KP-8 | Retensi: **snapshot data mentah dihapus otomatis 30 hari** setelah scan dibuat, dan snapshot scan yang dihapus dihapus segera. Laporan, profil agregat, dan estimasi tetap disimpan (AC-6). Kebijakan ditampilkan di layar unggah. Diatur `CETERIS_RETENTION_DAYS` (0 mematikan penghapusan). BR-72 (24 jam) tetap hanya untuk mode hosted. RPO dan RTO **[T]** sampai uji restore pertama | Menyimpan snapshot tanpa batas waktu |

**Penambahan `/v1` (AC-10, non-merusak).** Field yang ada tidak berubah, versi tetap `/v1`, dan `ScanReport` tetap 1.0 (BR-60).

| Penambahan | Bentuk | Debt |
| --- | --- | --- |
| `DELETE /v1/scans/{id}` | 204. *Soft delete*: `deleted_at` diisi dan snapshot dihapus segera. Laporan agregat tetap di metadata store untuk audit, tetapi scan hilang dari semua endpoint (404) dan dari histori. Tidak ada tombol hapus di web R1 (sejalan dengan ADR 0026 K5). **Digantikan 08/12/2026 oleh [ADR 0032](0032-kelola-token-dan-hapus-scan-di-web.md) butir 2:** aksi hapus di halaman scan | U-1 |
| `ScanOut.dataset_name` | Nama dataset saat ini, sehingga ekspor tidak perlu tiga panggilan | U-3 |
| Kode galat scan `unreadable` | Berkas bukan CSV/Parquet yang sah (`ParserError`, `EmptyDataError`, `UnicodeDecodeError`, `ArrowInvalid`). `message` berisi nama kelas galat, `details` kosong karena teks galat pembaca bisa memuat nilai sel (AC-6). Scan lama dengan `internal` tetap dipetakan web | U-4 |
| `GET /v1/health/ready` | Tanpa token. 200 `{"status":"ready","checks":{…}}` atau 503 `not_ready`, dengan pemeriksaan basis data, object store, dan antrian | D-05 |

Penambahan yang mengikuti dari keputusan di atas, juga non-merusak: parameter opsional `limit` (1–500) dan `offset` pada `GET /v1/datasets`, `GET /v1/tokens`, dan `GET /v1/datasets/{id}/scans` (B-11; tanpa `limit` perilakunya sama seperti sebelumnya); respons 429 `rate_limited` di login (KP-3); 503 `unavailable` saat antrian mati ketika scan dibuat (B-04); 500 `internal` beramplop untuk galat tak terduga (B-02).

## Konsekuensi

- Skema: migrasi `0004` menambah enam indeks (B-07) dan dua kolom `scan` yang boleh kosong: `snapshot_purged_at` (retensi) dan `created_by` (KPI aktivasi, U-7). Migrasi produksi dijalankan layanan `migrate` dengan *advisory lock* Postgres, bukan oleh setiap proses (D-11).
- `CETERIS_ENV=production` menolak SQLite, Redis kosong, migrasi otomatis, dan rahasia pengembangan (D-03).
- Snapshot OpenAPI `tests/contracts/openapi_v1.json` diperbarui. Satu-satunya field wajib baru ada di respons (`ScanOut.dataset_name`), sehingga klien lama tidak rusak.
- KP-2 harus diputuskan sebelum Phase 19 (go-live). Staging dapat berjalan dengan domain sementara.

## Implementasi **[F]**

- Server: `api.py`, `services.py` (lapisan service, B-10), `worker.py`, `auth.py`, `ratelimit.py`, `metrics.py`, `kpi.py`, `manage.py`, `settings.py`, migrasi `0004_sprint_e.py`. Uji: `tests/test_server_sprint_e.py`.
- Deploy: `compose.yaml`, `docker/`, `web/Dockerfile`, `docs/self-host.md`, `docs/backup-restore.md`.
- Rilis: `docs/release.md`, `CHANGELOG.md`. Workflow `release.yml` dan `deploy.yml` ditulis di commit `261d9a4`, lalu dikeluarkan dari repo sampai Sprint I (ADR 0030 K3).
