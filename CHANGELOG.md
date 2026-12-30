# Changelog

Semua perubahan yang terlihat oleh operator atau pengguna dicatat di sini. Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/), dan versi mengikuti [docs/release.md](docs/release.md).

## [Belum dirilis]

### Ditambahkan

- Layar "Kebijakan gate" (F-L06, Phase 26), dibuka dari daftar scan sebuah dataset: ambang, perlakuan data yang ditolak, alamat webhook, dan keputusan yang dikirim. Rahasia webhook tampil sekali. Viewer hanya membaca. Kontrak `/v1` tidak berubah.
- Tindak lanjut temuan (F-L26, F-L27, Phase 26): setiap temuan scan, temuan deret waktu terbaru, dan seri terlambat punya status, penanggung jawab, catatan, dan riwayat yang melekat ke dataset (BR-57). Layar baru "Tindak lanjut", kolom tindak lanjut di laporan scan dan penilaian dataset, dan jumlah tugas pengguna di sidebar. Pemberitahuan hanya di dalam aplikasi. **Catatan terbaca semua akun.**
- `/v1`: `GET /v1/followups`, `GET` dan `PATCH /v1/followups/{id}`, `GET /v1/followups/assignees`; tindakan audit `followup.update`. `ScanReport` dan `AssessmentReport` tidak berubah.
- Laporan KPI memuat bagian tindak lanjut yang ditangani dan ketepatan temuan, terpisah untuk deret waktu dan scan (BR-58).
- Migrasi `0011`: tabel `followup` dan `followup_event`, diisi dari scan dan penilaian selesai terbaru setiap dataset.
- Perubahan kolom antar-scan (F-L24, Phase 25): layar daftar scan menandai kolom baru, hilang, atau berubah terhadap scan pembanding, dengan angka sebelum dan sesudah (BR-68). Pergeseran proporsi kategori tidak terdeteksi.
- Tanda PII per kolom (F-L25, Phase 25): NIK, NPWP, email, dan nomor seluler dari pola isi; nama orang, alamat, dan tanggal lahir sebagai dugaan dari nama kolom (BR-77). Kolom bertanda tidak lagi mendapat angka sebaran. Kolom nominal berisi bilangan 9–12 digit berawalan 81–89 bisa ikut ditandai sebagai nomor telepon. Deteksi ini bantuan, bukan jaminan. Ekspor HTML scan lama tidak lagi menyebut kolom dengan persen kosong atau pencilan tertinggi, karena kolomnya belum diperiksa. **Scan lama tidak diperiksa ulang**, dan kuartil kolom sensitif yang sudah tersimpan tetap ada sampai scannya dihapus.
- `/v1`: `GET /v1/scans/{id}/drift`; `pii` di `GET /v1/scans/{id}/columns` dan `GET /v1/scans/{id}/explanation`. Nilai baru `version = c2` dan `stats_hidden = pii`: klien yang memvalidasi enum secara ketat perlu disesuaikan. `ScanReport` tetap 1.0, tanpa migrasi.
- Pemahaman data (F-L20–F-L22, Phase 24): laporan scan mendapat kartu "Mengapa hasilnya begini" (BR-66, ikut di ekspor HTML) dan tab "Kolom" berisi profil agregat per kolom (BR-18). Katalog di `/katalog` menggabungkan dataset scan dan deret waktu dengan pencarian, filter, dan **email pengunggah yang terlihat oleh semua akun** (BR-67); `/deret-waktu` dialihkan ke sana. Layar Token API menampilkan sesi web aktif dan bisa mengakhirinya.
- `/v1`: `GET /v1/scans/{id}/columns`, `GET /v1/scans/{id}/explanation`, `GET /v1/catalog`, dan `current` di `GET /v1/tokens`. `ScanReport` tetap 1.0.
- Migrasi `0010`: tabel `scan_column_profile`. Scan lama tidak dihitung ulang, jadi tab "Kolom" hanya terisi untuk scan baru.
- Peran dan audit log (F-L09, Phase 23): akun berperan `viewer`, `editor`, atau `admin`, dan setiap endpoint `/v1` menolak peran yang tidak berhak dengan `403 forbidden` (BR-74). `GET /v1/users`, `PATCH /v1/users/{id}`, dan `GET /v1/audit-events` khusus admin; `GET /v1/me` mendapat `role`. Tindakan penting tercatat di audit tanpa data mentah atau rahasia (BR-75), dan admin aktif terakhir tidak bisa dihilangkan (BR-76). Layar baru "Pengguna" dan "Audit"; viewer mendarat di katalog dataset.
- Migrasi `0009`: **semua akun yang ada menjadi `editor`** dan tetap bisa melakukan semua yang bisa dilakukan sebelumnya. Setelah memperbarui, tunjuk admin dengan `python -m ceteris_server.auth set-role --email … --role admin`. `create-user` menerima `--role`, dan `list-users` menampilkan kolom peran sebelum ID.
- Metrik `ceteris_gate_webhooks{status}`: webhook gate `sent`, `failed`, atau `blocked` dalam 24 jam terakhir.
- Gate CI dan kebijakan per dataset (F-L06, Phase 22): `POST /v1/gate/check` dan `GET /v1/gate/{id}` memberi keputusan `allow`, `warn`, `block`, atau `error` dengan alasan dan tautan laporan (BR-50–BR-52, BR-55, BR-56); `GET` dan `PUT /v1/datasets/{id}/gate-policy` mengatur ambang, perlakuan scan ditolak, dan webhook bertanda tangan HMAC. Perubahan kebijakan tercatat di audit (BR-54). Selama klaim interval belum dibuka, data `material` tetap `warn` (BR-51).
- CLI `ceteris gate periksa` untuk pipeline CI, dengan `--fail-mode warn|block` (BR-55) dan kode keluar 0, 1, 2, 3; contoh di `examples/ci/`. Hanya pustaka standar Python, tanpa dependensi baru.
- Migrasi `0008`: tabel `gate_policy`, `gate_run`, `audit_event`. Variabel `CETERIS_PUBLIC_URL` untuk tautan laporan di webhook, dan `CETERIS_WEBHOOK_ALLOW_PRIVATE` (bawaan mati) untuk mengizinkan webhook ke localhost atau alamat privat.
- Prioritizer dan simulator what-if (F-L08, F-L07, Phase 21): `GET /v1/scans/{id}/priorities` memberi temuan dalam urutan laporan dengan perkiraan effort (BR-46), dan `POST /v1/scans/{id}/simulate` menghitung estimasi untuk bagian temuan yang dianggap diperbaiki dari profil tersimpan (BR-47), berlabel "simulasi" dan tidak disimpan. Layar laporan mendapat kolom "Perkiraan effort" dengan filter dan tab "Simulasi". `ScanReport` tetap 1.0; tanpa migrasi.
- Komponen shadcn/ui `Slider` dan `ToggleGroup` (memakai paket `radix-ui` yang sudah ada).
- Layar daftar scan menjadi histori dataset: perbandingan scan selesai terbaru dengan scan selesai sebelumnya, grafik tren ΔAUC per versi model, serta ΔAUC, interval 90%, dan flag OOD di tabel (US2.1, [ADR 0031](docs/decisions/0031-histori-dan-perbandingan-di-web.md)). Selisih estimasi antar-scan tidak ditampilkan.
- Layar Token API di web: buat token dengan nama, teks token tampil sekali dengan tombol salin, dan cabut token dengan konfirmasi (US8.1 butir 2, [ADR 0032](docs/decisions/0032-kelola-token-dan-hapus-scan-di-web.md)). Token sesi web tidak ditampilkan.
- Aksi "Hapus scan" dengan konfirmasi di layar status dan laporan scan; setelah dihapus pengguna kembali ke daftar scan dataset, yang tetap terbuka walau dataset tidak punya scan lagi (U-1).
- `/v1`: field `status_reasons` pada `ScanSummary` dan `ScanPoint` di `GET /v1/datasets/{id}/scans` (penambahan non-merusak; `ScanReport` tetap 1.0).
- Impor ekspor deret waktu (F-L16, Phase 18, [ADR 0035](docs/decisions/0035-terusan-terpisah-impor-manual.md)): `POST /v1/assessments` menerima berkas halaman ekspor CSV satu dataset sumber beserta ID dataset, tanggal data, jeda rilis, pernyataan cakupan, dan frekuensi opsional; `GET /v1/assessments/{id}` dan `GET /v1/source-datasets/{dataset_id}/assessments` menampilkan jejak berkas (hash, jumlah baris) dan ringkasan seri tanpa nilai. Unggahan yang tak dikenali ditolak utuh dengan alasannya, dan berkas dihapus setelah dibaca. Penilaian seri menyusul di Phase 19.
- CLI `ceteris deret-waktu periksa <berkas…>` memeriksa berkas ekspor sebelum diunggah. Titik masuk `ceteris` pindah ke `ceteris.cli`; perintah `ceteris scan` tidak berubah.
- Migrasi `0005`: tabel `assessment`.
- Penilaian deret waktu (F-L17–F-L19, Phase 19): lonjakan, pergeseran level, pencilan antarwilayah, kesegaran, dan tingkat trust signal (`perlu_ditinjau`, `tanpa_temuan`, `tidak_dinilai`) beserta alasannya. Hasil berupa kontrak `AssessmentReport` 1.0 di `GET /v1/assessments/{id}/report`, berlabel eksperimental. Parameter masih nilai usulan G9.
- Layar deret waktu di web (F-L16–F-L19, Phase 20): katalog dataset yang sudah dinilai (`/deret-waktu`), penilaian satu dataset dengan alasan per seri (`/deret-waktu/{id}`), dan unggah data seri dengan pratinjau seri sebelum dikirim (`/deret-waktu/unggah`). Semua berlabel eksperimental. Sidebar dikelompokkan menjadi "Scan" dan "Deret waktu"; Token API pindah ke menu akun.
- `/v1`: `POST /v1/assessments/preview` (pratinjau tanpa menyimpan), `GET /v1/source-datasets`, dan `GET /v1/source-datasets/{dataset_id}`; isian opsional `dataset_name` pada `POST /v1/assessments`. Variabel `CETERIS_SOURCE_DATASET_URL` untuk tautan "Buka di sumber".
- Migrasi `0006`: kolom `assessment.source_dataset_name`.
- Dependensi web `react-day-picker` dan `date-fns` (MIT) untuk pemilih tanggal shadcn/ui.
- `AssessmentReport` 1.1 (G10): `parameters.shift_threshold` (pengali BR-92). Laporan 1.0 tetap terbaca. Setiap seri di `GET /v1/source-datasets/{dataset_id}` membawa `rule_version`, `parameters`, `first_period`, dan `last_period`.
- Variabel `CETERIS_PREVIEW_MAX_BYTES` (20 MB bawaan): pratinjau di atas batas ini ditolak `413 preview_too_large`, sementara unggahan tetap bisa dikirim. Migrasi `0007`: indeks `assessment.status`.

### Diubah

- Layar 08 (G10-24): tingkat `tanpa_temuan` tampil sebagai "Tanpa temuan terbaru", dan kolom jumlah temuan menjadi "Temuan (seluruh seri)". Kode tingkat dan kontrak tidak berubah.
- `AssessmentReport` 1.2 dan aturan `ts-0.2` (G10-27): seri berjarak tetap, misalnya sensus lima tahunan, dikenali dari 3 jarak terakhir (`series[].period_step`). Kesegaran dihitung dalam langkah itu, dan layar 08 menampilkan "Tahunan, tiap 5 tahun". Laporan 1.0 dan 1.1 tetap terbaca.
- Berkas ekspor dengan `unit` kosong tidak lagi ditolak: seri tanpa satuan dinilai, tampil sebagai "Tanpa satuan", tidak ikut pencilan antarwilayah, dan membawa sinyal `unit_missing`. Sel wajib kosong dilaporkan per berkas dan kolom, bukan per baris (G10-26).
- Penilaian per seri di katalog dan layar 08 memakai unggahan dengan tanggal data terbaru, lalu waktu unggah terbaru; unggahan berisi data lama tidak lagi menimpa seri yang lebih baru. `n_uploads` menghitung unggahan yang menyumbang seri, dan nama dataset diambil dari unggahan yang selesai (G10).
- ID dataset sumber harus diawali huruf atau angka dan tidak boleh `unggah`; nama dataset tanpa karakter kendali (422).
- Alasan penolakan unggahan tidak lagi mengutip isi sel (AC-6), dan observasi ganda yang bertentangan dilaporkan sekali per ID. Semua masukan kesegaran yang hilang kini dilaporkan, bukan hanya yang pertama.
- Worker penilaian tidak menghapus berkas unggahan sebelum status akhir tersimpan; galat tak terduga dicoba ulang selama jatah ulang masih ada.
- Web layar 07–09: galat HTTP tampil dengan kodenya, polling layar 08 mengikuti aturan layar 02 dengan pengumuman selesai, kartu di bawah 768 px, perbaikan aksesibilitas formulir unggah, dan tanggal data tidak lagi bergeser oleh zona waktu.
- `release_lag_days` pada `POST /v1/assessments` menjadi opsional, dan `source.release_lag_days` di respons boleh `null` (Phase 20, sesuai `ui-design.md` 4.12). Tanpa jeda rilis, kesegaran tampil `tidak_dinilai`.
- Urutan kerja: fitur dulu, kesiapan produksi di sprint terakhir ([ADR 0030](docs/decisions/0030-fitur-dulu-produksi-di-sprint-akhir.md)). Pengembangan berjalan lokal tanpa Docker ([docs/development.md](docs/development.md)).
- CI hanya menjalankan `test`, `security`, dan `web`. Job pemindaian image dan uji integrasi Compose, workflow rilis dan deploy, serta Dependabot dikeluarkan sampai Sprint J. Docker Compose dan image tetap di repo, tetapi tidak dirawat selama fase fitur.

## [0.9.0] - 07/12/2026

Rilis kandidat produksi pertama (Sprint E, [ADR 0029](docs/decisions/0029-paket-keputusan-pra-produksi.md)). Angka mode learned tetap eksperimental sampai G3 (BR-35).

### Ditambahkan

- `DELETE /v1/scans/{id}` (*soft delete*), `ScanOut.dataset_name`, kode galat scan `unreadable`, dan `GET /v1/health/ready`. Parameter `limit`/`offset` pada daftar.
- Batas login gagal per email dan per IP (429 `rate_limited`). CLI akun: `list-users`, `disable-user`, `enable-user`, `reset-password`. Umur token API opsional.
- `/metrics` Prometheus internal, log akses JSON, dan KPI produk (`python -m ceteris_server.kpi`).
- Layanan `migrate`, `maintenance` (retensi snapshot 30 hari, scan macet, token kedaluwarsa), `web`, dan `backup` (restic) di Docker Compose.
- Workflow rilis (GHCR, SBOM) dan deploy, Dependabot, dan CODEOWNERS.

### Diubah

- Unggahan disalin ke berkas sementara per potongan, bukan ditampung di memori. Galat tak terduga kini beramplop `{"error": …}`.
- Job scan dicoba ulang bila proses kerja mati atau galat jaringan terjadi saat mengambil artefak dan snapshot. Job ulang tidak menghitung ulang scan yang sudah selesai. Perubahan status scan bersyarat, sehingga worker dan penutup scan macet tidak saling menimpa.
- Galat `unreadable` hanya memuat nama kelas galat pembaca, tanpa teks yang bisa berisi nilai sel (AC-6).
- Web dibangun sebagai *standalone* dengan CSP, dan uji e2e berjalan terhadap build produksi.
- `statsmodels` tidak lagi ikut image produksi; `polars` dihapus.

### Perlu tindakan

- Jalankan migrasi `0004` lewat layanan `migrate` sebelum `api` dan `worker`.
- Isi `.env` dari `.env.example`. Dengan `CETERIS_ENV=production`, rahasia pengembangan ditolak.
