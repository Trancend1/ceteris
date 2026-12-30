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
| `Label` | Label pemilih dataset di layar 04 | Menggantikan `<label>` buatan sendiri (Phase 14) |
| `Empty`, `Button`, `Skeleton` | Keadaan global: `not-found.tsx`, `error.tsx`, `(app)/error.tsx`, `global-error.tsx`, `(app)/loading.tsx` (`src/components/page-states.tsx`) | `ui-design.md` 3.2 (W-01); pola sama dengan keadaan kosong dan tidak ditemukan lain |
| `Alert` | Pita eksperimental bersama (`src/components/experimental-band.tsx`), login 429, antrean scan 503 | Satu komponen untuk layar 03 dan 04 (W-08); teks dari katalog |
| `RadioGroup` | Perlakuan scan ditolak di layar 13 | Dua pilihan beserta artinya terbaca sekaligus (`ui-design.md` 4.17). CLI shadcn ikut memasang paket npm `cn`; paket itu dibuang dan impornya diganti `@/lib/utils` (S-05) |

Penyesuaian pada berkas bawaan shadcn:

- `cn` di `src/lib/utils.ts` adalah implementasi standar shadcn (`clsx` + `tailwind-merge`, MIT), menggantikan paket npm `cn` (S-05).
- `Progress` meneruskan `value` ke Radix agar `aria-valuenow` terisi; label `Spinner` menjadi "Memuat"; `use-mobile` memakai `useSyncExternalStore` agar lolos aturan lint React.
- Kontras (W5-A5, diukur axe di mode terang dan gelap): deskripsi `Alert` destructive memakai `text-card-foreground` (judul dan ikon tetap merah), dan `Badge` destructive memakai isian solid.

Tambahkan baris setiap kali komponen baru dipasang lewat `pnpm dlx shadcn@latest add <komponen>`.

## Sesi web (ADR 0028 K3)

- `POST /api/auth/login` meneruskan kredensial ke `POST /v1/auth/login`. Token disimpan di cookie `ceteris_session` (`httpOnly`, `Secure`, `SameSite=Strict`, umur ≤ 12 jam) dan tidak pernah dikirim ke peramban.
- `/api/v1/...` adalah proksi BFF ke `<CETERIS_API_URL>/v1/...`, yang menambahkan header `Authorization`.
- `POST /api/auth/logout` mencabut token, lalu menghapus cookie. Cookie tetap dihapus walaupun API gagal.
- Perlindungan CSRF (`src/lib/same-origin.ts`): login hanya menerima `application/json`. Login, logout, dan metode yang mengubah data di proksi menolak permintaan yang `Sec-Fetch-Site` atau `Origin`-nya menunjukkan situs lain (403).
- Parameter `lanjut` disaring oleh `safeNext` (`src/lib/session.ts`), sehingga hanya menerima *path* relatif yang diawali `/` dan bukan `//`.
- Pengalihan ke `/masuk` (proxy, ekspor) memakai `Location` relatif, sehingga tetap di origin publik di belakang reverse proxy (U-2).
- Setiap panggilan BFF ke API membawa `x-request-id` (milik peramban bila formatnya sah, atau UUID baru) dan `x-forwarded-for` dari proxy TLS tanpa diubah (batas login per IP, S-01). BFF menulis satu baris log JSON per permintaan (rute, status, durasi, `request_id`); token, cookie, dan isi permintaan tidak pernah dicatat (W-03). Galat render dicatat `src/instrumentation.ts` dengan *digest* yang sama dengan yang tampil di halaman galat.

## Keamanan web (Phase 14)

- `src/proxy.ts` memasang Content-Security-Policy dengan nonce baru per permintaan (`src/lib/csp.ts`): skrip hanya `'self'` + nonce + `'strict-dynamic'`, `frame-ancestors 'none'`, `object-src 'none'`. Gaya mengizinkan `'unsafe-inline'` karena React, Radix, dan ECharts menulis atribut `style`. Karena nonce, semua halaman dirender dinamis.
- `next.config.ts` menambahkan `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, dan `Permissions-Policy` ke semua respons, serta `poweredByHeader: false`. HSTS dipasang proxy TLS.

## Rute dan berkas utama

| Rute | Layar | Berkas |
| --- | --- | --- |
| `/masuk` | 00 Masuk | `src/app/masuk/` |
| `/` | 01 Unggah; `/?dataset={id}` mengunci nama dan target (K-13) | `src/app/(app)/page.tsx`, `upload-form.tsx` |
| `/scan/{id}` | 02 Status scan, lalu 03 Laporan saat `done` | `src/app/(app)/scan/[scanId]/`, `src/components/report/` |
| `/scan/{id}/ekspor` | 05 Ekspor HTML (unduhan berkas) | `src/app/(app)/scan/[scanId]/ekspor/route.ts`, `src/lib/export-html.ts` |
| `/dataset`, `/dataset/{id}` | 04 Daftar scan | `src/app/(app)/dataset/` |
| `/dataset/{id}/kebijakan-gate` | 13 Kebijakan gate | `src/app/(app)/dataset/[datasetId]/kebijakan-gate/`, `src/lib/gate-catalog.ts` |

- `src/proxy.ts` mengarahkan layar aplikasi tanpa cookie sesi ke `/masuk?lanjut=<rute>`; respons 401 di layar mana pun melakukan hal yang sama dengan pemberitahuan sesi habis.
- Teks laporan dibangun sekali di `src/lib/report-display.ts` dan dipakai layar 03 serta ekspor HTML, sehingga keduanya sama. Opsi grafik G1 di `src/lib/g1.ts`; ekspor merendernya dengan ECharts di server (`ssr`, SVG).
- Semua teks dari kode API ada di `src/lib/catalog.ts` (`ui-design.md` 6.1); format angka dan tanggal di `src/lib/format.ts` (bagian 6). Polling layar 02 di `use-scan-polling.ts` (C-5).

## Variabel lingkungan

| Variabel | Arti | Bawaan |
| --- | --- | --- |
| `CETERIS_API_URL` | URL API dari sisi server Next.js. **Wajib di produksi**: tanpa nilai ini (atau dengan URL tak sah) server berhenti saat start (W-02) | `http://localhost:8000` hanya di `next dev` |
| `CETERIS_INSECURE_COOKIE` | `1` untuk membuang atribut `Secure` (hanya uji lokal tanpa TLS) | kosong |
| `CETERIS_EXPORT_TZ` | Zona waktu IANA tanggal di ekspor HTML, ditulis eksplisit (misalnya "UTC+7"); nilai tak sah menghentikan start | `Asia/Jakarta` |
| `CETERIS_RETENTION_DAYS` | Lama berkas unggahan disimpan, untuk teks retensi di layar 01. Samakan dengan nilai API; `0` berarti tidak dihapus otomatis | `30` |
| `CETERIS_TEST_ROUTES` | `1` untuk membuka halaman uji `/uji/grafik` dan `/uji/galat` (hanya Playwright) | kosong |

## Perintah

```powershell
pnpm install
pnpm dev
pnpm lint
pnpm typecheck
pnpm build       # output: "standalone" → .next/standalone/server.js (dipakai web/Dockerfile)
pnpm api:types   # setelah snapshot OpenAPI /v1 berubah
pnpm test:e2e    # next build, lalu server standalone + API tiruan (e2e/mock-api.mjs)
```

- Build produksi berjalan dengan `node .next/standalone/server.js` (`PORT`, `HOSTNAME`), setelah `.next/static` dan `public/` disalin ke `.next/standalone/` seperti di image Docker. `next start` tidak didukung untuk `output: "standalone"`.
- Playwright menguji build produksi (W-04): `e2e/start-standalone.mjs` menyalin aset statis lalu menjalankan server standalone. `E2E_SKIP_BUILD=1` memakai build `.next` yang sudah ada (misalnya setelah langkah `pnpm build` di CI).
