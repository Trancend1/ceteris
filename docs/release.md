# Panduan rilis dan deploy

> **Diparkir sampai Sprint I ([ADR 0030](decisions/0030-fitur-dulu-produksi-di-sprint-akhir.md)).** Selama fase fitur (Sprint F–H) workflow rilis dan deploy tidak dijalankan, tidak diuji di CI, dan tidak dirawat. Berkas `.github/workflows/release.yml`, `deploy.yml`, dan `.github/dependabot.yml` sudah dikeluarkan dari repo dan dipulihkan dari commit `261d9a4` di Phase 25. Pengembangan berjalan lokal tanpa Docker ([development.md](development.md)). Isi di bawah diselaraskan lagi di Phase 24–26.

Dokumen ini menjawab satu pertanyaan: bagaimana versi baru Ceteris sampai ke staging dan produksi. Keputusan dasarnya ada di [ADR 0029](decisions/0029-paket-keputusan-pra-produksi.md) (KP-1, KP-5). Menjalankan stack ada di [self-host.md](self-host.md), dan cadangan di [backup-restore.md](backup-restore.md).

## 1. Skema versi **[K]**

- *Semantic versioning* `MAJOR.MINOR.PATCH`, dengan satu versi untuk server, worker, dan web.
- Versi ditulis di dua tempat yang harus sama: `pyproject.toml` (`version`) dan `web/package.json` (`version`). Workflow rilis menolak tag yang tidak cocok dengan keduanya.
- `ceteris.__version__` dibaca dari metadata paket, bukan ditulis ulang.
- Versi API (`/v1`) dan `ScanReport` (`schema_version`) punya aturan sendiri (AC-10, BR-60) dan tidak ikut naik bersama versi aplikasi.
- R1 produksi adalah `1.0.0`. Versi `0.x` dipakai sampai go-live (Phase 20).

## 2. Membuat rilis

1. Pastikan `main` hijau di CI (termasuk job `integration` dan pemindaian image).
2. Naikkan versi di `pyproject.toml` dan `web/package.json`, lalu jalankan `uv lock`.
3. Pindahkan isi `## [Belum dirilis]` di `CHANGELOG.md` ke bagian baru `## [X.Y.Z] - DD/MM/YYYY`.
4. Gabungkan perubahan itu lewat PR, lalu buat tag dari `main`:

   ```bash
   git tag -a vX.Y.Z -m "Ceteris X.Y.Z"
   git push origin vX.Y.Z
   ```

5. Workflow `release` (`.github/workflows/release.yml`) lalu:
   - memeriksa bahwa tag, `pyproject.toml`, `web/package.json`, dan `CHANGELOG.md` sepakat;
   - membangun image `api`, `web`, dan `backup`, lalu mendorongnya ke `ghcr.io/trancend1/ceteris/<nama>:X.Y.Z` dengan atestasi *provenance*;
   - membuat SBOM SPDX per image;
   - membuat GitHub Release dengan catatan dari `CHANGELOG.md` dan SBOM sebagai aset. Versi dengan akhiran (`-rc.1`) ditandai *prerelease*.

## 3. Deploy

Deploy dilakukan lewat workflow manual `deploy` (`.github/workflows/deploy.yml`) dengan input `environment` (`staging` atau `production`) dan `version`.

- Setiap environment di GitHub punya rahasia `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, dan `DEPLOY_PATH`.
- Environment `production` wajib punya *required reviewer* di pengaturan GitHub, sehingga produksi tidak ter-deploy tanpa persetujuan. Pengaturan ini dibuat pemilik repo di GitHub, bukan di kode **[T]**.
- Workflow masuk ke VM lewat SSH, mengganti `CETERIS_VERSION` di `.env`, menjalankan `docker compose pull` dan `docker compose up -d`, lalu menunggu `GET /v1/health/ready` di dalam kontainer `api` sampai 150 detik. Layanan `migrate` berjalan sebelum `api` dan `worker` (D-11).
- Jangan mengekspor `CETERIS_VERSION` di shell VM: Compose mendahulukan variabel shell daripada `.env`.

Urutan yang dianjurkan: deploy ke staging, jalankan smoke (login, unggah satu berkas kecil, buka laporan, ekspor), baru deploy ke produksi dengan versi yang sama.

## 4. Migrasi dan rollback

- Migrasi hanya boleh **menambah** (*expand*): tabel, kolom yang boleh kosong, atau indeks. Penghapusan kolom atau perubahan tipe (*contract*) dilakukan paling cepat satu rilis setelah kode yang tidak lagi memakainya sudah berjalan di produksi.
- Dengan aturan itu, rollback cukup dengan menjalankan workflow `deploy` memakai versi sebelumnya. Skema yang lebih baru tetap kompatibel dengan kode lama.
- Bila rilis memuat migrasi *contract*, catat di `CHANGELOG.md` bagian "Perlu tindakan", ambil cadangan tepat sebelum deploy ([backup-restore.md](backup-restore.md)), dan anggap rollback berarti restore.

## 5. Artefak model (KP-5)

Artefak meta-model tidak ikut image. Peneliti merilisnya sebagai aset rilis GitHub terpisah dengan tag `model-<versi>`:

1. Buat bundel dan checksum dari folder artefak:

   ```bash
   tar -czf metamodel-<versi>.tar.gz -C artifacts metamodel-<versi>
   sha256sum metamodel-<versi>.tar.gz > metamodel-<versi>.tar.gz.sha256
   gh release create model-<versi> metamodel-<versi>.tar.gz metamodel-<versi>.tar.gz.sha256 accuracy.json \
     --title "Artefak model <versi>" --notes "Eksperimental sampai G3 (BR-35)."
   ```

2. Di VM, unduh aset itu dan pasang ke registry. Checksum diperiksa lebih dulu, lalu gerbang BR-63 berlaku seperti `publish`:

   ```bash
   gh release download model-<versi> -p 'metamodel-*' -p accuracy.json
   docker compose run --rm \
     -v "$PWD/metamodel-<versi>.tar.gz:/tmp/a.tar.gz:ro" \
     -v "$PWD/accuracy.json:/tmp/accuracy.json:ro" \
     api python -m ceteris_server.registry publish-bundle \
       --bundle /tmp/a.tar.gz --sha256 "$(cut -d' ' -f1 metamodel-<versi>.tar.gz.sha256)" \
       --accuracy /tmp/accuracy.json
   ```

3. Pin versi aktif lewat `CETERIS_ARTIFACT_VERSION` bila tidak ingin otomatis memakai rilis terbaru.

## 6. Daftar periksa rilis

| Butir | Bukti |
| --- | --- |
| CI hijau di commit yang ditag | Tautan run |
| `CHANGELOG.md` memuat bagian versi ini | Isi GitHub Release |
| Image dan SBOM ada di GHCR dan di Release | Halaman paket dan Release |
| Staging di versi ini lulus smoke | Catatan smoke |
| Cadangan terakhir berhasil sebelum deploy produksi | Log layanan `backup` |
| Produksi siap (`/v1/health/ready` 200) | Log workflow `deploy` |
