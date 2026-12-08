# Cadangan dan pemulihan Ceteris

> **Diparkir sampai Sprint I ([ADR 0030](decisions/0030-fitur-dulu-produksi-di-sprint-akhir.md)).** Selama fase fitur (Sprint F–H) layanan `backup` tidak dijalankan, tidak diuji di CI, dan tidak dirawat. Pengembangan berjalan lokal tanpa Docker ([development.md](development.md)). Isi di bawah diselaraskan lagi di Phase 24–26.

Panduan operator untuk mencadangkan dan memulihkan instans self-host (D-04, Phase 18). Alatnya restic (BSD-2-Clause), alat operasi yang disetujui di KP-7 (ADR 0029). Cara menjalankan stack ada di [self-host.md](self-host.md).

Status per 07/12/2026: skrip dan layanan sudah ada di repository; latihan restore penuh ke VM kosong (kriteria selesai Phase 18) **belum** dilakukan **[T]**.

## 1. Apa yang dicadangkan

| Bagian | Cara | Isi |
| --- | --- | --- |
| Metadata store | `pg_dump --format=custom` | Pengguna, token (hash), dataset, scan, laporan, estimasi, umpan balik, versi skema Alembic |
| Object store | Salinan per objek isi bucket `CETERIS_BUCKET` lewat API HTTP filer SeaweedFS | Snapshot data yang dipindai (maksimal `CETERIS_RETENTION_DAYS` hari) dan registry artefak model |

Yang **tidak** dicadangkan: Redis (antrian sementara; scan yang tertinggal ditutup reaper `maintenance`), sertifikat Caddy (diterbitkan ulang otomatis), dan berkas `.env`. **Simpan `.env` dan `RESTIC_PASSWORD` di pengelola rahasia tim**, terpisah dari server: tanpa `RESTIC_PASSWORD`, cadangan tidak bisa dibuka.

**[K]** Satu putaran cadangan menghasilkan satu snapshot restic yang berisi keduanya. `pg_dump` diambil lebih dulu, lalu objek. Objek bersifat tulis-sekali, sehingga setiap objek yang dirujuk dump sudah ada saat bucket disalin. Objek yang dibuat setelah dump hanya menjadi objek yatim setelah restore dan tidak merusak laporan.

**[K]** Volume SeaweedFS tidak disalin mentah selagi ditulis, karena salinan seperti itu bisa tidak konsisten. Objek dibaca satu per satu lewat filer dan disimpan sebagai berkas biasa di volume `backup-state`. Objek yang ukuran dan mtime-nya tidak berubah sejak putaran sebelumnya tidak diunduh ulang, dan objek yang sudah dihapus dari bucket ikut dihapus dari salinan. Akibatnya, volume `backup-state` butuh ruang disk kira-kira sebesar isi bucket.

## 2. Jadwal dan masa simpan

| Parameter | Variabel | Bawaan |
| --- | --- | --- |
| Jeda antarcadangan | `BACKUP_INTERVAL_SECONDS` | 86400 detik (1 hari) |
| Masa simpan snapshot restic | `BACKUP_KEEP_WITHIN` | `30d` |
| Nama host di snapshot | `BACKUP_HOST` | `ceteris` |

- Putaran pertama berjalan saat layanan `backup` mulai, lalu berulang setiap `BACKUP_INTERVAL_SECONDS`.
- Setiap putaran yang berhasil diikuti `restic forget --keep-within` dengan `--prune`, lalu `restic check`. Snapshot hanya dihapus setelah ada snapshot baru yang berhasil.
- **[K]** Masa simpan bawaan sama dengan retensi snapshot data (30 hari, KP-8), agar cadangan tidak menyimpan data mentah jauh lebih lama dari kebijakan. Data mentah tertua di cadangan dapat berumur sampai kira-kira dua kali retensi (snapshot data 30 hari di dalam cadangan berumur 30 hari).
- Layanan `backup` menjadi `unhealthy` bila cadangan terakhir yang berhasil lebih tua dari 2 × `BACKUP_INTERVAL_SECONDS` + 1 jam. Alert "cadangan gagal" dari status ini direncanakan di Phase 17.

### Target pemulihan

| Target | Nilai | Status |
| --- | --- | --- |
| RPO (data maksimal yang hilang) | Paling buruk satu interval cadangan, yaitu 24 jam dengan bawaan | **[T]** belum ditetapkan pemilik repo |
| RTO (waktu sampai layanan kembali) | Belum ada angka; diisi dari durasi latihan restore pertama | **[T]** |

## 3. Menyiapkan cadangan

1. Siapkan repository restic **di luar** VM, misalnya bucket S3 di penyedia lain atau [rest-server](https://github.com/restic/rest-server). Lokasi offsite yang dipakai CSIS belum ditetapkan **[T]**.
2. Isi di `.env`:

   ```text
   RESTIC_REPOSITORY=s3:https://s3.contoh.id/ceteris-backup
   RESTIC_PASSWORD=<acak, simpan juga di pengelola rahasia>
   AWS_ACCESS_KEY_ID=<kunci bucket cadangan>
   AWS_SECRET_ACCESS_KEY=<rahasia bucket cadangan>
   ```

   Untuk backend lain (rest-server, SFTP, B2), ikuti format `RESTIC_REPOSITORY` di dokumentasi restic. Kredensial backend selain S3 dipasang lewat berkas `compose.override.yaml` di server.

3. Jalankan layanan cadangan:

   ```bash
   docker compose --profile backup up -d --build backup
   ```

   Repository diinisialisasi otomatis pada putaran pertama (`restic init`). Dengan `CETERIS_ENV=production`, skrip menolak `RESTIC_PASSWORD` yang mengandung `ceteris-dev` atau `change-me`.

4. Pastikan putaran pertama berhasil:

   ```bash
   docker compose logs backup
   ```

   ```bash
   docker compose --profile backup run --rm backup restic snapshots
   ```

Cadangan manual satu kali (misalnya sebelum pembaruan yang mengubah skema):

```bash
docker compose --profile backup run --rm backup backup.sh
```

## 4. Memulihkan

`restore.sh` menimpa isi basis data (`pg_restore --clean`) dan menulis ulang objek dengan kunci yang sama. Objek lain di bucket dibiarkan.

1. Pastikan `.env` berisi nilai yang sama dengan instans asal, terutama `RESTIC_*`, `POSTGRES_*`, dan `CETERIS_BUCKET`.
2. Hentikan layanan yang menulis data:

   ```bash
   docker compose stop caddy web api worker maintenance backup
   ```

3. Jalankan penyimpanan saja. Pada VM kosong, `objectstore-init` membuat bucket kosong:

   ```bash
   docker compose up -d postgres objectstore objectstore-init
   ```

4. Pilih snapshot (bawaan: terbaru):

   ```bash
   docker compose --profile backup run --rm backup restic snapshots
   ```

5. Pulihkan:

   ```bash
   docker compose --profile backup run --rm -e RESTORE_CONFIRM=yes backup restore.sh latest
   ```

   Ganti `latest` dengan ID snapshot untuk memulihkan titik tertentu. Skrip mencetak jumlah objek yang ditulis dan durasinya.

6. Jalankan stack. `migrate` menaikkan skema bila dump berasal dari versi yang lebih lama:

   ```bash
   docker compose up -d
   ```

   ```bash
   docker compose --profile backup up -d backup
   ```

7. Periksa `GET /v1/health/ready`, login, lalu buka satu laporan lama di Web UI.

## 5. Latihan restore

Latihan dilakukan ke VM kosong, bukan ke instans yang sedang dipakai. Kriteria selesai Phase 18: restore penuh berhasil, durasinya dicatat terhadap RTO, dan laporan lama tetap terbuka.

- [ ] VM kosong dengan Docker; klon repository pada versi yang sama dengan instans asal.
- [ ] `.env` dari pengelola rahasia; `CETERIS_DOMAIN` diganti ke domain latihan.
- [ ] Catat waktu mulai.
- [ ] Langkah 3–6 bagian 4 dengan snapshot terbaru.
- [ ] `GET /v1/health/ready` menjawab 200.
- [ ] Jumlah pengguna (`python -m ceteris_server.auth list-users`) dan jumlah scan sama dengan instans asal pada waktu snapshot.
- [ ] Satu laporan lama terbuka di Web UI, dan ekspor HTML-nya berhasil.
- [ ] Satu scan baru berhasil sampai `done` (registry artefak ikut pulih).
- [ ] Catat waktu selesai, durasi, ukuran repository restic, dan ID snapshot.
- [ ] Catat hasilnya di log fase `execution-plan.md` Phase 18, termasuk temuan yang menyimpang dari panduan ini.
- [ ] Hapus VM latihan; data di dalamnya adalah data produksi.

Ulangi latihan setelah setiap perubahan skema besar atau perubahan versi SeaweedFS, Postgres, atau restic. Frekuensi latihan rutin belum ditetapkan **[T]**.

## 6. Batasan yang diketahui

- **[K]** Salinan bucket memakai API HTTP filer SeaweedFS (port 8888) dari dalam jaringan `backend`; restore menulis lewat jalur yang sama. Bila object store diganti dari SeaweedFS, skrip ini perlu diganti.
- **[K]** Atribut objek S3 (misalnya *content type* dan metadata pengguna) tidak ikut dicadangkan; aplikasi tidak memakainya.
- **[T]** Perilaku skrip terhadap SeaweedFS 4.53 dan restic 0.20.0 belum diuji ujung ke ujung; latihan restore pertama adalah ujinya.
