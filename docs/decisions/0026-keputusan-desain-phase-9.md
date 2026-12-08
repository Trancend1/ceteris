# ADR 0026: Keputusan desain Phase 9 sebelum G6

- **Status:** Diterima **[K]**. Diputuskan pemilik repo pada 04/12/2026. **08/12/2026:** K5 digantikan [ADR 0032](0032-kelola-token-dan-hapus-scan-di-web.md) (layar kelola token API di web).
- **Tanggal:** 04/12/2026
- **Rilis terdampak:** R1, Sprint D (Phase 9 desain, Phase 10–11 implementasi)
- **Rujukan:**
  - [docs/design/phase-9-plan.md](../design/phase-9-plan.md) bagian 3 dan 4 (celah C-1 sampai C-8, hal terbuka T-1 sampai T-11);
  - [docs/design/ui-design.md](../design/ui-design.md);
  - [ADR 0003](0003-web-ui-shadcn.md), [ADR 0021](0021-figma-manual-menggantikan-figcraft.md);
  - [backlog/r1.md](../backlog/r1.md) US1.3, US8.1;
  - kontrak `tests/contracts/openapi_v1.json` (dibekukan di G5).

## Konteks

- Rencana kerja Phase 9 mencatat sebelas hal terbuka yang harus diputuskan sebelum wireframe digambar dan sebelum G6.
- Lima hal (T-1 sampai T-5) berasal dari `ui-design.md` bagian 9.
- Satu hal (T-6) muncul karena ekspor HTML belum didesain. Endpoint `GET /v1/scans/{id}/report?format=html` saat ini mengembalikan 501 `not_implemented` **[F]** (`server/ceteris_server/api.py`, `get_report`).
- Dua hal (T-7, T-8) diperlukan agar Phase 10 bisa mulai.
- Tiga hal (T-9 sampai T-11) adalah hal terbuka 1, 2, dan 4 di ADR 0021.
- Nomor ADR 0020 sempat dipakai dua kali (C-8).

## Keputusan **[K]**

| # | Keputusan | Akibat |
| --- | --- | --- |
| K1 (T-1) | Tambah `GET /v1/datasets` dan `GET /v1/datasets/{id}` sebagai **penambahan non-merusak** pada `/v1` | Layar 04 bisa dicapai dari sidebar dan nama dataset bisa tampil. Implementasi di Phase 10, dengan pembaruan `openapi_v1.json` dan uji kontrak. Tidak ada endpoint atau field yang dihapus atau diubah artinya (NFR-10, AC-10) |
| K2 (T-2) | Tambah endpoint umpan balik untuk pertanyaan satu klik "apakah laporan ini mengubah keputusan Anda?" (US1.3 butir 5), sebagai penambahan non-merusak | Bentuk endpoint ditetapkan di Phase 11 dan dicatat di ADR implementasi. Jawaban disimpan tanpa data mentah (AC-6) |
| K3 (T-3) | Ukuran sampel probe dan jumlah baris **tidak ditampilkan** di UI R1 | `ScanReport` tetap di `schema_version` 1.0 selama epoch 1 berjalan |
| K4 (T-4) | Pita eksperimental **selalu tampil** di layar 04 selama klaim KL-02 dan KL-04 belum dibuka | `ScanSummary` tidak berubah |
| K5 (T-5) | Token API tetap dikelola lewat API (`POST`/`DELETE /v1/tokens`) di R1; tidak ada layar kelola token | Scope Phase 9 tidak bertambah. US8.1 butir 2 dipenuhi lewat API dan [self-host.md](../self-host.md) |
| K6 (T-6) | **Ekspor HTML dibuat oleh web UI (Next.js), bukan oleh API.** Satu route ekspor menghasilkan berkas HTML tunggal dari `ScanReport` yang sama. Grafik G1 dirender ECharts di sisi server sebagai SVG inline, sehingga aturan "semua grafik memakai ECharts" (ADR 0003) tetap dipenuhi. Kalimat kondisi, flag OOD, pita eksperimental, dan aturan tabel temuan berlaku sama seperti di layar laporan | Kontrak `/v1` **tidak berubah**: `?format=html` tetap mengembalikan 501, dan pesannya merujuk ekspor lewat web UI. US1.3 butir 1 direvisi bertanggal di backlog. Spesifikasi ekspor ditulis di `ui-design.md` (W1) |
| K7 (T-7) | Ikon memakai `lucide-react`; ikon Tabler di block `dashboard-01` diganti padanan lucide | Satu dependensi ikon |
| K8 (T-8) | Tema R1 memakai **tema bawaan shadcn/ui** (basis `neutral`), mode terang dan gelap, tanpa warna merek | Varian `Badge` status mengikuti `ui-design.md` K-1. Palet merek dapat menyusul tanpa mengubah struktur |
| K9 (T-9) | Kit shadcn/ui untuk Figma: **kit komunitas** yang lisensinya mengizinkan penggunaan komersial dan memakai nama komponen shadcn yang sama. Nama kit, versi, dan lisensinya dicatat di `docs/design/README.md` sebelum mulai menggambar | Menutup ADR 0021 hal terbuka 1 (kriteria). Pilihan kit konkret dicatat pemilik repo di README |
| K10 (T-10) | Salinan `.fig` **tidak disimpan** di repository; yang disimpan hanya tautan berkas Figma dan ekspor PNG/SVG | Menutup ADR 0021 hal terbuka 2 |
| K11 (T-11) | Desain Figma sebelum G6 tetap **wireframe low-fidelity** | Menutup ADR 0021 hal terbuka 4; `execution-plan.md` prinsip 3 tidak berubah |
| K12 (C-8) | ADR Figma dinomori ulang dari 0020 menjadi **0021**. Nomor 0020 tetap untuk ADR Phase 8, yang di-commit lebih dulu dan dirujuk kode, uji, konfigurasi, serta kontrak OpenAPI | Lima rujukan dokumen diperbarui. Kode dan kontrak tidak tersentuh |

## Konsekuensi

- Perubahan API dari K1 dan K2 **tidak dikerjakan di Phase 9**. Phase 9 hanya mendesain layar yang memakainya.
- Wireframe layar 03 memuat pertanyaan satu klik (K2). Layar 04 memuat pita eksperimental tetap (K4) dan dapat dibuka dari sidebar (K1).
- Kriteria selesai Phase 11 bertambah: ekspor HTML lulus uji yang sama dengan halaman laporan (BR-06, BR-35, BR-41–BR-45, BR-65).
- Hal terbuka 3 di ADR 0021 (Code Connect Figma) tetap diputuskan di G6.

## Alternatif yang ditimbang

| Hal | Alternatif | Alasan tidak dipilih |
| --- | --- | --- |
| T-1 | Menerima batasan tanpa daftar dataset | Menu "Daftar scan" tidak punya tujuan; nama dataset tidak bisa tampil |
| T-2 | Menunda pertanyaan satu klik | US1.3 butir 5 dan KPI north star tidak terpenuhi saat uji 5 ML engineer |
| T-3 | Menambah field ke `ScanReport` | Menaikkan `schema_version` selama epoch 1 berjalan |
| T-6 | Server membuat HTML statis tanpa grafik | Pemilik repo memilih ekspor dari web UI agar grafik ikut serta |
| T-6 | API mengalihkan (303) ke web UI | API menjadi bergantung pada lokasi web UI; kode server dan uji kontrak berubah |
| T-6 | Menghapus parameter `format` | Perubahan merusak yang menuntut `/v2` |
| T-8 | Palet merek sendiri | Menambah pekerjaan desain sebelum G6 tanpa manfaat bagi wireframe |
| C-8 | Mengganti nomor ADR Phase 8 | Menyentuh sekitar 25 rujukan, termasuk deskripsi di kontrak OpenAPI yang dibekukan |
