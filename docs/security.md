# Keamanan instans Ceteris

Ringkasan kontrol keamanan R1 produksi dan batasnya. Keputusan dasarnya: ADR 0016 K4 (akun lokal), ADR 0020 (token), ADR 0028 D-3 (sesi web BFF), dan [ADR 0029](decisions/0029-paket-keputusan-pra-produksi.md) KP-3. Peran dan audit log ditambahkan di Phase 23 (F-L09); OIDC ditunda.

## 1. Permukaan dan kontrolnya **[F]**

| Permukaan | Kontrol | Lokasi |
| --- | --- | --- |
| Login | Argon2id, kata sandi ≥ 12 karakter, pesan galat seragam, hash tiruan untuk email yang tidak ada; batas gagal per email dan per IP (bawaan 10 per 15 menit, Redis) | `auth.py`, `ratelimit.py` |
| Token | Hanya hash SHA-256 yang disimpan; sesi 12 jam; token API sampai dicabut atau `CETERIS_API_TOKEN_TTL_DAYS`; dicabut semua saat akun dinonaktifkan atau kata sandi diganti; baris kedaluwarsa dibersihkan `maintenance` | `auth.py`, `manage.py` |
| Sesi web | Token di cookie `httpOnly`, `Secure`, `SameSite=Strict`; peramban tidak pernah melihat token; parameter `lanjut` hanya *path* relatif | `web/src/lib/session.ts`, ADR 0028 D-3 |
| Header HTTP | HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, CSP (web dan API), `frame-ancestors 'none'`, tanpa header `Server` | `docker/caddy/Caddyfile`, `web/next.config.ts` |
| Unggahan | Hanya CSV/Parquet (BR-10), ≤ 500 MB di API dan 520 MB di Caddy, disalin ke berkas sementara lalu object store; nama berkas pengguna tidak dipakai sebagai kunci objek | `services.py` |
| Unggahan deret waktu | Hanya CSV; ≤ 500 MB total per unggahan (pesan 413 menyebut batas total); ID dataset diawali huruf atau angka, bukan `.`/`..` dan bukan `unggah`; nama dataset tanpa karakter kendali. Berkas disimpan di object store sampai penilaian berstatus akhir, lalu dihapus; alasan penolakan tidak mengutip isi sel (AC-6, G10). Pratinjau dibaca di proses API, ≤ `CETERIS_PREVIEW_MAX_BYTES` (20 MB bawaan), di folder sementara yang dihapus sebelum respons, tanpa menyimpan apa pun (pengecualian AC-6) | `assessments.py`, `api.py` |
| Gate dan webhook (Phase 22) | Klien CI membaca token dari `CETERIS_TOKEN`, bukan argumen. Webhook hanya `https://` ke alamat publik, diperiksa saat disimpan dan saat dikirim, dengan koneksi dikunci ke alamat yang sudah diperiksa; `CETERIS_WEBHOOK_ALLOW_PRIVATE` (bawaan mati) mengizinkan localhost dan alamat privat. Webhook tanpa kredensial di URL; klien dan webhook tidak mengikuti redirect; isi tanpa data mentah, profil, atau token; ditandatangani HMAC SHA-256. Rahasia webhook disimpan apa adanya di metadata store (keputusan pemilik repo 11/12/2026, setara kredensial object store), tampil sekali, dan tidak masuk log atau audit. Perubahan kebijakan tercatat di `audit_event` (BR-54) | `gate.py`, `webhook.py`, `ceteris/gate_client.py` |
| Peran dan audit (Phase 23) | Peran minimum per endpoint di satu tabel, bawaan tolak (BR-74); peran dibaca dari akun pada setiap permintaan; admin aktif terakhir dijaga (BR-76). Audit ditulis di transaksi yang sama dengan tindakannya, tanpa data mentah, kata sandi, token, atau rahasia webhook (BR-75) | `access.py`, `audit.py`, `auth.py` |
| Data mentah | Hanya di object store, dihapus setelah 30 hari atau saat scan dihapus; metadata store hanya agregat (AC-6); data sumber tidak pernah ditulis (BR-70) | `services.py`, ADR 0029 KP-8 |
| Jaringan | Hanya Caddy yang membuka port. `backend` internal tanpa akses keluar; `/metrics` 404 dari luar; API hanya memercayai `X-Forwarded-For` dari subnet `edge` | `compose.yaml` |
| Object store | Identitas S3 aplikasi hanya berhak atas bucketnya sendiri, bukan Admin | `docker/objectstore/` |
| Rahasia | Tidak ada nilai bawaan di Compose; `CETERIS_ENV=production` menolak rahasia pengembangan; `.env` tidak di-commit | `settings.py`, `compose.yaml` |
| Log | JSON tanpa kata sandi, token, path mentah, query, atau isi data (diuji di `tests/test_server_sprint_e.py`) | `logs.py`, `api.py` |
| Rantai pasok | Action GitHub dan image dikunci ke SHA/digest; pip-audit, `pnpm audit`, Semgrep, dan pemeriksaan lisensi di CI. Dependabot, Trivy, dan SBOM per rilis kembali di Sprint J (ADR 0030 K3) | `.github/` |

## 2. Operasi akun

```bash
docker compose exec api python -m ceteris_server.auth create-user --email nama@contoh.id
docker compose exec api python -m ceteris_server.auth set-role --email nama@contoh.id --role admin
docker compose exec api python -m ceteris_server.auth list-users
docker compose exec api python -m ceteris_server.auth disable-user --email nama@contoh.id
docker compose exec api python -m ceteris_server.auth enable-user --email nama@contoh.id
docker compose exec -e CETERIS_NEW_USER_PASSWORD api \
  python -m ceteris_server.auth reset-password --email nama@contoh.id
```

`create-user` menerima `--role viewer|editor|admin` (bawaan `editor`). Admin pertama ditunjuk dengan `set-role`; sesudah itu admin bisa mengatur peran dan menonaktifkan akun di layar "Pengguna".

Kata sandi dibaca dari `CETERIS_NEW_USER_PASSWORD` atau diminta interaktif, tidak pernah dari argumen baris perintah.

## 3. Batas yang diketahui

- Peran membatasi tindakan, bukan data: setiap akun, termasuk viewer, melihat semua dataset dan scan di instans (ADR 0028 D-4), serta kebijakan gate termasuk URL webhook-nya. Jangan memakai URL webhook yang memuat rahasia bila tidak semua akun boleh melihatnya; URL itu juga tercatat di audit log.
- Email pengunggah terlihat oleh semua akun di katalog dataset, termasuk viewer (keputusan pemilik repo 25/12/2026, P24-4).
- Profil kolom menyimpan nama kolom dan agregat, tanpa minimum, maksimum, atau nilai kategori (BR-18). Kuartil tetap bisa sama persis dengan nilai salah satu baris. Kolom identitas numerik yang tidak dikenali BR-13 (rasio nilai unik < 0,95) mendapat angka sebaran hanya bila juga tidak dikenali deteksi PII (BR-77).
- Deteksi PII mengenali pola dan nama kolom tertentu saja; tanpa tanda bukan berarti tanpa PII. Scan sebelum Phase 25 tidak diperiksa, dan kuartil kolom sensitifnya tetap tersimpan sampai scannya dihapus. Nama kolom bertanda masih bisa muncul di `input_warnings` pada `ScanReport`.
- Catatan tindak lanjut adalah teks bebas yang terbaca semua akun, termasuk viewer, dan tidak bisa dihapus lewat Ceteris. Layar mengingatkan agar tidak menempelkan data mentah atau data pribadi, tetapi isinya tidak diperiksa. Isinya tidak masuk audit log, log, atau webhook (BR-57).
- Sesi web hanya bisa dibedakan dari waktunya: alamat IP dan nama perangkat tidak dicatat.
- Audit log tidak bisa diubah lewat Ceteris, tetapi siapa pun yang bisa menulis langsung ke metadata store bisa mengubahnya. Logout dan login gagal tidak dicatat (BR-75). Retensinya belum dibatasi **[T]** (Phase 29).
- Rahasia webhook tidak dienkripsi saat tersimpan: siapa pun yang bisa membaca metadata store bisa memalsukan tanda tangan webhook. Bila `CETERIS_WEBHOOK_ALLOW_PRIVATE` diaktifkan, setiap editor dan admin bisa mengarahkan worker ke host internal.
- `pip-audit` di CI mengecualikan CVE-2026-92786 (`lightgbm` ≤ 4.7.0, penulisan di luar batas memori saat menghitung SHAP dari berkas model berbahaya) atas persetujuan pemilik repo 25/12/2026. Belum ada versi perbaikan; kode Ceteris tidak menghitung SHAP, dan registry memeriksa SHA-256 setiap berkas artefak. Pengecualian dihapus saat versi perbaikan terbit, dan SHAP tidak boleh dipakai sebelum itu.
- Lalu lintas S3 dan filer SeaweedFS di jaringan internal tidak terenkripsi dan filer tidak berautentikasi; keduanya hanya terjangkau dari jaringan `backend`.
- Pengaturan GitHub yang tidak bisa dibuat dari kode **[T]**: *secret scanning* dan *push protection*, *branch protection* `main` dengan CODEOWNERS wajib, dan *required reviewer* untuk environment `production`.
- DAST terhadap staging dan uji pembaca layar belum dijalankan; keduanya butuh staging (KP-2).

## 4. Melaporkan kerentanan

Laporkan secara privat ke pemilik repo lewat GitHub Security Advisories pada repository ini, bukan lewat issue publik.
