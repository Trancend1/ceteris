# Usulan Phase 22: gate CI dan kebijakan per dataset

- **Status:** **[K]** disetujui pemilik repo 11/12/2026 ("Setujui, mulai kode"): kontrak bagian 3–6, tafsiran `threshold` ≥ 0,01, keputusan `error` untuk galat Ceteris, rahasia webhook pilihan (a), dan batas scope bagian 8.
- **Fitur:** F-L06 gate CI, kebijakan per dataset, notifikasi (BR-50–BR-56).
- **User story:** US3.1–US3.3 di [backlog/r2.md](../../backlog/r2.md).

## 1. Keputusan pemilik repo (11/12/2026)

| # | Hal | Keputusan |
| --- | --- | --- |
| P22-1 | `fail_mode` (hal terbuka BR #8, arsitektur #4) | Diatur di klien CI dengan `--fail-mode warn\|block`, bawaan `warn` (BR-55) |
| P22-2 | Scan ditolak kontrak input | Keputusan `warn` dengan alasan `input_contract`; kebijakan dataset boleh `block` (BR-56) |
| P22-3 | Audit perubahan kebijakan (BR-54) | Tabel audit khusus kebijakan gate di Phase 22; Phase 23 memperluasnya |
| P22-4 | Klien CI dan notifikasi | Perintah CLI `ceteris gate` yang bisa dipanggil dari CI mana pun, dan webhook generik per kebijakan. GitHub Action serta Slack atau email menyusul |

## 2. Dasar yang sudah ada **[F]**

- `POST /v1/scans` menerima `dataset_id` dan berkas, dan worker menjalankan scan secara asinkron. Scan yang ditolak berakhir `failed` dengan kode `input_contract` beserta alasannya (`server/ceteris_server/worker.py`).
- `ceteris.scan.decide_status(lo, hi, threshold, ood_high=…, leakage_flagged=…)` adalah satu-satunya aturan status (BR-30–BR-34). Gate memanggilnya dengan `T_gate`, tidak menulis aturan status kedua.
- Token API (`ctr_…`, ADR 0032) sudah bisa dipakai klien non-browser.
- BR-51: `material` tetap **warn** karena KL-02 dan KL-04 belum dibuka. Akibatnya, dengan aturan saat ini **block hanya bisa muncul dari BR-56 (`on_rejected: block`) atau dari `fail_mode: block` di klien**.

## 3. Kebijakan per dataset

`GET /v1/datasets/{dataset_id}/gate-policy` dan `PUT /v1/datasets/{dataset_id}/gate-policy`. Dataset tanpa kebijakan memakai nilai bawaan.

```json
{
  "dataset_id": "ds_...",
  "threshold": null,
  "on_rejected": "warn",
  "webhook_url": null,
  "notify_on": ["warn", "block"],
  "updated_at": "2026-12-11T05:00:00Z",
  "updated_by": "usr_..."
}
```

- `threshold`: `null` (pakai `T` scan) atau angka ≥ 0,01. **Tafsiran yang perlu disetujui:** `T` per scan baru diketahui setelah scan (noise floor), jadi validasi saat simpan memakai batas bawah BR-05 (0,01). Saat keputusan dibuat, `T_gate = max(T, threshold)` tetap berlaku (BR-50).
- `on_rejected`: `warn` (bawaan) atau `block` (BR-56).
- `webhook_url`: `https://` saja, dan hanya ke alamat publik; localhost dan alamat privat perlu `CETERIS_WEBHOOK_ALLOW_PRIVATE` (I-9). Saat URL pertama kali diisi, server membuat rahasia penanda tangan yang tampil sekali di respons `PUT` (pola token API).
- `PUT` dengan nilai yang sama tidak membuat baris audit. Perubahan menulis satu baris audit (BR-54).

## 4. Gate

`POST /v1/gate/check` (multipart `dataset_id`, `file`) → `202`:

```json
{"gate_run_id": "gr_...", "scan_id": "scn_...", "status_url": "/v1/gate/gr_..."}
```

`GET /v1/gate/{gate_run_id}`:

```json
{
  "id": "gr_...",
  "dataset_id": "ds_...",
  "scan_id": "scn_...",
  "state": "decided",
  "decision": "warn",
  "reasons": [
    {"code": "status_material", "message": "..."},
    {"code": "claims_not_open", "message": "material tetap warn sampai KL-02 dan KL-04 dibuka (BR-51)"}
  ],
  "status": "material",
  "threshold_gate": 0.01,
  "policy": {"threshold": null, "on_rejected": "warn"},
  "report_url": "/scan/scn_...",
  "label": "eksperimental",
  "created_at": "...",
  "decided_at": "..."
}
```

- `state`: `pending` sampai scan selesai, lalu `decided`.
- `decision`: `allow`, `warn`, `block`, atau `error`. `error` berarti gate tidak bisa memutuskan karena sebab di sisi Ceteris (scan `failed` dengan kode selain `input_contract`). Klien CI lalu menerapkan `fail_mode` (BR-55). **Tafsiran yang perlu disetujui:** BR-55 memperlakukan galat Ceteris setara dengan layanan tidak terjangkau.
- Kebijakan disalin ke `gate_run` saat `check`. Mengubah kebijakan setelahnya tidak mengubah keputusan run yang sudah dibuat.
- Keputusan ditulis worker begitu scan selesai, sekali saja (idempoten). Tidak ada data mentah di respons (AC-6). `reasons` selalu ada dan `report_url` selalu ada bila scan selesai (BR-52).
- Gate tidak menulis ke data sumber (BR-53). Quarantine dan saran fix tidak dibangun di Phase 22.

**Tabel keputusan** (diuji persis):

| Hasil scan | Status dengan `T_gate` | Keputusan | Alasan |
| --- | --- | --- | --- |
| `done` | `tidak_material` | allow | `status_tidak_material` |
| `done` | `tidak_yakin` | warn | `status_tidak_yakin` + alasan status (OOD, kebocoran, interval) |
| `done` | `material` | warn | `status_material`, `claims_not_open` (BR-51) |
| `failed`, `input_contract` | — | warn, atau block bila `on_rejected: block` | `input_contract` + alasan penolakan (BR-56) |
| `failed`, kode lain | — | error | kode galat scan (BR-55) |

## 5. Notifikasi webhook

- Dikirim worker setelah keputusan ditulis, hanya bila `decision` ada di `notify_on` (bawaan `warn` dan `block`; `error` selalu dikirim bila URL diisi).
- Isi: `gate_run_id`, `dataset_id`, `scan_id`, `decision`, `reasons[].code`, `status`, `report_url` absolut (dari variabel baru `CETERIS_PUBLIC_URL`; bila kosong, `report_url` relatif), dan `decided_at`. Tidak ada data mentah, profil, atau token.
- Header `X-Ceteris-Signature: sha256=<HMAC isi dengan rahasia kebijakan>`.
- Timeout 5 detik, maksimal 3 percobaan dengan jeda bertambah. Kegagalan dicatat di log dan metrik; tidak mengubah keputusan gate.
- Pengiriman memakai pustaka standar Python (`urllib`). Tidak ada dependensi baru.

## 6. Klien CI: `ceteris gate`

```text
ceteris gate periksa data.csv --dataset ds_... --api https://ceteris.contoh/ \
  [--fail-mode warn|block] [--timeout 900]
```

- Token dibaca dari variabel lingkungan `CETERIS_TOKEN`, tidak pernah dari argumen (agar tidak masuk log CI).
- Mengunggah, lalu polling `GET /v1/gate/{id}` dengan jeda 2 detik × 1,5 sampai 10 detik.
- Mencetak keputusan, alasan, dan tautan laporan. `--json` mencetak respons apa adanya.
- **Kode keluar:**

| Kode | Arti |
| --- | --- |
| 0 | `allow` atau `warn`, termasuk gate tidak memberi keputusan dengan `--fail-mode warn` |
| 1 | `block` |
| 2 | Pemakaian atau konfigurasi salah: argumen, token kosong, berkas tidak ada, atau galat 4xx selain 429 (I-1, I-2) |
| 3 | Gate tidak memberi keputusan dan `--fail-mode block` (BR-55, I-1) |

- HTTP memakai pustaka standar Python, sehingga perintah ini berjalan dengan instalasi `ceteris` tanpa paket `server`.
- Contoh pipeline lokal di `examples/ci/` (skrip shell dan contoh langkah GitHub Actions sebagai dokumen). Tidak menambah job CI di repo ini (AGENTS.md bagian 1).

## 7. Penyimpanan

Migrasi `0008` menambah tiga tabel. Tabel lama tidak berubah.

- `gate_policy`: `dataset_id` (PK), `threshold`, `on_rejected`, `webhook_url`, `webhook_secret`, `notify_on`, `updated_at`, `updated_by`. **Catatan:** HMAC butuh rahasia asli, bukan hash, jadi kolomnya `webhook_secret`. Ada dua pilihan. (a) Disimpan apa adanya di metadata store, setara dengan kredensial object store yang sudah ada; tidak pernah dikembalikan lagi setelah respons `PUT` pertama, dan tidak masuk log atau audit. (b) Disimpan terenkripsi dengan kunci dari variabel baru `CETERIS_SECRET_KEY`, yang butuh dependensi baru `cryptography` (Apache-2.0/BSD) karena pustaka standar Python tidak punya enkripsi simetris. Usulan: (a), dengan risiko dicatat di `security.md`.
- `gate_run`: `id`, `dataset_id`, `scan_id`, salinan kebijakan, `decision`, `reasons`, `status`, `threshold_gate`, `created_at`, `decided_at`, `notified_at`, `created_by`.
- `audit_event`: `id`, `at`, `actor` (pengguna atau token), `action` (`gate_policy.update`), `target`, `before`, `after`. Rahasia webhook diganti `"***"`.

## 8. Di luar Phase 22

- Layar web untuk kebijakan dan riwayat gate. Kebijakan diatur lewat API dan CLI; layar menyusul setelah revisi `ui-design.md` (Phase 24 atau 25).
- GitHub Action siap pakai, Slack, email.
- Peran dan izin. Sampai Phase 23, setiap pengguna atau token yang sah boleh mengubah kebijakan, dan perubahan itu tercatat (BR-54).
- Quarantine, saran fix, auto-apply (BR-53).

## 9. Uji yang direncanakan

- Tabel keputusan bagian 4, termasuk Contoh 5 `business-rules.md` (`T_gate` 0,010 dan 0,020) dengan hasil "sebelum G3".
- BR-50: ambang < 0,01 ditolak 422 saat disimpan.
- BR-52: kontrak `GET /v1/gate/{id}` (snapshot OpenAPI); `reasons` tidak kosong dan `report_url` ada.
- BR-53: tidak ada operasi tulis ke berkas yang diunggah atau ke sumber.
- BR-54: perubahan kebijakan menulis satu baris audit dengan nilai sebelum-sesudah tanpa rahasia; `PUT` tanpa perubahan tidak menulis baris.
- BR-55: CLI untuk tiap sebab (tak terjangkau, timeout, 5xx, `error`) × `--fail-mode warn|block`, beserta kode keluarnya.
- BR-56: `input_contract` dengan `on_rejected` `warn` dan `block`.
- Webhook: isi, tanda tangan, percobaan ulang, dan tidak ada pengiriman bila keputusan di luar `notify_on`.
- Contoh pipeline end-to-end: server dan worker uji lokal, `ceteris gate periksa` pada data bersih (allow atau warn) dan data ditolak (warn, lalu block setelah kebijakan diubah).

## 10. Persetujuan

Semua butir disetujui pemilik repo 11/12/2026. Penyimpanan rahasia webhook memakai pilihan (a). Penyesuaian saat implementasi dicatat di bagian 11.

## 11. Penyesuaian saat implementasi

| # | Penyesuaian | Alasan |
| --- | --- | --- |
| I-1 | Kode keluar BR-55 dengan `--fail-mode block` menjadi **3**, dan pemakaian salah menjadi **2** (bukan 2 dan 64) | Click, kerangka CLI di bawah `typer`, sudah memakai 2 untuk galat argumen; kode 2 tidak boleh berarti dua hal |
| I-2 | Galat 4xx dari API selain 429 (token salah, dataset tidak ada, format ditolak) keluar dengan kode 2, tidak mengikuti `fail_mode` | Itu salah konfigurasi yang harus diperbaiki, bukan layanan yang tidak tersedia; 429 dan 5xx tetap mengikuti BR-55 |
| I-3 | Scan yang dihapus sebelum selesai memberi `error` dengan alasan `scan_deleted` | Gate tidak bisa memutuskan; BR-55 berlaku |
| I-4 | Rahasia webhook dibuat sekali saat URL pertama diisi dan tetap sama saat URL diganti; dihapus saat URL dikosongkan. Rotasi rahasia belum ada | Scope Phase 22; rotasi bisa ditambahkan tanpa mengubah kontrak |
| I-5 | Metrik Prometheus untuk webhook belum ditambahkan; kegagalan pengiriman tercatat di log (`webhook gate gagal`, `webhook gate tidak terkirim`) dan `gate_run.notified_at` tetap kosong | Metrik perlu kolom status pengiriman; dicatat sebagai sisa untuk Phase 23 bersama audit log |
| I-6 | `GET /v1/gate/{id}` menghitung keputusan tanpa menyimpan bila scan sudah berakhir tetapi worker belum menulisnya; penulisan dan webhook tetap dilakukan worker, reaper, atau penghapusan scan | Polling CI tidak menunggu satu siklus job tambahan |
| I-7 | `compose.yaml` belum memuat `CETERIS_PUBLIC_URL` | Infrastruktur deploy diparkir sampai Sprint J (AGENTS.md bagian 1); variabel dicatat di `docs/development.md` |
| I-8 | Klien CI dan webhook tidak mengikuti redirect. Klien keluar dengan kode 2; webhook mencatatnya sebagai kegagalan pengiriman. Respons yang rusak atau tidak dikenal mengikuti `fail_mode` | `urllib` meneruskan token ke host tujuan redirect, dan redirect webhook melewati validasi `https`; kode 1 hanya boleh berarti `block` (BR-55) |
| I-9 | **[K]** (pemilik repo 25/12/2026) Webhook ke localhost atau alamat privat diblokir secara bawaan: ditolak `422 webhook_blocked` saat disimpan, dan diperiksa lagi saat dikirim dengan koneksi dikunci ke alamat yang sudah diperiksa. `CETERIS_WEBHOOK_ALLOW_PRIVATE=true` mengizinkannya untuk pengembangan atau layanan internal. Mengubah kontrak bagian 3. Proxy dari variabel lingkungan tidak dipakai | Tanpa itu setiap akun bisa mengarahkan worker ke host internal (SSRF) |
| I-10 | Webhook dikirim sebagai job antrian terpisah, termasuk untuk penghapusan scan dan reaper; `manage` memakai antrian nyata. Batas 5 detik per percobaan berlaku untuk koneksi, TLS, dan respons secara keseluruhan, dan job dibatasi 60 detik. Tanpa Redis (pengembangan) pengiriman tetap berjalan di dalam proses | Alamat webhook dipilih pengguna; server yang lambat tidak boleh menahan request API, reaper, atau worker |
