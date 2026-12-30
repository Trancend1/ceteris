# Desain Web UI R1 (F-L02)

- **Status:** **G6 disetujui 05/12/2026.** Paket dan baris persetujuan: [reviews/w6-paket-g6.md](reviews/w6-paket-g6.md). Phase 10–11 boleh dimulai; perubahan desain setelah G6 dicatat sebagai revisi dokumen ini (`execution-plan.md` prinsip 3).
- **Tanggal:** 15/11/2026; direvisi 04/12/2026 (paket W1 [phase-9-plan.md](phase-9-plan.md): C-1 sampai C-7, K-4 sampai K-11) dan 05/12/2026 (wireframe W3 dan temuan W4, [ADR 0027](../decisions/0027-wireframe-oleh-agent.md))
- **Scope:** F-L02 (unggah lewat web dan laporan HTML; US1.2, US1.3), ditambah layar masuk (F-L05, US8.1) dan daftar scan sederhana (bagian dari F-L03, keputusan K-3 di bawah).
- **Revisi Phase 15 (08/12/2026, disetujui pemilik repo):** layar 04 menjadi histori dataset dengan perbandingan dua scan dan tren ΔAUC (US2.1 penuh, F-L03; `execution-plan.md` Phase 15). Bagian yang berubah: 1 (K-3, K-12, K-16 sampai K-18), 3.1, 4.5, 5 (G3), 6.1, 8, dan 9.1. Keputusan dan alasannya: [ADR 0031](../decisions/0031-histori-dan-perbandingan-di-web.md).
- **Revisi Phase 16 (08/12/2026, disetujui pemilik repo):** layar 06 token API, aksi hapus scan, dan dataset tanpa scan (US8.1 butir 2, U-1; `execution-plan.md` Phase 16). Bagian yang berubah: 1 (K-8, K-19 sampai K-21), 3, 4.7, 4.8, 6.1, 8, dan 9.2. Keputusan dan alasannya: [ADR 0032](../decisions/0032-kelola-token-dan-hapus-scan-di-web.md).
- **Revisi Phase 17 (09/12/2026, [K] sejak G9 09/12/2026):** grup sidebar "Scan" dan "Deret waktu", layar 07 katalog dataset, layar 08 hasil penilaian dataset, dan layar 09 unggah data seri. Teks UI tidak menyebut nama sistem sumber (ADR 0035 K5) ([ADR 0034](../decisions/0034-discovery-ekosistem-phase-17.md) D-6, F-L16, F-L19, dan F-L22; jalur manual [ADR 0035](../decisions/0035-terusan-terpisah-impor-manual.md)). Bagian yang berubah: 3 dan 4.9–4.12. Disetujui di G9 ([g9-paket.md](reviews/g9-paket.md) G9-33–G9-37) dan boleh dikodekan sesuai urutan Phase 18–20.
- **Rujukan:** [execution-plan.md](../execution-plan.md) Phase 9; [backlog/r1.md](../backlog/r1.md); [ADR 0003](../decisions/0003-web-ui-shadcn.md); [ADR 0021](../decisions/0021-figma-manual-menggantikan-figcraft.md); kontrak `tests/contracts/scan_report_1.0.schema.json` dan `tests/contracts/openapi_v1.json`.

Dokumen ini adalah sumber kebenaran desain UI. Wireframe di `exports/` hanya lampiran. Aturan angka dan status tetap di `business-rules.md`; dokumen ini hanya mengatur cara menampilkannya.

- **Revisi Phase 23 (25/12/2026, disetujui pemilik repo):** layar 10 Pengguna dan 11 Audit untuk admin, aksi yang mengikuti peran, dan halaman awal viewer (F-L09, BR-74–BR-76; [phase23-usulan.md](reviews/phase23-usulan.md)). Bagian yang berubah: 1 (K-21), 3, 4.8, 4.9, serta 4.13–4.15.
- **Revisi Phase 24 (25/12/2026, disetujui pemilik repo):** kartu penjelasan dan tab "Kolom" di layar 03, katalog gabungan di `/katalog`, dan sesi web aktif di layar 06 (F-L20, F-L21, F-L22; BR-18, BR-66, BR-67; [phase24-usulan.md](reviews/phase24-usulan.md)). Bagian yang berubah: 1 (K-19, K-22), 3, 4.4, 4.6, 4.7, 4.9, 4.10, 4.15, 6.1, dan 8.
- **Revisi Phase 25 (29/12/2026, disetujui pemilik repo):** bagian "Perubahan kolom" di layar 04 dan tanda PII di tab "Kolom" layar 03 (F-L24, F-L25; BR-68, BR-77; [phase25-usulan.md](reviews/phase25-usulan.md)). Bagian yang berubah: 4.4, 4.5, 4.6, 6.1, dan 8.
- **Revisi Phase 26 (29/12/2026, disetujui pemilik repo):** layar 12 Tindak lanjut, panel tindak lanjut di layar 03 dan 08, dan jumlah tugas di sidebar (F-L26, F-L27; BR-57; [phase26-usulan.md](reviews/phase26-usulan.md)). Bagian yang berubah: 3, 4.4, 4.9, 4.11, 4.15, 4.16, 6.1, dan 8. PR kedua (31/12/2026): layar 13 Kebijakan gate (F-L06, US3.6; BR-50, BR-51, BR-54, BR-56), di bagian 3, 4.5, 4.15, 4.17, 6.1, dan 8.

## 1. Keputusan yang ditutup di Phase 9

K-1 sampai K-3 diputuskan pemilik repo pada 15/11/2026. K-4 sampai K-11 diputuskan pada 04/12/2026; alasan dan alternatifnya ada di [ADR 0026](../decisions/0026-keputusan-desain-phase-9.md).

| # | Keputusan **[K]** | Menutup |
| --- | --- | --- |
| K-1 | UI R1 hanya menampilkan **status scan** dari `ScanReport.status.value`. Label gate (Lolos, Ditahan) tidak ada di R1 dan diputuskan bersama F-L06 di R2, sehingga tidak ada pemetaan ke `allow`/`warn`/`block` (BR-50, BR-51) di UI R1. | ADR 0003 pedoman 7 |
| K-2 | ΔAUC tampil **tiga desimal dengan tanda eksplisit dan koma desimal**; tanggal DD/MM/YYYY; antarmuka R1 hanya berbahasa Indonesia. Rincian di bagian 6. | ADR 0003 pedoman 8 |
| K-3 | Histori masuk UI R1 sebagai **daftar scan sederhana** per dataset. Grafik tren dan perbandingan antar-scan (BR-62) tidak masuk UI R1. **Direvisi 08/12/2026 (Phase 15, ADR 0031):** layar 04 memuat perbandingan scan selesai terbaru dengan scan selesai sebelumnya dan grafik tren G3 per versi model (bagian 4.5, 5; K-16 sampai K-18). | Hal terbuka "tampilan histori" |
| K-4 | Daftar dataset tersedia lewat `GET /v1/datasets` dan `GET /v1/datasets/{id}` (penambahan non-merusak, dibangun di Phase 10). Layar 04 dapat dibuka dari sidebar, dan nama dataset tampil di laporan. | T-1 |
| K-5 | Laporan memuat pertanyaan satu klik "apakah laporan ini mengubah keputusan Anda?" yang disimpan lewat endpoint umpan balik baru (dibangun di Phase 11). | T-2 |
| K-6 | Ukuran sampel probe dan jumlah baris tidak tampil di UI R1; `ScanReport` tetap 1.0. | T-3 |
| K-7 | Pita eksperimental selalu tampil di layar 04 selama KL-02 dan KL-04 belum dibuka. | T-4 |
| K-8 | Token API dikelola lewat API di R1; tidak ada layar kelola token. **Digantikan 08/12/2026 oleh K-19 ([ADR 0032](../decisions/0032-kelola-token-dan-hapus-scan-di-web.md)):** layar 06 Token API. | T-5 |
| K-9 | Ekspor HTML dibuat oleh web UI: satu route menghasilkan berkas HTML tunggal dari `ScanReport` yang sama, dengan G1 dirender ECharts di sisi server sebagai SVG inline. `?format=html` di API tetap 501. | T-6 |
| K-10 | Ikon `lucide-react`; tema bawaan shadcn/ui (basis `neutral`, terang dan gelap) tanpa warna merek di R1. | T-7, T-8 |
| K-11 | Desain Figma sebelum G6 tetap wireframe low-fidelity, memakai kit komunitas shadcn/ui berlisensi jelas; `.fig` tidak disimpan di repository. Wireframe kemudian digambar agent sebagai SVG (ADR 0027). | T-9, T-10, T-11 (ADR 0021 hal terbuka 1, 2, 4) |
| K-12 | Layar 04 tanpa ΔAUC, interval, dan G2; `ScanSummary` tidak berubah (D-1, [ADR 0028](../decisions/0028-penambahan-v1-dan-sesi-web-r1.md)). **Direvisi 08/12/2026 (K-18, ADR 0031):** `ScanSummary` mendapat `status_reasons`, sehingga layar 04 menampilkan ΔAUC dan interval bersama flag OOD (BR-65). G2 tetap tidak dipakai. | W4-07, W5-L7 |
| K-13 | Aksi "Scan baru untuk dataset ini" di 03 dan 04 membuka `/?dataset={id}` dengan nama dan target terkunci (D-2). | W5-K1 |
| K-14 | Sesi web memakai cookie `httpOnly` dan proksi BFF Next.js; `lanjut` hanya *path* relatif (D-3). | W5-K3 |
| K-15 | Penambahan `/v1`: daftar dan detail dataset (cakupan instans, urut scan terakhir, tanpa dataset kosong) serta umpan balik idempoten per pengguna per scan (D-4). | W5-K2, W5-K7 |
| K-16 | `Comparison.delta_change` tidak ditampilkan di web; kedua estimasi tampil berdampingan dengan interval dan flag OOD, ditambah perubahan status, tanpa kata arah (D-5, [ADR 0031](../decisions/0031-histori-dan-perbandingan-di-web.md)). | BR-64 |
| K-17 | Pasangan yang dibandingkan adalah scan selesai terbaru dan scan selesai sebelumnya, dari `comparison` yang sudah ada; tanpa endpoint baru (D-6). | US2.1 |
| K-18 | Penambahan non-merusak `/v1`: `ScanSummary.status_reasons` dan `ScanPoint.status_reasons` (D-7). `ScanReport` tetap 1.0. | BR-65, K-12 |
| K-19 | Layar 06 Token API: buat, lihat sekali, dan cabut token API; hanya `kind = api` yang tampil (D-8, [ADR 0032](../decisions/0032-kelola-token-dan-hapus-scan-di-web.md)). **Direvisi 25/12/2026 oleh K-22:** sesi web tampil di bagian tersendiri. | US8.1, K-8 |
| K-20 | Aksi "Hapus scan" hanya di `SiteHeader` layar 02 dan 03, dengan `AlertDialog` (D-9). | U-1 |
| K-21 | Semua akun di instans boleh menghapus scan, sesuai API; izin per pengguna menunggu RBAC Phase 23 (D-10). **Direvisi 25/12/2026 (Phase 23, BR-74):** editor dan admin boleh menghapus scan siapa pun; viewer tidak. | U-1, ADR 0028 D-4 |
| K-22 | Layar 06 punya bagian "Sesi web aktif": pengguna melihat dan mengakhiri sesinya sendiri. Sesi yang sedang dipakai hanya diakhiri lewat "Keluar". | US8.6, K-19 |

Label status di UI (K-1):

| `status.value` | Label | Ikon (lucide) | Gaya `Badge` |
| --- | --- | --- | --- |
| `material` | Material | `triangle-alert` | `destructive` |
| `tidak_material` | Tidak material | `circle-check` | `secondary` |
| `tidak_yakin` | Tidak yakin | `circle-help` | `outline`, garis putus-putus |

Status tidak pernah dibedakan hanya dengan warna: ikon dan teks selalu tampil bersama (ADR 0003 pedoman 6).

## 2. Alur pengguna

```text
00 Masuk ──► 01 Unggah ──► 02 Status scan ──► 03 Laporan ──► 04 Daftar scan
              ▲   │ 413/415      │ failed          │    │            │
              │   └─ tetap di 01 │ (input_contract │    └─► 05 Ekspor HTML
              └──────────────────┘  dan galat lain)└──────────────────┘
              (unggah ulang)                          (buka laporan lain)
```

1. Pengguna masuk dengan akun lokal (`POST /v1/auth/login`).
2. Di layar unggah, pengguna memilih berkas CSV atau Parquet, mengisi nama dataset dan kolom target, lalu memulai scan (`POST /v1/datasets`, lalu `POST /v1/scans`). Di tahap ini API hanya menolak format (415) dan ukuran (413) **[F]** (`server/ceteris_server/api.py`, `create_scan`).
3. Layar status melakukan polling `GET /v1/scans/{id}` (bagian 4.3) sampai `done` atau `failed`. **Penolakan kontrak input BR-10 dan BR-11 terjadi di worker**, sehingga muncul di sini sebagai `failed` dengan `error.code = input_contract` **[F]** (`server/ceteris_server/worker.py`).
4. Saat `done`, laporan terbuka (`GET /v1/scans/{id}/report`). Saat `failed`, alasan ditampilkan dan pengguna bisa kembali ke unggah.
5. Dari laporan, pengguna bisa membuka daftar scan dataset yang sama (`GET /v1/datasets/{id}/scans`) atau mengunduh ekspor HTML (bagian 4.6). Daftar scan juga bisa dibuka dari sidebar (K-4).

## 3. Arsitektur informasi

| Rute | Layar | Sumber data |
| --- | --- | --- |
| `/masuk` | 00 Masuk | `POST /v1/auth/login` |
| `/` | 01 Unggah (halaman awal setelah masuk) | `POST /v1/datasets`, `POST /v1/scans` |
| `/scan/{scan_id}` | 02 Status scan, lalu 03 Laporan saat `done` | `GET /v1/scans/{id}`, `GET /v1/scans/{id}/report` |
| `/dataset` | 04 Daftar scan untuk dataset terbaru, dengan pemilih dataset | `GET /v1/datasets` (K-4), lalu `GET /v1/datasets/{id}/scans` |
| `/dataset/{dataset_id}` | 04 Daftar scan | `GET /v1/datasets/{id}` (K-4), `GET /v1/datasets/{id}/scans` |
| `/scan/{scan_id}/ekspor` | 05 Ekspor HTML (unduhan berkas, bukan layar) | `GET /v1/scans/{id}/report`, `GET /v1/datasets/{id}` |
| `/token` (revisi Phase 16 dan 24) | 06 Token API dan sesi web aktif | `GET`/`POST /v1/tokens`, `DELETE /v1/tokens/{id}` |
| `/katalog` (Phase 24; semula `/deret-waktu`) | 07 Katalog dataset: scan dan deret waktu | `GET /v1/catalog` |
| `/deret-waktu` | Dialihkan ke `/katalog?jenis=deret-waktu` dengan filter yang sama | — |
| `/deret-waktu/{dataset_id}` (Phase 17) | 08 Hasil penilaian dataset | Penilaian terbaru per seri dari semua `AssessmentReport` dataset itu (ADR 0035 K4) |
| `/deret-waktu/unggah` (Phase 17) | 09 Unggah data seri | Endpoint unggah penilaian `/v1` baru (dirancang di Phase 18; `architecture.md` 6.6) |
| `/pengguna` | 10 Pengguna (admin, Phase 23) | `GET /v1/users`, `PATCH /v1/users/{id}` |
| `/audit` | 11 Audit (admin, Phase 23) | `GET /v1/audit-events` |
| `/tindak-lanjut` (Phase 26) | 12 Tindak lanjut temuan | `GET /v1/followups`, `GET`/`PATCH /v1/followups/{id}`, `GET /v1/followups/assignees` |
| `/dataset/{dataset_id}/kebijakan-gate` (Phase 26) | 13 Kebijakan gate | `GET`/`PUT /v1/datasets/{id}/gate-policy`, `GET /v1/datasets/{id}` |

Lebar minimum 390 px; di bawah 768 px sidebar menjadi `Sheet` (perilaku bawaan komponen `sidebar`) dan tabel berubah menjadi kartu bertumpuk.

### 3.1 Template shadcn yang menjadi dasar **[K]**

Arahan pemilik repo 15/11/2026: desain mengikuti template (block) resmi shadcn/ui, lalu disesuaikan dengan Ceteris. Block diperiksa di registry `@shadcn` (gaya `new-york-v4`) lewat MCP shadcn.

| Layar | Block dasar | Bagian block yang dipakai |
| --- | --- | --- |
| 00 Masuk | `login-03` | Latar `bg-muted`, merek di atas kartu, `Card` dengan `CardHeader` rata tengah, `FieldGroup` |
| 01–04 | `dashboard-01` | `SidebarProvider`, `AppSidebar variant="inset"`, `SidebarInset`, `SiteHeader`, `SectionCards`, kartu grafik, `DataTable` |

Kerangka aplikasi (dari `dashboard-01`):

- **Sidebar** (`inset`, bisa dilipat): `SidebarHeader` berisi merek; `NavMain` dengan tombol utama "Scan baru" (menggantikan "Quick Create") dan butir "Daftar scan" (ke `/dataset`, K-4). Butir "Laporan scan" dibuang karena laporan selalu dibuka dari daftar scan atau dari layar status; `NavSecondary` berisi "Dokumentasi"; `SidebarFooter` berisi `NavUser` (hanya email dari `GET /v1/me`, karena `MeOut` tidak memuat nama; menu "Tema" dan "Keluar").
- **SiteHeader**: `SidebarTrigger`, `Separator`, judul halaman, dan aksi halaman di kanan.
- **Isi**: kolom `gap-6` dengan urutan pita, `SectionCards`, kartu grafik, lalu `Tabs` dan `DataTable`.

Penyesuaian terhadap block (yang dibuang atau diganti):

| Bagian block | Perlakuan di Ceteris | Alasan |
| --- | --- | --- |
| `ChartAreaInteractive` dan komponen `chart` (Recharts) | Diganti kartu grafik berisi `<CeterisChart>` (ECharts) | ADR 0003: komponen `chart` shadcn tidak dipakai |
| Seret-lepas baris (`@dnd-kit`), `Checkbox` pilih baris, "Customize columns", "Add section", `Drawer` rincian baris | Dibuang | Urutan temuan dari API tidak boleh diubah (BR-43); UI hanya menampilkan |
| Pengurutan kolom `DataTable` | Dimatikan di tabel temuan | BR-43 |
| Pagination `DataTable` | Dipakai di daftar scan; tidak dipakai di tabel temuan (paling banyak lima baris) | Jumlah baris |
| Lencana tren dan teks "Trending up" di `SectionCards` | Diganti `Badge` status dan flag OOD; kaki kartu memuat interval dan kalimat kondisi. Di layar 04 (revisi Phase 15) kartu perbandingan juga tanpa panah naik/turun dan tanpa kata "membaik" atau "memburuk" | Tidak ada klaim tren di register klaim (BR-64, K-16); BR-06, BR-65 |
| `NavDocuments`, tombol kotak masuk, tautan GitHub | Dibuang | Tidak ada padanan fitur di R1 |
| Tombol masuk Apple/Google, `FieldSeparator`, tautan daftar, "Forgot password" di `login-03` | Dibuang | R1 hanya akun lokal buatan operator; OIDC di R2 (ADR 0016 K4) |
| Ikon `@tabler/icons-react` | **[K]** diganti `lucide-react` (pustaka ikon bawaan shadcn; K-10) | Menghindari dependensi ikon kedua |
| `Tabs` di atas tabel | Dipakai: "Temuan", "Peringatan input" (dengan lencana jumlah), "Keterangan model" | Pola block yang sama; lencana jumlah menjaga peringatan tetap terlihat |

Block untuk grafik (`chart-*`) tidak dipakai sama sekali (ADR 0003). Tidak ada block resmi untuk unggah berkas atau status proses; layar 01 dan 02 memakai kerangka `dashboard-01` dengan `Card` dan `FieldGroup` seperti pola formulir di `login-03`.

### 3.2 Keadaan lintas layar

Berlaku di semua layar setelah masuk. Teksnya ada di katalog teks (bagian 6.1).

| Keadaan | Pemicu | Tampilan dan perilaku |
| --- | --- | --- |
| Sesi web (K-14) | Masuk dan setiap panggilan `/v1` | Route login Next.js menyimpan token di cookie `httpOnly`, `Secure`, `SameSite=Strict`; peramban memanggil `/v1` lewat proksi server Next.js yang menambahkan `Authorization`. Token tidak tersedia bagi JavaScript klien. `lanjut` hanya menerima *path* relatif yang diawali `/` dan bukan `//` |
| Sesi habis | Respons 401 `unauthorized` dari endpoint mana pun. Token sesi kedaluwarsa 12 jam **[F]** (`server/ceteris_server/auth.py`, `SESSION_TTL`) | Arahkan ke `/masuk?lanjut=<rute saat ini>` dengan `Alert` "Sesi Anda berakhir. Masuk lagi untuk melanjutkan." Setelah masuk, kembali ke rute semula. Scan yang sedang berjalan tidak terpengaruh karena berjalan di worker |
| Keluar | Menu "Keluar" di `NavUser` | `POST /v1/auth/logout` lewat server Next.js, hapus cookie sesi, lalu ke `/masuk`. Bila permintaan gagal, cookie tetap dihapus |
| Jaringan putus | Permintaan gagal tanpa respons HTTP | `Alert` di atas isi halaman "Tidak dapat menghubungi server Ceteris." dengan tombol "Coba lagi". Data yang sudah tampil tidak dihapus |
| Galat tak terduga | Respons 5xx | `Alert` dengan `error.message` dan kode galat; tombol "Coba lagi" |
| Validasi permintaan | Respons 422 `validation` | Pesan per bidang dari `error.details[].loc` dan `msg` di bawah `Field` yang bersangkutan |
| Halaman tidak ditemukan, galat render, memuat **[K]** revisi 07/12/2026 (W-01) | URL tidak dikenal; galat saat server atau klien merender halaman; halaman server sedang dimuat | `Empty` "Halaman tidak ditemukan" dengan tautan "Ke beranda" (404). `Empty` `role="alert"` "Halaman ini gagal ditampilkan" dengan kode galat (*digest*, sama dengan log server) dan tombol "Coba lagi"; pesan galat server tidak ditampilkan. `Skeleton` di dalam kerangka aplikasi saat memuat |

### 3.3 Tema **[K]**

- Tema bawaan shadcn/ui gaya `new-york-v4` dengan warna dasar `neutral`; mode terang dan gelap (K-10). Tidak ada warna merek di R1. Di CLI shadcn sekarang gaya ini bernama `radix-vega` (`web/components.json`) **[F]** 06/12/2026.
- Mode awal mengikuti preferensi sistem. Pengguna bisa memilih "Terang", "Gelap", atau "Sistem" lewat menu "Tema" di `NavUser` (`DropdownMenu` dengan `DropdownMenuRadioGroup`).
- Status memakai varian `Badge` di bagian 1 (K-1), bukan warna khusus. Kontras teks minimal 4,5:1 di kedua mode (bagian 7).
- Grafik mengambil warna dari CSS variable tema (`--chart-1` dan seterusnya, `--foreground`, `--muted-foreground`) lewat `<CeterisChart>`, sehingga ikut berganti saat mode berubah.
- Ikon: `lucide-react` (K-10). Tipografi, radius, dan jarak memakai nilai bawaan template; tidak ditetapkan terpisah di R1.

## 4. Layar

Setiap layar memuat daftar komponen shadcn/ui (dengan alasan) dan keadaannya. Wireframe: `exports/<nama>.png` dan `.svg`.

### 4.1 `00-masuk`

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Card` (`CardHeader` rata tengah, `CardContent`) | Wadah formulir di tengah layar berlatar `bg-muted` | Struktur block `login-03` |
| `Field`, `Input`, `Label` | Email dan kata sandi | Formulir standar dengan pesan galat per bidang |
| `Button` | Masuk | Aksi utama tunggal |
| `Alert` | Galat kredensial | Pesan harus terbaca pembaca layar (`role="alert"`) |

| Keadaan | Tampilan |
| --- | --- |
| Awal | Formulir kosong, fokus di email |
| Memuat | Tombol nonaktif dengan `Spinner` |
| Galat 401 | `Alert` "Email atau kata sandi salah"; tidak menyebut mana yang salah |
| Layanan tidak tersedia | `Alert` dengan saran memeriksa instans self-host |
| Galat 429 `rate_limited` **[K]** revisi 07/12/2026 (S-01) | `Alert` "Terlalu banyak percobaan masuk yang gagal." dengan lama tunggu dari `details` `retry_after=<detik>`, dibulatkan ke atas dalam menit |

### 4.2 `01-unggah`

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Card` | Wadah formulir unggah | Konsisten dengan layar masuk |
| `Input` (`type="file"`) di dalam area tarik-lepas | Memilih berkas | shadcn/ui tidak punya dropzone; area tarik-lepas hanya pembungkus bergaris putus-putus di sekitar `Input`, bukan komponen baru |
| `Field`, `Input`, `Label` | Nama dataset dan kolom target | Kolom target diketik karena API tidak membaca header berkas sebelum scan |
| `Alert` | Format atau ukuran ditolak, galat | Alasan penolakan wajib tampil, bukan galat generik (BR-10) |
| `Progress` | Kemajuan unggah | Berkas bisa sampai 500 MB |
| `Button` | Mulai scan | Aksi utama |

| Keadaan | Tampilan |
| --- | --- |
| Kosong | Area tarik-lepas dengan teks "CSV atau Parquet, sampai 500 MB"; tombol nonaktif |
| Berkas dipilih | Nama dan ukuran berkas; bidang nama dataset terisi dari nama berkas |
| Berkas > 500 MB | `Alert`: berkas ditolak, dengan saran memakai SDK atau CLI (ADR 0016 K5). Pemeriksaan ukuran di klien **memblokir pengiriman** (tombol nonaktif dengan alasan) karena 413 baru datang setelah seluruh berkas terkirim; server tetap penentu (413 `upload_too_large`) (W5-K11) |
| Format tidak didukung | `Alert` dari 415 `input_contract`. Respons ini berbentuk `message = "BR-10 format_unsupported"` dan `details = [ekstensi]`, sehingga dipetakan dari HTTP 415, bukan dipecah pada titik dua **[F]** (`api.py`, `create_scan`). Pemeriksaan ekstensi di klien memblokir pengiriman (W5-K10, W5-K11) |
| Mengunggah | `Progress` dan tombol batal |
| Antrean scan mati **[K]** revisi 07/12/2026 | 503 `unavailable` dari `POST /v1/scans`: `Alert` "Antrean scan sedang tidak tersedia. Berkas belum diproses; coba lagi beberapa saat lagi." dengan tombol coba lagi (C-7 tetap berlaku) |
| Galat lain | `Alert` dengan `error.message` dan tombol coba lagi; lihat juga bagian 3.2 |

- **Penolakan kontrak input (BR-10, BR-11) tidak tampil di layar ini.** Pemeriksaan jumlah baris, kolom, kelas, dan kolom target terjadi di worker, sehingga hasilnya tampil di layar 02 (bagian 4.3).
- **Coba lagi tanpa dataset ganda (C-7).** `POST /v1/datasets` dipanggil sebelum berkas diunggah. Bila `POST /v1/scans` gagal (413, 415, jaringan, atau dibatalkan), `dataset_id` disimpan di keadaan halaman dan dipakai lagi selama nama dataset dan kolom target tidak berubah. Bila salah satunya berubah, dataset baru dibuat.
- **Scan baru untuk dataset yang ada (K-13).** Rute `/?dataset={dataset_id}` mengambil `GET /v1/datasets/{id}`, menampilkan judul "Scan baru untuk <nama>", serta nama dataset dan kolom target sebagai `Input` `readOnly`. `POST /v1/datasets` dilewati dan berkas langsung dikirim lewat `POST /v1/scans` dengan `dataset_id` itu. Bila dataset tidak ditemukan (404), formulir biasa tampil dengan `Alert` "Data yang diminta tidak ditemukan."
- Setelah `POST /v1/scans` berhasil (202), pengguna diarahkan ke `/scan/{scan_id}`.
- **Pemberitahuan retensi [K] revisi 07/12/2026 (D-13, KP-8).** Di bawah area unggah tampil `FieldDescription` "Berkas yang diunggah disimpan N hari untuk audit, lalu dihapus otomatis. Laporan dan ringkasan agregat tetap tersimpan." N dibaca server web dari `CETERIS_RETENTION_DAYS` (bawaan 30, sama dengan API). Bila nilainya 0 (hapus otomatis mati), teksnya "Berkas yang diunggah disimpan untuk audit dan tidak dihapus otomatis. Laporan dan ringkasan agregat tetap tersimpan."

### 4.3 `02-status-scan`

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Card` | Ringkasan scan (ID, waktu dibuat) | Wadah tunggal |
| `Badge` | Status `queued`, `running`, `done`, `failed` | Status singkat berupa ikon dan teks |
| `Spinner` | Menandai proses berjalan | API tidak memberi persentase; tidak ada `Progress` palsu |
| `Skeleton` | Bayangan tata letak laporan | Mengurangi lompatan saat laporan terbuka |
| `Alert` | Galat `failed` dan penolakan kontrak input | Menampilkan `ScanOut.error`; untuk `input_contract`, satu baris per butir `error.details` |
| `Button` | "Unggah ulang" dan "Scan baru" | Kembali ke layar 01 |

| Keadaan | Tampilan |
| --- | --- |
| `queued` | "Menunggu giliran" |
| `running` | "Sedang dipindai" dengan waktu berjalan sejak `started_at` |
| `done` | Beralih otomatis ke laporan di rute yang sama |
| `failed`, `error.code = input_contract` | `Alert` berjudul "Data ditolak kontrak input" dengan daftar alasan dari `error.details`, satu baris per alasan, diterjemahkan lewat katalog teks (bagian 6.1) beserta kode BR. Tidak ada estimasi parsial. Tombol "Unggah ulang" membuka layar 01 dengan nama dataset dan kolom target terisi; berkas dipilih ulang |
| `failed`, kode lain (`artifact`, `snapshot`, `unreadable`, `internal`) | `Alert` dengan judul dari katalog teks dan `error.message`; tombol "Scan baru". Versi profil tidak cocok (BR-23) datang sebagai `artifact` dan tampil sebagai galat eksplisit. Untuk `unreadable`, penjelasan memakai teks tetap katalog; `error.details` selalu kosong karena teks pembaca berkas bisa memuat nilai sel mentah (AC-6) |
| Scan tidak ditemukan (404) | `Empty` dengan tautan ke unggah |

- **Pengumuman (W5-A2).** Satu wilayah `aria-live="polite"` kecil hanya berisi label status; penghitung waktu berada di luar wilayah itu. `Alert` saat `failed` memakai `role="alert"`. Saat `done`, fokus pindah ke judul laporan dan pembaca layar mengumumkan "Scan selesai, laporan dibuka".
- **Scan lama (W5-K5).** Bila status masih `queued` atau `running` lebih dari 15 menit sejak `created_at` (3 × median NFR-1), `Alert` "Scan berjalan lebih lama dari biasanya" tampil dengan saran menghubungi operator dan ID scan. Polling tetap berjalan; UI tidak mengubah status.

Teks alasan penolakan adalah terjemahan kode dari API; UI tidak menilai sendiri apakah data memenuhi kontrak.

**Polling (C-5)**, usulan agent yang disetujui bersama dokumen ini di G6:

- `GET /v1/scans/{id}` dipanggil segera saat layar terbuka, sehingga scan yang sudah selesai langsung menampilkan laporan (**[K]** revisi 07/12/2026, W-07). Permintaan berikutnya 2 detik kemudian, lalu jedanya dikali 1,5 sampai paling lama 10 detik. Scan median ≤ 5 menit (NFR-1), sehingga satu scan memicu sekitar 30–40 permintaan.
- Polling berhenti saat status `done` atau `failed`, saat pengguna meninggalkan layar, dan saat tab tersembunyi (`visibilitychange`). Saat tab terlihat lagi, satu permintaan langsung dikirim lalu jeda kembali ke 2 detik.
- Galat jaringan atau 5xx tidak menghentikan polling. Setelah 3 kegagalan berturut-turut, `Alert` jaringan (bagian 3.2) tampil dan polling tetap berjalan dengan jeda 10 detik.
- 401 menghentikan polling dan mengikuti keadaan "Sesi habis" (bagian 3.2).
- Saat `done`, `GET /v1/scans/{id}/report` dipanggil sekali. Respons 409 `not_ready` memicu satu polling tambahan.

### 4.4 `03-laporan`

Urutan blok mengikuti `dashboard-01`:

1. **`SiteHeader`**: judul berupa nama dataset dari `GET /v1/datasets/{id}` (K-4), dengan `dataset_id` sebagai cadangan bila permintaan itu gagal; aksi "Daftar scan" (`Button` ghost), "Ekspor HTML" (`Button` outline, mengunduh dari `/scan/{scan_id}/ekspor`, bagian 4.6), dan "Scan baru untuk dataset ini" (`Button` outline, ke `/?dataset={dataset_id}`, K-13). Di bawah 768 px ketiganya menjadi tombol ikon 44 px dengan `aria-label`.
2. **Pita eksperimental** (`Alert`), tampil selama `model.experimental = true` (BR-35): "Eksperimental: interval dan status belum dibuka sebagai klaim" (KL-02, KL-04).
3. **`SectionCards`**, empat kartu:

   | Kartu | Judul kartu | Lencana | Kaki kartu | Field |
   | --- | --- | --- | --- | --- |
   | ΔAUC | Estimasi titik; untuk `tidak_yakin` rentang "lo s.d. hi" tanpa titik | `Badge` status | Interval 90% dan **kalimat kondisi** (BR-06) | `estimate.delta`, `estimate.interval_90`, `condition`, `status.value` |
   | Status | Label status | — | Alasan status | `status.value`, `status.reasons` |
   | Ambang T | Nilai ambang | — | Noise floor estimasi | `status.threshold`, `status.noise_floor_estimated` |
   | Flag OOD | "OOD tinggi" atau "Tanpa flag OOD" | `Badge` flag OOD (garis utuh; garis putus-putus hanya untuk `tidak_yakin`) | Teks katalog 6.1 (BR-65, KL-02, KL-05) | `status.reasons` (`ood_high`) |

   ΔAUC relatif (`estimate.delta_relative`) **tidak tampil di R1** apa pun nilainya, karena KL-08 ditolak di register klaim (W5-L1). Untuk `tidak_yakin`, deskripsi kartu ΔAUC menjadi "ΔAUC · interval 90%" dan kakinya memuat "Tanpa titik estimasi (BR-33)".
4. **Kartu grafik G1** (menggantikan `ChartAreaInteractive`; bagian 5).
5. **`Tabs` dan `DataTable`**: tab "Temuan" (tabel temuan), "Peringatan input" (satu `Alert` per butir `input_warnings`, diterjemahkan lewat katalog teks, dengan lencana jumlah di tab), dan "Keterangan model" (`model.version`, `model.profile_schema_version`, `schema_version`, `scan_id`).
6. **Pertanyaan satu klik (K-5, US1.3 butir 5)**: `Card` di bawah tabs berisi pertanyaan "Apakah laporan ini mengubah keputusan Anda?" dan dua `Button` outline "Ya" dan "Tidak". Setelah dijawab, isi kartu berganti "Terima kasih, jawaban Anda tersimpan." dan tombol tidak tampil lagi untuk scan itu. Bila penyimpanan gagal, `Alert` kecil dengan tombol coba lagi tampil; laporan tetap bisa dibaca. Endpoint dan bentuk datanya ditetapkan di Phase 11 (ADR 0026 K2). Pertanyaan ini tidak ikut di ekspor HTML.

Bila `status.reasons` memuat `target_leakage`, `Alert` kebocoran target tampil di bawah pita eksperimental, di luar tab, agar tidak terlewat.

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Sidebar`, `Separator`, `DropdownMenu`, `Avatar`, `Sheet` | Kerangka `dashboard-01` (semua layar 01–04) | Kerangka block dipakai utuh agar perilaku lipat dan seluler tidak dibuat sendiri |
| `Alert` | Pita eksperimental, peringatan input | Informasi yang tidak boleh terlewat |
| `Card` (`CardHeader`, `CardDescription`, `CardTitle`, `CardAction`, `CardFooter`) | `SectionCards` dan kartu grafik | Pola block; angka utama dan kalimat kondisi dalam satu kartu agar tidak terpisah |
| `Badge` | Status, flag OOD, "diamati" atau "diestimasi" | Label singkat berupa ikon dan teks |
| `Tabs` | Temuan, peringatan input, keterangan model | Pola block di atas `DataTable` |
| `Table` (+ TanStack Table) | Tabel temuan | ADR 0003: tabel adalah tampilan utama |
| `Popover` (pemicu `Button` ikon yang bisa difokus) | Penjelasan istilah (ΔAUC, OOD, potensi pemulihan ideal) dan nilai penuh saat pembulatan tampak bertentangan dengan status | Bisa dibuka dengan papan ketik dan sentuhan; `Tooltip` tidak terbuka dengan sentuhan pada 390 px (W5-A3) |
| `Button` (outline) | Jawaban "Ya" dan "Tidak" pertanyaan satu klik | Jawaban langsung terkirim saat diklik, sehingga `ToggleGroup` (pilih lalu simpan) tidak cocok |
| `Button` | Ekspor HTML, daftar scan | Aksi sekunder di `SiteHeader` |
| `Empty` | Tidak ada temuan | Keadaan kosong yang jelas |
| `Skeleton` | Memuat laporan | Tata letak stabil |

Tabel temuan, satu baris per `Finding`:

| Kolom | Field `ScanReport` | Catatan |
| --- | --- | --- |
| Jenis temuan | `findings[].issue_type` | Label Indonesia untuk `missing`, `label_noise`, `duplicate_conflict`, `outlier`, `duplicate_exact` |
| Baris terdampak | `findings[].rows_affected_pct` | Persen satu desimal |
| Sumber | `findings[].observed_or_estimated` | `Badge` "Diamati" atau "Diestimasi" |
| Potensi pemulihan ideal | `findings[].recovery_potential` | Judul kolom persis demikian (BR-41). Nilai tampil "hingga X" sesuai bunyi KL-07. `null` tampil "—¹" dengan catatan kaki terlihat di bawah tabel: "¹ Potensi pemulihan ideal tidak ditampilkan (BR-45)." (W5-A3) |

- Di atas tabel tampil keterangan "Urutan menurut potensi pemulihan ideal (eksploratif, KL-06)." (W5-L2).
- Urutan baris mengikuti urutan array dari API. Tabel **tidak bisa diurutkan ulang** oleh pengguna dan UI tidak mengurutkan sendiri (BR-43).
- Tidak ada baris total dan tidak ada persentase terhadap ΔAUC (BR-42).
- Kalimat "naik X jika diperbaiki" tidak dipakai (BR-41).
- `findings[].column` selalu `null` di skema 1.0 **[F]** (`ceteris/scan.py`), sehingga kolom "Kolom" tidak ditampilkan.

**Revisi Phase 21 (F-L08, F-L07; [K] pemilik repo 11/12/2026, [usulan](reviews/phase21-usulan.md)):**

- **Tab "Temuan":** baris diambil dari `GET /v1/scans/{id}/priorities` dalam urutan laporan, dengan kolom tambahan "Perkiraan effort" (`Badge` outline; pada kartu < 768 px sebagai baris `<dl>`). Filter `ToggleGroup` (multi, `role="toolbar"`, tombol `aria-pressed`) memanggil ulang endpoint dengan `?effort=`; UI tidak menyaring atau mengurutkan sendiri (BR-46). Bila endpoint gagal, termasuk setelah filter diubah, tabel kembali ke `findings` laporan tanpa kolom effort, dengan `ApiAlert` dan teks katalog 6.1; baris dari filter sebelumnya tidak pernah tertinggal di bawah tombol filter yang aktif.
- **Tab "Simulasi"** (hanya bila ada temuan): `Alert` simulasi, satu `Slider` per temuan (0–100%, langkah 25%, nama thumb "{jenis temuan}, bagian diperbaiki", nilai di `<output>`), dan `Button` "Jalankan simulasi" yang aktif bila minimal satu slider > 0%. Hasil `POST /v1/scans/{id}/simulate` tampil sebagai dua `Card`, "Scan saat ini" (`baseline`) dan "Simulasi", masing-masing dengan ΔAUC atau rentang untuk `tidak_yakin` (BR-33), `Badge` status, flag OOD (hanya pada kartu simulasi, dari `status.reasons`), dan kalimat kondisi. Fokus pindah ke judul "Hasil simulasi". Tidak ada selisih yang dihitung UI dan tidak ada kalimat "naik X jika diperbaiki" (BR-41, BR-42; uji statis).
- Daftar tab membungkus ke baris berikutnya di bawah 768 px agar tidak meluber pada 390 px.
- Komponen baru: `Slider` (wrapper diberi prop `thumbLabel` karena Radix menaruh `role="slider"` pada thumb) dan `ToggleGroup`, dipasang lewat CLI shadcn.

**Revisi Phase 25, tanda PII (F-L25, BR-77; [K] pemilik repo 29/12/2026):** tab "Kolom" diawali `Alert` ringkasan: jumlah kolom yang ditandai, "tidak ada pola yang dikenali", atau "belum diperiksa" untuk profil `c1`. Tidak ada tanda tidak pernah ditulis sebagai "tidak ada PII". Kolom bertanda mendapat satu `Badge` per jenis di samping namanya; dasar `name` diawali "Dugaan:".

**Revisi Phase 24 (F-L20, F-L21; [K] pemilik repo 25/12/2026):**

- **Kartu "Mengapa hasilnya begini"** tampil di antara `SectionCards` dan G1. Isinya butir dari `GET /v1/scans/{id}/explanation` dalam urutan API, dikelompokkan menurut `section` dengan judul h3. UI menerjemahkan `code` lewat katalog 6.1 dan mengisi `values`; kode yang tidak dikenal tampil apa adanya. Kaki kartu memuat kalimat kondisi (BR-06) dan flag OOD, karena kartu ini menyebut interval (BR-65). Kartu tidak menampilkan ΔAUC.
- **Bagian kolom** hanya mengurutkan kolom menurut angka profil dan selalu disertai "Urutan menurut angka profil; Ceteris tidak menaksir dampak per kolom." Kata "penyebab", "menyebabkan", dan "akibat" tidak dipakai (BR-66, uji statis).
- **Tab "Kolom"** mengambil `GET /v1/scans/{id}/columns` saat dibuka. Kolom tabel: nama kolom dengan `Badge` peran ("Target", "Dikeluarkan") dan "Diduga membocorkan target"; jenis; kosong; nilai unik; pencilan; rata-rata ± simpangan baku; Q1 / median / Q3. Urutan mengikuti berkas dan tidak bisa diubah. Bila angka sebaran disembunyikan, alasannya (`stats_hidden`) tampil di tempatnya. Di bawah 768 px tabel menjadi kartu (W5-A9).
- **Komponen:** `Card` (penjelasan, satu wadah dengan kaki untuk kalimat kondisi), `Tabs` dan `Table` (pola tab temuan), `Badge` (peran kolom), `Skeleton`, `Alert`, dan `Empty` (keadaan). Semua sudah terpasang.

**Revisi Phase 26 (F-L26; [K] pemilik repo 29/12/2026):** tabel temuan mendapat kolom "Tindak lanjut" berisi tombol dengan status tugasnya, yang membuka panel 4.16. Datanya dari `GET /v1/followups?scan_id=`. Tindak lanjut melekat ke dataset, jadi scan lama menampilkan status saat ini, dan panel menyebutkannya. Bila gagal dimuat, kolom berisi "—" dengan keterangan dan tombol "Coba lagi". Kolom ini tidak ikut di ekspor HTML.

| Keadaan | Tampilan |
| --- | --- |
| Memuat | `Skeleton` untuk ringkasan, grafik, dan tabel |
| Profil kolom tidak ada (`404 column_profile_unavailable`) | Tab "Kolom" berisi `Empty` "Profil kolom tidak tersedia untuk scan ini; profil hanya dibuat saat scan berjalan." |
| Penjelasan atau profil kolom gagal dimuat | `ApiAlert` dengan "Coba lagi" di dalam kartu atau tab itu; bagian laporan lain tetap tampil |
| `tidak_yakin` | Titik estimasi tidak digambar di G1; hanya rentang interval bergaris putus-putus. Judul kartu ΔAUC diganti rentang "lo s.d. hi" |
| OOD tinggi (`ood_high` di `status.reasons`) | Kartu "Flag OOD" berjudul "OOD tinggi" dengan `Badge` "OOD tinggi" dan teks katalog 6.1 (BR-65) |
| Tanpa `ood_high` | Kartu "Flag OOD" berjudul "Tanpa flag OOD" dengan `Badge` "Di bawah ambang" dan teks katalog 6.1. Kata "cakupan", "dekat", "andal", dan "valid" tidak dipakai, karena KL-02 ditolak dan KL-05 belum boleh tampil (W5-L5) |
| Kebocoran target (`target_leakage` di `status.reasons`) | `Alert` menyebut fitur dari `input_warnings` |
| Tanpa temuan | `Empty`: "Tidak ada temuan yang dilaporkan" |
| Galat memuat | `Alert` dengan tombol muat ulang |

Flag OOD dibaca dari `status.reasons`; UI tidak membandingkan `ood_score` dengan ambang apa pun.

### 4.5 `04-daftar-scan` (histori dataset)

**Revisi Phase 15 (08/12/2026, K-16 sampai K-18).** Layar ini berubah dari daftar scan sederhana menjadi histori dataset: perbandingan scan selesai terbaru dengan scan selesai sebelumnya, grafik tren G3, lalu daftar scan (US2.1, F-L03). Semua data tetap dari satu panggilan `GET /v1/datasets/{id}/scans` (`DatasetHistory`): `scans[]` untuk tabel dan G3, `comparison` untuk kartu perbandingan. Tidak ada endpoint baru (K-17); satu penambahan field `status_reasons` (K-18).

Urutan blok mengikuti `dashboard-01`, sama dengan layar 03:

1. **`SiteHeader`**: pemilih dataset (`Select`, K-4) dan "Scan baru untuk dataset ini" (`Button`, K-13).
2. **Pita eksperimental** (`Alert`, K-7), karena status dan interval berlabel eksperimental (KL-02, KL-04).
3. **Kalimat kondisi**, sekali di atas blok angka: "Angka ΔAUC di halaman ini dihitung dibanding model yang dilatih pada versi bersih dan dievaluasi pada data bersih." Berlaku untuk kartu perbandingan, G3, dan tabel (BR-06).
4. **`SectionCards` perbandingan**, tiga kartu (rincian di bawah).
5. **Kartu grafik G3**, tren ΔAUC untuk satu versi model (bagian 5).
6. **`DataTable` daftar scan.**

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Select` dan `Label` | Pemilih dataset (K-4) dan pemilih "Versi model" di atas grafik G3 | Sudah terpasang. Label terlihat dan pemilih selebar layar di bawah 640 px, karena di `CardAction` pemilih terpotong pada 390 px. `ToggleGroup` tidak dipakai karena jumlah versi tidak tetap |
| `Card` (`CardHeader`, `CardDescription`, `CardTitle`, `CardAction`, `CardFooter`) | Tiga kartu perbandingan dan kartu G3 | Pola `SectionCards` yang sama dengan layar 03, sehingga angka, interval, dan flag OOD tetap dalam satu kartu |
| `Badge` | Status eksekusi, status scan, flag OOD, "Diestimasi ulang" | Ikon dan teks, konsisten dengan layar 03 |
| `Alert` | Pita eksperimental; perbandingan tidak tersedia (`basis = unavailable`) | Informasi yang tidak boleh terlewat |
| `Popover` (pemicu `Button` link "Nilai penuh") | Nilai penuh ΔAUC dan interval di kartu perbandingan | Aturan bagian 6: nilai penuh selalu tersedia di kartu ΔAUC; bisa dibuka papan ketik dan sentuhan (W5-A3). Penjelasan "diestimasi ulang" tampil sebagai teks di kaki kartu, bukan di `Popover` |
| `Table` (+ TanStack Table) | Daftar scan | Pola yang sama dengan tabel temuan |
| `Button` (ikon, outline) | Pagination `DataTable` | Daftar scan bisa panjang |
| `Button` (link) | "Buka laporan" di kartu perbandingan, termasuk laporan asli scan sebelumnya | Navigasi ke `/scan/{scan_id}` |
| `Empty` | Belum ada dataset, belum ada scan, perbandingan belum ada, tren belum ada | Mengarahkan ke unggah atau menjelaskan syaratnya |
| `Skeleton` | Memuat | Tata letak stabil |

Tidak ada komponen shadcn/ui baru yang perlu dipasang. Grafik memakai `<CeterisChart>` (ADR 0003).

**Kartu perbandingan** (dari `comparison`; tanggal tiap scan dicari dari `scans[]` lewat `scan_id`, tanpa perhitungan):

| Kartu | Judul kartu | Lencana | Isi dan kaki kartu | Field |
| --- | --- | --- | --- | --- |
| Scan terbaru | Estimasi titik ΔAUC; untuk `tidak_yakin` rentang "lo s.d. hi" tanpa titik (sama dengan kartu ΔAUC layar 03) | `Badge` status | Tanggal scan, versi model, interval 90%, flag OOD, tautan "Buka laporan" | `latest.*`, `latest.status_reasons` (K-18) |
| Scan sebelumnya | Sama dengan kartu scan terbaru | `Badge` status; `Badge` "Diestimasi ulang" bila `basis = reestimated` | Sama, ditambah teks diestimasi ulang (6.1) dan tautan "Buka laporan asli" | `previous.*`, `previous_model_version`, `basis` |
| Perubahan status | "Status berubah" bila `status_changed = true`, selain itu "Status tetap" | — | Dua baris "Sebelumnya" dan "Terbaru", masing-masing dengan `Badge` status (ikon dan teks, K-1), tanpa panah | `status_changed`, `previous.status_value`, `latest.status_value` |

- **`delta_change` tidak ditampilkan** (K-16). Kedua estimasi titik tampil berdampingan di kartunya masing-masing, masing-masing dengan interval dan flag OOD. Kata "membaik", "memburuk", "naik", "turun", dan panah arah tidak dipakai, karena register klaim tidak punya klaim perubahan antar-scan (BR-64).
- Untuk `basis = reestimated`, angka di kartu scan sebelumnya adalah hasil estimasi ulang dengan model scan terbaru, bukan angka di laporan aslinya (BR-61, BR-62). Laporan asli tetap bisa dibuka dan tidak berubah.
- Untuk `basis = unavailable`, kartu scan sebelumnya dan kartu perubahan status diganti satu `Alert` "Perbandingan tidak tersedia" dengan `note` dari API apa adanya. Kartu scan terbaru tetap tampil.
- Bila `comparison = null` (kurang dari dua scan selesai), ketiga kartu diganti `Empty` "Perbandingan muncul setelah dua scan selesai."
- Status dan flag OOD dibaca dari `status_value` dan `status_reasons`. UI tidak membandingkan angka dengan ambang dan tidak menghitung selisih (bagian 8, uji statik).

**Daftar scan**, satu baris per `ScanSummary`, urutan dari API. Kolom: tanggal (`created_at`), status eksekusi (`status`), status scan (`status_value`), versi model (`model_version`), ΔAUC (`delta`; "—" untuk `tidak_yakin`), interval 90% (`interval_90`), dan flag OOD (`status_reasons`) (K-18). Baris tanpa hasil mengosongkan ketiga kolom itu. Tabel ini juga menjadi padanan teks G3 (bagian 5).

- **Kelompok per versi model (W4-03) [K].** Baris berurutan dengan `model_version` yang sama dikelompokkan di bawah sub-judul "Model <versi>". Urutan baris tetap urutan API; kelompok hanya memisahkan, tidak mengurutkan ulang. Baris tanpa versi model (scan `failed` atau belum selesai) masuk kelompok "Tanpa hasil" (W5-K6). Di tabel desktop, setiap kelompok adalah `<tbody>` dengan `<th scope="rowgroup">`. Di bawah 768 px, sub-judul kelompok menjadi heading di atas kartunya dan setiap kartu punya tombol tautan sendiri (W5-A4).
- **Semua baris menaut ke `/scan/{scan_id}`**: "Buka laporan" untuk `done`, "Lihat scan" untuk yang lain. Tautan memuat tanggal di `aria-label` (W5-K6, W5-A4).
- Versi model tampil di setiap baris. Angka dari versi model berbeda tidak pernah digambar pada sumbu yang sama (BR-62): kelompok tabel memisahkannya, dan G3 hanya menggambar satu versi.

Di rute `/dataset` tanpa ID, layar memakai dataset pertama dari `GET /v1/datasets`, yang diurutkan menurut scan terakhir dan tidak memuat dataset tanpa scan (K-15). Bila belum ada dataset, `Empty` tampil dengan tombol "Scan baru". Dataset tanpa scan yang dibuka lewat `/dataset/{id}` adalah bagian Phase 16.

| Keadaan | Tampilan |
| --- | --- |
| Memuat | `Skeleton` untuk kartu perbandingan, G3, dan tabel |
| Satu scan selesai | `Empty` perbandingan; G3 `Empty`; tabel terisi |
| Scan selesai terbaru `tidak_yakin` | Kartu scan terbaru tanpa titik, rentang saja (BR-33) |
| Versi model berbeda (`reestimated`) | `Badge` "Diestimasi ulang", teks 6.1, tautan laporan asli |
| Estimasi ulang gagal (`unavailable`) | `Alert` dengan `note`; kartu scan terbaru tetap |
| Galat memuat atau jaringan putus | Keadaan lintas layar (bagian 3.2) |

**Revisi Phase 25, "Perubahan kolom" (F-L24, BR-68; [K] pemilik repo 29/12/2026):**

- **Tempat:** di bawah kartu perbandingan, hanya bila ada ≥ 2 scan selesai. Scan yang dibuka selalu scan selesai terbaru. `Select` "Bandingkan dengan" berisi scan selesai lain; bawaannya pilihan server, yaitu scan selesai sebelumnya.
- **Isi:** jumlah kolom yang ditandai, tanggal dan jumlah baris kedua scan, lalu tabel: kolom; perubahan (`Badge` per kode, lalu catatan); kosong; nilai unik; median; Q1 – Q3. Angka ditulis "sebelum → sesudah". Median dan kuartil mendapat angka penting tambahan bila empat angka membuat dua nilai berbeda tampak sama. Urutannya dari API. Bawaan hanya kolom yang ditandai; tombol "Tampilkan semua kolom" membuka sisanya.
- **Bukan "tidak berubah":** kolom yang tidak bisa dinilai menampilkan catatannya, dan jumlahnya disebut di ringkasan, juga saat tidak ada kolom yang ditandai.
- Kaki bagian ini menyebut batasnya: proporsi antarkategori tidak dibandingkan, dan tanda ini tidak menjelaskan mengapa ΔAUC berbeda. Kata yang dilarang K-16 tetap berlaku. UI tidak menghitung selisih atau tanda.
- **Komponen:** `Select`, `Table` (menjadi kartu di bawah 768 px), `Badge`, `Button`, `Empty`, dan `Skeleton`. Semua sudah terpasang.

**Revisi Phase 26 ([K] 29/12/2026):** `SiteHeader` mendapat tautan "Kebijakan gate" (`Button` outline, ikon `shield-check`) ke layar 13, untuk semua peran. Di bawah 768 px menjadi tombol ikon 44 px.

### 4.6 `05-ekspor-html` **[K]**

Ekspor laporan dibuat oleh web UI, bukan oleh API (K-9, ADR 0026 K6). Hasilnya berkas yang diunduh, bukan layar di aplikasi.

| Aspek | Spesifikasi |
| --- | --- |
| Pemicu | Tombol "Ekspor HTML" di layar 03, mengarah ke route server Next.js `/scan/{scan_id}/ekspor` |
| Sumber data | `ScanReport` yang sama dengan layar 03 (`GET /v1/scans/{id}/report`), `GET /v1/scans/{id}` untuk `dataset_id` dan tanggal scan (tidak ada di `ScanReport`), dan nama dataset dari `GET /v1/datasets/{id}`. Semua diambil di server Next.js dengan token pengguna; cara token dibawa ke route ini adalah keputusan D-3 (bagian 9) |
| Keluaran | Satu berkas HTML (`Content-Disposition: attachment`) bernama `ceteris-<scan_id>.html`. CSS ditanam di dalam berkas; tanpa JavaScript, font eksternal, atau sumber jaringan lain, sehingga bisa dibuka luring dan dibagikan |
| Isi, berurutan | Judul (nama dataset, `scan_id`, tanggal scan, versi model); pita eksperimental bila `model.experimental = true`; `Alert` kebocoran target bila ada; empat nilai kartu layar 03 dalam bentuk teks, dengan **kalimat kondisi langsung di baris ΔAUC** dan `break-inside: avoid` pada blok ini (W5-L3); penjelasan "Mengapa hasilnya begini" (Phase 24; bila gagal dimuat, satu kalimat menyebutkannya); grafik G1; keterangan urutan (KL-06) dan tabel temuan; peringatan input; keterangan model; catatan kaki berisi kalimat kondisi, catatan `null` (BR-45), dan waktu ekspor dengan zona waktu eksplisit, misalnya "UTC+7" |
| Grafik G1 | Dirender ECharts di server (SSR, `renderer: 'svg'`) menjadi SVG inline sesuai spesifikasi bagian 5, ditambah deskripsi teks yang sama dengan `aria` di layar 03. Tetap memenuhi aturan "semua grafik memakai ECharts" (ADR 0003) |
| Aturan tampil | Sama persis dengan layar 03 dan bagian 6: kalimat kondisi (BR-06), flag OOD bersama interval (BR-65), label eksperimental (BR-35), tabel temuan tanpa total dan tanpa urut ulang (BR-41–BR-45), `tidak_yakin` tanpa titik |
| Nilai `null` | "Potensi pemulihan ideal" bernilai `null` tampil "—" dengan penanda catatan kaki "tidak ditampilkan (BR-45)", karena `Tooltip` butuh JavaScript (W4-04) |
| Aksesibilitas dan cetak (W5-A11) | `<html lang="id">`, `<title>`, h1 nama dataset dan h2 per bagian; SVG G1 dengan `role="img"`, `<title>`, dan `<desc>` berisi padanan teks; penanda catatan kaki sebagai tautan dua arah; `@media print` dengan `Badge` ber-border (makna tidak dari isian warna), `break-inside: avoid` untuk grafik dan baris, `thead` berulang |
| Tidak disertakan | Profil kolom (Phase 24), nama kolom yang bertanda PII atau belum diperiksa di bagian "Kolom yang perlu dilihat" (Phase 25, BR-73; nama itu masih bisa muncul di peringatan input dari `ScanReport`), navigasi aplikasi, pertanyaan satu klik, tombol, data mentah pengguna |
| Tampilan | Mode terang saja; tata letak satu kolom yang tetap terbaca saat dicetak (`@media print`) dan mulai lebar 390 px |
| Galat | Scan belum `done` (409) atau tidak ada (404): route mengembalikan halaman galat singkat, bukan berkas kosong. 401 mengikuti "Sesi habis" (bagian 3.2) |
| API | `GET /v1/scans/{id}/report?format=html` tetap mengembalikan 501. Kontrak `/v1` tidak berubah |

Akibat bagi Phase 10: route ekspor butuh server Next.js (bukan ekspor statis), dan `<CeterisChart>` perlu jalur render sisi server untuk G1.

### 4.7 `06-token-api` (revisi Phase 16, K-19)

Pengguna membuat, melihat, dan mencabut token API sendiri tanpa `curl` (US8.1 butir 2). Revisi ini mengganti K-8 dan ADR 0026 K5. Endpoint yang dipakai sudah ada **[F]** (`server/ceteris_server/api.py`): `POST /v1/tokens` (badan `{"name"}`, respons `IssuedTokenOut` yang memuat teks token satu kali), `GET /v1/tokens` (token aktif milik pengguna, `TokenOut`), dan `DELETE /v1/tokens/{id}` (204, atau 404 bila sudah dicabut). Tidak ada penambahan `/v1`.

Rute `/token`, dibuka dari butir "Token API" di `NavSecondary` sidebar (di atas "Dokumentasi"). Urutan blok:

1. **`SiteHeader`**: judul "Token API", aksi "Buat token" (`Button`).
2. **Keterangan** satu paragraf: "Token API dipakai SDK, CLI, dan CI untuk memanggil Ceteris atas nama Anda. Token hanya tampil sekali saat dibuat." Umur token mengikuti konfigurasi instans dan tampil di kolom "Kedaluwarsa".
3. **`Table`** token API aktif (K-19: hanya `kind = api`), urutan dari API. Kolom: nama (`name`), awalan (`prefix`, monospace, ditambah "…"), dibuat (`created_at`), terakhir dipakai (`last_used_at`, "Belum pernah" bila kosong), kedaluwarsa (`expires_at`, "Tidak kedaluwarsa" bila kosong), dan aksi "Cabut". Di bawah 768 px tabel menjadi kartu (`<ul>` dengan `<dl>`, W5-A9).

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Sidebar` (`NavSecondary`) | Butir "Token API" | Pola `dashboard-01`; bukan aksi utama, jadi tidak di `NavMain` |
| `Dialog` (**baru dipasang**) | Formulir "Buat token", lalu tampilan token sekali | Alur dua langkah dalam satu wadah modal dengan fokus terjebak dan `Esc`; `Sheet` dipakai untuk navigasi seluler, bukan formulir |
| `Field`, `Label`, `Input`, `FieldError` | Nama token (wajib, 1–200 karakter) dan galat 422 per bidang | Pola formulir yang sama dengan layar 00 dan 01 |
| `Input` (`readOnly`, monospace) dan `Button` "Salin" | Teks token di langkah kedua | Pengguna bisa memilih teks sendiri bila salin gagal; tombol memakai Clipboard API dan mengumumkan "Token disalin" lewat `role="status"` |
| `Alert` | "Token ini hanya tampil sekali. Simpan sekarang; Ceteris tidak bisa menampilkannya lagi." | Informasi yang tidak boleh terlewat |
| `AlertDialog` (**baru dipasang**) | Konfirmasi cabut token | Aksi yang tidak bisa dibatalkan butuh konfirmasi eksplisit; `AlertDialog` tidak tertutup dengan klik di luar |
| `Table` (+ TanStack Table) | Daftar token | Pola yang sama dengan daftar scan |
| `Badge` | "Belum pernah dipakai" | Label singkat |
| `Empty` | Belum ada token API | Mengarahkan ke "Buat token" |
| `Skeleton` | Memuat | Tata letak stabil |

| Keadaan | Tampilan |
| --- | --- |
| Belum ada token | `Empty` "Belum ada token API" dengan tombol "Buat token" |
| Membuat | Tombol "Buat" `aria-busy`; `Dialog` tidak bisa ditutup sampai respons datang |
| Token dibuat | Langkah kedua `Dialog`: `Alert` sekali tampil, `Input` berisi token, tombol "Salin" dan "Selesai". Menutup `Dialog` membuang teks token dari memori halaman dan memuat ulang daftar. Token tidak pernah disimpan di `localStorage`, URL, atau log |
| Galat 422 | Pesan per bidang di bawah `Field` nama |
| Cabut | `AlertDialog` "Cabut token {name}?" dengan teks "Aplikasi yang memakai token ini akan langsung ditolak. Tindakan ini tidak bisa dibatalkan." dan tombol "Cabut token" (`variant="destructive"`). Setelah 204, baris hilang dan `role="status"` mengumumkan "Token {name} dicabut." |
| Cabut, 404 | Token sudah dicabut di tempat lain: daftar dimuat ulang dan `role="status"` mengumumkan "Token sudah tidak aktif." |
| Galat lain | Keadaan lintas layar (bagian 3.2) |

- Teks token hanya ada di respons `POST /v1/tokens` yang diteruskan BFF ke halaman. Ini satu-satunya token yang pernah sampai ke JavaScript klien, dan memang harus dibaca pengguna; token sesi tetap di cookie `httpOnly` (K-14).

**Revisi Phase 24, bagian "Sesi web aktif" (K-22, US8.6; [K] pemilik repo 25/12/2026):**

- Bagian ini berada di bawah daftar token, dengan judul h2 dan keterangan "Setiap kali Anda masuk lewat browser, satu sesi dibuat dan berlaku 12 jam." Isinya baris `kind = session` dari `GET /v1/tokens` yang belum kedaluwarsa, dalam urutan API.
- Kolom: waktu masuk (`created_at`), terakhir dipakai, kedaluwarsa, dan aksi. Sesi dengan `current = true` diberi `Badge` "Sesi ini" dan tanpa tombol; sesi itu diakhiri lewat "Keluar". Sesi lain punya tombol "Akhiri sesi". Alamat IP dan nama perangkat tidak dicatat, jadi sesi dibedakan dari waktunya.
- `AlertDialog` "Akhiri sesi web ini?" dengan teks "Browser yang memakai sesi yang masuk {waktu} harus masuk lagi." memanggil `DELETE /v1/tokens/{id}`. Setelah 204, baris hilang dan `role="status"` mengumumkan "Sesi diakhiri."; untuk 404 "Sesi sudah berakhir."
- **Komponen:** `Table` (kartu di bawah 768 px), `Badge`, dan `AlertDialog`, sama dengan daftar token.

### 4.8 Hapus scan (revisi Phase 16, K-20, K-21)

Pengguna menghapus scan dari web lewat `DELETE /v1/scans/{id}` yang sudah ada (U-1, ADR 0029). Revisi ini mengganti catatan ADR 0029 "tidak ada tombol hapus di web R1".

- **Tempat (K-20):** aksi "Hapus scan" di `SiteHeader` layar 02 dan 03 (rute `/scan/{scan_id}`), untuk scan dengan status apa pun. Tidak ada aksi hapus per baris di layar 04, agar tabel tetap hanya membaca dan risiko salah klik kecil. Di bawah 768 px aksi ini menjadi tombol ikon 44 px dengan `aria-label`.
- **Konfirmasi:** `AlertDialog` "Hapus scan ini?" dengan teks "Scan hilang dari daftar dan histori dataset, dan berkas unggahannya dihapus sekarang. Ringkasan hasilnya tetap tersimpan untuk audit. Tindakan ini tidak bisa dibatalkan." Untuk scan `queued` atau `running` ditambah "Scan yang sedang berjalan dihentikan." Tombol "Hapus scan" (`variant="destructive"`) dan "Batal" (fokus awal).
- **Setelah 204:** pengguna diarahkan ke `/dataset/{dataset_id}?dihapus=1`. Layar 04 menampilkan `Alert` `role="status"` "Scan dihapus." sekali; parameter dibuang dari URL dengan `router.replace`. Bila dataset itu kini tanpa scan, layar 04 menampilkan `Empty` "Belum ada scan untuk dataset ini" (lihat di bawah).
- **Galat:** 404 berarti scan sudah dihapus atau tidak ada: arahkan ke layar 04 dengan pesan yang sama. Galat lain mengikuti bagian 3.2, dan `AlertDialog` tetap terbuka.
- **Siapa:** semua akun di instans boleh menghapus scan, mengikuti API dan cakupan instans ADR 0028 D-4 (K-21). Sejak Phase 23 hanya editor dan admin; aksi tidak tampil untuk viewer (BR-74).

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Button` (`ghost`, ikon `trash-2`) | Aksi "Hapus scan" di `SiteHeader` | Aksi sekunder; warna merah hanya di tombol konfirmasi |
| `AlertDialog` (**baru dipasang**) | Konfirmasi hapus | Sama dengan cabut token |
| `Alert` (`role="status"`) | "Scan dihapus." di layar 04 | Umpan balik setelah pindah halaman |

**Dataset tanpa scan.** `/dataset/{id}` untuk dataset yang ada tetapi tidak punya scan aktif (belum pernah, atau semua sudah dihapus) menampilkan nama dataset di judul dan `Empty` "Belum ada scan untuk dataset ini" dengan tombol "Scan baru untuk dataset ini" **[F]** (`GET /v1/datasets/{id}` mengembalikan dataset dengan `last_scan_at` kosong). Dataset ini tidak muncul di pemilih dataset (K-15), sehingga pemilih menambahkannya sebagai pilihan pertama selama halaman itu terbuka.

### 4.9 Grup sidebar dan halaman awal (Phase 17, [K])

Jawaban pemilik repo 09/12/2026 ([ADR 0034](../decisions/0034-discovery-ekosistem-phase-17.md) A1.6): satu aplikasi dengan sidebar dikelompokkan, dan halaman awal mengikuti peran pengguna. Beranda ekosistem menjadi utama hanya bila data pemakaian menunjukkan persona ekosistem dominan.

- **Sidebar:** `NavMain` dipecah menjadi dua `SidebarGroup` dengan `SidebarGroupLabel`: **Scan** ("Scan baru", "Daftar scan") dan **Deret waktu** ("Katalog dataset", "Unggah data seri"). Label grup semula "Ekosistem" (A1.6) diganti agar tidak merujuk ke satu ekosistem atau sistem sumber (ADR 0035 K5). "Token API" pindah ke menu `NavUser` karena berlaku untuk kedua grup.
- **Netral sumber [K, pemilik repo 09/12/2026]:** teks yang tampil di layar 07–09 tidak menyebut Terusan atau sistem sumber lain, karena Ceteris tidak dibuat hanya untuk satu sumber (ADR 0035 K5). Sumber disebut umum ("sumber", "sumber data"); tautan ke sumber memakai label "Buka di sumber". Nama sistem sumber tetap tercatat di kontrak dan dokumen internal.
- **Halaman awal:** sampai RBAC (Phase 23) tidak ada peran per pengguna, jadi halaman awal tetap 01 Unggah dan grup Ekosistem tampil untuk semua akun ([ADR 0034](../decisions/0034-discovery-ekosistem-phase-17.md) A4.3). **Sejak Phase 23 (25/12/2026):** viewer diarahkan dari `/` ke 07, karena layar 01 adalah unggahan; editor dan admin tetap di 01.
- **Revisi Phase 24 ([K] 25/12/2026):** "Katalog dataset" menjadi butir tersendiri di atas grup "Scan" dan "Deret waktu", karena memuat kedua jenis, dan mengarah ke `/katalog`. Halaman awal viewer menjadi `/katalog`.

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `SidebarGroup`, `SidebarGroupLabel` (bagian `sidebar`, sudah terpasang) | Dua grup navigasi | Pengelompokan bawaan block `dashboard-01`; tidak perlu komponen baru |
| `DropdownMenu` (sudah terpasang) | Butir "Token API" di `NavUser` | Menu akun yang sudah ada |

- **Revisi Phase 26 ([K] 29/12/2026):** butir "Tindak lanjut" di bawah "Katalog dataset", dengan jumlah tugas `open` dan `in_progress` milik pengguna (F-L27). Jumlah nol tidak ditampilkan. Jumlah dimuat ulang saat berpindah halaman dan setelah tugas diubah; bila gagal dimuat, butir tampil tanpa jumlah.

### 4.10 `07-katalog-dataset` (Phase 17, [K])

Untuk E1 dan E2 yang mencari seri pengganti: daftar dataset yang **sudah dinilai Ceteris**, dengan tingkat trust signal terkini. Bukan salinan katalog sumber (ADR 0023 K5): metadata sumber hanya nama dataset, tautan ke sumber, dan tanggal data.

- **Isi:** pita eksperimental (register klaim bagian 1A); kolom pencarian nama dataset; filter tingkat trust signal dan kesegaran; tabel dengan kolom nama dataset, jumlah seri, jumlah seri per tingkat (`perlu_ditinjau`, `tanpa_temuan`, `tidak_dinilai`), tanggal penilaian terakhir, tanggal data, dan tautan "Lihat penilaian".
- **Urutan:** dari API. UI tidak menghitung tingkat atau jumlah sendiri (AGENTS.md butir 12).
- **Keadaan:** belum ada dataset dinilai → `Empty` "Belum ada dataset yang dinilai" dengan tombol "Unggah data seri" ke layar 09. Ceteris tidak terhubung ke sumber ([ADR 0035](../decisions/0035-terusan-terpisah-impor-manual.md)), jadi katalog hanya berisi dataset yang pernah diunggah, dengan tanggal data dari unggahan terakhirnya.

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `InputGroup` (terpasang Phase 20) | Pencarian dengan ikon `search` | Ikon dan input satu kesatuan dengan label yang benar |
| `Select` (sudah terpasang) | Filter tingkat dan kesegaran | Pola pemilih yang sama dengan layar 04 |
| `Table` (sudah terpasang); kartu `<ul>` di bawah 768 px | Daftar dataset | Pola tabel dan kartu seluler W5-A9 |
| `Pagination` (terpasang Phase 20) | Halaman daftar | Katalog bisa ratusan dataset; ukuran halaman dari API |
| `Badge` dengan ikon (sudah terpasang) | Tingkat trust signal | Ikon dan teks bersama, seperti status scan (ADR 0003 pedoman 6) |
| `Empty`, `Alert`, `Skeleton` (sudah terpasang) | Keadaan kosong, galat, memuat | Keadaan lintas layar (3.2) |

Label tingkat trust signal (BR-95, BR-96). Kata "terpercaya", "valid", atau "benar" tidak dipakai:

| `trust.level` | Label | Ikon (lucide) | Gaya `Badge` |
| --- | --- | --- | --- |
| `perlu_ditinjau` | Perlu ditinjau | `flag` | `outline` dengan border `foreground` |
| `tanpa_temuan` | Tanpa temuan terbaru (G10-24: temuan lama di luar periode terbaru tetap terhitung di kolom "Temuan (seluruh seri)") | `circle-minus` | `secondary` |
| `tidak_dinilai` | Tidak dinilai | `circle-dashed` | `outline`, garis putus-putus |

Warna merah (`destructive`) tidak dipakai di layar ekosistem agar tidak tertukar dengan status `material` modul dampak.

**Status Phase 20 [F]:** dibangun di `web/src/app/(app)/deret-waktu/` dengan `GET /v1/source-datasets`. Pencarian mencocokkan nama atau ID dataset; filter tingkat dan kesegaran menyaring dataset yang punya minimal satu seri dengan nilai itu. Ukuran halaman 25; UI meminta satu baris lebih untuk mengetahui ada halaman berikutnya. Kolom tambahan: jumlah seri `terlambat`. Pencarian, filter, dan halaman disimpan di URL (`q`, `tingkat`, `kesegaran`, `halaman`).

**Revisi Phase 24, katalog gabungan (F-L22, BR-67; [K] pemilik repo 25/12/2026).** Bagian ini mengganti isi, tabel, dan alamat di atas; label tingkat, keadaan galat, dan pola halaman tetap berlaku.

- **Alamat** `/katalog`, dari `GET /v1/catalog`. `/deret-waktu` dialihkan ke `/katalog?jenis=deret-waktu` dengan `q`, `tingkat`, `kesegaran`, dan `halaman` yang sama.
- **Baris:** jenis (`Badge` "Scan" atau "Deret waktu"), nama dan ID dataset, kondisi terakhir, waktu diperbarui, pengunggah (email, atau "Tidak tercatat"), dan tautan. Tanpa ΔAUC dan tanpa skor gabungan.
- **Kondisi terakhir:** scan menampilkan `Badge` status dari scan selesai terbaru, atau status proses bila belum ada yang selesai. Deret waktu menampilkan jumlah seri per tingkat dan jumlah yang terlambat. Baris eksperimental diberi label "Eksperimental" (BR-35).
- **Tautan:** "Lihat laporan" (scan selesai), "Lihat status" (scan lain), atau "Lihat penilaian" (deret waktu).
- **Filter di URL:** `q`, `jenis` (`scan`, `deret-waktu`), `pengunggah=saya`, `status`, `tingkat`, `kesegaran`, `halaman`. Memilih status mengubah jenis menjadi scan; memilih tingkat atau kesegaran mengubahnya menjadi deret waktu. Mengganti jenis membuang filter milik jenis lain, dan filter yang tidak berlaku untuk jenis terpilih tidak tampil.
- **Keadaan kosong:** `Empty` "Belum ada dataset" dengan tombol "Scan baru" dan "Unggah data seri" (hanya editor dan admin).
- **Komponen:** `Select` (jenis, pengunggah, status, tingkat, kesegaran), `InputGroup`, `Table`, `Badge`, `Pagination`, `Empty`, dan `Alert`. Semua sudah terpasang.

### 4.11 `08-penilaian-dataset` (Phase 17, [K])

Hasil penilaian satu dataset: penilaian terbaru per seri dari semua `AssessmentReport` dataset itu (`architecture.md` 6.6, [ADR 0035](../decisions/0035-terusan-terpisah-impor-manual.md) K4). Kepala menyebut jumlah unggahan yang digabung.

- **Kepala:** nama dataset, tautan "Buka di sumber", tanggal data dan tanggal penilaian, versi aturan (`rule_version`), pita eksperimental.
- **Ringkasan:** `SectionCards` berisi jumlah seri per tingkat trust signal dan jumlah seri `terlambat`.
- **Daftar seri:** satu baris per seri (indikator, wilayah, satuan, frekuensi, tingkat, kesegaran, jumlah temuan). Baris dibuka untuk melihat **alasan** (BR-96): jenis temuan, periode, skor, besar pergeseran untuk `level_shift`, sumber alasan (tampil "Ceteris" atau "Sumber data"), dan sinyal kualitas dari sumber apa adanya.
- **Tanpa grafik seri di versi pertama [T]:** menggambar seri butuh nilai seri lengkap, padahal Ceteris tidak menyimpannya (BR-97, AC-6). Pengguna membuka seri di sumbernya lewat tautan. Grafik baru dirancang bila diputuskan bahwa API boleh meneruskan seri dari sumber saat dibuka tanpa menyimpannya ([ADR 0034](../decisions/0034-discovery-ekosistem-phase-17.md) bagian D).
- **Teks parameter:** satu kalimat tetap menjelaskan cara temuan dibuat, misalnya "Ditandai bila menyimpang lebih dari 3,5 kali sebaran robust dari median 4 periode sebelumnya", dibentuk dari `parameters` laporan, bukan diketik di UI.

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Card` (`SectionCards`, sudah terpasang) | Ringkasan per tingkat | Pola ringkasan layar 03 |
| `Table` (sudah terpasang) | Daftar seri | Header kolom semantik untuk pembaca layar |
| `Accordion` (terpasang Phase 20) | Membuka alasan per seri | Rincian bertingkat yang bisa dibuka papan ketik, dengan `aria-expanded` bawaan |
| `Badge` dengan ikon (sudah terpasang) | Tingkat, kesegaran, jenis temuan | Ikon dan teks bersama |
| `Tooltip` (sudah terpasang) | Penjelasan singkat jenis temuan | Istilah `spike`, `level_shift` diterjemahkan ke bahasa awam |
| `Alert` (sudah terpasang) | Laporan `experimental` dan galat | Pola pita eksperimental yang sama |

**Status Phase 20 [F]:** dibangun dengan `GET /v1/source-datasets/{dataset_id}` dan daftar unggahan terbaru. Selama ada unggahan `queued` atau `running`, layar menampilkan status penilaian dan memuat ulang data setelah selesai; unggahan yang ditolak tampil dengan alasannya dari katalog galat. Tautan "Buka di sumber" hanya tampil bila `CETERIS_SOURCE_DATASET_URL` diisi. Tambahan: tombol "Unggah" ke layar 09 dengan ID dataset terisi, dan rincian per seri (jumlah observasi dan observasi kosong, unggahan asal). Sinyal kualitas dari sumber tampil "Tidak ada" sampai berkasnya didukung (K3.4).

**Perbaikan audit G10 [F]:**

- Polling mengikuti C-5 seperti layar 02: jeda 2 detik ×1,5 sampai 10 detik, satu permintaan selesai sebelum berikutnya, berhenti saat tab tersembunyi, *alert* setelah 3 galat berturut-turut; selesainya penilaian diumumkan lewat *live region* yang selalu terpasang.
- Galat HTTP tampil dengan kode dan statusnya (bukan "server tidak terjangkau"); bila hanya daftar unggahan yang gagal, penilaian yang sudah termuat tetap tampil.
- Di bawah 768 px daftar seri tampil sebagai kartu.
- Rincian per seri menambah rentang periode yang diunggah dan versi aturan unggahan asalnya; besar pergeseran diformat sesuai besarnya, tidak dibulatkan seperti skor.
- Kalimat metode memuat ambang pergeseran level (`shift_threshold`) dan menjelaskan bahwa hanya temuan di N periode terakhir yang membuat seri perlu ditinjau.

**Revisi Phase 26 (F-L26; [K] pemilik repo 29/12/2026):** temuan yang menjadi tugas menampilkan tombol statusnya di kolom "Tindak lanjut" pada tabel temuan per seri, dan seri `terlambat` di samping alasannya. Tombol membuka panel 4.16. Temuan di luar jendela periode terbaru berisi "—" karena tidak menjadi tugas (BR-57).

### 4.12 `09-unggah-data-seri` (Phase 17, [K])

Jalur masuk data deret waktu sejak [ADR 0035](../decisions/0035-terusan-terpisah-impor-manual.md): pengguna mengekspor observasi dari sumbernya, lalu mengunggahnya di sini. Sumber pertama adalah Terusan, tetapi layar ini tidak menyebutnya (K5). Pola dan perilakunya mengikuti layar 01 Unggah (4.2), termasuk aksesibilitas W5-A8.

- **Isi formulir:**
  - **Berkas observasi** (wajib, boleh lebih dari satu): CSV observasi dari satu dataset. Bila ekspor sumber terbagi per halaman, semua halaman dipilih sekaligus (ADR 0035 K4). Tautan "Format berkas" menjelaskan kolom wajib (ADR 0035 K3.2) tanpa menyebut sistem sumber.
  - **ID dataset di sumber** (wajib): seperti tercantum di sumber data, karena tidak ada di berkas; dipakai untuk tautan "Buka di sumber" di layar 08.
  - **Tanggal data** (wajib): tanggal pembaruan terakhir di sumber (BR-97).
  - **Jeda rilis dalam hari** (opsional): satu nilai untuk unggahan ini. Tanpa itu kesegaran tampil `tidak_dinilai` (BR-94).
  - **Pernyataan cakupan** (kotak centang): "Unggahan ini memuat observasi terbaru setiap seri". Tanpa centang, kesegaran tampil `tidak_dinilai` dengan alasan `coverage_unconfirmed` (ADR 0035 K3.8).
  - **Berkas sinyal kualitas dari sumber** (opsional): ditampilkan apa adanya di layar 08 (ADR 0035 K3.4).
- **Pratinjau sebelum dikirim:** setelah berkas dipilih, server membaca kolom dan menampilkan tabel seri yang terdeteksi: indikator, wilayah, satuan, frekuensi turunan dari `period`, rentang periode, jumlah observasi, dan jumlah `missing`. Seri dengan frekuensi tak dikenali mendapat `Select` frekuensi di barisnya. Jumlah observasi ganda yang digabung (`observation_id` sama) ditampilkan. Pratinjau hanya menampilkan ringkasan, bukan nilai observasi (AC-6).
- **Setelah unggah:** pindah ke layar 08 dengan status penilaian, seperti layar 02 untuk scan.
- **Galat:** berkas tanpa kolom wajib ditolak dengan daftar kolom yang hilang; `observation_id` sama dengan isi berbeda ditolak dengan nama berkasnya; tidak ada penilaian parsial. Berkas dari dataset berbeda **tidak bisa dideteksi**, karena ID dataset tidak ada di berkas ekspor (audit G10). Pesannya masuk katalog galat (bagian 6.1) saat kodenya ditetapkan.

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Field`, `Input` (sudah terpasang) | Berkas (`multiple`), ID dataset, jeda rilis | Pola formulir layar 00 dan 01 dengan label dan `FieldError` |
| `Checkbox` (terpasang Phase 20) | Pernyataan cakupan | Pilihan ya/tidak yang harus disengaja, dengan label yang bisa diklik |
| `Table` (sudah terpasang) | Pratinjau seri terdeteksi | Data tabular per seri, sama dengan pola layar 04 dan 06 |
| `Select` (sudah terpasang) | Frekuensi untuk seri yang tak dikenali (harian, mingguan, bulanan, kuartalan, tahunan) | Nilai tertutup; tidak ada teks bebas |
| `Calendar` dengan `Popover` (`calendar` terpasang Phase 20) | Tanggal data | Pola pemilih tanggal shadcn; tanggal tampil DD/MM/YYYY (K-2) |
| `Progress`, `Alert`, `Button` (sudah terpasang) | Kemajuan unggah, galat, kirim | Sama dengan layar 01 |

**Status Phase 20 [F], dengan penyimpangan:**

- Pratinjau memakai `POST /v1/assessments/preview`, yang membaca berkas di proses API tanpa menyimpannya.
- **Frekuensi:** API menerima satu frekuensi pengunggah per unggahan dan menerapkannya ke semua seri yang frekuensinya tidak terbaca dari `period` (K3.3). Jadi layar memakai satu `Select` di bawah tabel pratinjau, bukan satu per baris, dan pratinjau dijalankan ulang setelah dipilih. Pilihan mengikuti nilai yang diterima pembaca: tahunan, kuartalan, bulanan, harian (tanpa mingguan). Frekuensi per seri **[T]** menunggu kebutuhan dari uji coba.
- **Nama dataset** (opsional) ditambahkan atas keputusan pemilik repo 10/12/2026; katalog memakai ID dataset bila nama kosong.
- Tautan "Format berkas" diganti keterangan kolom wajib di bawah isian berkas.
- **Berkas sinyal kualitas dari sumber belum dibuat** (*carry-forward*, K3.4: kolom ekspornya belum diketahui).

**Perbaikan audit G10 [F]:**

- Pratinjau dibatasi 20 MB total (keputusan pemilik repo, pengecualian AC-6). Di atas batas itu layar memberi tahu bahwa pratinjau dilewati, dan unggahan tetap bisa dikirim. Galat jaringan atau server pada pratinjau tidak memblokir unggahan dan punya tombol "Coba lagi"; hanya `input_contract` (dan 415) yang memblokir.
- Pratinjau lama tetap tampil selama dibaca ulang setelah frekuensi dipilih, agar fokus papan ketik tidak hilang; setelah "Batal", fokus pindah ke tombol kirim.
- Alert berkas dan setiap `FieldError` ditautkan ke isiannya lewat `aria-describedby`; nama berkas yang dipilih ditampilkan.
- ID dataset diperiksa di klien dengan aturan API (diawali huruf atau angka; `unggah` ditolak karena menutupi halaman ini).
- Antrean penilaian yang mati (503) punya teks sendiri; batas ukuran (413) menyebut batas seluruh unggahan.
- Di bawah 768 px pratinjau seri tampil sebagai kartu.

### 4.13 `10-pengguna` (Phase 23, [K])

Khusus admin (US8.4). Rute `/pengguna`, sumber data `GET /v1/users` dan `PATCH /v1/users/{id}`.

- **Isi:** keterangan bahwa akun baru dibuat operator lewat CLI, lalu tabel dengan kolom email, peran, status, dibuat, dan aksi. Akun sendiri diberi `Badge` "Anda".
- **Mengubah peran:** memilih peran di `Select` membuka `AlertDialog` yang menyebut email, peran lama, dan peran baru; peran berubah hanya setelah dikonfirmasi. "Nonaktifkan" memakai `AlertDialog` yang menyebut bahwa semua token akun itu dicabut. "Aktifkan" langsung dikerjakan.
- **Galat:** `409 last_admin` tampil sebagai `Alert` "Instans harus punya minimal satu admin aktif." di dalam dialog, dan dialog tetap terbuka. Galat lain mengikuti 3.2.
- Setelah berhasil, daftar dimuat ulang dan `role="status"` mengumumkan perubahannya.

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Table`; kartu `<ul>` di bawah 768 px | Daftar akun | Pola W5-A9 |
| `Select` | Peran akun | Pilihan tunggal yang pendek, sama dengan pemilih lain |
| `AlertDialog` | Konfirmasi perubahan | Akibatnya langsung ke akses orang lain |
| `Badge` | Status akun dan "Anda" | Label singkat dengan teks |
| `Alert`, `Skeleton` | Galat, memuat | Keadaan lintas layar (3.2) |

### 4.14 `11-audit` (Phase 23, [K])

Khusus admin (US8.5). Rute `/audit`, sumber data `GET /v1/audit-events`.

- **Isi:** filter tindakan, lalu tabel dengan kolom waktu, pelaku (email, atau "CLI operator"), tindakan, target, dan tombol "Rincian". `Sheet` rincian menampilkan ID peristiwa, asal, token, serta nilai sebelum dan sesudah per field.
- **Halaman:** 50 baris; UI meminta satu baris lebih untuk mengetahui ada halaman berikutnya. Filter dan halaman disimpan di URL (`tindakan`, `halaman`).
- **Keadaan:** tanpa hasil → `Empty` "Belum ada peristiwa" atau "Tidak ada peristiwa yang cocok" dengan tombol hapus filter.

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Table`; kartu `<ul>` di bawah 768 px | Daftar peristiwa | Pola W5-A9 |
| `Select` | Filter tindakan | Pola filter layar 07 |
| `Sheet` | Rincian peristiwa | Pembaca tidak kehilangan posisi di daftar |
| `Pagination` | Halaman | Pola layar 07 |
| `Empty`, `Alert`, `Skeleton` | Kosong, galat, memuat | Keadaan lintas layar (3.2) |

### 4.15 Aksi menurut peran (Phase 23, [K])

Server selalu menegakkan izin (BR-74); UI hanya menyembunyikan aksi yang akan ditolak, memakai `role` dari `GET /v1/me`.

| Tempat | Viewer | Editor | Admin |
| --- | --- | --- | --- |
| Sidebar "Scan baru" dan "Unggah data seri" | Tidak tampil | Tampil | Tampil |
| Sidebar grup "Administrasi" ("Pengguna", "Audit") | Tidak tampil | Tidak tampil | Tampil |
| Formulir perubahan di panel tindak lanjut (4.16) | Tidak tampil; rincian dan riwayat terbaca | Tampil | Tampil |
| Formulir kebijakan gate (4.17) | Tidak tampil; nilainya terbaca | Tampil | Tampil |
| "Scan baru untuk dataset ini", "Hapus scan", tombol unggah di keadaan kosong | Tidak tampil | Tampil | Tampil |
| `/` | Diarahkan ke 07 (`/katalog`) | 01 Unggah | 01 Unggah |

Halaman yang dibuka langsung tanpa izin menampilkan `Empty` "Anda tidak punya akses ke halaman ini". Bila `GET /v1/me` gagal karena jaringan, peran dianggap tidak diketahui: aksi tulis tetap tampil dan ditolak server bila perlu, sedangkan menu admin tidak tampil.

### 4.16 `12-tindak-lanjut` (Phase 26, [K])

Rute `/tindak-lanjut`, untuk semua akun (US3.4, US3.5). Sumber data `GET /v1/followups`.

- **Daftar:** temuan, dataset (dengan seri dan periode untuk deret waktu), status, penanggung jawab, terakhir terlihat, dan tombol "Rincian". `Badge` "Muncul lagi" dan "Tidak muncul di hasil terbaru" tampil di samping temuan. Urutan dari API: yang terakhir terlihat lebih dulu.
- **Filter di URL:** `status` (bawaan "Belum selesai": `open` dan `in_progress`), `untuk` (`saya`, `kosong`), `jenis` (`scan`, `deret-waktu`), `temuan`, `dataset`, dan `halaman`. Nilai yang tidak dikenal diabaikan. 50 baris per halaman, dengan jumlah total.
- **Panel (`Sheet`), dipakai juga di layar 03 dan 08:** rincian temuan dan tautan ke hasil terakhir; formulir status, penanggung jawab, dan catatan (editor dan admin); lalu riwayat, terbaru lebih dulu. Catatan paling panjang 500 karakter, dengan peringatan agar tidak menempelkan data mentah atau data pribadi.
- **Setelah menyimpan** panel tetap terbuka dan `role="status"` mengumumkannya. Daftar baru dimuat ulang saat panel ditutup, supaya panel tidak hilang ketika tugasnya keluar dari filter; fokus lalu pindah ke jumlah tugas.
- **Selama menyimpan** isian terkunci dan panel tidak bisa ditutup, supaya galat dan catatan tidak hilang; permintaan berhenti setelah 30 detik. Di layar 08, pemuatan ulang otomatis menunggu sampai panel ditutup.
- **`409 followup_changed`:** panel memuat keadaan terbaru, catatan yang sudah diketik tetap ada, dan `Alert` meminta pengguna memeriksa lalu menyimpan lagi.
- **Penanggung jawab yang nonaktif atau bukan editor lagi** tetap tampil dengan keterangan.
- Layar tidak menampilkan persentase ketepatan (BR-58, KT-02) dan tidak menghitung status.

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Table`; kartu `<ul>` di bawah 768 px | Daftar tugas | Pola W5-A9 |
| `Select` | Filter, status, dan penanggung jawab | Pilihan tunggal yang pendek |
| `Sheet` | Rincian, formulir, dan riwayat | Pembaca tidak kehilangan posisi di daftar atau laporan |
| `Textarea`, `Label` | Catatan | Teks bebas beberapa baris |
| `Badge` | Status dan tanda | Label singkat dengan teks |
| `Pagination`, `Empty`, `Alert`, `Skeleton` | Halaman dan keadaan | Pola layar 11 dan 3.2 |

### 4.17 `13-kebijakan-gate` (Phase 26, [K])

Rute `/dataset/{dataset_id}/kebijakan-gate` (US3.6, F-L06), dibuka dari tombol "Kebijakan gate" di `SiteHeader` layar 04. Sumber data `GET` dan `PUT /v1/datasets/{id}/gate-policy`; tidak ada penambahan `/v1`.

- **Keterangan:** kapan kebijakan dipakai (`ceteris gate periksa`), bahwa perubahan hanya berlaku untuk pemeriksaan berikutnya, dan waktu perubahan terakhir atau "Belum pernah diatur". Akun pengubah tidak ditampilkan karena API hanya memberi ID; pelakunya ada di layar 11.
- **`Alert` BR-51:** data `material` masih memberi `warn`, bukan `block`. Selalu tampil, sebelum isian.
- **Ambang ΔAUC (opsional):** angka dengan koma atau titik desimal. Kosong berarti ambang `T` setiap scan. UI hanya memeriksa bahwa isinya angka; batas 0,01 sampai 1 diperiksa server (BR-50) dan pesannya tampil di bidang itu.
- **Bila scan ditolak kontrak input:** `warn` atau `block` (BR-56).
- **Alamat webhook (opsional):** `https`, ke alamat publik. Penolakan `422 webhook_blocked` tampil di bidang ini. Keterangannya menyebut bahwa alamat terbaca semua akun dan tercatat di audit.
- **Keputusan yang dikirim:** `allow`, `warn`, `block`. `error` selalu dikirim bila alamat diisi.
- **Nama keputusan** memakai kode yang sama dengan CLI dan webhook, diikuti artinya (menutup bagian K-1 yang ditunda ke R2).
- **Rahasia webhook** tampil sekali di `Dialog` dengan tombol "Salin", hanya bila respons `PUT` memuatnya. Klik di luar tidak menutup `Dialog`. Teksnya dibuang dari memori saat ditutup dan tidak pernah masuk `localStorage`, URL, atau log. Keterangan bidang alamat menjelaskan cara mendapat rahasia baru: kosongkan alamat, simpan, lalu isi lagi.
- **Selama menyimpan** isian tidak berubah dan tombol `aria-busy`; permintaan berhenti setelah 30 detik. Setelah berhasil, isian memuat nilai dari server dan `role="status"` mengumumkannya. Bila gagal, isian tetap ada.
- **Viewer** melihat nilai yang sama sebagai daftar baca, tanpa formulir (4.15).
- **Keterbatasan:** `PUT` mengganti seluruh kebijakan tanpa nomor versi, sehingga dua orang yang menyimpan bersamaan saling menimpa; keduanya tercatat di audit (BR-54).

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Card` | Wadah formulir atau daftar baca | Pola layar 00 dan 01 |
| `Field`, `FieldSet`, `FieldLegend`, `FieldDescription`, `FieldError`, `Input` | Ambang, alamat, dan galat 422 per bidang | Pola formulir yang sama dengan layar lain |
| `RadioGroup` (**baru dipasang**) | Perlakuan scan ditolak | Dua pilihan beserta artinya terbaca sekaligus, tanpa membuka daftar |
| `Checkbox` | Keputusan yang dikirim | Pilihan boleh lebih dari satu |
| `Dialog`, `Input` (`readOnly`), `Button` | Rahasia sekali tampil | Pola token API (4.7) |
| `Alert`, `Empty` | BR-51, galat, dataset tidak ditemukan | Pola 3.2 |

## 5. Spesifikasi grafik (ECharts lewat `<CeterisChart>`)

Dua grafik: G1 di layar 03 dan, sejak revisi Phase 15, G3 di layar 04. G2 dikeluarkan dari R1 (K-12). Heatmap kolom × jenis temuan, histogram profil, dan reliability diagram tidak dibuat karena datanya tidak ada di `ScanReport` 1.0.

### G1 — Interval ΔAUC terhadap ambang (layar 03)

| Aspek | Spesifikasi |
| --- | --- |
| Tipe | `custom` series (titik dan whisker horizontal, satu baris), `markLine` vertikal untuk ambang |
| Sumbu x | ΔAUC; rentang mencakup `interval_90`, `threshold`, dan 0 |
| Whisker | `estimate.interval_90[0]` sampai `estimate.interval_90[1]` |
| Titik | `estimate.delta`; **tidak digambar** bila `status.value = tidak_yakin` |
| Garis ambang | `status.threshold`, berlabel "T" |
| Gaya `tidak_yakin` | Whisker putus-putus lewat `lineStyle.type: 'dashed'`; `decal` tidak berlaku untuk garis `custom` series (W5-A7) |
| Aksesibilitas | Kontainer `role="img"` dengan `aria-labelledby` ke padanan teks di kartu grafik, yang memuat interval, ambang T, dan estimasi (atau "tanpa titik estimasi") di semua lebar. `aria.label.description` ditulis eksplisit dalam Bahasa Indonesia, bukan template bawaan (W5-A7) |
| Kosong atau memuat | Ditangani `<CeterisChart>` |

### G2 — Interval mini per baris (dikeluarkan dari R1, K-12)

Spesifikasi di bawah disimpan sebagai rujukan bila layar 04 kelak memuat angka bersama flag OOD. Bentuk yang sama dengan G1 tanpa sumbu dan label, dari `ScanSummary.delta` dan `ScanSummary.interval_90`. Skala x sama untuk semua baris dalam satu kelompok versi model (bagian 4.5, W4-03); kelompok yang berbeda punya skala sendiri, agar interval dari versi model berbeda tidak dibandingkan secara visual (BR-62). Titik tidak digambar bila `status_value = tidak_yakin`. Garis ambang tidak digambar karena `ScanSummary` tidak memuat `threshold`. Baris tanpa hasil (`delta` kosong) tidak menampilkan grafik. Bila kelak dipakai, G2 diberi `aria-hidden="true"` karena angkanya ada sebagai teks di baris yang sama (W5-A7).

### G3 — Tren ΔAUC per versi model (layar 04, revisi Phase 15)

| Aspek | Spesifikasi |
| --- | --- |
| Data | Baris `scans[]` dengan `status = done` dan `model_version` sama dengan versi terpilih. Hanya **satu versi model** per grafik (BR-62); versi lain tidak pernah digambar pada sumbu yang sama |
| Pemilih versi | `Select` dengan `Label` "Versi model" di atas grafik. Pilihannya versi model dari baris `done`, menurut urutan kemunculan di API. Bawaan: versi terbaru yang punya minimal dua scan selesai; bila tidak ada, versi scan selesai terbaru. Hanya tampil bila ada lebih dari satu versi |
| Tipe | `custom` series: whisker vertikal dan titik per scan, bentuk yang sama dengan G1 diputar 90° |
| Sumbu x | Waktu (`created_at`), `type: 'time'`, label DD/MM/YYYY HH.mm (scan ulang di hari yang sama sering terjadi), `boundaryGap` 5% agar whisker pertama dan terakhir tidak terpotong di tepi |
| Sumbu y | ΔAUC; rentang mencakup semua interval yang digambar dan 0. Label tiga desimal dengan koma (bagian 6) |
| Whisker | `interval_90` tiap scan; putus-putus (`lineStyle.type: 'dashed'`) bila `status_value = tidak_yakin` |
| Titik | `delta`; **tidak digambar** bila `status_value = tidak_yakin` (sama dengan G1, BR-33) |
| Garis antar-scan | **Tidak ada.** Garis penghubung menyiratkan nilai di antara dua scan dan arah perubahan yang tidak ada di register klaim (BR-64, K-16) |
| Garis ambang | **Tidak digambar.** `ScanSummary` tidak memuat `threshold`, dan T bisa berbeda per scan (BR-05). Status tiap scan ada di tabel |
| Flag OOD | Label teks "OOD" di atas whisker untuk scan dengan `ood_high` di `status_reasons` (BR-65, K-18) |
| Tooltip | Tanggal, estimasi titik atau "tanpa titik estimasi", interval, label status, flag OOD. Tooltip bukan satu-satunya pembawa angka |
| Aksesibilitas | Kontainer `role="img"` dengan `aria-labelledby` ke ringkasan teks di kartu: "N scan selesai dengan model X, DD/MM/YYYY sampai DD/MM/YYYY. Angka tiap scan ada di tabel daftar scan." Angka per scan ada sebagai teks di tabel (bagian 4.5). `aria.label.description` ditulis eksplisit dalam Bahasa Indonesia |
| Kurang dari dua scan | `Empty` di dalam kartu: "Tren muncul setelah dua scan selesai dengan versi model yang sama." |
| Kosong atau memuat | Ditangani `<CeterisChart>` |

## 6. Aturan tampil angka dan ketidakpastian

| Hal | Aturan | Contoh (ilustrasi) |
| --- | --- | --- |
| ΔAUC | Tiga desimal, tanda eksplisit, koma desimal, tanda minus U+2212 | +0,023; −0,004 |
| Interval 90% | Kurung siku, pemisah titik koma | [+0,008; +0,041] |
| Ambang `T` | Tiga desimal | 0,010 |
| ΔAUC relatif | Tidak tampil di R1 (KL-08 ditolak) | — |
| Baris terdampak | Persen satu desimal | 12,4% |
| Tanggal dan waktu | DD/MM/YYYY HH.mm, zona waktu peramban | 15/11/2026 14.05 |

- **Tidak ada pembulatan status di UI.** Pembulatan tampilan tidak boleh membuat interval terlihat tidak memotong `T` padahal statusnya `tidak_yakin`: bila angka yang dibulatkan tampak bertentangan dengan status, nilai penuh tersedia di `Popover`, dan status dari API tetap yang ditampilkan (BR-33, BR-34). **Revisi 06/12/2026 [K] (Phase 11):** `Popover` "Nilai penuh" selalu tersedia di kartu ΔAUC, karena mendeteksi "tampak bertentangan" mengharuskan UI membandingkan angka dengan `T`, yang dilarang bagian 8 (uji statik).
- **Angka ΔAUC tidak pernah tampil tanpa interval dan kalimat kondisi** (BR-06), termasuk di ekspor HTML.
- **Interval selalu didampingi flag OOD** (BR-65).
- **Label eksperimental** mengikuti `model.experimental` (BR-35). Kata "akurat" dan "terbukti" tidak dipakai di teks UI (AGENTS.md butir 9).
- **UI tidak menghitung status, ambang, urutan temuan, atau flag OOD.** Semuanya dibaca dari `ScanReport`.

### 6.1 Katalog teks

Semua teks yang berasal dari kode API ada di sini. Daftar kode diambil dari kode server per 04/12/2026 **[F]**; teks Indonesianya usulan agent yang disetujui bersama dokumen ini di G6.

- String berbentuk `"kode: rincian"` dipecah pada titik dua pertama. Kode dipetakan ke teks di bawah; rinciannya ditampilkan apa adanya dalam huruf monospace.
- **Kode yang tidak ada di katalog ditampilkan sebagai string aslinya**, tanpa ditebak artinya.
- Uji katalog (bagian 8) memastikan setiap kode di kode server punya baris di sini.

**`status.reasons`** (`ceteris/scan.py`, `_status`)

| Kode | Teks | Aturan |
| --- | --- | --- |
| `interval_above_threshold` | Seluruh interval 90% berada di atas ambang T. | BR-31 |
| `interval_below_threshold` | Seluruh interval 90% berada di bawah ambang T. | BR-32 |
| `interval_crosses_threshold` | Interval 90% menyentuh atau memotong ambang T, sehingga status tidak dapat ditentukan. | BR-33 |
| `ood_high` | Skor OOD melewati ambang p95 korpus; status dipaksa tidak yakin. | BR-24, BR-33, BR-65 |
| `target_leakage` | Ada fitur yang diduga membocorkan target; status tidak dapat ditentukan. | BR-15, BR-33 |

**`input_warnings`** (`ceteris/dqprofile.py`, `ceteris/scan.py`)

| Kode | Teks (diikuti rincian: nama kolom atau jumlah baris) | Aturan |
| --- | --- | --- |
| `target_leakage_suspected` | Kolom ini diduga membocorkan target: | BR-15 |
| `target_missing_rows_excluded` | Baris tanpa nilai target dikeluarkan dari scan: | — |
| `id_column_dropped` | Kolom dikeluarkan karena terdeteksi sebagai kolom ID: | BR-13 |
| `text_column_dropped` | Kolom dikeluarkan karena berisi teks bebas: | BR-14 |
| `datetime_converted` | Kolom tanggal diubah menjadi jumlah hari: | BR-14 |
| `outside_corpus_range` | Jumlah baris di luar rentang korpus pelatihan; status tetap mengikuti aturan biasa: | ADR 0016 K5 |
| `csv_integer_low_cardinality` | Kolom bilangan bulat dengan sedikit nilai unik dibaca sebagai angka; periksa apakah seharusnya kategori: | ADR 0014 |

**Penolakan kontrak input** (`error.details` saat `error.code = input_contract`)

| Kode | Teks | Aturan |
| --- | --- | --- |
| `format_unsupported` | Format berkas tidak didukung. Gunakan CSV atau Parquet. | BR-10 |
| `target_missing` | Kolom target tidak ditemukan di berkas. Periksa ejaan nama kolom. | BR-11 |
| `too_many_rows` | Jumlah baris melebihi batas scan. | BR-10 |
| `too_many_columns` | Jumlah kolom fitur melebihi batas scan. | BR-10 |
| `class_count` | Jumlah kelas target di luar rentang yang didukung. | BR-11 |
| `class_too_small` | Ada kelas target dengan terlalu sedikit baris. | BR-11 |
| `no_features` | Semua kolom fitur dikeluarkan kontrak input, sehingga tidak ada yang bisa dipindai. | BR-13, BR-14 |

**`ScanOut.error.code`** saat `failed` (`server/ceteris_server/worker.py`)

| Kode | Judul `Alert` |
| --- | --- |
| `input_contract` | Data ditolak kontrak input |
| `artifact` | Model atau profil tidak cocok dengan versi yang terpasang |
| `snapshot` | Berkas unggahan tidak dapat dibaca dari penyimpanan |
| `internal` | Scan gagal karena galat internal |

**Galat API** (`server/ceteris_server/api.py`)

| Kode HTTP dan `error.code` | Teks |
| --- | --- |
| 401 `unauthorized` di `/masuk` | Email atau kata sandi salah. |
| 401 `unauthorized` di layar lain | Sesi Anda berakhir. Masuk lagi untuk melanjutkan. |
| 404 `not_found` | Data yang diminta tidak ditemukan. |
| 409 `not_ready` | Scan belum selesai. |
| 413 `upload_too_large` | Berkas lebih dari 500 MB. Gunakan SDK atau CLI untuk data besar. |
| 415 `input_contract` | Teks dari tabel penolakan kontrak input |
| 422 `validation` | Pesan per bidang dari `error.details` |
| 501 `not_implemented` | Tidak dipakai UI (ekspor HTML dibuat web UI, bagian 4.6) |
| Tanpa respons | Tidak dapat menghubungi server Ceteris. |

**`ScanOut.status` dan `ScanSummary.status`** (status eksekusi; `server/ceteris_server/db.py`, `SCAN_STATUSES`) (W4-01)

| Kode | Label `Badge` | Ikon (lucide) | Gaya |
| --- | --- | --- | --- |
| `queued` | Antre | `clock` | `outline` |
| `running` | Berjalan | `loader-circle` | `secondary` |
| `done` | Selesai | `circle-check` | `secondary` |
| `failed` | Gagal | `circle-x` | `destructive` |

**Kartu "Flag OOD"** (dibaca dari `status.reasons`; UI tidak membandingkan `ood_score`) (W4-02, W5-L5, W5-L6)

| Keadaan | Judul | Lencana | Kaki kartu |
| --- | --- | --- | --- |
| `ood_high` ada | OOD tinggi | OOD tinggi | Skor OOD melewati ambang p95 korpus (BR-65). |
| `ood_high` tidak ada | Tanpa flag OOD | Di bawah ambang | Skor OOD di bawah ambang p95 korpus. Interval 90% tetap eksperimental (KL-02). |

**Teks tetap lain**

| Tempat | Teks | Aturan |
| --- | --- | --- |
| Di atas tabel temuan (03, 05) | Urutan menurut potensi pemulihan ideal (eksploratif, KL-06). | KL-06 |
| Sel potensi pemulihan | hingga X | KL-07 |
| Catatan kaki `null` | ¹ Potensi pemulihan ideal tidak ditampilkan (BR-45). | BR-45 |
| Di bawah filter effort (03, Phase 21) | Perkiraan effort adalah perkiraan umum per jenis temuan, bukan hasil scan (BR-46). | BR-46 |
| Prioritas gagal dimuat (03) | Perkiraan effort tidak bisa dimuat. Tabel temuan tetap dari laporan scan. | — |
| Filter effort tanpa hasil (03) | Tidak ada temuan dengan perkiraan effort yang dipilih. | — |
| `Alert` tab Simulasi (03) | Simulasi: estimasi model untuk profil yang diubah, bukan hasil perbaikan data yang sebenarnya. Di luar klaim yang dibuktikan (BR-44). | BR-41, BR-44, KL-11 |
| Petunjuk tab Simulasi (03) | Pilih bagian setiap temuan yang dianggap diperbaiki, lalu jalankan simulasi. | — |
| Simulasi 503 `model_unavailable` | Model versi scan ini tidak bisa dimuat, sehingga simulasi tidak bisa dijalankan. | — |
| Simulasi 409 `profile_unavailable` | Profil scan ini tidak tersimpan, sehingga simulasi tidak bisa dijalankan. | — |
| `Alert` penolakan kontrak input, baris terakhir | Pemeriksaan bisa berhenti pada pelanggaran pertama; setelah diperbaiki, alasan lain dapat muncul. | BR-10, BR-11 |
| Scan lama (02) | Scan berjalan lebih lama dari biasanya. Hubungi operator instans dan sebutkan ID scan di bawah. | NFR-1 |
| Kalimat kondisi layar 04 (revisi Phase 15) | Angka ΔAUC di halaman ini dihitung dibanding model yang dilatih pada versi bersih dan dievaluasi pada data bersih. | BR-06 |
| Kartu scan sebelumnya, `basis = reestimated` | Scan ini dibuat dengan model {previous_model_version} dan diestimasi ulang dengan model {latest.model_version} dari profil tersimpan. Laporan aslinya tidak berubah. | BR-61, BR-62 |
| Kartu scan sebelumnya, `basis = same_model` | Kedua scan memakai model {latest.model_version}. | BR-62 |
| `Alert` `basis = unavailable` | Perbandingan tidak tersedia: {note} | BR-62 |
| `Empty` perbandingan | Perbandingan muncul setelah dua scan selesai. | US2.1 |
| `Empty` G3 | Tren muncul setelah dua scan selesai dengan versi model yang sama. | BR-62 |
| Layar 06, keterangan (revisi Phase 16) | Token API dipakai SDK, CLI, dan CI untuk memanggil Ceteris atas nama Anda. Token hanya tampil sekali saat dibuat. | US8.1 |
| Layar 06, token dibuat | Token ini hanya tampil sekali. Simpan sekarang; Ceteris tidak bisa menampilkannya lagi. | US8.1 |
| Layar 06, cabut | Aplikasi yang memakai token ini akan langsung ditolak. Tindakan ini tidak bisa dibatalkan. | — |
| Layar 07–09, 503 `unavailable` (G10) | Antrean penilaian sedang tidak tersedia. Berkas belum dinilai; coba lagi beberapa saat lagi. | — |
| Layar 09, 413 `upload_too_large` (G10) | Pesan API, yang menyebut batas seluruh unggahan (misalnya "ukuran seluruh berkas melebihi 500 MB"). | — |
| Layar 09, 413 `preview_too_large` (G10) | Berkas lebih besar dari batas pratinjau. Pratinjau dilewati; berkas tetap bisa diunggah dan dinilai. | AC-6 |
| Layar 09, pratinjau gagal (G10) | Pratinjau gagal dimuat. Coba lagi, atau unggah tanpa pratinjau. | — |
| Layar 08, polling gagal 3 kali (G10) | Status unggahan belum bisa diperbarui. Halaman mencoba lagi sendiri. | C-5 |
| Layar 08, penilaian selesai, *live region* (G10) | Penilaian unggahan selesai. Hasil di bawah sudah diperbarui. | C-5 |
| Layar 07, halaman di luar akhir (G10) | Halaman ini kosong. Kembali ke halaman pertama katalog. | — |
| Layar 08 dan 09, `series_key.unit` kosong (G10-26) | Tanpa satuan | BR-90 |
| Layar 08, frekuensi dengan `period_step` > 1 (G10-27) | {Frekuensi}, tiap {period_step} {tahun/kuartal/bulan/hari}, misalnya "Tahunan, tiap 5 tahun" | BR-94 |
| Layar 08, `source_signals` `unit_missing` (G10-26) | Satuan kosong di berkas ekspor, sehingga pencilan antarwilayah tidak dinilai. | BR-90, BR-93 |
| Hapus scan, konfirmasi | Scan hilang dari daftar dan histori dataset, dan berkas unggahannya dihapus sekarang. Ringkasan hasilnya tetap tersimpan untuk audit. Tindakan ini tidak bisa dibatalkan. | U-1 |
| Hapus scan, scan berjalan | Scan yang sedang berjalan dihentikan. | U-1 |
| Hapus scan, selesai | Scan dihapus. | U-1 |

**`items[].code` penjelasan** (`server/ceteris_server/explain.py`, Phase 24, BR-66). Butir `status` tanpa baris di bawah memakai teks `status.reasons`; butir `limits` memakai teks `input_warnings` diikuti paling banyak tiga rincian dan jumlah sisanya.

| Kode | Teks | Aturan |
| --- | --- | --- |
| `interval_above_threshold` | Seluruh interval 90% {interval} berada di atas ambang T {ambang}. | BR-31 |
| `interval_below_threshold` | Seluruh interval 90% {interval} berada di bawah ambang T {ambang}. | BR-32 |
| `interval_crosses_threshold` | Interval 90% {interval} menyentuh atau memotong ambang T {ambang}, sehingga status tidak dapat ditentukan. | BR-33 |
| `threshold_minimum` | Ambang T memakai batas minimum {minimum}, karena noise floor estimasi ({noise floor}) tidak melebihinya. | BR-05 |
| `threshold_noise_floor` | Ambang T mengikuti noise floor estimasi ({noise floor}), karena lebih tinggi dari batas minimum {minimum}. | BR-05 |
| `top_finding` | Temuan urutan pertama: {jenis}, {persen} baris ({diamati/diestimasi}). Potensi pemulihan ideal {hingga X / tidak ditampilkan (BR-45)}. | BR-41, BR-43 |
| `no_findings` | Tidak ada temuan yang dilaporkan. | |
| `most_missing` | Persen kosong tertinggi: {kolom (persen)}. | BR-18 |
| `most_outliers` | Persen pencilan tertinggi: {kolom (persen)}. | BR-18 |
| `column_profile_unavailable` | Profil kolom tidak tersedia untuk scan ini; profil hanya dibuat saat scan berjalan. | BR-61 |

**`columns[].stats_hidden`** (`ceteris/dqprofile.py`, Phase 24, BR-18)

| Kode | Teks |
| --- | --- |
| `target` | Tidak ditampilkan untuk kolom target |
| `dropped` | Kolom dikeluarkan dari scan |
| `not_numeric` | Hanya untuk kolom angka |
| `too_few_values` | Nilai terisi terlalu sedikit |
| `too_few_unique` | Nilai unik terlalu sedikit |
| `non_finite` | Kolom memuat nilai tak hingga |
| `quartile_at_extreme` | Kuartil sama dengan nilai terkecil atau terbesar |
| `pii` | Tidak disimpan karena kolom ditandai PII |

**`columns[].pii`** (`ceteris/pii.py`, Phase 25, BR-77)

| Kode | Teks |
| --- | --- |
| `nik` / `npwp` / `email` / `phone` | NIK / NPWP / Email / Nomor telepon |
| `person_name` / `address` / `birth_date` | Nama orang / Alamat / Tanggal lahir |

**`columns[].changes` dan `notes` drift** (`ceteris/drift.py`, Phase 25, BR-68)

| Kode | Teks |
| --- | --- |
| `column_added` / `column_removed` | Kolom baru / Kolom hilang |
| `kind_changed` / `role_changed` | Jenis berubah / Peran berubah |
| `missing_changed` | Persen kosong berubah |
| `median_shifted` / `spread_changed` | Median bergeser / Rentang kuartil berubah |
| `unique_changed` | Jumlah kategori berubah |
| `too_few_rows` | Data terlalu sedikit untuk ditandai |
| `distribution_unavailable` | Sebaran tidak bisa dibandingkan: angkanya tidak tersedia di salah satu atau kedua scan |
| `missing_only` | Hanya persen kosong yang dibandingkan |
| `zero_spread` | Sebaran tidak bisa dibandingkan: Q1 sama dengan Q3 di scan pembanding |

**Berkas yang tidak terbaca** (W5-K4). Worker memetakan galat baca berkas ke `error.code = internal` dengan `message` berupa nama kelas galat **[F]** (`worker.py`, `run_scan`). Untuk `message` ∈ {`ParserError`, `UnicodeDecodeError`, `EmptyDataError`, `ArrowInvalid`}, judul `Alert` menjadi "Berkas tidak dapat dibaca sebagai CSV atau Parquet" dengan saran "Pastikan pemisah kolom adalah koma dan encoding UTF-8." Teks `target_missing` ditambah "Bila semua kolom terbaca sebagai satu kolom, periksa pemisah CSV." Kode `input_contract` khusus (`unreadable`) di worker dicatat sebagai *carry-forward* Phase 10. **[K]** Revisi 07/12/2026 (U-4): worker sekarang mengirim `error.code = unreadable` (`message` = nama kelas galat, `details` kosong karena teks pembaca berkas bisa memuat nilai sel mentah, AC-6); judul dan saran di atas dipakai untuk kode ini, dan pemetaan lama (`internal` + nama kelas) tetap berlaku untuk scan lama.

**`findings[].issue_type`** (istilah mengikuti glosarium; istilah teknis tetap bahasa Inggris)

| Kode | Label |
| --- | --- |
| `missing` | Missing |
| `label_noise` | Label noise |
| `duplicate_conflict` | Duplikat konflik label |
| `outlier` | Outlier |
| `duplicate_exact` | Duplikat eksak |

**Tindak lanjut** (`server/ceteris_server/followups.py`, Phase 26, BR-57)

| Kode | Teks |
| --- | --- |
| `open` / `in_progress` | Terbuka / Dikerjakan |
| `reported` / `accepted` | Dilaporkan ke sumber / Diterima apa adanya |
| `resolved` / `false_alarm` | Selesai / Alarm palsu |
| `stale` (jenis temuan) | Seri terlambat |
| `reopened` | Muncul lagi |
| `present = false` | Tidak muncul di hasil terbaru |
| `followup_changed` (409) | Tugas ini baru saja diubah orang lain |
| `assignee_invalid` (422) | Penanggung jawab harus akun editor atau admin yang aktif |

**Kebijakan gate** (`server/ceteris_server/gate.py`, layar 13)

| Kode | Teks |
| --- | --- |
| `allow` | allow: pipeline lanjut |
| `warn` | warn: pipeline lanjut dengan peringatan |
| `block` | block: pipeline berhenti |
| `webhook_blocked` (422) | Pesan server apa adanya, di bidang alamat webhook |

## 7. Aksesibilitas

- Semua alur dapat dijalankan dengan papan ketik; urutan fokus mengikuti urutan baca; fokus terlihat.
- Status berupa ikon dan teks; kontras teks minimal 4,5:1 di mode terang dan gelap.
- Grafik memakai modul `aria` dengan deskripsi Bahasa Indonesia dan garis putus-putus untuk `tidak_yakin`; setiap grafik punya padanan teks di halaman (bagian 5).
- Perubahan status scan dan galat diumumkan lewat wilayah `aria-live`.
- Tabel memakai header kolom semantik; di bawah 768 px setiap baris menjadi kartu dengan label bidang.
- Target sentuh minimal 44 × 44 px pada lebar 390 px. Ukuran bawaan shadcn (`Button` dan `Input` h-9, `SidebarTrigger` size-7, tombol ikon size-8) di bawah itu, sehingga di bawah 768 px atau `pointer: coarse` komponen itu memakai `min-h-11` atau `size-11` (W5-A1).

Ketentuan tambahan dari tinjauan W5 ([reviews/w5-tinjauan.md](reviews/w5-tinjauan.md)), yang menjadi kriteria terima Phase 10–11:

- **Kontras (W5-A5).** `Badge` `tidak_yakin` memakai border `muted-foreground` atau `foreground` (≥ 3:1, WCAG 1.4.11). Deskripsi `Alert` destructive dan `Badge` destructive di mode gelap diukur dengan token nyata; bila di bawah 4,5:1, pakai isian solid.
- **Unggah (W5-A8).** `aria-invalid` dan `aria-describedby` dari input berkas ke `Alert`; tombol "Mulai scan" memakai `aria-disabled` dengan teks alasan; nama berkas lengkap tersedia untuk pembaca layar; `Progress` punya `aria-label` dan `aria-valuetext` ("30,0 dari 48,2 MB"); cincin fokus `focus-within` pada area tarik-lepas.
- **Kartu seluler (W5-A9).** Tabel yang menjadi kartu memakai `<ul>` berisi kartu dengan heading dan `<dl>`, bukan `<table>` dengan `display: block`.
- **Fokus dan nama (W5-A10).** Setelah pertanyaan satu klik dijawab, fokus pindah ke teks terima kasih (`role="status"`); lencana jumlah di tab punya teks `sr-only` ("3 peringatan"); tombol ikon saja punya `aria-label`.
- **Masuk dan kerangka (W5-A12).** `type="email"`, `autocomplete="email"` dan `"current-password"`; saat memuat, tombol memakai `aria-busy` dan `aria-disabled`; `Alert` sesi habis memakai `role="status"`; tautan "Lewati ke konten" ke `SidebarInset`; galat 422 per bidang lewat `FieldError` dan `aria-describedby`.

## 8. Rencana pengujian UI (dijalankan di Phase 10–11)

| Uji | Menjamin |
| --- | --- |
| Playwright: masuk → unggah → status → laporan | Alur utama US1.2 dan US1.3 |
| Playwright: berkas ditolak kontrak input | Alasan tampil, tanpa estimasi parsial (BR-10, BR-11) |
| Playwright pada lebar 390 px dan navigasi papan ketik | US1.3 butir 6 |
| Uji komponen dengan *fixture* Contoh 2 dan Contoh 5 `business-rules.md` | Label status sesuai `status.value`; `tidak_yakin` tanpa titik |
| Uji teks: setiap ΔAUC punya interval dan kalimat kondisi | BR-06 |
| Uji teks: pita eksperimental saat `model.experimental = true` | BR-35 |
| Uji tabel temuan: urutan sama dengan API, tanpa total, `null` tanpa angka | BR-42, BR-43, BR-45 |
| Uji statik: tidak ada perbandingan terhadap `threshold` atau `ood_score` di kode UI | UI tidak menghitung status |
| Uji `<CeterisChart>`: tema, resize, kosong | `execution-plan.md` Phase 10 |
| Pemeriksaan aksesibilitas otomatis (axe) per layar | Bagian 7 |
| Playwright: scan `failed` dengan `input_contract` tampil di layar 02 beserta alasannya | Bagian 4.3 (C-1) |
| Uji katalog: setiap kode di `ceteris/scan.py`, `ceteris/dqprofile.py`, `server/ceteris_server/worker.py`, dan `api.py` punya baris di bagian 6.1; kode tak dikenal tampil sebagai string asli | Bagian 6.1 |
| Uji polling dengan jam palsu: jeda, berhenti saat tab tersembunyi, perilaku 401 dan 409 | Bagian 4.3 |
| Uji ekspor: berkas tanpa `<script>` dan tanpa sumber jaringan; angka, kalimat kondisi, pita eksperimental, dan tabel temuan sama dengan layar 03 | Bagian 4.6; BR-06, BR-35, BR-41–BR-45 |
| Uji coba lagi unggah: tidak ada dataset ganda bila nama dan target tidak berubah | Bagian 4.2 (C-7) |
| Playwright histori (Phase 15): `comparison` `same_model`, `reestimated`, `unavailable`, dan `null` | Bagian 4.5; BR-61, BR-62 |
| Playwright G3: dua versi model, hanya versi terpilih yang digambar; `tidak_yakin` tanpa titik; label OOD | Bagian 5 G3; BR-33, BR-62, BR-65 |
| Uji teks layar 04: kalimat kondisi tampil sekali; tidak ada "membaik", "memburuk", "naik", "turun", atau `delta_change` di DOM | BR-06, BR-64 (K-16) |
| Playwright token (Phase 16): buat, token tampil sekali dan hilang setelah `Dialog` ditutup, salin, cabut dengan konfirmasi, 404 saat cabut | Bagian 4.7; US8.1 |
| Playwright hapus scan (Phase 16): konfirmasi, batal, hapus dari 02 dan 03, pesan di 04, dataset menjadi tanpa scan | Bagian 4.8; U-1 |
| Uji statik: teks token tidak ditulis ke `localStorage`, `sessionStorage`, atau URL | Bagian 4.7 |
| Playwright Phase 24: katalog → laporan → penjelasan → tab "Kolom"; filter katalog, pengunggah kosong, pengalihan `/deret-waktu`; akhiri sesi; ekspor memuat penjelasan tanpa profil kolom; axe di 390 px dan 1280 px | Bagian 4.4, 4.6, 4.7, 4.10; BR-18, BR-66, BR-67 |
| Uji katalog dan statik Phase 24: setiap kode `explain.py` dan `stats_hidden` punya teks; tidak ada kata sebab-akibat di teks penjelasan | Bagian 6.1; BR-66 |
| Playwright Phase 25: drift bawaan dan pilihan pembanding, tanpa kolom bertanda, tanpa profil, coba lagi; tanda PII terdeteksi, dugaan, tidak ada, dan belum diperiksa; ekspor tanpa nama kolom PII di penjelasan; axe di 390 px dan 1280 px | Bagian 4.4, 4.5, 4.6; BR-68, BR-73, BR-77 |
| Uji katalog Phase 25: setiap kode `drift.py` dan `pii.py` punya teks | Bagian 6.1 |
| Playwright Phase 26: laporan → panel → selesai; filter dan halaman di URL; tugas saya di sidebar; viewer tanpa formulir; konflik 409 dengan catatan yang tetap ada; layar 08; axe di 390 px dan 1280 px | Bagian 4.4, 4.9, 4.11, 4.16; BR-57 |
| Playwright Phase 26, layar 13: simpan dan muat ulang; rahasia tampil sekali; galat 422 per bidang dan `webhook_blocked`; gagal jaringan dengan isian yang tetap ada; viewer tanpa formulir; axe di 390 px dan 1280 px. Uji statik: rahasia tidak disimpan, setiap kode keputusan punya teks | Bagian 4.17; BR-50, BR-51, BR-56 |
| Uji pembaca layar manual (NVDA) pada layar 00–06, catatan di `reviews/` | Bagian 7; U-5 |
| Uji statik W-09 diperluas: tidak ada pengurangan antar-`delta` dan tidak ada perbandingan `delta` atau `interval_90` dengan angka di kode layar 04 | UI tidak menghitung status atau selisih |

## 9. Hal terbuka untuk G6

**Semua hal terbuka T-1 sampai T-5 ditutup 04/12/2026** menjadi K-4 sampai K-8 di bagian 1 ([ADR 0026](../decisions/0026-keputusan-desain-phase-9.md)). Penyesuaian isi layar akibat keputusan itu dan celah C-1 sampai C-7 dikerjakan 04/12/2026 di paket W1 [phase-9-plan.md](phase-9-plan.md) (bagian 2, 3.2, 3.3, 4.2–4.6, 6.1, 8, dan 10). Wireframe bagian 10 selesai 05/12/2026. Pemeriksaan W4 ([reviews/w4-kesesuaian.md](reviews/w4-kesesuaian.md)) dan tinjauan W5 ([reviews/w5-tinjauan.md](reviews/w5-tinjauan.md)) menghasilkan empat keputusan, yang semuanya **ditutup 05/12/2026** oleh pemilik repo menjadi K-12 sampai K-15 ([ADR 0028](../decisions/0028-penambahan-v1-dan-sesi-web-r1.md)):

| # | Hal | Keputusan **[K]** |
| --- | --- | --- |
| D-1 | Flag OOD di layar 04 (W4-07) | Layar 04 tanpa ΔAUC, interval, dan G2 (K-12) |
| D-2 | Scan ulang untuk dataset yang sama (W5-K1) | Aksi dari 03 dan 04 ke `/?dataset={id}` (K-13) |
| D-3 | Cara token sesi dibawa (W5-K3) | Cookie `httpOnly` dan proksi BFF Next.js (K-14) |
| D-4 | Penambahan `/v1` dan cakupan pengguna (W5-K2, W5-K7) | Satu ADR, cakupan instans (K-15) |

Tidak ada hal terbuka yang tersisa untuk G6.

### 9.1 Hal terbuka revisi Phase 15

Diusulkan 08/12/2026 dan **ditutup 08/12/2026** oleh pemilik repo dengan opsi yang direkomendasikan: D-5 opsi B, D-6 opsi A, D-7 opsi A. Ketiganya menjadi K-16 sampai K-18 di bagian 1 ([ADR 0031](../decisions/0031-histori-dan-perbandingan-di-web.md)).

| # | Hal | Opsi | Rekomendasi |
| --- | --- | --- | --- |
| D-5 | Klaim perubahan antar-scan (BR-64). `Comparison.delta_change` adalah selisih dua estimasi titik tanpa interval; register klaim belum punya klaim perubahan | **A.** Tambah KL-11 "selisih estimasi titik ΔAUC antar-scan" berlabel eksperimental, lalu tampilkan `delta_change`. **B.** Jangan tampilkan `delta_change`; kedua estimasi tampil berdampingan dengan interval dan flag OOD masing-masing, ditambah perubahan status | **B.** Tanpa klaim baru, dan US2.1 tetap terjawab lewat dua estimasi dan perubahan status. Selisih titik tanpa interval mudah dibaca sebagai perubahan nyata padahal kedua interval bisa tumpang tindih |
| D-6 | Pasangan scan yang dibandingkan | **A.** Scan selesai terbaru dengan scan selesai sebelumnya, dari `comparison` yang sudah ada. **B.** Pengguna memilih dua scan bebas lewat endpoint baru | **A.** Sesuai bunyi US2.1 ("dengan scan sebelumnya") dan tanpa penambahan `/v1`. Opsi B bisa diusulkan lagi bila ada kebutuhan nyata |
| D-7 | Flag OOD di histori (BR-65). `ScanSummary` dan `ScanPoint` tidak memuat `status.reasons`, sehingga interval di layar 04 tidak bisa tampil bersama flag OOD | **A.** Penambahan non-merusak di `/v1`: `ScanSummary.status_reasons: list[str] \| null` (dari laporan tersimpan) dan `ScanPoint.status_reasons: list[str]` (dari laporan, atau dari hasil estimasi ulang untuk `reestimated`). `ScanReport` tetap 1.0. **B.** Tanpa perubahan API: UI memanggil `GET /v1/scans/{id}/report` untuk setiap scan selesai; scan `reestimated` tetap tanpa flag OOD, sehingga intervalnya tidak boleh tampil | **A.** Satu panggilan per layar, flag OOD hasil estimasi ulang ikut tersedia, dan alasan K-12 hilang. Butuh persetujuan penambahan `/v1` (AGENTS.md bagian 8) |

### 9.2 Hal terbuka revisi Phase 16

Diusulkan 08/12/2026 dan **ditutup 08/12/2026** oleh pemilik repo dengan opsi yang direkomendasikan (D-8 A, D-9 A, D-10 A), menjadi K-19 sampai K-21 di bagian 1 ([ADR 0032](../decisions/0032-kelola-token-dan-hapus-scan-di-web.md)). Tidak ada penambahan `/v1`.

| # | Hal | Opsi | Rekomendasi |
| --- | --- | --- | --- |
| D-8 | Token yang tampil di layar 06. `GET /v1/tokens` mengembalikan token API dan token sesi web milik pengguna | **A.** Hanya token API (`kind = api`). **B.** Token API dan sesi web aktif, dengan aksi cabut sesi | **A.** US8.1 butir 2 meminta kelola token API. Sesi berakhir lewat "Keluar" atau 12 jam; daftar sesi lebih cocok bersama audit log di Phase 23 |
| D-9 | Tempat aksi hapus scan | **A.** Hanya di `SiteHeader` layar 02 dan 03, dengan `AlertDialog`. **B.** Juga per baris di layar 04 | **A.** Pengguna melihat scan yang akan dihapus sebelum menghapusnya; tabel layar 04 tetap hanya membaca |
| D-10 | Siapa yang boleh menghapus scan | **A.** Semua akun di instans, sesuai API sekarang dan cakupan instans ADR 0028 D-4. **B.** Hanya pembuat scan, yang menuntut perubahan API | **A.** Tanpa perubahan API; izin per pengguna diputuskan bersama RBAC di Phase 23 |

## 10. Wireframe

Wireframe digambar agent sebagai SVG low-fi ([ADR 0027](../decisions/0027-wireframe-oleh-agent.md), mengubah ADR 0021 butir 2 dan 5). Sumbernya `wireframes/build_wireframes.py`; halaman tinjauan per layar ada di `wireframes/src/<layar>.html`. Ekspor PNG dan SVG dengan nama sama ada di `exports/`. Teks biru di wireframe adalah anotasi (komponen shadcn/ui dan field kontrak), bukan bagian UI.

| Layar | *Frame* utama | *Frame* keadaan (`exports/<layar>--<keadaan>.svg`) |
| --- | --- | --- |
| 00 Masuk | [00-masuk](exports/00-masuk.png) (awal) | `memuat`, `galat-kredensial`, `layanan-tidak-tersedia`, `sesi-habis`, `390` |
| 01 Unggah | [01-unggah](exports/01-unggah.png) (kosong) | `berkas-dipilih`, `mengunggah`, `terlalu-besar`, `format-tidak-didukung`, `galat-lain`, `dataset-ada`, `390` |
| 02 Status scan | [02-status-scan](exports/02-status-scan.png) (`running`) | `queued`, `failed-input-contract`, `failed-lain`, `tidak-ditemukan`, `jaringan-putus`, `lama`, `390` |
| 03 Laporan | [03-laporan](exports/03-laporan.png) (`material`, pertanyaan satu klik belum dijawab) | `tidak-material`, `tidak-yakin-ood`, `kebocoran-target`, `tab-peringatan`, `tab-keterangan`, `tanpa-temuan`, `memuat`, `galat`, `satu-klik-terjawab`, `390` |
| 04 Daftar scan | [04-daftar-scan](exports/04-daftar-scan.png) (terisi, dua versi model dan kelompok "Tanpa hasil") | `pemilih-terbuka`, `belum-ada-dataset`, `memuat`, `390` |
| 05 Ekspor HTML | [05-ekspor-html](exports/05-ekspor-html.png) | `390` |
| 07 Katalog dataset (Phase 17) | [07-katalog-dataset](exports/07-katalog-dataset.png) (terisi) | `kosong`, `390` |
| 08 Penilaian dataset (Phase 17) | [08-penilaian-dataset](exports/08-penilaian-dataset.png) (satu baris dibuka) | `390` |
| 09 Unggah data seri (Phase 17) | [09-unggah-data-seri](exports/09-unggah-data-seri.png) (pratinjau seri) | `galat-kolom`, `390` |

- Semua angka, nama dataset, email, dan kode galat di wireframe adalah **ilustrasi**, bukan hasil eksperimen.
- Struktur mengikuti block di bagian 3.1: `login-03` untuk layar 00 dan `dashboard-01` untuk layar 01–04. Nama komponen mengikuti shadcn/ui dan kit Obra shadcn/ui Community (CC BY 4.0, atribusi di [README.md](README.md)).
- Sketsa di `referensi/` tidak dipakai lagi dan boleh dihapus (ADR 0021 butir 7).
- Wireframe 06 dan aksi hapus belum digambar; bagian 4.7 dan 4.8 adalah sumber kebenaran (carry-forward Phase 16).
- Wireframe 04 masih menggambarkan daftar scan sebelum revisi Phase 15. *Frame* histori (perbandingan `same_model`, `reestimated`, `unavailable`, tren G3, dan `390`) belum digambar ulang; dokumen ini tetap sumber kebenaran (carry-forward Phase 15).
