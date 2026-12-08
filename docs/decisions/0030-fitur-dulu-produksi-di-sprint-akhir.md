# ADR 0030: Fitur dulu, kesiapan produksi di sprint akhir

- **Status:** Diterima **[K]** oleh pemilik repo 08/12/2026. **Penomoran diubah [ADR 0033](0033-sprint-pemantapan-fitur-sebelum-produksi.md) 08/12/2026:** Sprint I, Phase 24–27, dan G12–G13 di ADR ini kini Sprint J, Phase 27–30, dan G13–G14; Sprint I baru adalah pemantapan fitur platform.
- **Tanggal:** 08/12/2026
- **Rilis terdampak:** urutan kerja setelah G7 (Sprint E dan seterusnya). R0, epoch 1, dan analisis yang dibekukan tidak berubah (ADR 0022 K3 aturan 2).
- **Rujukan:** [execution-plan.md](../execution-plan.md) bagian 1, 2, dan Sprint E–I; [product.md](../product.md) 4, 5.3; [production-readiness-plan.md](../production-readiness-plan.md) bagian 2.8; ADR 0022 K1, K4; ADR 0023; ADR 0024; ADR 0025 K2, A-05, A-07; ADR 0029
- **Mengubah:** urutan Sprint F–H di ADR 0029 dan prinsip 2 dan 5 `execution-plan.md`. Isi keputusan KP-1 sampai KP-8 ADR 0029 tetap berlaku, tetapi dijalankan di sprint akhir.

## Konteks

- **[F]** Rencana 07/12/2026 menaruh paket deploy, rilis, operasi, dan go-live (Sprint F–H) langsung setelah stabilisasi R1. Fitur R2+ dan fitur platform di luar modul dampak tidak dibangun sampai R1 berjalan di produksi.
- **[F]** Sprint E menambah Docker Compose produksi, image multi-tahap, layanan backup, workflow rilis dan deploy, Dependabot, serta job CI untuk pemindaian image dan uji integrasi Compose. Pada PR #25, job image dan integrasi merah karena digest base image tertinggal dan `.env.example` belum ada. Tidak ada satu pun yang menyangkut perilaku produk.
- **[F]** Ceteris baru memiliki satu modul (mesin dampak mode *learned*). Kapabilitas platform data intelligence dari ADR 0022 K4, yaitu anomali nilai, kesegaran, trust signal, dan adapter Terusan, belum dirancang (ADR 0025 A-05).
- Pemilik repo, 08/12/2026: hindari Docker Compose, CI berlebihan, dan infrastruktur tambahan untuk sementara. Prioritasnya adalah fitur, fungsionalitas, arsitektur, dan UX Ceteris sebagai platform data intelligence yang menyeluruh. Kesiapan produksi dikerjakan di sprint akhir.

## Keputusan **[K]**

| ID | Keputusan | Alternatif yang ditolak |
| --- | --- | --- |
| K1 | **Urutan baru:** pematangan R1 (Sprint F), lalu discovery dan kapabilitas data intelligence platform (Sprint G), lalu Control modul dampak R2 (Sprint H). **Kesiapan produksi dan go-live menjadi sprint terakhir (Sprint I).** Gerbang dinomori ulang G8–G13 (`execution-plan.md` bagian 2) | Melanjutkan Sprint F–H lama: infrastruktur matang untuk produk yang fiturnya belum lengkap. Control lebih dulu daripada platform: ditolak pemilik repo |
| K2 | **Infrastruktur deploy diparkir, tidak dihapus.** `compose.yaml`, `compose.test.yaml`, `docker/`, `web/Dockerfile`, `.dockerignore`, dan dokumen operasi tetap di repo. Selama fase fitur, semua itu tidak dijalankan, tidak diuji, dan tidak dirawat. Sprint I memperbarui digest, `.env.example`, dan job CI sebelum dipakai | Menghapus semuanya: repo lebih ringan, tetapi kerja yang sudah ditinjau dibuang dan harus ditulis ulang |
| K3 | **CI ramping:** `test` (ruff, format, mypy, pytest dengan gerbang cakupan 80%), `security` (Semgrep, pip-audit, lisensi), dan `web` (tipe kontrak, lint, tipe, build, audit, lisensi, Playwright terhadap build produksi). Job `image` (Trivy) dan `integration` (Compose dan smoke stack) dihapus dari `ci.yml`. `release.yml`, `deploy.yml`, dan Dependabot dihapus; isinya ada di riwayat git (commit `261d9a4`) dan dipulihkan di Sprint I | Menjaga semua job: build image dan Compose di setiap PR menambah waktu dan perawatan tanpa menguji fitur |
| K4 | **Pengembangan berjalan lokal tanpa Docker:** SQLite, object store lokal, dan antrian sinkron dalam proses, yaitu bawaan `Settings` saat `CETERIS_ENV` kosong. Langkahnya di [development.md](../development.md) | Compose sebagai lingkungan pengembangan wajib |
| K5 | **Fitur platform di luar modul dampak mengikuti ADR 0025.** Sprint G dibuka dengan phase discovery (dokumen saja): P-01, P-03, dan sisa P-08 dijawab, lalu A-01, A-05, A-07, dan A-10 dikerjakan. Calon fitur A-05 baru diberi ID `F-L16` dan seterusnya bila lolos discovery dan aturan scope platform (`product.md` 3.1). Implementasi menunggu gerbang G9 | Memberi ID fitur tanpa discovery: bertentangan dengan ADR 0025 K2 |
| K6 | **Fitur R2 modul dampak (F-L06–F-L09) masuk rencana.** Ini mencabut prinsip 5 lama ("fitur R2+ tidak dibangun selama Sprint E–H"). F-L10–F-L15 (R3–R5) tetap di luar rencana ini, kecuali discovery memindahkan adapter Terusan dari F-L10 (ADR 0025 A-07) | Menunggu produksi R1 sebelum R2: bertentangan dengan arahan pemilik repo |

## Yang tidak berubah

- Aturan AGENTS.md bagian 3, AC-1 sampai AC-12, kontrak `ScanReport` 1.0, dan aturan penambahan `/v1` (AC-10, persetujuan pemilik repo).
- Klaim mengikuti bukti (BR-35, BR-64). Label eksperimental tetap tampil.
- Kode yang dibuat di Sprint E: lapisan service, ketahanan worker, readiness, metrik, batas login, CLI akun, retensi, dan Web UI siap produksi. Semuanya berjalan juga tanpa Docker.
- Kriteria keluar R1 di `product.md` 5 (5 ML engineer, NFR-1, NFR-5, NFR-7, NFR-10). Pengukurannya pindah ke Sprint I.

## Konsekuensi

- G8–G11 lama (R1 stabil, staging, production readiness review, R1 produksi) diganti G8–G13 baru. `product.md` 5.3, glosarium, dan `execution-plan.md` diperbarui di PR yang sama.
- Debt infrastruktur di register audit (`production-readiness-plan.md` 2.8) berstatus **ditunda ke Sprint I**, bukan *risk accepted*.
- `self-host.md`, `release.md`, `runbook.md`, `backup-restore.md`, dan baris rantai pasok di `security.md` diberi catatan bahwa isinya berlaku mulai Sprint I.
- Risiko: infrastruktur yang diparkir tertinggal dari kode (migrasi, env baru). Mitigasinya, setiap env atau layanan baru tetap dicatat di `CHANGELOG.md` bagian "Belum dirilis", dan Sprint I dimulai dengan memeriksa semua catatan itu.
