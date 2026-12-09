# Changelog

Semua perubahan yang terlihat oleh operator atau pengguna dicatat di sini. Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/), dan versi mengikuti [docs/release.md](docs/release.md).

## [Belum dirilis]

### Ditambahkan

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

### Diubah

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
