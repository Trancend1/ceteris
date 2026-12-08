# ADR 0031: Histori dan perbandingan antar-scan di web (Phase 15)

- **Status:** Diterima **[K]** (keputusan pemilik repo D-5 sampai D-7, 08/12/2026). Implementasi di Phase 15.
- **Tanggal:** 08/12/2026
- **Rilis terdampak:** R1, Sprint F (Phase 15)
- **Rujukan:** [docs/design/ui-design.md](../design/ui-design.md) bagian 1 (K-3, K-12, K-16 sampai K-18), 4.5, 5 (G3), 9.1; [ADR 0028](0028-penambahan-v1-dan-sesi-web-r1.md) D-1; [execution-plan.md](../execution-plan.md) Phase 15; [backlog/r1.md](../backlog/r1.md) US2.1; BR-06, BR-33, BR-61, BR-62, BR-64, BR-65; AC-10

## Konteks

- K-3 dan ADR 0028 D-1 membatasi layar 04 pada daftar scan sederhana, tanpa angka, karena `ScanSummary` tidak memuat flag OOD (BR-65).
- Phase 15 meminta US2.1 penuh di web: perbandingan dengan scan sebelumnya dan tren ΔAUC per dataset.
- `GET /v1/datasets/{id}/scans` sudah mengirim `comparison`, yaitu scan selesai terbaru dibanding scan selesai sebelumnya **[F]** (`server/ceteris_server/history.py`). Bila versi modelnya berbeda, scan sebelumnya diestimasi ulang dari profil tersimpan (BR-62).
- Tiga celah **[F]**:
  - `Comparison.delta_change` adalah selisih dua estimasi titik tanpa interval, dan register klaim tidak memuat klaim perubahan antar-scan (BR-64);
  - perbandingan sembarang pasangan scan butuh endpoint baru;
  - `ScanSummary` dan `ScanPoint` tidak memuat `status.reasons`, sehingga interval di histori tidak bisa tampil bersama flag OOD. Untuk scan yang diestimasi ulang, flag OOD-nya hanya ada di hasil estimasi ulang, bukan di laporan asli.

## Keputusan **[K]**

1. **D-5: `delta_change` tidak ditampilkan di web.** Kedua estimasi tampil berdampingan, masing-masing dengan interval dan flag OOD, ditambah perubahan status. Kata "membaik", "memburuk", "naik", "turun", dan panah arah tidak dipakai. Register klaim tidak berubah. Field `delta_change` tetap ada di API untuk pengguna API.
2. **D-6: pasangan yang dibandingkan adalah scan selesai terbaru dengan scan selesai sebelumnya**, dari `comparison` yang sudah ada. Tidak ada endpoint perbandingan baru.
3. **D-7: penambahan non-merusak `/v1`.**

   | Model | Field baru | Isi |
   | --- | --- | --- |
   | `ScanSummary` | `status_reasons: list[str] \| null` | `status.reasons` dari laporan tersimpan; `null` bila scan belum `done` |
   | `ScanPoint` | `status_reasons: list[str]` | Dari laporan tersimpan; untuk scan sebelumnya dengan `basis = reestimated`, dari hasil estimasi ulang |

   - Field yang ada tidak berubah, sehingga versi tetap `/v1`. `ScanReport` tetap 1.0 (BR-60, AC-10).
   - Snapshot `tests/contracts/openapi_v1.json` dan tipe `web/src/lib/api/schema.d.ts` diperbarui bersama uji kontrak.

## Konsekuensi

- K-3 dan K-12 direvisi: layar 04 memuat kartu perbandingan, grafik tren G3 untuk satu versi model, dan ΔAUC, interval, serta flag OOD di tabel daftar scan. G2 tetap tidak dipakai.
- UI tetap tidak menghitung status atau selisih. Flag OOD dibaca dari `status_reasons`, sama seperti layar 03 membaca `status.reasons`. Uji statik W-09 diperluas ke layar 04.
- ADR 0028 D-1 (`ScanSummary` tidak berubah) digantikan oleh butir 3 untuk field `status_reasons`. Butir D-1 yang lain (tanpa G2) tetap berlaku.

## Alternatif yang ditimbang

- **Klaim baru KL-11 untuk `delta_change`** (D-5). Ditolak: selisih titik tanpa interval mudah dibaca sebagai perubahan nyata padahal kedua interval bisa tumpang tindih, dan US2.1 tetap terjawab tanpa klaim baru.
- **Perbandingan dua scan bebas** (D-6). Ditunda: butuh endpoint baru, sementara US2.1 hanya meminta perbandingan dengan scan sebelumnya.
- **UI mengambil laporan setiap scan** (D-7). Ditolak: N panggilan per layar, dan flag OOD hasil estimasi ulang tetap tidak tersedia.
- **`ScanSummary.ood_high: bool`** (D-7). Tidak dipilih: `status_reasons` memakai kode yang sama dengan `ScanReport`, sehingga katalog teks 6.1 dan logika baca flag di UI tidak bercabang.
