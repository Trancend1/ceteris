# ADR 0033: Sprint pemantapan fitur sebelum kesiapan produksi

- **Status:** Diterima **[K]** oleh pemilik repo 08/12/2026 untuk penempatan sprint, penomoran ulang, dan perlakuan aturan data buatan pengguna. Fitur mana yang dibangun tetap **[T]** sampai discovery disetujui (G9).
- **Tanggal:** 08/12/2026
- **Rilis terdampak:** urutan kerja setelah G11. Sprint F–H, R0, epoch 1, dan analisis yang dibekukan tidak berubah.
- **Rujukan:** [execution-plan.md](../execution-plan.md) bagian 1, 2, Sprint I dan J, bagian 4–7; [product.md](../product.md) 3.1, 4, 5.3; ADR 0022 K4; ADR 0023 K1, K5, W-1; ADR 0025 K2, A-05; ADR 0030
- **Mengubah:** penomoran ADR 0030 K1. Sprint kesiapan produksi menjadi Sprint J (Phase 27–30), gerbangnya G13–G14. Isi keputusan ADR 0030 lainnya tetap berlaku.

## Konteks

- **[F]** Rencana ADR 0030 berisi Sprint F (pematangan R1), G (platform data intelligence), H (Control R2), lalu I (kesiapan produksi). Setelah G11, rencana langsung masuk ke paket deploy.
- **[F]** Pemilik repo menyusun daftar fitur 08/12/2026 yang menggabungkan feature index `product.md` dengan usulan baru. Usulan yang belum ada di rencana mana pun:
  - profil dataset yang terlihat (statistik per kolom);
  - penjelasan hasil (mengapa status dan taksirannya seperti itu);
  - katalog dataset dengan pencarian dan filter;
  - penjadwalan scan berkala;
  - drift antar-versi (perubahan sebaran kolom);
  - deteksi data sensitif (PII);
  - siklus hidup temuan (status, penanggung jawab, catatan);
  - notifikasi dan webhook di luar cakupan F-L06;
  - aturan atau kontrak data buatan pengguna;
  - data multi-tabel atau relasional.
- **[F]** Fitur platform di luar modul dampak baru diberi ID setelah discovery disetujui (ADR 0025 K2; `execution-plan.md` prinsip 8).
- Pemilik repo, 08/12/2026: masukkan daftar itu ke satu sprint sebelum kesiapan produksi, untuk memantapkan set fitur dan fungsionalitas.

## Keputusan **[K]**

| ID | Keputusan | Alternatif yang ditolak |
| --- | --- | --- |
| K1 | **Sprint baru "Pemantapan fitur platform" (Sprint I, Phase 24–26) setelah Sprint H**, ditutup gerbang **G12 Set fitur lengkap**. Kesiapan produksi dan go-live menjadi **Sprint J (Phase 27–30)** dengan gerbang **G13** (*production readiness review*) dan **G14** (platform produksi). Penomoran digeser agar tetap urut | Tanpa menggeser nomor (Phase 23A–23C, G11A): perubahan dokumen lebih kecil, tetapi penomoran tidak urut. Memasukkan usulan ke Sprint G: sebagian usulan (siklus hidup temuan, notifikasi) bergantung pada Control dan RBAC Sprint H |
| K2 | **Usulan masuk discovery Phase 17 sebagai calon tambahan A-05.** Hanya calon yang lolos aturan scope platform (`product.md` 3.1) dan disetujui di G9 yang diberi ID `F-L16` dan seterusnya, lalu dibangun di Sprint I | Membangun usulan tanpa ID: melanggar ADR 0025 K2 dan prinsip 8 |
| K3 | **Aturan atau kontrak data buatan pengguna hanya dinilai di discovery.** Usulan ini beririsan dengan F-L13 (data contract, R4) dan ADR 0023 W-1. Ia dibangun di Sprint I hanya bila G9 memisahkannya secara tertulis dari keduanya; bila tidak, tetap di F-L13 (R4) | Langsung dijadwalkan: membuka ulang F-L13 dan W-1 tanpa discovery. Dikeluarkan sepenuhnya: menutup pilihan sebelum persona ekosistem diketahui |
| K4 | **Data multi-tabel atau relasional tetap di luar rencana** (usulan "belakangan" di daftar pemilik repo). Begitu pula F-L10–F-L15, kecuali discovery memindahkan adapter Terusan dari F-L10 (ADR 0030 K6) | Memasukkannya ke Sprint I: memperbesar sprint dengan kapabilitas yang belum punya persona |
| K5 | **G12 membekukan set fitur.** Setelah G12, Sprint J hanya berisi kesiapan produksi, perbaikan bug, dan temuan uji pengguna; fitur baru menunggu revisi rencana setelah G14 | Membiarkan fitur masuk selama Sprint J: paket deploy dan operasi harus dirawat ulang setiap kali layanan bertambah (alasan ADR 0030 K1) |

## Yang tidak berubah

- Aturan AGENTS.md bagian 3, AC-1–AC-12, kontrak `ScanReport` 1.0, dan aturan penambahan `/v1` (AC-10, persetujuan pemilik repo).
- Infrastruktur deploy tetap diparkir selama fase fitur, yang kini mencakup Sprint F–I (ADR 0030 K2, K3).
- Isi Phase 24–27 lama tidak berubah; hanya nomornya yang menjadi Phase 27–30.
- Kualitas struktural yang sudah dinilai Terusan dibaca sebagai sinyal, tidak dihitung ulang (AGENTS.md butir 13). Profil dan deteksi baru memakai satu implementasi profil (AC-1).

## Konsekuensi

- `execution-plan.md`, `product.md` 5.3, glosarium, AGENTS.md bagian 1, register audit, dan catatan "diparkir" di dokumen operasi memakai nomor baru. ADR sebelum ADR ini tidak diubah isinya. Di dalamnya, "Sprint I", "Phase 24–27", dan "G12–G13" berarti Sprint J, Phase 27–30, dan G13–G14.
- Debt infrastruktur di register audit berstatus **ditunda ke Sprint J**.
- Risiko: Sprint I melebar karena daftar usulan panjang. Mitigasinya, hanya calon yang lolos G9 yang dibangun, dan G12 membekukan set fitur (K5).
