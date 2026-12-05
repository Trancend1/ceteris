# Web UI Ceteris (R1)

Web UI F-L02, dibangun mulai Phase 10 setelah G6 disetujui (05/12/2026). Desainnya ada di [`docs/design/ui-design.md`](../docs/design/ui-design.md) dan wireframe di [`docs/design/exports/`](../docs/design/exports/). UI hanya menampilkan hasil dari API `/v1`. UI tidak menghitung status, ambang, urutan, atau flag OOD sendiri (AGENTS.md butir 12).

## Tumpukan

| Bagian | Pilihan | Dasar |
| --- | --- | --- |
| Kerangka | Next.js 16 (App Router), React 19, TypeScript | ADR 0003, ADR 0016 K1 |
| Komponen | shadcn/ui, gaya `radix-vega` (nama CLI sekarang untuk gaya klasik `new-york-v4`), basis `neutral`, ikon `lucide-react` | ADR 0003, `ui-design.md` K-10 |
| Grafik | ECharts 6, hanya lewat `<CeterisChart>` (`src/components/ceteris-chart.tsx`) | ADR 0003 |
| Klien API | `openapi-typescript` (tipe dari `tests/contracts/openapi_v1.json`) dan `openapi-fetch` | Persetujuan pemilik repo 06/12/2026 |
| Uji | Playwright | `architecture.md` 9 |
| Paket | pnpm | Persetujuan pemilik repo 06/12/2026 |

## Komponen shadcn/ui yang dipakai (AGENTS.md butir 12)

| Komponen | Dipakai di | Alasan |
| --- | --- | --- |
| `Button` | Harness uji grafik | Tombol standar shadcn. Dipasang oleh `shadcn init` dan dipakai lagi di Phase 11 |
| `Skeleton` | `<CeterisChart>` keadaan memuat | Pola memuat di `ui-design.md` 4 |
| `Empty` | `<CeterisChart>` keadaan kosong | Keadaan kosong di `ui-design.md` 4 |

Tambahkan baris setiap kali komponen baru dipasang lewat `pnpm dlx shadcn@latest add <komponen>`.

## Sesi web (ADR 0028 K3)

- `POST /api/auth/login` meneruskan kredensial ke `POST /v1/auth/login`. Token disimpan di cookie `ceteris_session` (`httpOnly`, `Secure`, `SameSite=Strict`, umur ≤ 12 jam) dan tidak pernah dikirim ke peramban.
- `/api/v1/...` adalah proksi BFF ke `<CETERIS_API_URL>/v1/...`, yang menambahkan header `Authorization`.
- `POST /api/auth/logout` mencabut token, lalu menghapus cookie. Cookie tetap dihapus walaupun API gagal.
- Perlindungan CSRF (`src/lib/same-origin.ts`): login hanya menerima `application/json`. Login, logout, dan metode yang mengubah data di proksi menolak permintaan yang `Sec-Fetch-Site` atau `Origin`-nya menunjukkan situs lain (403).
- Parameter `lanjut` disaring oleh `safeNext` (`src/lib/session.ts`), sehingga hanya menerima *path* relatif yang diawali `/` dan bukan `//`.

## Variabel lingkungan

| Variabel | Arti | Bawaan |
| --- | --- | --- |
| `CETERIS_API_URL` | URL API dari sisi server Next.js | `http://localhost:8000` |
| `CETERIS_INSECURE_COOKIE` | `1` untuk membuang atribut `Secure` (hanya uji lokal tanpa TLS) | kosong |
| `CETERIS_TEST_ROUTES` | `1` untuk membuka halaman uji `/uji/grafik` (hanya Playwright) | kosong |

## Perintah

```powershell
pnpm install
pnpm dev
pnpm lint
pnpm typecheck
pnpm build
pnpm api:types   # setelah snapshot OpenAPI /v1 berubah
pnpm test:e2e    # menjalankan API tiruan dan next dev sendiri
```
