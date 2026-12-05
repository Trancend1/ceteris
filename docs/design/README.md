# Desain UI (Phase 9)

Folder ini menampung desain Web UI R1 (F-L02). Phase 9 dimulai 15/11/2026 ([execution-plan.md](../execution-plan.md)); desain masih draf sampai G6. Perkakasnya diatur [ADR 0021](../decisions/0021-figma-manual-menggantikan-figcraft.md) (menggantikan ADR 0017) dan [ADR 0027](../decisions/0027-wireframe-oleh-agent.md) (wireframe oleh agent).

## Struktur

```text
docs/design/
  README.md        berkas ini
  ui-design.md     dokumen desain UI, deliverable utama Phase 9 dan sumber kebenaran
  phase-9-plan.md  rencana kerja menuju G6: celah, keputusan, paket kerja, urutan
  wireframes/      build_wireframes.py (sumber wireframe) dan src/<layar>.html (halaman tinjauan)
  exports/         PNG dan SVG tiap frame, hasil skrip (salinan yang dirujuk dokumen)
  reviews/         laporan W4 (kesesuaian) dan W5 (tinjauan)
  figma/           opsional; tautan bila pemilik repo menyalin wireframe ke Figma
  referensi/       sketsa acuan lama; bukan deliverable, boleh dihapus
```

## Perkakas dan kit

- **Penyusun wireframe:** agent, sesuai [ADR 0027](../decisions/0027-wireframe-oleh-agent.md), yang mengubah ADR 0021 butir 2 dan 5. Figma opsional dan bukan syarat G6.
- **Kit acuan:** **Obra shadcn/ui Community Edition**, karya Obra Studio BV, berlisensi [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Lisensi diperiksa 05/12/2026 di <https://shadcn.obra.studio/license> (versi lisensi 1.3.0, bagian 11) **[F]**. Kit dipakai sebagai acuan nama dan anatomi komponen; berkasnya tidak disalin ke repository. Nomor versi kit tidak tercantum di halaman yang diperiksa.
- **Atribusi:** "Wireframe mengacu pada Obra shadcn/ui Community Edition oleh Obra Studio BV, CC BY 4.0. Wireframe ini digambar ulang dan bukan salinan kit."
- **Batas kit Community:** Sidebar, Sheet, Skeleton, Empty, Progress, dan Data Table tidak ada di edisi ini **[F]**. Komponen itu digambar mengikuti block resmi shadcn (`dashboard-01`, `login-03`).

## Cara kerja

1. Ubah `ui-design.md` lebih dulu bila isi layar berubah.
2. Sesuaikan `wireframes/build_wireframes.py`, lalu jalankan `python docs/design/wireframes/build_wireframes.py`. Skrip menulis SVG ke `exports/` dan halaman tinjauan ke `wireframes/src/`.
3. Tangkap PNG dari tiap SVG lewat peramban (Playwright) dengan nama yang sama.
4. Penamaan: `<nomor>-<nama>.svg` untuk *frame* utama, `<nomor>-<nama>--<keadaan>.svg` untuk keadaan lain, dan `--390` untuk seluler. Huruf kecil, tanda hubung.
5. Setiap elemen diberi anotasi biru `Komponen / peran`; elemen data diberi nama field kontraknya (`estimate.delta`, `status.value`). Grafik digambar sebagai kotak `CeterisChart / G1`; spesifikasinya ada di `ui-design.md` bagian 5.
6. Setelah wireframe berubah, jalankan ulang W4 ([reviews/w4-kesesuaian.md](reviews/w4-kesesuaian.md)).

## Aturan

- **Sumber kebenaran adalah `ui-design.md`**, bukan berkas Figma. Bila desain di Figma menyimpang dari dokumen, dokumen diperbarui lebih dulu atau desain disesuaikan; keduanya tidak dibiarkan berbeda.
- **Implementasi tetap shadcn/ui secara penuh** (ADR 0003, AGENTS.md butir 12). Elemen tanpa padanan komponen shadcn/ui dicatat di `ui-design.md` beserta alasannya.
- **Tidak ada kode UI atau instalasi Next.js sebelum G6** (`execution-plan.md` prinsip 3). Skrip wireframe adalah perkakas dokumentasi (pustaka standar Python), bukan kode UI.
- **Angka di layar adalah ilustrasi** dan diberi label demikian; desain tidak memuat data mentah pengguna.
- **Status tidak dibedakan hanya dengan warna**; ikon dan teks selalu menyertai (ADR 0003 pedoman 6).
- **Penamaan ekspor:** `<nomor-layar>-<nama-layar>`, huruf kecil dan tanda hubung, misalnya `03-laporan.png`.

## Daftar periksa per layar sebelum G6

Hasil 05/12/2026 dari [reviews/w4-kesesuaian.md](reviews/w4-kesesuaian.md) dan [reviews/w5-tinjauan.md](reviews/w5-tinjauan.md):

- [x] Setiap keadaan di tabel keadaan `ui-design.md` punya *frame*.
- [x] Setiap ΔAUC tampil bersama interval dan kalimat kondisi (BR-06).
- [x] Interval tampil bersama flag OOD (BR-65). Layar 04 tidak lagi menampilkan interval (K-12).
- [x] Pita eksperimental ada di layar yang memuat angka mode learned (BR-35).
- [x] `tidak_yakin` tampil tanpa titik estimasi (BR-33, BR-34).
- [x] Tabel temuan tanpa total dan tanpa kendali urut; judul kolom "Potensi pemulihan ideal" (BR-41, BR-42, BR-43).
- [x] Tidak ada elemen yang menuntut UI menghitung status, ambang, atau urutan.
- [x] Varian 390 px ada dan dapat dibaca.
- [x] Ekspor PNG dan SVG di `exports/` sesuai desain terakhir.
