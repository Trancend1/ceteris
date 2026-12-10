# Audit pasca-G7: evaluasi, register debt, dan rekomendasi stack

- **Status:** laporan audit, 07/12/2026.
  - Rencana sprint yang diturunkan dari audit ini ada di [execution-plan.md](execution-plan.md). Sejak 08/12/2026 ([ADR 0030](decisions/0030-fitur-dulu-produksi-di-sprint-akhir.md)), debt infrastruktur dan operasi dikerjakan di Sprint J (Phase 27–30; Sprint I dan Phase 24–27 sebelum [ADR 0033](decisions/0033-sprint-pemantapan-fitur-sebelum-produksi.md)), setelah fitur selesai dan dibekukan di G12. Nomor phase dan gerbang di bagian 2 (kolom "Fase") dan 3.4 mengikuti rencana 07/12/2026; pemetaannya ke rencana baru ada di bagian 2.8.
  - Rekomendasi KP-1 dan KP-3–KP-8 di bagian 3.4 diputuskan di [ADR 0029](decisions/0029-paket-keputusan-pra-produksi.md); KP-2 (domain dan VM) masih **[T]**.
  - Keadaan penutupan tiap butir debt ada di bagian 2.8.
  - Register debt di bagian 2 diperbarui saat butirnya ditutup (tanggal dan commit atau PR).
- **Tanggal:** 07/12/2026
- **Basis audit:** commit `f22364d` di `main` (G7 disetujui 07/12/2026), working tree bersih, tidak ada PR atau issue terbuka.
- **Rujukan:** [execution-plan.md](execution-plan.md), [product.md](product.md) 5–6, [architecture.md](architecture.md) 3, 6–10, [backlog/r1.md](backlog/r1.md), [self-host.md](self-host.md), [design/reviews/g7-paket.md](design/reviews/g7-paket.md), ADR 0016, 0018–0020, 0022–0028.

Penanda: **[F]** fakta terverifikasi · **[K]** keputusan · **[T]** terbuka. Rujukan kode ditulis `berkas:baris` pada commit di atas.

## Ringkasan

- **[F]** Sprint A–D (Phase 0–11, G1–G7) selesai sesuai rencana. Kode inti riset dan modul dampak matang: 250 uji lulus (cakupan `ceteris` 82,13%), semua uji wajib AGENTS.md bagian 6 ada, batasan AC-1–AC-12 terjaga, dan tidak ada TODO atau FIXME di kode.
- **[F]** R1 belum bisa dijalankan sebagai platform produksi. Masalah terbesarnya:
  1. **Web UI tidak ikut paket deploy.** Tidak ada Dockerfile web, tidak ada layanan `web` di `compose.yaml`, dan Caddy hanya meneruskan ke `api:8000` (`docker/caddy/Caddyfile:9`).
  2. **Tidak ada jalur rilis dan deploy.** Image tidak dipublikasikan, tidak ada lingkungan staging, dan tidak ada prosedur rollback.
  3. **Operasi belum ada.** Tidak ada readiness check, metrik, cadangan otomatis, retensi snapshot, atau pembatasan laju login.
  4. **Ada beberapa bug ketahanan backend.** Contohnya: `x-request-id` lebih dari 64 karakter menyebabkan 500 di Postgres, unggahan 500 MB ditampung di RAM, dan scan bisa macet di `running`.
- **[K usulan]** Tidak ada yang ditulis ulang. Rencana di `execution-plan.md` menambah empat sprint pengerasan:
  - **E:** stabilisasi R1, termasuk kesiapan produksi web;
  - **F:** paket deploy dan CI/CD;
  - **G:** operasi dan keamanan;
  - **H:** go-live dan uji pengguna R1.

  Sprint itu ditutup gerbang **G8–G11**. Fitur R2+ (gate CI, RBAC, OIDC, konektor) dan modul ekosistem Terusan tidak masuk.

  *Diubah 08/12/2026 (ADR 0030): sprint F–H di atas dipadatkan menjadi sprint terakhir rencana (Sprint J sejak ADR 0033), setelah pematangan R1, platform data intelligence, Control R2, dan pemantapan fitur platform.*

---

## 1. Evaluasi sprint sebelumnya

### 1.1 Status per sprint

| Sprint | Phase | Gerbang | Hasil **[F]** | Catatan evaluasi |
| --- | --- | --- | --- | --- |
| A Fondasi dan data riset | 0–2 | G1 12/11/2026 | Paket `ceteris` (14 modul, ±6.500 baris), run store, corruption engine, `dqprofile` v1 dibekukan | Kuat. Uji properti, determinisme, dan isolasi profil lengkap |
| B Bukti ilmiah R0 | 3–5 | G2, G3 14/11/2026, G4 14/11/2026 | Artefak `1.0.0`, H1a/H1b/H2b/H4/H5 lolos, H2 dan H3 gagal, epoch 0 ditutup | Hasil negatif dilaporkan jujur. **Risiko produk:** 86% scan epoch 0 `tidak_yakin` dan seluruh E4 OOD ([execution-plan.md](execution-plan.md) 5) |
| C Platform R1 | 6–8 | G5 15/11/2026 | API `/v1`, worker RQ, registry BR-63, login lokal, histori, Compose + Caddy, CI | Fungsional, tetapi masih bentuk "self-host kecil". Pembatasan laju login ditunda **[T]** (ADR 0020) |
| D Web UI R1 | 9–11 | G6 05/12/2026, G7 07/12/2026 | Layar 00–05, ekspor HTML, 11 spec Playwright, axe WCAG 2.1 A/AA | Uji memakai API tiruan dan `next dev`, bukan build produksi atau server asli (risiko 1, g7-paket) |

**Jalur sejajar.** Rencana analisis epoch 1 masih **draf, belum dibekukan** (`analysis-plan-epoch-1.md` baris 3). Akibatnya kriteria keluar R1, yaitu "5 ML engineer menjalankan scan … setelah epoch 1 ditutup" (`product.md` 5), belum bisa dicapai. Discovery ekosistem (ADR 0025 tahap 2: P-01, P-03, sisa P-08) juga belum dimulai.

### 1.2 Verifikasi yang dijalankan dalam audit ini (07/12/2026)

| Pemeriksaan | Hasil |
| --- | --- |
| `ruff check ceteris server tests` | **[F]** lulus |
| `ruff format --check ceteris server tests` di Windows | **[F]** 7 berkas "akan diformat ulang". Penyebabnya `core.autocrlf=true`, sedangkan `.gitattributes` hanya mengatur `*.sh`; di CI (Linux) lulus. Lihat Q-07 |
| `ruff check .` | **[F]** 107 galat, semuanya di `docs/design/wireframes/build_wireframes.py`, di luar path CI |
| `mypy` (strict) | **[F]** lulus, 29 berkas sumber |
| `pytest --cov=ceteris` (tanpa `integration`/`load`) | **[F]** 250 lulus, 2 tidak dipilih (`integration`, `load`), 0 gagal. Cakupan `ceteris` 82,13% (ambang NFR-11: 80%). Lihat bagian 1.3 |
| Web: `pnpm lint`, `pnpm typecheck`, `pnpm build` | **[F]** lulus. Build menghasilkan 11 rute, termasuk `/uji/grafik` |
| Web: `pnpm test:e2e` di Windows | **[F]** 59 lulus, 19 gagal dalam 24,1 menit. Hampir semuanya timeout 30 detik atau `toHaveURL` terhadap `next dev`. Run CI terakhir untuk commit yang sama (`ci` 47697383588, Linux) **lulus 78/78 dalam 2,8 menit**. Kegagalan lokal ini masalah lingkungan, bukan regresi produk. Akar masalahnya **[T]**, lihat Q-06 |
| Uji `integration` (Compose) dan `load` (NFR-1) | **Tidak dijalankan ulang** dalam audit ini. Bukti terakhirnya ADR 0020 (15/11/2026) |

### 1.3 Hasil uji otomatis

- **[F]** Cakupan `ceteris` 82,13%, tetapi tidak merata:
  - `validation` 42%;
  - `evaluate` 63%;
  - `experiment` 73%;
  - modul jalur scan (`scan`, `dqprofile`, `recovery`, `artifact`, `uncertainty`) 88–97%.

  Bagian yang tidak tercakup sebagian besar fungsi `main` dan laporan riset. Ini wajar untuk kode riset, tetapi menutupi fakta bahwa angka cakupan tidak ditegakkan CI (Q-01).
- **[F]** Cakupan `server/` tidak diukur sama sekali (`[tool.coverage.run] source = ["ceteris"]`).
- **[F]** pytest berjalan 26 menit 51 detik di mesin Windows audit, sejajar dengan Playwright. Waktu CI Linux tidak diukur ulang di audit ini.
- **[F]** Playwright: lihat baris e2e di bagian 1.2 dan Q-06.

---

## 2. Register debt dan gap

Prioritas:
- **P0:** menghalangi produksi.
- **P1:** wajib sebelum go-live.
- **P2:** wajib sebelum platform berjalan di produksi (G14 sejak ADR 0030; sebelumnya G11).
- **P3:** kebersihan.

Kolom "Fase" merujuk roadmap di bagian 4.

### 2.1 Pekerjaan R1 yang belum selesai

| ID | Gap | Bukti **[F]** | P | Fase |
| --- | --- | --- | --- | --- |
| U-1 | Soft delete scan (US2.1 butir 4) belum ada: kolom `deleted_at` ada, tetapi tidak ada endpoint atau kode yang mengisinya | `grep "deleted_at\s*="` di `server/` kosong | P2 | 13 |
| U-2 | Carry-forward G7 P-3: pengalihan login dibangun dari `request.url` di belakang proxy, belum diuji | g7-paket.md baris 42 | P1 | 14 |
| U-3 | Carry-forward G7 D-1: ekspor memanggil tiga endpoint, sehingga nama dataset bisa berbeda dari saat scan | g7-paket.md baris 43 | P3 | 13 |
| U-4 | Carry-forward W5-K4: CSV tak terbaca berakhir sebagai `internal`, bukan kode `unreadable` | ui-design.md baris 436 | P2 | 13 |
| U-5 | **Ditutup 09/12/2026** (branch `fix/g8-screen-reader`): uji pembaca layar manual dengan NVDA, temuan P2 ditutup, P3 dibawa ke depan | g7-paket.md risiko 2; [g8-uji-pembaca-layar.md](design/reviews/g8-uji-pembaca-layar.md) | P2 | 19 |
| U-6 | Uji 5 ML engineer (kriteria keluar R1) menunggu epoch 1 | ADR 0015; analysis-plan-epoch-1.md baris 3 | P2 | 21 |
| U-7 | Pengukuran KPI R1 (`product.md` 6.2: aktivasi, pemakaian berulang, tingkat OOD, penolakan input, north star) belum punya alat. Data umpan balik sudah tersimpan di `scan_feedback` | Tidak ada laporan atau kueri KPI di repo | P2 | 17 |

### 2.2 Gap produksi (infrastruktur dan deploy)

| ID | Gap | Bukti **[F]** | P | Fase |
| --- | --- | --- | --- | --- |
| D-01 | Web tidak ter-deploy: tidak ada `web/Dockerfile`, tidak ada `output: "standalone"`, layanan `web` tidak ada di Compose, dan Caddy hanya ke API | `compose.yaml:18-81`, `Caddyfile:9`, `web/next.config.ts` | **P0** | 15 |
| D-02 | Image tidak dipublikasikan; tidak ada tag rilis, staging, workflow deploy, atau rollback | `.github/workflows/ci.yml` hanya build lokal plus Trivy | **P0** | 16 |
| D-03 | Rahasia bawaan dev (`ceteris-dev`, `ceteris-dev-secret`) dipakai diam-diam bila `.env` tidak ada; `.env.example` tidak ada | `compose.yaml:8,13,23,44` | **P0** | 15 |
| D-04 | Cadangan hanya berupa kalimat di dokumen; tidak ada skrip, jadwal, atau uji restore | `self-host.md` "Retensi dan cadangan" | **P0** | 18 |
| D-05 | Tidak ada healthcheck untuk `api`, `worker`, dan `web`; `/v1/health` hanya liveness statis; tidak ada readiness | `compose.yaml:55-81`, `api.py:220-222` | P1 | 15 |
| D-06 | Redis tanpa volume dan kata sandi, sehingga job antre hilang saat restart | `compose.yaml:31-36` | P1 | 15 |
| D-07 | Header keamanan tidak ada: HSTS, CSP, `nosniff`, dan `frame-ancestors`; `X-Powered-By` Next aktif | `Caddyfile:4-10`, `next.config.ts` | P1 | 15 |
| D-08 | Dockerfile satu tahap: `uv` ikut ke image akhir, `chown -R` menggandakan layer `.venv`, base tidak dipin digest, `apt-get upgrade` tidak reprodusibel, tidak ada `HEALTHCHECK` | `docker/Dockerfile:2,13,18,28` | P1 | 15 |
| D-09 | Tag image pihak ketiga tidak dipin sampai patch atau digest (`postgres:16-alpine`, `redis:7-alpine`) | `compose.yaml:20,32` | P2 | 15 |
| D-10 | Uvicorn satu proses, tanpa `--proxy-headers` dan `--forwarded-allow-ips` | `docker/Dockerfile:32` | P1 | 15 |
| D-11 | Migrasi berjalan saat API **dan** worker mulai, tanpa kunci, sehingga dua proses berebut di setiap `up` | `worker.py:63`, `api.py:169` | P1 | 13 |
| D-12 | Tidak ada metrik, alert, atau log akses JSON (NFR-9 baru sebagian) | `logs.py:28`; grep `metrics` kosong | P1 | 17 |
| D-13 | Snapshot data mentah disimpan tanpa batas waktu dan tanpa job retensi | `self-host.md` "Retensi" | P1 | 18 |
| D-14 | Jalur distribusi artefak model ke server produksi manual: salin folder lalu CLI `publish`. Mount `./artifacts` di Compose tidak dipakai kode | `compose.yaml:60`; grep `/artifacts` di `server/` kosong | P1 | 16 |

### 2.3 Debt backend (kebenaran dan ketahanan)

| ID | Debt | Bukti **[F]** | P | Fase |
| --- | --- | --- | --- | --- |
| B-01 | **Bug:** `x-request-id` dari klien tidak divalidasi, lalu disimpan ke `scan.trace_id String(64)`, sehingga header panjang menghasilkan 500 di Postgres. SQLite di uji tidak menangkapnya | `api.py:181`, `db.py:84` | P1 | 13 |
| B-02 | Tidak ada penangan `Exception` umum: galat tak terduga keluar sebagai 500 teks polos tanpa amplop `{"error":…}` dan tanpa log `trace_id` | `api.py:187-205` | P1 | 13 |
| B-03 | Unggahan sampai 500 MB ditampung utuh di RAM, dan I/O sinkron (SQLAlchemy, minio) berjalan di event loop `async` | `api.py:418-431`, `api.py:328-347` | P1 | 13 |
| B-04 | Urutan tulis snapshot → DB → enqueue tanpa kompensasi: objek yatim bila DB gagal, dan scan `queued` selamanya bila enqueue gagal | `api.py:334-347` | P1 | 13 |
| B-05 | Job RQ tanpa `Retry` dan `failure_ttl`; `run_scan` tidak idempoten; tidak ada reaper untuk scan macet di `running` | `worker.py:101-121` | P1 | 13 |
| B-06 | `_CONTEXT` global per proses, sedangkan `rq worker` melakukan fork per job, sehingga migrasi dan pemeriksaan bucket kemungkinan berjalan per job. Uji memakai `SimpleWorker`. **[T]** belum diukur | `worker.py:53,70`; `tests/test_server.py:311` | P2 | 13 |
| B-07 | Tidak ada indeks pada FK dan `created_at` (`scan.dataset_id`, `finding.scan_id`, `api_token.user_id`) | migrasi `0001`–`0003` | P2 | 13 |
| B-08 | `create_engine` tanpa `pool_pre_ping` dan `pool_recycle` | `db.py:190` | P2 | 13 |
| B-09 | `current_user` diresolusi dua kali per permintaan, dan `last_used_at` ditulis di setiap permintaan (dua tulisan DB per GET) | `api.py:235,238`; `auth.py:126` | P2 | 13 |
| B-10 | Logika tulis di route handler (umpan balik, token, ringkasan dataset); `create_app` 236 baris. Tidak ada lapisan service | `api.py:167-403,439-465` | P2 | 13 |
| B-11 | Daftar tanpa paginasi (`/datasets`, `/tokens`, histori) | `api.py:258,288`; `history.py:149` | P3 | 13 |
| B-12 | Tabel `finding` dan `impact_estimate` ditulis tetapi tidak pernah dibaca server. Dipertahankan untuk audit (`architecture.md` 6.3); perlu dicatat, bukan dihapus | `worker.py:202-230` | P3 | 12 |

### 2.4 Debt keamanan

| ID | Debt | Bukti **[F]** | P | Fase |
| --- | --- | --- | --- | --- |
| S-01 | Tidak ada pembatasan laju atau lockout login. Argon2 mahal di CPU, sehingga endpoint login terbuka untuk brute force dan DoS. ADR 0020 menundanya ke R2 **[T]** | grep `rate.?limit` kosong | **P0** bila instans dapat dicapai dari internet; P1 bila hanya jaringan internal | 19 |
| S-02 | Siklus hidup pengguna tidak lengkap: tidak ada nonaktifkan akun, reset kata sandi, atau daftar pengguna (`disabled_at` dibaca tetapi tidak pernah diisi) | `auth.py:90,124,130-152` | P1 | 19 |
| S-03 | Token API tidak pernah kedaluwarsa, dan token yang dicabut tidak pernah dibersihkan | `auth.py:99` | P2 | 19 |
| S-04 | Identitas SeaweedFS berhak `Admin`; S3 dalam jaringan internal memakai teks polos | `docker/objectstore/entrypoint.sh:9`, `compose.yaml:14` | P2 | 15 |
| S-05 | Paket npm pihak ketiga `cn` menggantikan utilitas lokal standar shadcn (`clsx` + `tailwind-merge`), dipakai 21 berkas `components/ui` | `web/src/lib/utils.ts:1` | P2 | 14 |
| S-06 | Tidak ada Dependabot atau Renovate, secret scanning, maupun CODEOWNERS; action GitHub selain Trivy hanya dipin ke tag | `.github/` | P1 | 16 |

### 2.5 Debt web

| ID | Debt | Bukti **[F]** | P | Fase |
| --- | --- | --- | --- | --- |
| W-01 | Tidak ada `error.tsx`, `global-error.tsx`, `not-found.tsx`, atau `loading.tsx` | `find web/src/app` | P2 | 14 |
| W-02 | `CETERIS_API_URL` jatuh diam-diam ke `http://localhost:8000`; tidak ada validasi env | `web/src/lib/session.ts:50-52` | P1 | 14 |
| W-03 | Galat BFF ditelan tanpa log; tidak ada `instrumentation.ts` | `api/v1/[...path]/route.ts:43-48` | P2 | 14, 17 |
| W-04 | e2e berjalan di `next dev` dengan API tiruan; tidak ada e2e terhadap build produksi dan server asli | `playwright.config.ts:20,26` | P1 | 14 |
| W-05 | Token `--font-mono` menunjuk Geist Mono yang tidak dimuat, sehingga semua ID dan versi tidak tampil monospace | `globals.css:11`, `layout.tsx:10` | P3 | 14 |
| W-06 | Mode tema "Sistem" tidak bereaksi bila tema OS berubah setelah halaman dimuat | `lib/theme.ts:15-21` | P3 | 14 |
| W-07 | Polling pertama baru setelah 2 detik, sehingga laporan yang sudah selesai tetap menampilkan skeleton | `use-scan-polling.ts:149` | P3 | 14 |
| W-08 | Logika kecil terduplikasi: alias `ScanReport`, penanganan 401 di setiap loader, pemetaan galat 422, dan amplop galat di tiga berkas | Laporan audit web bagian 5 | P3 | 14 |
| W-09 | Uji statik "UI tidak menghitung status" berbasis regex, sehingga tidak menangkap impor ECharts langsung atau `Math.min(…, threshold)` | `e2e/static.spec.ts:23-38` | P3 | 14 |

### 2.6 Debt kualitas, CI, dan dokumen

| ID | Debt | Bukti **[F]** | P | Fase |
| --- | --- | --- | --- | --- |
| Q-01 | Gerbang cakupan 80% (NFR-11) tidak ditegakkan karena CI tidak menjalankan `--cov`; `server/` tidak diukur | `ci.yml:29`; `pyproject.toml:77-80` | P1 | 12 |
| Q-02 | Uji `integration` (Compose) dan `load` tidak pernah berjalan di CI | `pyproject.toml:69`; `ci.yml` | P1 | 12 (integrasi), 15 (`e2e-stack`) |
| Q-03 | `polars` dideklarasikan tetapi tidak pernah diimpor; `statsmodels` hanya dipakai `evaluate` (riset) tetapi ikut image produksi | grep impor | P2 | 12 |
| Q-04 | Helper terduplikasi: `artifact.learner_sha256` = `experiment.learner_spec_sha256`; `validation.sha256_file` ≈ `registry._sha256` | `artifact.py:83`, `experiment.py:71`, `validation.py:530`, `registry.py:96` | P3 | 12 |
| Q-05 | Versi `0.0.0` didefinisikan di dua tempat (`pyproject.toml`, `ceteris/__init__.py:3`); web `0.1.0`; tidak ada skema versi rilis atau CHANGELOG | — | P1 | 16 |
| Q-06 | Suite Playwright tidak andal di mesin pengembang Windows: 19 dari 78 uji gagal karena timeout terhadap `next dev`, sedangkan CI Linux lulus semua. Pengembang tidak bisa memercayai uji lokal | Audit ini, bagian 1.2 | P2 | 14 |
| T-01 | Dokumen basi: AGENTS.md bagian 1 ("tahap konsep", "rilis R0", "jangan membangun R1+"), `product.md` dan `architecture.md` bagian 1 ("belum ada kode"), dan `self-host.md` (Web UI "belum ada") | Baris pembuka tiap dokumen; `self-host.md:118` | P1 | 12 |
| T-02 | `architecture.md` 6.4 masih menulis `?format=json\|html`, padahal HTML mengembalikan 501 karena ekspor dibuat web (ADR 0026 K6). Bagian 10 tidak memuat `validation`, `e1.yaml`, `configs/registry/` | `architecture.md:196,312-326` | P2 | 12 |
| T-03 | `notebooks/` NB00–NB10 direncanakan (AGENTS.md 5, architecture 10) tetapi tidak ada. Riset berjalan lewat `python -m ceteris.*`, dan grup dependensi `notebook` tidak terpakai | `ls` | P3 | 12 (KP-6) |
| T-04 | 13 berkas di `.claude/` (agents, rules, skills) berukuran 0 byte sejak commit pertama | `find .claude -size 0` | P3 | 12 |
| T-05 | Tidak ada runbook operasi, panduan rilis, panduan restore, maupun dokumen arsitektur deployment produksi | — | P1 | 16–18 |
| Q-07 | `.gitattributes` tidak memaksa LF untuk `*.py`/`*.ts`, sehingga `ruff format --check` gagal di Windows dengan `autocrlf=true` | `.gitattributes`, `pyproject.toml` `line-ending = "lf"` | P3 | 12 |

### 2.7 Inkonsistensi dokumen ↔ kode

Sesuai AGENTS.md bagian 2, ini dilaporkan, bukan diselesaikan diam-diam.

1. `architecture.md` 6.4: `GET /scans/{id}/report?format=html` vs `api.py:362` yang mengembalikan 501. Keputusan yang berlaku adalah ADR 0026 K6, jadi dokumennya yang keliru.
2. `architecture.md` 10 dan AGENTS.md 5 menyebut `notebooks/` dan "hasil final lewat papermill", sedangkan repo tidak punya notebook. Perlu keputusan KP-6.
3. AGENTS.md 1 melarang membangun R1+, sedangkan R1 sudah dibangun dan G7 disetujui.
4. `architecture.md` 8 NFR-3 ("linear sampai 20 worker") tidak realistis untuk self-host satu VM (ADR 0020 K1). Perlu target yang sesuai bentuk deploy (KP-1).

### 2.8 Keadaan penutupan debt (07/12/2026)

Dikerjakan di working tree branch `chore/sprint-e-production-debt`, belum di-commit. Keputusan dasarnya [ADR 0029](decisions/0029-paket-keputusan-pra-produksi.md). Kolom "Bukti" menyebut uji atau berkas yang menunjukkan butir itu tertutup.

**[F] Tertutup dan diuji otomatis.** Verifikasi Python: ruff, `ruff format --check`, mypy (36 berkas), dan pytest 281 lulus dengan cakupan `ceteris` + `ceteris_server` 83,30% (≥ 80%). Uji debt ada di `tests/test_server_sprint_e.py`. Verifikasi web: `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm audit --prod` (tanpa kerentanan), `api:types` tanpa drift terhadap snapshot OpenAPI, dan Playwright 98/98.

| ID | Penutupan | Bukti |
| --- | --- | --- |
| U-1 | `DELETE /v1/scans/{id}` (*soft delete*); snapshot dihapus segera; worker melewati scan terhapus | `test_u1_*`, `test_b05_run_scan_is_idempotent_and_skips_deleted` |
| U-3 | `ScanOut.dataset_name` | `test_u3_*` |
| U-4 | Kode `unreadable`; `details` kosong agar nilai sel tidak masuk metadata store (AC-6) | `test_u4_*` |
| U-7 | `python -m ceteris_server.kpi`, hanya agregat; kolom `scan.created_by` untuk aktivasi | `test_u7_*` |
| B-01, B-02 | `x-request-id` divalidasi; galat tak terduga beramplop `{"error": …}` dengan `trace_id` | `test_b01_*`, `test_b02_*` |
| B-03 | Route unggah sinkron (threadpool); unggahan disalin per potongan ke berkas sementara | `test_b03_*` |
| B-04 | Kompensasi urutan tulis; penghapusan snapshot tahan galat koneksi | `test_b04_*` |
| B-05 | `Retry`, `failure_ttl`, job idempoten, reaper bersyarat (`running` dari `started_at`, `queued` 4× batas), galat infrastruktur saat mengambil input dicoba ulang | `test_b05_*` (lima uji) |
| B-06 | Konteks dibangun sekali di induk; anak fork membuang pool warisan | `test_b06_*` |
| B-07, B-08 | Migrasi `0004`: enam indeks; `pool_pre_ping` dan `pool_recycle` | `test_b07_*` |
| B-09 | `last_used_at` ditulis paling sering sekali per 5 menit | `test_b09_*` |
| B-10 | Lapisan `services.py`; route hanya memvalidasi dan membentuk respons | `server/ceteris_server/services.py` |
| B-11 | `limit`/`offset` (1–500) pada daftar | `test_b11_*`, snapshot OpenAPI |
| D-03 | `check_production` menolak SQLite, Redis kosong, `auto_migrate`, dan rahasia pengembangan; Compose memakai `${VAR:?}` | `test_d03_*` |
| D-05 | `GET /v1/health/ready` (basis data, object store, antrian) | `test_d05_*` |
| D-11 | Layanan `migrate` tunggal; `pg_advisory_xact_lock` di Postgres | `test_d11_*` (SQLite); kunci Postgres hanya di uji integrasi |
| D-13 | Retensi snapshot 30 hari (KP-8) lewat layanan `maintenance` | `test_d13_*` |
| D-14 | `registry publish-bundle` dengan checksum dan ekstraksi `filter="data"` | `test_d14_*` |
| S-01 | Batas login gagal per email dan per IP (memori atau Redis), 429 `rate_limited` | `test_s01_*` |
| S-02 | CLI `list-users`, `disable-user`, `enable-user`, `reset-password`; token dicabut saat nonaktif atau ganti sandi | `test_s02_*` |
| S-03 | `CETERIS_API_TOKEN_TTL_DAYS`; token kedaluwarsa dibersihkan housekeeping | `test_s03_*` |
| Q-01 | `pytest --cov` di CI, sumber `ceteris` + `ceteris_server`, `fail_under = 80` | `pyproject.toml`, `ci.yml` |
| Q-03, Q-04, Q-05 | `polars` dihapus, `statsmodels` hanya extra `research`; `ceteris/hashing.py`; versi tunggal 0.9.0 dari metadata paket | `pyproject.toml`, `uv.lock` |
| Q-07 | `.gitattributes` `* text=auto eol=lf` | `.gitattributes` |
| W-01 | `not-found`, `error`, `global-error`, dan `loading` (komponen `Empty`, `Skeleton`); halaman galat hanya menampilkan *digest* | `web/e2e/production.spec.ts` |
| W-02 | Env divalidasi di `lib/env.ts`; di produksi proses keluar bila `CETERIS_API_URL` hilang atau salah | `instrumentation.ts`, uji env |
| W-03 | Log JSON per permintaan dengan `x-request-id` yang diteruskan ke API; 503 BFF sendiri berkode `upstream_unreachable` | `lib/log.ts`, `lib/bff.ts` |
| W-04, Q-06 | Playwright terhadap build *standalone*; 98/98 lulus di Windows dalam 1,6 menit (sebelumnya 59/78 dalam 24 menit di `next dev`); jam tiruan polling dihentikan setelah muat | `playwright.config.ts`, `e2e/start-standalone.mjs` |
| W-05–W-07 | Geist Mono dimuat; tema "Sistem" mengikuti perubahan OS; polling pertama langsung | Uji e2e terkait |
| W-08 | Satu alias `ScanReport`, `expireOn401`, `fieldErrors`, `errorResponse`, `ExperimentalBand` bersama | Kode `web/src/lib` |
| W-09 | Uji statik menangkap perbandingan `interval_90`, *clamp* `Math.min`/`Math.max`, dan impor `echarts` di luar pembungkus | `e2e/static.spec.ts` |
| S-05 | Paket `cn` diganti `clsx` + `tailwind-merge` (MIT) | `web/src/lib/utils.ts`, lockfile |
| U-2 | Pengalihan di belakang proxy diuji dengan `x-forwarded-host`/`-proto` | `e2e/production.spec.ts` |
| U-3, U-4 (web) | Ekspor dan judul memakai `dataset_name`; `unreadable` dipetakan ke teks katalog tanpa `details` | Uji e2e ekspor dan galat scan |
| D-07 (web) | CSP dengan nonce per permintaan, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, tanpa `X-Powered-By` | `src/proxy.ts`, `lib/csp.ts`, `next.config.ts` |
| T-01–T-05 | AGENTS.md, `product.md`, `architecture.md`, `glossary.md`, `self-host.md` diperbarui; `.claude/` kosong dihapus; `release.md`, `runbook.md`, `security.md`, `backup-restore.md`, `CHANGELOG.md` ditulis | Dokumen terkait |

**[K] Dipertahankan.** B-12: tabel `finding` dan `impact_estimate` tetap ditulis untuk audit (`architecture.md` 6.3).

**[F] Ditulis, lalu diparkir sampai Sprint J (ADR 0030 K2, K3).** Docker tidak tersedia di mesin audit. Di CI PR #25, job `image` gagal karena digest base image tertinggal (Trivy menemukan CVE HIGH yang sudah ada perbaikannya) dan `web/Dockerfile` menyalin folder `public` yang tidak ada; job `integration` gagal karena `.env.example` belum ada. Kedua job dikeluarkan dari CI 08/12/2026. Ketiga masalah itu masuk deliverable Phase 27.

| ID | Yang ada | Yang belum terbukti |
| --- | --- | --- |
| D-01, D-07 | `web/Dockerfile` standalone, layanan `web`, rute Caddy, header keamanan dan CSP | Build image dan respons header nyata (job `e2e-stack` di CI) |
| D-06, D-08, D-09, D-10 | Redis AOF + kata sandi; Dockerfile multi-tahap dipin digest; image pihak ketiga dipin digest; `--proxy-headers` dan `WEB_CONCURRENCY` | Build dan jalan di CI |
| D-02 | `release.yml` (GHCR, SBOM) dan `deploy.yml` (SSH, readiness), ditulis di commit `261d9a4` lalu dikeluarkan dari repo | Dipulihkan dan dijalankan di Phase 28; butuh VM dan secret environment (KP-2) |
| Q-02 | `tests/load/locustfile.py`; job `integration` dan `e2e-stack` ditulis lalu dikeluarkan dari CI | Job dikembalikan di Phase 27; uji beban di Phase 29 |

**[T] Sebagian.**

| ID | Yang selesai | Sisa |
| --- | --- | --- |
| D-04 | Layanan `backup` (restic), `backup.sh`, `restore.sh`, `backup-restore.md` | Uji restore (*drill*) belum dilakukan |
| D-12 | `/metrics` internal, log akses JSON, aturan alert di `runbook.md` 2 | Kanal dan alat pengiriman alert belum ditetapkan |
| S-04 | Identitas S3 aplikasi bukan Admin | S3 dan filer internal tetap teks polos (dicatat di `security.md` 3) |
| S-06 | Action dipin SHA, CODEOWNERS | Dependabot dikeluarkan sampai Phase 28. *Secret scanning*, *branch protection*, dan *required reviewer* environment `production` diatur pemilik repo di GitHub (Phase 28) |
| — | `.env.example` disiapkan | **Ditambahkan 11/12/2026 [F]** (cabang `feat/g10-gate`, lebih awal dari Phase 27 atas permintaan pemilik repo): semua variabel `compose.yaml`, rahasia berpenanda `ceteris-dev`/`change-me`. Uji `cp .env.example .env` + `docker compose up` tetap di Phase 27 |

**[T] Butuh orang atau staging.** U-6 (uji 5 ML engineer, menunggu epoch 1; Phase 30), DAST terhadap staging (Phase 29), dan keputusan KP-2 (domain dan VM; Phase 28).

**Pemetaan ke rencana 08/12/2026.** Semua butir "Ditulis, lalu diparkir" dan "Sebagian" di atas dikerjakan di Sprint J: D-01, D-03 (`.env.example`), D-06–D-10, S-04, dan Q-02 di Phase 27; D-02, D-14 (rilis), dan S-06 di Phase 28; D-04, D-12, serta DAST dan beban di Phase 29.

**[T] Ditemukan saat penutupan.**
- FastAPI mengurai body multipart sebelum dependensi autentikasi, sehingga `POST /v1/scans` tanpa token mungkin menampung body sampai batas Caddy (520 MB) ke disk sementara sebelum menjawab 401. Belum diukur. Mitigasi yang mungkin: tolak lebih awal bila header `Authorization` tidak ada atau `Content-Length` melewati batas.
- Upsert umpan balik di Postgres (`INSERT … ON CONFLICT`) hanya diuji di SQLite. Jalur Postgres diuji oleh job integrasi.
- `(app)/loading.tsx` membuat `redirect()` dari halaman (bukan layout) menjadi pengalihan sisi klien, bukan 307. Uji lulus; hapus berkas itu bila 307 keras dibutuhkan.
- Rute `/uji/*` ikut build produksi dan hanya ditutup saat runtime oleh `CETERIS_TEST_ROUTES`, karena e2e berjalan terhadap build produksi. Butir Phase 14 "`/uji/grafik` tidak ada di build produksi" belum dipenuhi.
- CSP mengizinkan `style-src 'unsafe-inline'` untuk gaya inline React, Radix, dan ECharts.

---

## 3. Rekomendasi arsitektur dan tech stack

### 3.1 Prinsip

1. **Pertahankan yang berjalan.** Stack R1 sudah lolos G5–G7, punya lisensi permisif, dan punya ADR. Tidak ada komponen yang memerlukan penggantian. Perubahan berikut hanya penambahan atau pengerasan.
2. **Produksi = satu instans yang dioperasikan tim, bukan hosted multi-tenant.** ADR 0016 K2 (tanpa hosted) dan ADR 0020 K1 (tanpa Helm) tetap berlaku. Lihat KP-1.
3. **Tidak ada dependensi baru tanpa persetujuan.** Setiap usulan di 3.3 menyebut lisensi dan alternatif tanpa dependensi.

### 3.2 Arsitektur deploy sasaran

```text
Internet / jaringan CSIS
        │ 443 (TLS 1.2+, ACME, HSTS)
     ┌──▼───┐
     │Caddy │  /v1/*, /docs, /openapi.json → api:8000   ·   selain itu → web:3000
     └┬────┬┘
      │    │
 ┌────▼┐  ┌▼──────────┐       ┌──────────┐
 │ web │─►│ api (N=2) │──────►│ Postgres │◄── backup (pg_dump terjadwal → offsite)
 │ BFF │  └─────┬─────┘       └──────────┘
 └─────┘        │ enqueue           ▲
          ┌─────▼────┐  job   ┌─────┴────┐
          │  Redis   │───────►│ worker×M │──► SeaweedFS (snapshot, registry) ◄── backup
          │ AOF+auth │        └──────────┘
          └──────────┘
 migrate (one-shot, dijalankan sebelum api/worker)   ·   retention (job terjadwal)
```

- **Topologi [K usulan]:** Docker Compose di satu VM Linux untuk produksi, dan VM kedua dengan berkas Compose yang sama untuk staging. Alasannya, beban yang ditargetkan (tim internal, NFR-1 per scan) muat di satu VM, Compose sudah teruji di G5, dan Helm ditunda sampai ada kebutuhan (ADR 0020 K1).
- **Batas jaringan:** hanya Caddy yang membuka port. API dicapai langsung di `/v1` agar SDK/CLI dan token CI tetap bekerja (US1.1); peramban selalu lewat BFF Next.js (ADR 0028 K3).
- **Migrasi:** keluar dari proses `api` dan `worker` menjadi layanan `migrate` sekali jalan, dengan `pg_advisory_lock`. Migrasi berikutnya mengikuti pola *expand–contract* agar rollback ke tag sebelumnya aman.
- **Integrasi antarkomponen tetap:** web → API hanya lewat OpenAPI `/v1` yang dibekukan; API → worker lewat RQ; worker → registry hanya baca (AC-4). Penambahan endpoint (readiness, soft delete) bersifat non-merusak dan memperbarui snapshot OpenAPI (AC-10).
- **Database:** skema tetap. Migrasi `0004` hanya menambah indeks (B-07) dan, bila penambahan kontrak Phase 13 disetujui, kolom non-merusak. Tidak ada tabel R2 (`gate_policy`, `audit_log`) di rencana ini.

### 3.3 Evaluasi stack

| Lapisan | Sekarang | Rekomendasi | Justifikasi |
| --- | --- | --- | --- |
| Backend | FastAPI, SQLAlchemy 2, Alembic, Pydantic v2 | **Pertahankan** | Lolos kontrak G5 dan schemathesis. Masalahnya ada di pola pemakaian (B-01–B-10), bukan di kerangka |
| Driver Postgres | pg8000 (pure Python) | **Pertahankan**; tinjau ulang hanya bila NFR-2 gagal di uji beban Phase 18 | Latensi `/v1` belum terbukti bermasalah. Mengganti driver tanpa data ukur termasuk *overengineering* |
| Antrian | Redis + RQ | **Pertahankan**, tambah `Retry`, `failure_ttl`, reaper, AOF, dan kata sandi | Cukup untuk satu VM. Celery atau Kafka tidak diperlukan |
| Object store | SeaweedFS (ADR 0019) | **Pertahankan**, dengan identitas non-admin | Sudah teruji di G5 |
| Web | Next.js 16, React 19, shadcn/ui, ECharts, pnpm | **Pertahankan**; tambah `output: "standalone"`, Dockerfile, header, dan error boundary | Sesuai ADR 0003 dan 0028. Ganti paket `cn` dengan `clsx` + `tailwind-merge` (MIT, pola resmi shadcn), **butuh persetujuan** |
| Proxy dan TLS | Caddy 2.11 | **Pertahankan**; tambah rute web dan header keamanan | Pembatasan laju di Caddy butuh modul pihak ketiga, jadi dikerjakan di API memakai Redis yang sudah ada (tanpa dependensi baru) |
| Image | Satu image Python untuk API dan worker | **Pertahankan satu image** (ADR 0018), jadikan multi-stage | Pisahkan image API dan worker hanya bila ukuran yang diukur di Phase 14 menjadi masalah |
| Observabilitas | Log JSON di logger aplikasi | Log JSON di semua proses, rotasi log Docker, `/v1/health/ready`, metrik Prometheus (`prometheus-client`, Apache-2.0, **butuh persetujuan**), pemantau uptime eksternal | Tumpukan Prometheus + Grafana disediakan sebagai *profile* Compose opsional, bukan wajib (KP-4) |
| Cadangan | Tidak ada | `pg_dump` terjadwal (bawaan image Postgres) + salinan offsite terenkripsi (restic, BSD-2-Clause, alat operasi, **butuh persetujuan**) | Satu alat untuk dump DB dan volume object store; restore dapat diuji |
| CI/CD | GitHub Actions (test, security, image, web) | **Pertahankan**; tambah coverage, integrasi Compose, e2e full-stack, publikasi image ke GHCR saat tag, SBOM dari Trivy, Dependabot, dan deploy staging/produksi lewat GitHub Environments | Semuanya fitur bawaan GitHub atau alat yang sudah dipakai (Trivy); tanpa layanan baru |
| Uji | pytest, hypothesis, schemathesis, Playwright, axe | **Pertahankan**; Locust (MIT, sudah disebut `architecture.md` 10) untuk NFR-2 | Tidak perlu vitest: logika murni web kecil dan sudah diuji lewat Playwright |

### 3.4 Keputusan yang dibutuhkan dari pemilik repo

| ID | Keputusan **[T]** | Rekomendasi agent | Dibutuhkan sebelum |
| --- | --- | --- | --- |
| KP-1 | Bentuk produksi: satu instans CSIS di VM dengan Compose (+ staging), Kubernetes/Helm, atau hosted multi-tenant | Satu instans CSIS di VM dengan Compose, plus VM staging. Catat di ADR sebagai "self-host produksi"; ADR 0016 K2 tetap. Target NFR-3 disesuaikan ke jumlah worker di satu VM | Phase 14 |
| KP-2 | Domain, penyedia VM, lokasi data, dan siapa operatornya; jaringan publik atau internal saja | Subdomain di bawah domain CSIS, VM di lingkungan CSIS. Akses publik dengan TLS hanya bila S-01 sudah ditutup | Phase 19 (domain staging: Phase 15) |
| KP-3 | Menarik sebagian F-L09 (R2) ke depan: pembatasan laju login dan CLI siklus hidup pengguna. RBAC dan audit log tetap R2 | Ya. Ini kebutuhan keamanan minimum produksi, bukan fitur baru, dan ADR 0020 sudah menandainya **[T]** | Phase 18 |
| KP-4 | Kedalaman observabilitas | Minimum wajib: readiness, log JSON, metrik, alert uptime dan disk. Grafana sebagai *profile* opsional | Phase 16 |
| KP-5 | Distribusi artefak model ke produksi | Bundel artefak berversi (± 1,1 MB) plus checksum sebagai aset rilis GitHub, dipublikasikan ke registry lewat CLI yang sama (gate BR-63 tetap) | Phase 15 |
| KP-6 | `notebooks/` NB00–NB10: dibuat atau dihapus dari rencana | Hapus dari `architecture.md` 10 dan AGENTS.md 5. Riset sudah reprodusibel lewat `python -m` dan run store. Keputusan domain riset, bersama pembimbing | Phase 12 |
| KP-7 | Dependensi baru: `prometheus-client` (Apache-2.0), `clsx` + `tailwind-merge` (MIT), restic (BSD-2-Clause, alat operasi), Locust (MIT, dev) | Setujui; masing-masing menggantikan pekerjaan buatan sendiri | Fase pemakaiannya |
| KP-8 | Retensi snapshot pada instans produksi: berapa hari, dan apakah ditampilkan di layar unggah (analog BR-72) | Snapshot dihapus otomatis setelah N hari (N ditetapkan pemilik repo); estimasi dan profil agregat tetap (AC-6). Kebijakan tampil di layar unggah | Phase 17 |

---

## 4. Roadmap

Roadmap sprint yang disusun dari audit ini ada di [execution-plan.md](execution-plan.md):
- Sprint E–J, Phase 12–30, gerbang G8–G14 (urutan ADR 0030);
- hal terbuka KP-1–KP-8 di bagian 4;
- risiko di bagian 5;
- peta area kerja di bagian 6;
- penugasan track di bagian 7.

Dokumen ini hanya memuat bukti dan alasannya. Kolom "Fase" di bagian 2 merujuk nomor phase di sana.
