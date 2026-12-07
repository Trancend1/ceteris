# Desain Web UI R1 (F-L02)

- **Status:** **G6 disetujui 05/12/2026.** Paket dan baris persetujuan: [reviews/w6-paket-g6.md](reviews/w6-paket-g6.md). Phase 10–11 boleh dimulai; perubahan desain setelah G6 dicatat sebagai revisi dokumen ini (`execution-plan.md` prinsip 3).
- **Tanggal:** 15/11/2026; direvisi 04/12/2026 (paket W1 [phase-9-plan.md](phase-9-plan.md): C-1 sampai C-7, K-4 sampai K-11) dan 05/12/2026 (wireframe W3 dan temuan W4, [ADR 0027](../decisions/0027-wireframe-oleh-agent.md))
- **Scope:** F-L02 (unggah lewat web dan laporan HTML; US1.2, US1.3), ditambah layar masuk (F-L05, US8.1) dan daftar scan sederhana (bagian dari F-L03, keputusan K-3 di bawah).
- **Rujukan:** [execution-plan.md](../execution-plan.md) Phase 9; [backlog/r1.md](../backlog/r1.md); [ADR 0003](../decisions/0003-web-ui-shadcn.md); [ADR 0021](../decisions/0021-figma-manual-menggantikan-figcraft.md); kontrak `tests/contracts/scan_report_1.0.schema.json` dan `tests/contracts/openapi_v1.json`.

Dokumen ini adalah sumber kebenaran desain UI. Wireframe di `exports/` hanya lampiran. Aturan angka dan status tetap di `business-rules.md`; dokumen ini hanya mengatur cara menampilkannya.

## 1. Keputusan yang ditutup di Phase 9

K-1 sampai K-3 diputuskan pemilik repo pada 15/11/2026. K-4 sampai K-11 diputuskan pada 04/12/2026; alasan dan alternatifnya ada di [ADR 0026](../decisions/0026-keputusan-desain-phase-9.md).

| # | Keputusan **[K]** | Menutup |
| --- | --- | --- |
| K-1 | UI R1 hanya menampilkan **status scan** dari `ScanReport.status.value`. Label gate (Lolos, Ditahan) tidak ada di R1 dan diputuskan bersama F-L06 di R2, sehingga tidak ada pemetaan ke `allow`/`warn`/`block` (BR-50, BR-51) di UI R1. | ADR 0003 pedoman 7 |
| K-2 | ΔAUC tampil **tiga desimal dengan tanda eksplisit dan koma desimal**; tanggal DD/MM/YYYY; antarmuka R1 hanya berbahasa Indonesia. Rincian di bagian 6. | ADR 0003 pedoman 8 |
| K-3 | Histori masuk UI R1 sebagai **daftar scan sederhana** per dataset. Grafik tren dan perbandingan antar-scan (BR-62) tidak masuk UI R1. | Hal terbuka "tampilan histori" |
| K-4 | Daftar dataset tersedia lewat `GET /v1/datasets` dan `GET /v1/datasets/{id}` (penambahan non-merusak, dibangun di Phase 10). Layar 04 dapat dibuka dari sidebar, dan nama dataset tampil di laporan. | T-1 |
| K-5 | Laporan memuat pertanyaan satu klik "apakah laporan ini mengubah keputusan Anda?" yang disimpan lewat endpoint umpan balik baru (dibangun di Phase 11). | T-2 |
| K-6 | Ukuran sampel probe dan jumlah baris tidak tampil di UI R1; `ScanReport` tetap 1.0. | T-3 |
| K-7 | Pita eksperimental selalu tampil di layar 04 selama KL-02 dan KL-04 belum dibuka. | T-4 |
| K-8 | Token API dikelola lewat API di R1; tidak ada layar kelola token. | T-5 |
| K-9 | Ekspor HTML dibuat oleh web UI: satu route menghasilkan berkas HTML tunggal dari `ScanReport` yang sama, dengan G1 dirender ECharts di sisi server sebagai SVG inline. `?format=html` di API tetap 501. | T-6 |
| K-10 | Ikon `lucide-react`; tema bawaan shadcn/ui (basis `neutral`, terang dan gelap) tanpa warna merek di R1. | T-7, T-8 |
| K-11 | Desain Figma sebelum G6 tetap wireframe low-fidelity, memakai kit komunitas shadcn/ui berlisensi jelas; `.fig` tidak disimpan di repository. Wireframe kemudian digambar agent sebagai SVG (ADR 0027). | T-9, T-10, T-11 (ADR 0021 hal terbuka 1, 2, 4) |
| K-12 | Layar 04 tanpa ΔAUC, interval, dan G2; `ScanSummary` tidak berubah (D-1, [ADR 0028](../decisions/0028-penambahan-v1-dan-sesi-web-r1.md)). | W4-07, W5-L7 |
| K-13 | Aksi "Scan baru untuk dataset ini" di 03 dan 04 membuka `/?dataset={id}` dengan nama dan target terkunci (D-2). | W5-K1 |
| K-14 | Sesi web memakai cookie `httpOnly` dan proksi BFF Next.js; `lanjut` hanya *path* relatif (D-3). | W5-K3 |
| K-15 | Penambahan `/v1`: daftar dan detail dataset (cakupan instans, urut scan terakhir, tanpa dataset kosong) serta umpan balik idempoten per pengguna per scan (D-4). | W5-K2, W5-K7 |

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
| Lencana tren dan teks "Trending up" di `SectionCards` | Diganti `Badge` status dan flag OOD; kaki kartu memuat interval dan kalimat kondisi | Tidak ada klaim tren di R1 (K-3); BR-06, BR-65 |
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
| Halaman tidak ditemukan, galat render, memuat **[K]** revisi 07/12/2026 (W-01) | URL tidak dikenal; galat saat server atau klien merender halaman; halaman server sedang dimuat | `Empty` "Halaman tidak ditemukan" dengan tautan "Scan baru" (404). `Empty` `role="alert"` "Halaman ini gagal ditampilkan" dengan kode galat (*digest*, sama dengan log server) dan tombol "Coba lagi"; pesan galat server tidak ditampilkan. `Skeleton` di dalam kerangka aplikasi saat memuat |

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

| Keadaan | Tampilan |
| --- | --- |
| Memuat | `Skeleton` untuk ringkasan, grafik, dan tabel |
| `tidak_yakin` | Titik estimasi tidak digambar di G1; hanya rentang interval bergaris putus-putus. Judul kartu ΔAUC diganti rentang "lo s.d. hi" |
| OOD tinggi (`ood_high` di `status.reasons`) | Kartu "Flag OOD" berjudul "OOD tinggi" dengan `Badge` "OOD tinggi" dan teks katalog 6.1 (BR-65) |
| Tanpa `ood_high` | Kartu "Flag OOD" berjudul "Tanpa flag OOD" dengan `Badge` "Di bawah ambang" dan teks katalog 6.1. Kata "cakupan", "dekat", "andal", dan "valid" tidak dipakai, karena KL-02 ditolak dan KL-05 belum boleh tampil (W5-L5) |
| Kebocoran target (`target_leakage` di `status.reasons`) | `Alert` menyebut fitur dari `input_warnings` |
| Tanpa temuan | `Empty`: "Tidak ada temuan yang dilaporkan" |
| Galat memuat | `Alert` dengan tombol muat ulang |

Flag OOD dibaca dari `status.reasons`; UI tidak membandingkan `ood_score` dengan ambang apa pun.

### 4.5 `04-daftar-scan`

| Komponen shadcn/ui | Dipakai untuk | Alasan |
| --- | --- | --- |
| `Select` | Memilih dataset di `SiteHeader` (K-4) | Daftar dari `GET /v1/datasets`; memilih dataset membuka `/dataset/{dataset_id}` |
| `Table` (+ TanStack Table) | Daftar scan | Pola yang sama dengan tabel temuan |
| `Badge` | Status eksekusi dan status scan | Konsisten dengan laporan |
| `Button` | "Scan baru untuk dataset ini" (K-13) | Aksi utama |
| `Button` (ikon, outline) | Pagination `DataTable` seperti di `dashboard-01` | Daftar scan bisa panjang |
| `Empty` | Belum ada dataset atau belum ada scan | Mengarahkan ke unggah |
| `Skeleton` | Memuat | Tata letak stabil |

Di rute `/dataset` tanpa ID, layar memakai dataset pertama dari `GET /v1/datasets`, yang diurutkan menurut scan terakhir dan tidak memuat dataset tanpa scan (K-15). Bila belum ada dataset, `Empty` tampil dengan tombol "Scan baru".

Kolom, satu baris per `ScanSummary`: tanggal (`created_at`), status eksekusi (`status`), status scan (`status_value`), dan versi model (`model_version`). **ΔAUC, interval, dan G2 tidak tampil di layar ini (K-12)**, karena `ScanSummary` tidak memuat flag OOD yang wajib menyertai interval (BR-65). Di atas tabel tampil "Angka ΔAUC dan interval ada di laporan tiap scan, bersama flag OOD." **Semua baris menaut ke `/scan/{scan_id}`**, yang sudah menangani setiap status: "Buka laporan" untuk `done`, "Lihat scan" untuk yang lain. Tautan memuat tanggal di `aria-label` (W5-K6, W5-A4).

- **Kelompok per versi model (W4-03) [K].** Baris berurutan dengan `model_version` yang sama dikelompokkan di bawah sub-judul "Model <versi>". Urutan baris tetap urutan API; kelompok hanya memisahkan, tidak mengurutkan ulang. Baris tanpa versi model (scan `failed` atau belum selesai) masuk kelompok "Tanpa hasil" (W5-K6). Di tabel desktop, setiap kelompok adalah `<tbody>` dengan `<th scope="rowgroup">`. Di bawah 768 px, sub-judul kelompok menjadi heading di atas kartunya dan setiap kartu punya tombol tautan sendiri (W5-A4).
- Kalimat kondisi (BR-06) tidak diperlukan di layar ini karena tidak ada angka ΔAUC. Pita eksperimental tetap tampil (K-7) karena status scan berlabel eksperimental (KL-04).

- Versi model tampil di setiap baris, dan baris dengan versi berbeda tidak dibandingkan secara visual (BR-61, BR-62). Field `comparison` dari API tidak ditampilkan di R1 (K-3).
- Kalimat kondisi tampil sekali di atas tabel dan berlaku untuk semua angka ΔAUC di layar ini (BR-06). Pita eksperimental selalu tampil di layar ini selama KL-02 dan KL-04 belum dibuka (K-7).

### 4.6 `05-ekspor-html` **[K]**

Ekspor laporan dibuat oleh web UI, bukan oleh API (K-9, ADR 0026 K6). Hasilnya berkas yang diunduh, bukan layar di aplikasi.

| Aspek | Spesifikasi |
| --- | --- |
| Pemicu | Tombol "Ekspor HTML" di layar 03, mengarah ke route server Next.js `/scan/{scan_id}/ekspor` |
| Sumber data | `ScanReport` yang sama dengan layar 03 (`GET /v1/scans/{id}/report`), `GET /v1/scans/{id}` untuk `dataset_id` dan tanggal scan (tidak ada di `ScanReport`), dan nama dataset dari `GET /v1/datasets/{id}`. Semua diambil di server Next.js dengan token pengguna; cara token dibawa ke route ini adalah keputusan D-3 (bagian 9) |
| Keluaran | Satu berkas HTML (`Content-Disposition: attachment`) bernama `ceteris-<scan_id>.html`. CSS ditanam di dalam berkas; tanpa JavaScript, font eksternal, atau sumber jaringan lain, sehingga bisa dibuka luring dan dibagikan |
| Isi, berurutan | Judul (nama dataset, `scan_id`, tanggal scan, versi model); pita eksperimental bila `model.experimental = true`; `Alert` kebocoran target bila ada; empat nilai kartu layar 03 dalam bentuk teks, dengan **kalimat kondisi langsung di baris ΔAUC** dan `break-inside: avoid` pada blok ini (W5-L3); grafik G1; keterangan urutan (KL-06) dan tabel temuan; peringatan input; keterangan model; catatan kaki berisi kalimat kondisi, catatan `null` (BR-45), dan waktu ekspor dengan zona waktu eksplisit, misalnya "UTC+7" |
| Grafik G1 | Dirender ECharts di server (SSR, `renderer: 'svg'`) menjadi SVG inline sesuai spesifikasi bagian 5, ditambah deskripsi teks yang sama dengan `aria` di layar 03. Tetap memenuhi aturan "semua grafik memakai ECharts" (ADR 0003) |
| Aturan tampil | Sama persis dengan layar 03 dan bagian 6: kalimat kondisi (BR-06), flag OOD bersama interval (BR-65), label eksperimental (BR-35), tabel temuan tanpa total dan tanpa urut ulang (BR-41–BR-45), `tidak_yakin` tanpa titik |
| Nilai `null` | "Potensi pemulihan ideal" bernilai `null` tampil "—" dengan penanda catatan kaki "tidak ditampilkan (BR-45)", karena `Tooltip` butuh JavaScript (W4-04) |
| Aksesibilitas dan cetak (W5-A11) | `<html lang="id">`, `<title>`, h1 nama dataset dan h2 per bagian; SVG G1 dengan `role="img"`, `<title>`, dan `<desc>` berisi padanan teks; penanda catatan kaki sebagai tautan dua arah; `@media print` dengan `Badge` ber-border (makna tidak dari isian warna), `break-inside: avoid` untuk grafik dan baris, `thead` berulang |
| Tidak disertakan | Navigasi aplikasi, pertanyaan satu klik, tombol, data mentah pengguna |
| Tampilan | Mode terang saja; tata letak satu kolom yang tetap terbaca saat dicetak (`@media print`) dan mulai lebar 390 px |
| Galat | Scan belum `done` (409) atau tidak ada (404): route mengembalikan halaman galat singkat, bukan berkas kosong. 401 mengikuti "Sesi habis" (bagian 3.2) |
| API | `GET /v1/scans/{id}/report?format=html` tetap mengembalikan 501. Kontrak `/v1` tidak berubah |

Akibat bagi Phase 10: route ekspor butuh server Next.js (bukan ekspor statis), dan `<CeterisChart>` perlu jalur render sisi server untuk G1.

## 5. Spesifikasi grafik (ECharts lewat `<CeterisChart>`)

Hanya satu grafik di R1 (G1). G2 dikeluarkan dari R1 bersama angka di layar 04 (K-12). Heatmap kolom × jenis temuan, histogram profil, reliability diagram, dan tren ΔAUC tidak dibuat karena datanya tidak ada di `ScanReport` 1.0 atau di luar K-3.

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
| `Alert` penolakan kontrak input, baris terakhir | Pemeriksaan bisa berhenti pada pelanggaran pertama; setelah diperbaiki, alasan lain dapat muncul. | BR-10, BR-11 |
| Scan lama (02) | Scan berjalan lebih lama dari biasanya. Hubungi operator instans dan sebutkan ID scan di bawah. | NFR-1 |

**Berkas yang tidak terbaca** (W5-K4). Worker memetakan galat baca berkas ke `error.code = internal` dengan `message` berupa nama kelas galat **[F]** (`worker.py`, `run_scan`). Untuk `message` ∈ {`ParserError`, `UnicodeDecodeError`, `EmptyDataError`, `ArrowInvalid`}, judul `Alert` menjadi "Berkas tidak dapat dibaca sebagai CSV atau Parquet" dengan saran "Pastikan pemisah kolom adalah koma dan encoding UTF-8." Teks `target_missing` ditambah "Bila semua kolom terbaca sebagai satu kolom, periksa pemisah CSV." Kode `input_contract` khusus (`unreadable`) di worker dicatat sebagai *carry-forward* Phase 10. **[K]** Revisi 07/12/2026 (U-4): worker sekarang mengirim `error.code = unreadable` (`message` = nama kelas galat, `details` kosong karena teks pembaca berkas bisa memuat nilai sel mentah, AC-6); judul dan saran di atas dipakai untuk kode ini, dan pemetaan lama (`internal` + nama kelas) tetap berlaku untuk scan lama.

**`findings[].issue_type`** (istilah mengikuti glosarium; istilah teknis tetap bahasa Inggris)

| Kode | Label |
| --- | --- |
| `missing` | Missing |
| `label_noise` | Label noise |
| `duplicate_conflict` | Duplikat konflik label |
| `outlier` | Outlier |
| `duplicate_exact` | Duplikat eksak |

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

## 9. Hal terbuka untuk G6

**Semua hal terbuka T-1 sampai T-5 ditutup 04/12/2026** menjadi K-4 sampai K-8 di bagian 1 ([ADR 0026](../decisions/0026-keputusan-desain-phase-9.md)). Penyesuaian isi layar akibat keputusan itu dan celah C-1 sampai C-7 dikerjakan 04/12/2026 di paket W1 [phase-9-plan.md](phase-9-plan.md) (bagian 2, 3.2, 3.3, 4.2–4.6, 6.1, 8, dan 10). Wireframe bagian 10 selesai 05/12/2026. Pemeriksaan W4 ([reviews/w4-kesesuaian.md](reviews/w4-kesesuaian.md)) dan tinjauan W5 ([reviews/w5-tinjauan.md](reviews/w5-tinjauan.md)) menghasilkan empat keputusan, yang semuanya **ditutup 05/12/2026** oleh pemilik repo menjadi K-12 sampai K-15 ([ADR 0028](../decisions/0028-penambahan-v1-dan-sesi-web-r1.md)):

| # | Hal | Keputusan **[K]** |
| --- | --- | --- |
| D-1 | Flag OOD di layar 04 (W4-07) | Layar 04 tanpa ΔAUC, interval, dan G2 (K-12) |
| D-2 | Scan ulang untuk dataset yang sama (W5-K1) | Aksi dari 03 dan 04 ke `/?dataset={id}` (K-13) |
| D-3 | Cara token sesi dibawa (W5-K3) | Cookie `httpOnly` dan proksi BFF Next.js (K-14) |
| D-4 | Penambahan `/v1` dan cakupan pengguna (W5-K2, W5-K7) | Satu ADR, cakupan instans (K-15) |

Tidak ada hal terbuka yang tersisa untuk G6.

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

- Semua angka, nama dataset, email, dan kode galat di wireframe adalah **ilustrasi**, bukan hasil eksperimen.
- Struktur mengikuti block di bagian 3.1: `login-03` untuk layar 00 dan `dashboard-01` untuk layar 01–04. Nama komponen mengikuti shadcn/ui dan kit Obra shadcn/ui Community (CC BY 4.0, atribusi di [README.md](README.md)).
- Sketsa di `referensi/` tidak dipakai lagi dan boleh dihapus (ADR 0021 butir 7).
