# Pengembangan lokal

Cara menjalankan Ceteris (API, scan, dan Web UI) di mesin pengembang **tanpa Docker**. Selama fase fitur (Sprint F–I), cara ini yang dipakai. Docker Compose dan paket deploy diparkir sampai Sprint J ([ADR 0030](decisions/0030-fitur-dulu-produksi-di-sprint-akhir.md) K2, K4); panduannya tetap di [self-host.md](self-host.md).

## Bawaan tanpa konfigurasi **[F]**

Tanpa variabel `CETERIS_*`, server berjalan dalam mode pengembangan (`settings.py`):

| Bagian | Bawaan | Variabel |
| --- | --- | --- |
| Metadata store | SQLite `runs/server/ceteris.db`, dimigrasi otomatis saat start | `CETERIS_DATABASE_URL` |
| Object store (snapshot dan registry artefak) | Folder `runs/server/objects` | `CETERIS_OBJECT_STORE` |
| Antrian | Sinkron di dalam proses API: unggahan menunggu scan selesai | `CETERIS_REDIS_URL` (kosong) |
| Cache artefak | `runs/server/artifact-cache` | `CETERIS_ARTIFACT_CACHE` |
| Tautan "Buka di sumber" di layar 08 | Kosong: tautan tidak tampil | `CETERIS_SOURCE_DATASET_URL`, templat dengan `{dataset_id}` |
| Tautan laporan di webhook gate | Relatif (`/scan/{id}`) | `CETERIS_PUBLIC_URL`, alamat web instans |
| Webhook gate ke localhost atau alamat privat | Diblokir | `CETERIS_WEBHOOK_ALLOW_PRIVATE=true` untuk mengizinkan |

`runs/` diabaikan git. Menghapus `runs/server/` mengembalikan instans ke keadaan kosong.

## Langkah

Prasyarat: Python 3.11 dengan `uv`, serta Node.js dan `pnpm` untuk web.

```powershell
uv sync --all-extras
```

1. **Pasang artefak model** ke registry lokal. Artefak riset ada di `artifacts/` (diabaikan git) dan laporan akurasinya di `configs/registry/`:

   ```powershell
   uv run python -m ceteris_server.registry publish --artifact artifacts/metamodel-1.0.0 --accuracy configs/registry/metamodel-1.0.0.accuracy.json
   uv run python -m ceteris_server.registry list
   ```

2. **Buat akun.** Kata sandi dibaca dari variabel lingkungan atau diminta secara interaktif, tidak pernah dari argumen. Akun baru berperan `editor`; `set-role` menunjuk admin yang bisa membuka layar "Pengguna" dan "Audit" (BR-74):

   ```powershell
   $env:CETERIS_NEW_USER_PASSWORD = "<minimal 12 karakter>"
   uv run python -m ceteris_server.auth create-user --email nama@contoh.id --password-env CETERIS_NEW_USER_PASSWORD
   uv run python -m ceteris_server.auth set-role --email nama@contoh.id --role admin
   ```

3. **Jalankan API** di `http://localhost:8000` (OpenAPI di `/docs`):

   ```powershell
   uv run uvicorn --factory ceteris_server.api:create_app --port 8000 --reload
   ```

4. **Jalankan Web UI** di `http://localhost:3000`. Web membaca API dari `CETERIS_API_URL`, bawaan `http://localhost:8000` di `next dev`:

   ```powershell
   cd web
   pnpm install
   pnpm dev
   ```

   Bila peramban tidak menyimpan sesi di `http://localhost`, jalankan dengan `$env:CETERIS_INSECURE_COOKIE = "1"`. Variabel web lainnya ada di [web/README.md](../web/README.md).

5. **Periksa:** `GET http://localhost:8000/v1/health/ready` mengembalikan `{"status":"ready",…}` dengan pemeriksaan `database` dan `object_store`.

## Uji

```powershell
uv run ruff check ceteris server tests
uv run ruff format --check ceteris server tests
uv run mypy
uv run pytest -q --cov          # gerbang cakupan 80% (NFR-11)
cd web; pnpm lint; pnpm typecheck; pnpm test:e2e
```

Ini sama dengan yang dijalankan CI (`.github/workflows/ci.yml`). Uji bertanda `integration` butuh Docker Compose dan tidak dijalankan selama fase fitur.

## Antrian Redis (opsional)

Untuk mencoba perilaku asinkron (polling layar 02, retry job), isi `CETERIS_REDIS_URL` dengan Redis lokal, lalu jalankan worker di terminal kedua dengan variabel yang sama:

```powershell
uv run python -m ceteris_server.worker
```
