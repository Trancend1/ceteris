# ADR 0027: Wireframe Phase 9 dikerjakan agent, kit Obra shadcn/ui Community

- **Status:** Diterima **[K]** (arahan pemilik repo, 05/12/2026). Mengubah [ADR 0021](0021-figma-manual-menggantikan-figcraft.md) butir 2 dan 5; butir lain ADR 0021 tetap berlaku.
- **Tanggal:** 05/12/2026
- **Rilis terdampak:** R1, Sprint D (Phase 9)
- **Rujukan:** [ADR 0021](0021-figma-manual-menggantikan-figcraft.md); [ADR 0026](0026-keputusan-desain-phase-9.md) K9–K11; [ADR 0003](0003-web-ui-shadcn.md); `execution-plan.md` prinsip 3 dan Phase 9; [docs/design/phase-9-plan.md](../design/phase-9-plan.md) W0–W6

## Konteks

- ADR 0021 menetapkan pemilik repo menggambar wireframe secara manual di Figma, sedangkan agent hanya membaca. Pada 05/12/2026 berkas Figma belum ada dan belum ada satu pun wireframe **[F]**.
- Pemilik repo meminta seluruh proses W0–W6 dikerjakan agent, dengan acuan kit shadcn/ui yang sesuai (arahan 05/12/2026) **[K]**.
- Alat Figma yang tersedia bagi agent di lingkungan ini hanya bisa membaca (ambil konteks, tangkapan layar, metadata) **[F]**. Agent tidak bisa menggambar di Figma.
- Diagram repository sudah memakai pola "HTML berisi SVG inline sebagai sumber, lalu ekspor PNG dan SVG" (`docs/diagrams/src/`) **[F]**.

## Keputusan **[K]**

1. **Agent menggambar wireframe** low-fidelity untuk setiap *frame* di `ui-design.md` bagian 10. Ini mengganti ADR 0021 butir 2.
2. **Format:** setiap *frame* berupa SVG grayscale. Sumbernya satu skrip Python tanpa dependensi (`docs/design/wireframes/build_wireframes.py`) yang menghasilkan:
   - `docs/design/wireframes/src/<layar>.html` (semua *frame* satu layar, untuk ditinjau);
   - `docs/design/exports/<layar>[--<keadaan>].svg`;
   - PNG dengan nama yang sama, ditangkap dari SVG lewat peramban.
   Skrip ini perkakas dokumentasi, bukan kode UI. Ia tidak memasang Next.js atau shadcn dan tidak menghasilkan komponen.
3. **Kit acuan: Obra shadcn/ui Community Edition** (Obra Studio BV), berlisensi **CC BY 4.0**, sehingga boleh dipakai untuk proyek komersial dengan atribusi **[F]** (diperiksa 05/12/2026 di `shadcn.obra.studio/license`, versi lisensi 1.3.0, bagian 11). Kit ini dipakai sebagai acuan nama komponen dan anatomi (Card, Badge, Alert, Tabs, Table, Button, Input). Berkas kit tidak disalin ke repository. Atribusinya dicatat di `docs/design/README.md`.
4. **Komponen di luar edisi Community.** Sidebar, Sheet, Skeleton, Empty, Progress, dan Data Table hanya ada di edisi berbayar **[F]**. Komponen itu tetap digambar sebagai kotak low-fi bernama komponen shadcn/ui-nya, mengikuti block `dashboard-01` dan `login-03` dari registry resmi shadcn. Rencana implementasi tidak berubah (ADR 0003).
5. **Figma menjadi opsional.** Pemilik repo boleh menyalin wireframe ke Figma, tetapi itu tidak menjadi syarat G6. Sumber kebenaran tetap `ui-design.md` (ADR 0021 butir 4), lalu SVG ekspor sebagai lampiran.
6. **Pemisahan peran tetap dijaga.** W4 (pemeriksaan kesesuaian) dijalankan agent penyusun dengan daftar periksa tertulis. W5 (tinjauan Critic, aksesibilitas, kepatuhan klaim) dijalankan subagent dengan peran berbeda, yang hanya menerima dokumen dan wireframe, bukan kesimpulan penyusun. **Persetujuan G6 tetap milik pemilik repo** dan tidak dapat diberikan agent.
7. **Batas Phase 9 tidak berubah.** Wireframe tetap low-fi (ADR 0026 K11): grayscale, tanpa warna merek, angka berlabel ilustrasi, dan tanpa data pengguna.

## Konsekuensi

- `docs/design/README.md` (cara kerja, kit), `phase-9-plan.md` (peran W0 dan W3), dan `ui-design.md` bagian 10 diperbarui.
- Nama *layer* Figma (README butir 4) digantikan label komponen di dalam SVG: setiap elemen diberi teks kecil `Komponen / peran` dan, untuk elemen data, nama field kontrak.
- Mengubah wireframe berarti mengubah skrip, menjalankannya ulang, lalu mengekspor ulang PNG.

## Alternatif yang ditimbang

- **Tetap manual di Figma (ADR 0021).** Ditolak pemilik repo pada 05/12/2026.
- **Agent menggambar di Figma lewat plugin MCP tulis.** Tidak tersedia; FigCraft sudah dibatalkan karena tidak stabil (ADR 0021).
- **Wireframe HTML/CSS bergaya shadcn.** Ditolak: terlalu dekat dengan visual hi-fi dan kode UI sebelum G6. Ekspor SVG-nya juga tidak bersih.
- **Kit shadcn Studio (MIT).** Lisensinya jelas, tetapi pemilik repo memilih Obra karena lebih lengkap dan tercantum di halaman Figma resmi shadcn.
