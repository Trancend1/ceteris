# Web UI Ceteris (R1)

Web UI F-L02, dibangun mulai Phase 10 setelah G6 disetujui (05/12/2026). Desainnya ada di [`docs/design/ui-design.md`](../docs/design/ui-design.md) dan wireframe di [`docs/design/exports/`](../docs/design/exports/). UI hanya menampilkan hasil dari API `/v1`. UI tidak menghitung status, ambang, urutan, atau flag OOD sendiri (AGENTS.md butir 12).

## Tumpukan

| Bagian | Pilihan | Dasar |
| --- | --- | --- |
| Kerangka | Next.js 16 (App Router), React 19, TypeScript | ADR 0003, ADR 0016 K1 |
| Komponen | shadcn/ui, gaya `radix-vega` (nama CLI sekarang untuk gaya klasik `new-york-v4`), basis `neutral`, ikon `lucide-react` | ADR 0003, `ui-design.md` K-10 |
| Grafik | ECharts 6, hanya lewat `<CeterisChart>` (`src/components/ceteris-chart.tsx`) | ADR 0003 |
| Klien API | `openapi-typescript` (tipe dari `tests/contracts/openapi_v1.json`) dan `openapi-fetch` | Persetujuan pemilik repo 06/12/2026 |
| Tabel | `@tanstack/react-table` 9 (MIT) | Persetujuan pemilik repo 06/12/2026; `execution-plan.md` Phase 11 |
| Uji | Playwright; `@axe-core/playwright` (MPL-2.0, hanya dev) untuk axe | `architecture.md` 9; persetujuan pemilik repo 06/12/2026 |
| Paket | pnpm | Persetujuan pemilik repo 06/12/2026 |

## Komponen shadcn/ui yang dipakai (AGENTS.md butir 12)

| Komponen | Dipakai di | Alasan |
| --- | --- | --- |
| `Button` | Semua aksi layar 00–04, harness uji grafik | Tombol standar shadcn |
| `Skeleton` | `<CeterisChart>` keadaan memuat, bayangan laporan di layar 02 | Pola memuat di `ui-design.md` 4 |
| `Empty` | `<CeterisChart>` keadaan kosong, scan tidak ditemukan (02) | Keadaan kosong di `ui-design.md` 4 |
| `Sidebar`, `Separator`, `Sheet`, `Tooltip` | Kerangka `dashboard-01` (`app-sidebar.tsx`, `site-header.tsx`) | Perilaku lipat dan `Sheet` seluler tidak dibuat sendiri (`ui-design.md` 3.1). `TooltipProvider` dipasang di layout akar |
| `DropdownMenu` (`DropdownMenuRadioGroup`), `Avatar` | `NavUser`: menu "Tema" dan "Keluar" | `ui-design.md` 3.1, 3.3 |
| `Card` | Formulir masuk (00) dan unggah (01), ringkasan scan (02) | Block `login-03` dan `dashboard-01` |
| `Field`, `Input`, `Label` | Email dan kata sandi, berkas, nama dataset, kolom target | Pesan galat per bidang lewat `FieldError` (W5-A12) |
| `Alert` | Galat kredensial, sesi habis, penolakan format dan ukuran, galat scan, jaringan putus | Alasan wajib terbaca (`role="alert"` atau `"status"`) |
| `Spinner` | Masuk, mulai scan, scan berjalan | API tidak memberi persentase scan |
| `Progress` | Kemajuan unggah | Berkas sampai 500 MB; `aria-valuetext` "x dari y MB" (W5-A8) |
| `Badge` | Status eksekusi, status scan, flag OOD, sumber temuan, jumlah peringatan | Ikon dan teks selalu bersama (K-1) |
| `Tabs` | Laporan (03): "Temuan", "Peringatan input", "Keterangan model" | Pola block di atas `DataTable` (`ui-design.md` 4.4) |
| `Table` + TanStack Table | Tabel temuan (03) dan daftar scan (04, dengan pagination) | ADR 0003: tabel adalah tampilan utama. Tanpa pengurutan (BR-43) |
| `Popover` | Penjelasan ΔAUC, OOD, potensi pemulihan ideal; "Nilai penuh" di kartu ΔAUC | Terbuka dengan papan ketik dan sentuhan (W5-A3) |
| `Select` | Pemilih dataset di layar 04 | `ui-design.md` 4.5 (K-4) |

Penyesuaian pada berkas bawaan shadcn:

- `Progress` meneruskan `value` ke Radix agar `aria-valuenow` terisi; label `Spinner` menjadi "Memuat"; `use-mobile` memakai `useSyncExternalStore` agar lolos aturan lint React.
- Kontras (W5-A5, diukur axe di mode terang dan gelap): deskripsi `Alert` destructive memakai `text-card-foreground` (judul dan ikon tetap merah), dan `Badge` destructive memakai isian solid.

Tambahkan baris setiap kali komponen baru dipasang lewat `pnpm dlx shadcn@latest add <komponen>`.

## Sesi web (ADR 0028 K3)

- `POST /api/auth/login` meneruskan kredensial ke `POST /v1/auth/login`. Token disimpan di cookie `ceteris_session` (`httpOnly`, `Secure`, `SameSite=Strict`, umur ≤ 12 jam) dan tidak pernah dikirim ke peramban.
- `/api/v1/...` adalah proksi BFF ke `<CETERIS_API_URL>/v1/...`, yang menambahkan header `Authorization`.
- `POST /api/auth/logout` mencabut token, lalu menghapus cookie. Cookie tetap dihapus walaupun API gagal.
- Perlindungan CSRF (`src/lib/same-origin.ts`): login hanya menerima `application/json`. Login, logout, dan metode yang mengubah data di proksi menolak permintaan yang `Sec-Fetch-Site` atau `Origin`-nya menunjukkan situs lain (403).
- Parameter `lanjut` disaring oleh `safeNext` (`src/lib/session.ts`), sehingga hanya menerima *path* relatif yang diawali `/` dan bukan `//`.

## Rute dan berkas utama

| Rute | Layar | Berkas |
| --- | --- | --- |
| `/masuk` | 00 Masuk | `src/app/masuk/` |
| `/` | 01 Unggah; `/?dataset={id}` mengunci nama dan target (K-13) | `src/app/(app)/page.tsx`, `upload-form.tsx` |
| `/scan/{id}` | 02 Status scan, lalu 03 Laporan saat `done` | `src/app/(app)/scan/[scanId]/`, `src/components/report/` |
| `/scan/{id}/ekspor` | 05 Ekspor HTML (unduhan berkas) | `src/app/(app)/scan/[scanId]/ekspor/route.ts`, `src/lib/export-html.ts` |
| `/dataset`, `/dataset/{id}` | 04 Daftar scan | `src/app/(app)/dataset/` |

- `src/proxy.ts` mengarahkan layar aplikasi tanpa cookie sesi ke `/masuk?lanjut=<rute>`; respons 401 di layar mana pun melakukan hal yang sama dengan pemberitahuan sesi habis.
- Teks laporan dibangun sekali di `src/lib/report-display.ts` dan dipakai layar 03 serta ekspor HTML, sehingga keduanya sama. Opsi grafik G1 di `src/lib/g1.ts`; ekspor merendernya dengan ECharts di server (`ssr`, SVG).
- Semua teks dari kode API ada di `src/lib/catalog.ts` (`ui-design.md` 6.1); format angka dan tanggal di `src/lib/format.ts` (bagian 6). Polling layar 02 di `use-scan-polling.ts` (C-5).

## Variabel lingkungan

| Variabel | Arti | Bawaan |
| --- | --- | --- |
| `CETERIS_API_URL` | URL API dari sisi server Next.js | `http://localhost:8000` |
| `CETERIS_INSECURE_COOKIE` | `1` untuk membuang atribut `Secure` (hanya uji lokal tanpa TLS) | kosong |
| `CETERIS_EXPORT_TZ` | Zona waktu tanggal di ekspor HTML, ditulis eksplisit (misalnya "UTC+7") | `Asia/Jakarta` |
| `CETERIS_TEST_ROUTES` | `1` untuk membuka halaman uji `/uji/grafik` (hanya Playwright) | kosong |

## Perintah

```powershell
pnpm install
pnpm dev
pnpm lint
pnpm typecheck
pnpm build
pnpm api:types   # setelah snapshot OpenAPI /v1 berubah
pnpm test:e2e    # menjalankan API tiruan (e2e/mock-api.mjs) dan next dev sendiri
```
