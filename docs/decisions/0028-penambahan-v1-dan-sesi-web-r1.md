# ADR 0028: Penambahan non-merusak `/v1` dan sesi web untuk UI R1

- **Status:** Diterima **[K]** (keputusan pemilik repo D-1 sampai D-4, 05/12/2026). Implementasi di Phase 10–11. Sesi cookie dan BFF (butir 3) diimplementasikan 06/12/2026 di `web/` (`src/lib/session.ts`, `src/app/api/`, uji `web/e2e/session.spec.ts`) **[F]**. Daftar dan detail dataset diimplementasikan 05/12/2026 (`server/ceteris_server/api.py`, `tests/test_server_phase10.py`, snapshot `openapi_v1.json`) **[F]**. Umpan balik satu klik diimplementasikan 06/12/2026 (`api.py`, tabel `scan_feedback` lewat migrasi `0003`, `tests/test_server_phase11.py`) **[F]**. **08/12/2026:** butir D-1 ("`ScanSummary` tidak berubah") digantikan [ADR 0031](0031-histori-dan-perbandingan-di-web.md) K3 (field `status_reasons`); G2 tetap tidak dipakai.
- **Tanggal:** 05/12/2026
- **Rilis terdampak:** R1, Sprint D (Phase 10–11)
- **Rujukan:** [ADR 0026](0026-keputusan-desain-phase-9.md) K1, K2; [docs/design/ui-design.md](../design/ui-design.md) bagian 1 (K-12 sampai K-15), 3.2, 4.2, 4.4, 4.5, 4.6; [reviews/w4-kesesuaian.md](../design/reviews/w4-kesesuaian.md) W4-07; [reviews/w5-tinjauan.md](../design/reviews/w5-tinjauan.md) W5-K1, W5-K2, W5-K3, W5-K7; AC-10; BR-60, BR-65

## Konteks

- Kontrak `/v1` dibekukan di G5. Untuk dataset, kontrak hanya memuat `POST /v1/datasets` dan `GET /v1/datasets/{id}/scans` **[F]** (`tests/contracts/openapi_v1.json`).
- ADR 0026 memutuskan dua penambahan, yaitu daftar dan detail dataset (K1) serta umpan balik satu klik (K2). Bentuk, urutan, cakupan pengguna, dan idempotensinya belum ditetapkan.
- Tinjauan W5 menemukan empat hal **[F]**:
  - model `Dataset` tidak punya pemilik (`server/ceteris_server/db.py`);
  - lewat web, setiap scan membuat dataset baru;
  - cara token sesi dibawa belum ditetapkan, padahal route ekspor HTML berjalan di server Next.js;
  - `ScanSummary` tidak memuat flag OOD, sehingga interval di layar 04 tidak dapat memenuhi BR-65.

## Keputusan **[K]**

1. **D-1: `ScanSummary` tidak berubah.** Layar 04 hanya menampilkan tanggal, status eksekusi, status scan, versi model, dan tautan. ΔAUC, interval, dan grafik G2 tidak tampil di layar 04; angka dibaca di laporan, bersama flag OOD. Grafik G2 dikeluarkan dari R1.
2. **D-2: scan ulang untuk dataset yang sama.** Laporan (03) dan daftar scan (04) punya aksi "Scan baru untuk dataset ini" yang membuka `/?dataset={dataset_id}`. Di sana nama dataset dan kolom target diambil dari `GET /v1/datasets/{id}` dan dikunci, lalu `POST /v1/datasets` dilewati. Tidak ada endpoint baru selain butir 4.
3. **D-3: sesi web memakai cookie `httpOnly` dan BFF.**
   - Route login di server Next.js memanggil `POST /v1/auth/login` dan menyimpan token di cookie `httpOnly`, `Secure`, `SameSite=Strict`, yang kedaluwarsa bersama token (12 jam).
   - Panggilan peramban ke `/v1` diteruskan oleh server Next.js (*backend for frontend*), yang menambahkan header `Authorization`. Token tidak pernah tersedia bagi JavaScript klien.
   - Route ekspor HTML membaca cookie yang sama.
   - "Keluar" memanggil `POST /v1/auth/logout`, lalu menghapus cookie.
   - Parameter `lanjut` hanya menerima *path* relatif yang diawali `/` tetapi bukan `//`. Nilai lain diabaikan dan pengguna diarahkan ke `/`.
   - Kontrak `/v1` tidak berubah oleh butir ini.
4. **D-4: penambahan non-merusak `/v1`, cakupan instans.**

   | Endpoint | Bentuk | Aturan |
   | --- | --- | --- |
   | `GET /v1/datasets` | Daftar `DatasetOut` ditambah `last_scan_at` | Hanya dataset yang punya minimal satu scan; urut `last_scan_at` menurun; terlihat oleh semua akun di instans self-host; tanpa pagination, seperti daftar `/v1` lain (`GET /v1/tokens`) |
   | `GET /v1/datasets/{id}` | `DatasetOut` ditambah `last_scan_at` | 404 `not_found` bila tidak ada atau dihapus; `last_scan_at` kosong bila dataset belum punya scan |
   | `POST /v1/scans/{id}/feedback` | Badan `{"changed_decision": true\|false}` | Idempoten per (pengguna, scan): jawaban kedua mengganti yang pertama. 409 `not_ready` bila scan belum `done` |
   | `GET /v1/scans/{id}/feedback` | `{"changed_decision": bool, "answered_at": datetime}` milik pengguna saat ini | 404 `not_found` bila belum dijawab. UI memakainya untuk menyembunyikan tombol |

   - Penambahan ini tidak mengubah field yang ada, sehingga versi tetap `/v1`. `ScanReport` tetap 1.0 (BR-60).
   - OpenAPI di `tests/contracts/openapi_v1.json` diperbarui bersama uji kontrak di Phase 10 (dataset) dan Phase 11 (umpan balik).
   - Dataset tanpa scan (misalnya sisa unggah yang gagal) tidak muncul di daftar, sehingga `/dataset` tidak membuka dataset kosong (W5-K7).

## Konsekuensi

- Layar 04 lebih sederhana dan tidak bisa menyalahi BR-65 atau BR-62. Perbandingan angka antar-scan tetap di luar R1 (K-3).
- Phase 10 harus membangun route login, proksi BFF, dan pengelolaan cookie di Next.js. Akibatnya web UI R1 memerlukan server Next.js (sudah demikian karena K-9).
- Tabel umpan balik baru menyimpan `user_id`, `scan_id`, `changed_decision`, dan `answered_at`, dengan kunci unik (`user_id`, `scan_id`). Ini memerlukan migrasi Alembic di Phase 11.
- Karena cakupan instans, semua akun di satu instans melihat nama dataset satu sama lain. Ini konsisten dengan model self-host satu organisasi di R1 (ADR 0016). Cakupan per pengguna atau per tim ditinjau ulang bersama OIDC di R2.

## Alternatif yang ditimbang

- **`ScanSummary.ood_high`** (D-1). Ditolak: menambah perubahan kontrak demi angka yang sudah tersedia di laporan.
- **Select "dataset baru atau yang ada" di layar 01** (D-2). Tidak dipilih: pemilih menjadi panjang, dan risiko salah pilih dataset lebih tinggi daripada aksi dari konteks laporan.
- **Ekspor dibuat di klien sebagai Blob** (D-3). Ditolak: mengubah K-9, dan token tetap terpapar ke JavaScript.
- **Cakupan per pengguna** (D-4). Ditunda ke R2: memerlukan kolom pemilik dan migrasi, sementara R1 melayani satu organisasi per instans.
