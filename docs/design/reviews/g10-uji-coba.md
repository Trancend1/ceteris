# Panduan uji coba G10: verifikasi persona dan ukuran A2

- **Tanggal disusun:** 10/12/2026
- **Status:** **[T]** belum dijalankan. Narasumber belum ditentukan ([ADR 0034](../../decisions/0034-discovery-ekosistem-phase-17.md) A1.5).
- **Gerbang:** G10, "verifikasi persona dengan 2–5 pengguna" (ADR 0034 A4.1). Ukuran A2.1–A2.3 dikumpulkan di sesi yang sama.
- **Sumber:** persona E1–E3 di [product.md](../../product.md) 2.2; ukuran di ADR 0034 A2; layar 07–09 di [ui-design.md](../ui-design.md) 4.10–4.12; parameter usulan di [business-rules.md](../../business-rules.md) 9A dan bagian 11 butir 14.

Panduan ini tidak memuat hasil. Isian di formulir diisi saat sesi, bukan oleh agent.

## 1. Peserta

| # | Persona yang diuji | Kriteria memilih peserta | Nama (diisi pemilik repo) |
| --- | --- | --- | --- |
| 1 | E1 peneliti kebijakan | Memakai seri deret waktu untuk laporan kebijakan dalam 6 bulan terakhir | |
| 2 | E1 atau E2 | Menyusun analisis atau dashboard dari seri yang sama | |
| 3 | E2 analis dashboard | Menyusun dashboard tematik dari seri deret waktu | |
| 4 | E3 pengelola data (opsional) | Menjaga isi data lake sumber | |
| 5 | Cadangan | Salah satu di atas | |

Minimal dua peserta, dan minimal satu dari E1 atau E2. Persona tetap **[T]** bila kurang dari dua sesi selesai.

## 2. Persiapan (sekali, sebelum sesi pertama)

1. Jalankan Ceteris lokal sesuai [development.md](../../development.md), dengan `CETERIS_SOURCE_DATASET_URL` diisi templat alamat dataset di sumber.
2. Pilih 2–3 dataset yang dipakai peserta sehari-hari. Untuk tiap dataset, catat ID dataset, tanggal pembaruan terakhir, frekuensi, dan perkiraan jeda rilis dalam hari dari halaman dataset di sumber.
3. Siapkan satu dataset dengan minimal 5 wilayah agar pencilan antarwilayah (BR-93) bisa muncul.
4. Jangan menyiapkan contoh temuan. Peserta melihat hasil penilaian tanpa diarahkan.

## 3. Alur sesi (sekitar 45 menit)

| Menit | Kegiatan | Yang dicatat |
| --- | --- | --- |
| 0–10 | Wawancara singkat: seri apa yang dipakai, bagaimana memeriksa kejanggalan sekarang, apa yang dilakukan bila menemukan masalah | Cocok atau tidak dengan kolom "Pemicu" dan "Tindakan" persona di `product.md` 2.2 |
| 10–20 | **Tugas 1:** ekspor semua halaman satu indikator dari sumber, lalu unggah lewat layar 09 tanpa bantuan | Waktu ekspor dan unggah; jumlah halaman; kesulitan di isian ID dataset, tanggal data, jeda rilis, dan pernyataan cakupan |
| 20–35 | **Tugas 2:** di layar 08, sebutkan seri mana yang perlu ditinjau dan mengapa; buka alasan per seri; buka seri di sumber lewat "Buka di sumber" | Apakah alasan dipahami tanpa penjelasan; temuan mana yang dinilai benar dan mana yang alarm palsu (A2.3); tindakan yang akan diambil (A2.2) |
| 35–40 | **Tugas 3:** di layar 07, cari dataset yang punya seri terlambat | Apakah filter dan kolom terlambat cukup |
| 40–45 | Penutup: apa yang membuat hasil ini dipakai atau tidak dipakai | Kutipan singkat, tanpa nama peserta |

Peneliti tidak menjelaskan arti tingkat atau temuan sebelum Tugas 2 selesai. Bila peserta bertanya, catat pertanyaannya.

## 4. Formulir per sesi

| Isian | Nilai |
| --- | --- |
| Tanggal sesi (DD/MM/YYYY) | |
| Persona peserta | E1 / E2 / E3 |
| Persona cocok dengan deskripsi `product.md` 2.2? | Ya / Sebagian / Tidak; catatan: |
| Dataset dan indikator yang diunggah | |
| Jumlah halaman ekspor | |
| Waktu ekspor sampai unggah selesai (menit) | |
| Seri yang dinilai | |
| Temuan yang ditampilkan (jumlah per jenis) | lonjakan: · pergeseran level: · antarwilayah: · terlambat: |
| **A2.3** temuan yang menurut peserta benar | … dari … |
| **A2.2** temuan yang akan ditindaklanjuti (dilaporkan, diterima, ditolak) | … dari … |
| Alasan yang tidak dipahami | |
| Kalimat atau istilah yang membingungkan | |

**A2.1 (cakupan penilaian)** tidak diukur per sesi: dihitung di akhir uji coba sebagai jumlah dataset yang punya penilaian terbaru dibagi jumlah dataset yang dipakai peserta.

## 5. Lembar tinjauan parameter (bagian 11 butir 14)

Diisi setelah semua sesi, dari temuan yang dinilai peserta. Parameter hanya diubah lewat versi aturan baru (`rule_version`, BR-97) dan keputusan pemilik repo.

| Parameter (usulan G9) | Aturan | Alarm palsu yang terkait | Temuan yang terlewat menurut peserta | Usulan | Keputusan pemilik repo |
| --- | --- | --- | --- | --- | --- |
| Panjang minimal seri 8 | BR-90 | | | | |
| Jendela lonjakan *w* = 4 | BR-91 | | | | |
| Ambang lonjakan 3,5 | BR-91, BR-93 | | | | |
| Segmen minimal 4 dan pengali pergeseran 3 | BR-92 | | | | |
| Minimal 5 wilayah | BR-93 | | | | |
| Jendela temuan terbaru 8 periode | BR-95 | | | | |

## 6. Setelah uji coba

- Hasil dirangkum di [g10-paket.md](g10-paket.md) G10-10 dan G10-11; persona yang terverifikasi ditandai **[F]** di `product.md` 2.2 oleh agent setelah pemilik repo setuju.
- Target ukuran A2 ditetapkan pemilik repo dari hasil ini (G9-03).
- Kutipan peserta tidak memuat nama, dan nilai observasi tidak dicatat (AC-6).
