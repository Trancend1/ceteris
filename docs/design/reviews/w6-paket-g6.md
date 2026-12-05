# W6: paket G6 dan serah-terima Phase 9

- **Tanggal:** 05/12/2026
- **Status:** **Siap ditinjau G6. Belum disetujui.** Hanya pemilik repo yang menyetujui G6 ([ADR 0027](../../decisions/0027-wireframe-oleh-agent.md) K6; `execution-plan.md` prinsip 3).
- **Gerbang:** G6 (`product.md` 5.3). Phase 10 dan 11 hanya boleh dimulai setelah baris persetujuan di bagian 3 terisi.

## 1. Isi paket

| Bagian | Berkas | Keadaan |
| --- | --- | --- |
| Dokumen desain | [ui-design.md](../ui-design.md) | Status "Siap ditinjau G6"; K-1 sampai K-15; tidak ada hal **[T]** yang tersisa untuk G6 (bagian 9) |
| Wireframe low-fi | [exports/](../exports/) (40 *frame* PNG dan SVG); sumber [wireframes/build_wireframes.py](../wireframes/build_wireframes.py) | Sesuai `ui-design.md` bagian 10 |
| Pemeriksaan kesesuaian | [w4-kesesuaian.md](w4-kesesuaian.md) | W4-01 sampai W4-07 ditutup |
| Tinjauan peran lain | [w5-tinjauan.md](w5-tinjauan.md) | Temuan klaim, aksesibilitas, dan Critic ditutup atau diputuskan (D-1 sampai D-4) |
| Keputusan | [ADR 0026](../../decisions/0026-keputusan-desain-phase-9.md), [ADR 0027](../../decisions/0027-wireframe-oleh-agent.md), [ADR 0028](../../decisions/0028-penambahan-v1-dan-sesi-web-r1.md) | Diterima |
| Rencana kerja | [phase-9-plan.md](../phase-9-plan.md) | W0–W5 selesai; W6 menunggu persetujuan |

## 2. Serah-terima (WORKFLOW.md bagian 8)

**Agent:** Lead Technical Orchestrator, dengan Product / Workflow Architect dan Frontend Engineer sebagai penyusun. Tinjauan W5 dikerjakan subagent Critic, Aksesibilitas, dan Kepatuhan klaim.

**Track:** T0 (dokumen) dan T1 (alur dan UX).

**Scope:** Phase 9 menuju G6, yaitu W0 (kit), W3 (wireframe), W4 (kesesuaian), W5 (tinjauan), dan W6 (paket).

**Berkas yang disentuh:**

- `docs/design/ui-design.md`, `README.md`, `phase-9-plan.md`
- `docs/design/wireframes/` (skrip dan pratinjau HTML)
- `docs/design/exports/` (40 *frame*)
- `docs/design/reviews/` (W4, W5, W6)
- ADR 0021 (status), ADR 0027, dan ADR 0028
- `docs/execution-plan.md` (Phase 9 dan tabel hal terbuka)

**Yang berubah:**

- Wireframe digambar agent sebagai SVG dengan kit Obra shadcn/ui Community (CC BY 4.0).
- Dokumen desain diperbarui atas tujuh temuan W4 dan temuan W5. Contohnya: ΔAUC relatif tidak tampil (KL-08), kartu "Flag OOD" menggantikan "Distribusi korpus" (KL-02, KL-05), label eksploratif pada urutan temuan (KL-06), dan target sentuh 44 px.
- Keputusan D-1 sampai D-4: layar 04 tanpa angka, scan ulang dari 03 dan 04, sesi cookie `httpOnly` dengan BFF, dan penambahan `/v1` dalam satu ADR berskala instans.

**Yang sengaja tidak diubah:**

- Tidak ada kode UI, instalasi Next.js, atau visual hi-fi.
- Kontrak `/v1` di `tests/contracts/` dan kode server tidak disentuh. Penambahan ADR 0028 baru diimplementasikan di Phase 10–11.
- `ScanReport` tetap 1.0.

**Validasi:**

- Skrip wireframe membangun ulang 40 *frame* tanpa galat. PNG diekspor ulang dan diperiksa secara visual per layar.
- Pemeriksaan teks otomatis atas semua SVG tidak menemukan "akurat", "terbukti", "Lolos", "Ditahan", atau "ΔAUC relatif". Setiap *frame* yang memuat angka ΔAUC juga memuat pita eksperimental dan kalimat kondisi.
- Klaim peninjau yang menyangkut kode atau register klaim diperiksa ulang ke sumbernya. Hasilnya diberi tanda **[F]** di W5.

**Risiko yang diketahui:**

1. Persetujuan A-08 (persona ekosistem, ADR 0022–0025) harus diambil sebelum Phase 10. Risiko ini tercatat di `phase-9-plan.md` bagian 8.
2. Kontras `Badge` dan `Alert` destructive, serta garis putus-putus `outline`, baru dapat diukur pada kode. Keduanya dicatat sebagai kriteria terima Phase 10 (`ui-design.md` bagian 7).
3. Kode `unreadable` di worker untuk CSV yang tidak terbaca masih *carry-forward* (W5-K4). Sampai kode itu ada, UI memetakan galat `internal` dari pembacaan CSV ke teks "berkas tidak dapat dibaca".
4. Peninjau W5 masing-masing membuka 8–17 *frame*, tidak seluruhnya. *Frame* `01-unggah--dataset-ada` dan revisi 04 dibuat setelah W5 dan baru diperiksa oleh agent penyusun.

**Agent berikutnya:** Frontend Engineer dan Backend Engineer di Phase 10, setelah G6 disetujui.

**Langkah berikutnya:** Implementasikan `GET /v1/datasets` dan `GET /v1/datasets/{id}` beserta uji kontraknya (ADR 0028 butir 4), lalu bangun fondasi Next.js dengan route login, proksi BFF, dan cookie sesi (butir 3).

## 3. Persetujuan G6

| Butir | Isian pemilik repo |
| --- | --- |
| G6 disetujui | — (menunggu; isi "G6 disetujui DD/MM/YYYY") |
| Catatan atau syarat | — |

Setelah persetujuan, baris yang sama disalin ke `execution-plan.md` Phase 9 dan baris status `ui-design.md` (`phase-9-plan.md` W6).
