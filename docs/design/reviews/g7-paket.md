# Paket G7 dan serah-terima Phase 11

- **Tanggal:** 06/12/2026
- **Status:** **G7 disetujui 07/12/2026** oleh pemilik repo. Hanya pemilik repo yang menyetujui G7 (`execution-plan.md` prinsip 3).
- **PR:** #21, #22, dan #23, digabung ke `main` 07/12/2026.
- **Gerbang:** G7, "Web UI R1 (F-L02) selesai dan tervalidasi" (`product.md` 5.3). Gerbang terakhir rencana eksekusi.

## 1. Kriteria selesai Phase 11 dan buktinya

| Kriteria (`execution-plan.md` Phase 11) | Bukti | Keadaan |
| --- | --- | --- |
| Alur unggah → laporan lulus uji Playwright | `web/e2e/flow.spec.ts`, `polling.spec.ts`, `report.spec.ts`, `scan-list.spec.ts`, `export.spec.ts` terhadap API tiruan `e2e/mock-api.mjs` | **[F]** lulus 06/12/2026 |
| Tampil benar mulai lebar 390 px | Uji `390 px` di `flow.spec.ts` dan `report.spec.ts`: tanpa gulir horizontal, temuan menjadi kartu, aksi 44 px | **[F]** lulus |
| Dapat dinavigasi dengan papan ketik | Tautan "Lewati ke konten", `Tabs` dengan panah, `Popover` dan `Select` Radix; uji tab di `report.spec.ts` | **[F]** lulus |
| Tidak ada angka tanpa interval dan kalimat kondisi (BR-06) | Uji BR-06 di `report.spec.ts` (kartu ΔAUC dan kartu G1) dan `export.spec.ts` | **[F]** lulus |
| Keluaran sesuai `ScanReport`, label eksperimental bila berlaku (BR-35) | Fixture Contoh 2 kasus A, B, D, E dan Contoh 5 (`business-rules.md` 10); pita eksperimental hanya bila `experimental` | **[F]** lulus |
| UI tidak menghitung status, ambang, urutan, atau flag OOD | `web/e2e/static.spec.ts` memindai `src/` | **[F]** lulus |
| Kebijakan retensi di layar unggah bila hosted dibangun (BR-72) | Hosted tidak dibangun di R1 (ADR 0016) | Tidak berlaku |
| Tinjauan aksesibilitas | axe WCAG 2.1 A/AA pada layar 00–04 (terang dan gelap) dan ekspor (`a11y.spec.ts`); tinjauan kode subagent, bagian 2 | **[F]** lulus setelah perbaikan kontras |
| Tinjauan Critic | Bagian 2 | **[F]** selesai; F-1 sampai F-5 ditutup, dua hal *carry-forward* |

## 2. Tinjauan Critic dan aksesibilitas

Tinjauan kode oleh subagent Critic (06/12/2026) atas commit layar 00–02 dan *working tree* layar 03–05. Peninjau tidak menjalankan uji. Setiap temuan diperiksa ulang ke kode sebelum diperbaiki.

**Batasan keras: tidak ada pelanggaran [F].**

- UI tidak menghitung status, perbandingan ambang, urutan, atau flag OOD. Kartu OOD membaca `status.reasons`, dan `Math.min`/`Math.max` di `g1.ts` hanya mengatur rentang sumbu.
- Setiap ΔAUC tampil dengan interval dan kalimat kondisi, termasuk di ekspor. `tidak_yakin` tidak pernah menampilkan titik estimasi.
- Tidak ada "akurat" atau "terbukti" di kode, dan pita eksperimental tampil di layar dan di ekspor.
- Tidak ada XSS di ekspor, karena semua string melewati `escapeHtml`. `lanjut` disaring `safeNext`, dan token tidak pernah sampai ke peramban.

| ID | Temuan | Perbaikan | Keadaan |
| --- | --- | --- | --- |
| F-1 | Atribut `download` pada tautan ekspor membuat halaman galat (404/409/503) dan pengalihan login tersimpan sebagai berkas | Atribut dihapus. Keberhasilan tetap diunduh lewat `Content-Disposition: attachment` | Ditutup; uji di `report.spec.ts` |
| F-2 | Unggahan tidak dibatalkan saat formulir ditinggalkan, sehingga pengguna dipindahkan ke layar scan dari layar lain | Unggahan dibatalkan saat formulir dilepas, dan tidak ada `setState` atau navigasi setelahnya | Ditutup |
| F-3 | `announce` selalu aktif: membuka scan yang sudah `done` memindahkan fokus dan mengumumkan "Scan selesai". Live region dipasang sudah berisi teks | Pengumuman dan pemindahan fokus hanya bila status `queued`/`running` pernah terlihat. Satu live region tetap terpasang di 02 dan 03 | Ditutup; uji di `flow.spec.ts` dan `report.spec.ts` |
| F-4 | Fokus hilang saat "Batal" lenyap atau tombol halaman menjadi `disabled` | Fokus kembali ke "Mulai scan" setelah batal. Tombol halaman memakai `aria-disabled`, dan "Halaman x dari y" menjadi `role="status"` | Ditutup |
| F-5 | Laporan tanpa struktur judul: hanya `h1`, lalu `h3` di kartu temuan seluler | Judul `h2` untuk "Ringkasan", grafik G1, "Rincian", dan kartu umpan balik; judul kartu di layar 00–02 juga menjadi `h2` | Ditutup; uji di `report.spec.ts` |
| P-1 | `pageIndex` mungkin tidak direset saat dataset diganti | `key={dataset.id}` pada `ScanList` | Ditutup |
| P-2 | 409 berulang setelah `done` membuat polling laporan tidak berhenti | Paling banyak 5 kali (`REPORT_NOT_READY_RETRIES`), lalu tampil alert laporan | Ditutup |
| P-3 | Pengalihan dibangun dari `request.url`, yang di belakang reverse proxy bisa berupa origin internal | Belum diubah. Self-host R1 memakai Caddy yang meneruskan `Host`, tetapi hal ini belum diuji | *Carry-forward* |
| D-1 | Ekspor mengambil scan, laporan, dan dataset dengan tiga panggilan, sehingga nama dataset bisa berbeda dari saat scan | Di luar scope Phase 11; perlu field di `ScanOut` (perubahan kontrak `/v1`) | *Carry-forward* |

**Aksesibilitas otomatis [F]:** axe WCAG 2.1 A/AA tidak menemukan pelanggaran setelah dua perbaikan, yaitu nama `NavUser` (label-content-name-mismatch) dan kontras `Alert`/`Badge` destructive. Uji pembaca layar manual belum dilakukan (risiko 2).

## 3. Serah-terima (WORKFLOW.md bagian 8)

**Agent:** Lead Technical Orchestrator, dengan Backend Engineer dan Frontend Engineer sebagai penyusun. Tinjauan oleh subagent Critic.

**Track:** T2 (frontend), T3 (backend), T6 (QA), T7 (keamanan), T9 (gerbang).

**Scope:** Phase 11 menuju G7, dalam tiga PR bertumpuk:

1. `feat/phase-11-feedback-api`: `POST` dan `GET /v1/scans/{id}/feedback` (ADR 0028 K4), tabel `scan_feedback` (migrasi `0003`), snapshot OpenAPI.
2. `feat/phase-11-web-flow`: kerangka aplikasi, `NavUser` dengan pemilih tema, layar 00–02, katalog teks (`ui-design.md` 6.1).
3. `feat/phase-11-report`: layar 03–05, ekspor HTML, uji axe, paket ini.

**Yang berubah:** lihat [web/README.md](../../../web/README.md) (komponen, rute, variabel lingkungan) dan ADR 0028 (status umpan balik).

**Yang sengaja tidak diubah:**

- `ScanReport` tetap 1.0; definisi ΔAUC, ambang `T`, dan status tidak disentuh.
- Fitur R2+ (hosted, gate di UI, OIDC) tidak dibangun.
- Kode `unreadable` di worker (W5-K4) tetap *carry-forward*; UI memetakan galat pembacaan berkas ke teks "berkas tidak dapat dibaca".

**Revisi desain [K] 06/12/2026:**

- `Popover` "Nilai penuh" selalu tersedia di kartu ΔAUC (`ui-design.md` bagian 8), agar UI tidak membandingkan angka dengan `T`.
- Kontras `Alert` dan `Badge` destructive disesuaikan setelah diukur axe (`ui-design.md` bagian 7, W5-A5).
- Zona waktu ekspor diatur `CETERIS_EXPORT_TZ` (bawaan `Asia/Jakarta`) dan ditulis eksplisit di berkas.
- Tautan "Dokumentasi" di sidebar menuju `docs/self-host.md` di GitHub.

**Dependensi baru (disetujui pemilik repo 06/12/2026):** `@tanstack/react-table` (MIT) dan `@axe-core/playwright` (MPL-2.0, hanya dev). `pnpm audit --prod --audit-level=high` bersih.

**Risiko yang diketahui:**

1. Uji Playwright memakai API tiruan, bukan server FastAPI dan worker asli. Kontrak dijaga oleh tipe dari snapshot OpenAPI dan uji kontrak server, tetapi alur penuh terhadap Docker Compose belum diuji otomatis.
2. axe hanya menangkap sebagian masalah WCAG; belum ada uji dengan pembaca layar sungguhan.
3. Ekspor HTML merender G1 di server dengan ECharts SSR; tampilan cetak baru diperiksa di Chromium.

**Agent berikutnya:** Release Captain (pemilik repo) untuk G7.

**Langkah berikutnya:** Tinjau dan gabungkan tiga PR berurutan, jalankan alur di self-host ([docs/self-host.md](../../self-host.md)), lalu isi bagian 4.

## 4. Persetujuan G7

| Butir | Isian pemilik repo |
| --- | --- |
| G7 disetujui | **G7 disetujui 07/12/2026** |
| Catatan atau syarat | Tidak ada |

Setelah persetujuan, baris yang sama disalin ke `execution-plan.md` Phase 11.
