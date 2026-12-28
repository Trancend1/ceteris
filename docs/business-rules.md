# Aturan Bisnis Ceteris

Dokumen ini adalah satu-satunya sumber untuk aturan yang menentukan **angka dan keputusan** Ceteris: cara ΔAUC dihitung, kapan sebuah scan disebut material, apa yang boleh diklaim, dan apa yang dilakukan gate. Kode, laporan, dan dokumen lain merujuk ID aturan di sini (`BR-xx`) dan tidak menyalin ulang isinya.

- Istilah: [domain/glossary.md](domain/glossary.md) · Fitur yang memakai aturan: [product.md](product.md#4-feature-index) · Komponen yang menjalankannya: [architecture.md](architecture.md)
- Penanda status: **[F]** fakta terverifikasi · **[K]** keputusan desain (bisa berubah lewat proses perubahan) · **[T]** terbuka, belum diputuskan. Aturan tanpa penanda berstatus **[K]**.
- Setiap aturan punya kolom **Verifikasi**: uji otomatis atau pemeriksaan yang membuktikan aturan itu dipatuhi.
- **Tingkat berlaku** ([ADR 0024](decisions/0024-batasan-riset-sebagai-batasan-modul.md) K1, ditambahkan 05/12/2026). Penomoran dan isi aturan tidak berubah karena penandaan ini.

  | Tingkat | Berlaku untuk | Aturan |
  | --- | --- | --- |
  | **Platform** | Semua modul Ceteris | BR-64, BR-65 (bagian 7); BR-70–BR-73 (bagian 8); BR-74–BR-76 (bagian 8.1) |
  | **Modul dampak** | Mesin estimasi ΔAUC mode *learned* dan turunannya (status, potensi pemulihan, gate) | BR-01–BR-07; BR-10–BR-17; BR-20–BR-24; BR-30–BR-35; BR-40–BR-45; BR-50–BR-54; BR-60–BR-63 |
  | **Riset** | Eksperimen, epoch, dan skripsi | BR-80–BR-86 (bagian 9) |
  | **Modul penilaian deret waktu** (**[K]** sejak G9 09/12/2026) | Anomali nilai, kesegaran, dan trust signal untuk seri Terusan | BR-90–BR-97 (bagian 9A) |

  Modul penilaian baru, misalnya anomali nilai deret waktu, membawa aturannya sendiri dan tidak terikat aturan modul dampak.

## 1. Ukuran dasar

| ID | Aturan | Verifikasi |
| --- | --- | --- |
| BR-01 | **ΔAUC** = AUC(model dilatih pada versi bersih) − AUC(model dilatih pada versi kotor). Kedua model memakai learner acuan yang sama dan dievaluasi pada **test set bersih yang sama**. Multikelas memakai macro one-vs-rest. | Uji unit `train`: dua model, satu test set; hash test set sama |
| BR-02 | **ΔAUC relatif** = ΔAUC / (AUC bersih − 0,5). Dilaporkan berdampingan dengan ΔAUC, tidak menggantikannya. | Uji unit dengan contoh 1 |
| BR-03 | **Learner acuan** adalah LightGBM dengan konfigurasi tetap dari `configs/learner.yaml`, mode deterministik, seed eksplisit. Satu versi spesifikasi berlaku untuk seluruh korpus dan untuk probe saat scan. Spesifikasi mengaktifkan bagging baris (`bagging_fraction` < 1, `bagging_freq` = 1) agar seed berpengaruh; `bagging_fraction` 0,8, dibekukan di G1 ([ADR 0009](decisions/0009-paket-keputusan-g1.md), [ADR 0010](decisions/0010-gate-g1.md)). | Uji determinisme: run yang sama dua kali menghasilkan ΔAUC identik |
| BR-04 | **Noise floor terukur** (riset) berasal dari selisih AUC dua model versi bersih dengan seed berbeda. **Noise floor estimasi** (scan) berasal dari variasi AUC probe antar-seed pada data kotor, karena pengguna tidak punya versi bersih. | Tabel perbandingan keduanya (eksperimen E3, hipotesis H5) |
| BR-05 | **Ambang kerugian material** `T = max(0,01; noise floor)`. Saat scan, noise floor yang dipakai adalah noise floor estimasi. | Uji unit dengan contoh 2 |
| BR-06 | Setiap angka ΔAUC yang ditampilkan disertai **kalimat kondisi**: "dibanding model yang dilatih pada versi bersih dan dievaluasi pada data bersih". | Contract test: field `condition` wajib ada di `ScanReport` |
| BR-07 | Satu metrik untuk riset dan modul dampak: ΔAUC. ΔF1 tidak dipakai. Aturan ini tidak mengikat modul penilaian lain ([ADR 0024](decisions/0024-batasan-riset-sebagai-batasan-modul.md), revisi 05/12/2026). | Pencarian kode: tidak ada field `delta_f1` |

**[K]** Noise floor adalah rata-rata |selisih AUC| antar-pasangan seed. Noise floor terukur memakai 10 seed model versi bersih; noise floor estimasi memakai 5 seed probe tetap. Statistik ini stabil terhadap jumlah seed, sehingga kedua nilai sebanding. Keputusan pemilik repo 12/11/2026 berdasarkan pilot E0 ([ADR 0011](decisions/0011-phase-3-dan-gate-g2.md) G2-1). **[K]** Bila H5 gagal menurut kriteria rencana analisis G2, `T` tetap 0,01 dan noise floor estimasi hanya informatif; BR-05 diubah lewat revisi dokumen ini pada saat itu ([ADR 0006](decisions/0006-kerangka-pengujian-rq2b-dan-h5.md)).

## 2. Kontrak input scan

Scan tidak boleh diam-diam menebak bentuk data. Setiap pelanggaran berakhir di **penolakan dengan alasan** atau **peringatan** yang tercatat di `ScanReport.input_warnings`. Angka batas adalah usulan awal **[K]** dan dikalibrasi di prototipe.

| ID | Aturan | Jika dilanggar |
| --- | --- | --- |
| BR-10 | Format CSV atau Parquet; ≤ 1.000.000 baris dan ≤ 500 kolom. Data di luar rentang korpus (2.000–50.000 baris setelah kontrak input) diterima dengan peringatan `outside_corpus_range` ([ADR 0016](decisions/0016-paket-keputusan-pra-r1.md) K5). | Ditolak |
| BR-11 | Target satu kolom kategorikal, 2–20 kelas, tiap kelas ≥ 20 baris. | Ditolak |
| BR-12 | Probe dan estimator label noise memakai sampel ≤ 100.000 baris dengan seed tetap; ukuran sampel dicatat. | Dicatat di laporan |
| BR-13 | Kolom non-float (integer, string, kategorikal) dengan rasio nilai unik ≥ 0,95 terhadap jumlah baris dianggap kolom ID dan dikeluarkan sebelum probe. Kolom float tidak diperiksa. | Peringatan |
| BR-14 | Kolom datetime diubah menjadi fitur numerik sederhana atau dikeluarkan; kolom teks bebas dikeluarkan. | Peringatan |
| BR-15 | Fitur yang sendirian memprediksi target dengan AUC macro one-vs-rest ≥ 0,99 (pohon keputusan satu fitur per kelas dengan kedalaman maksimum 4 dan daun minimum 1% baris lipatan latih, validasi silang 5 lipatan berstrata pada sampel BR-12, seed tetap, hanya dari data kotor) ditandai sebagai kebocoran target; status scan menjadi **tidak yakin**. | Peringatan + status |
| BR-16 | Praproses BR-13 sampai BR-15 adalah bagian dari `ceteris.dqprofile`, sehingga korpus riset dan scan pengguna diproses dengan kode yang sama. | Uji konsistensi jalur (E4): profil identik |
| BR-17 | Hanya partisi latih yang dipindai; laporan menyatakan ΔAUC relatif terhadap test set bersih hipotetis. | Teks laporan |
| BR-18 | **Profil kolom [K] (pemilik repo 25/12/2026, F-L20).** Satu entri per kolom berkas, dihitung `ceteris.dqprofile` dari data kotor saja, dengan versi sendiri (`c2` sejak Phase 25; `c1` sebelum itu) yang terpisah dari skema profil v1 dan `ScanReport`. Isinya agregat: peran, jenis, persen kosong, jumlah nilai unik, dan persen pencilan (pagar 1,5 × IQR yang sama dengan profil v1). Rata-rata, simpangan baku populasi, dan kuartil hanya diisi untuk fitur numerik dengan ≥ 20 nilai terisi dan > 20 nilai unik yang kuartilnya tidak sama dengan nilai terkecil atau terbesar; selain itu kosong dengan alasannya. Persen pencilan juga dihitung untuk kolom tanggal, sama dengan profil v1. Sejak `c2`, kolom yang ditandai PII (BR-77) juga tidak mendapat angka sebaran. Minimum, maksimum, nilai kategori, dan nilai target tidak pernah disimpan. | Contoh 8; uji bahwa nilai yang ditanam tidak muncul di profil, respons, atau log |

**[K]** Rincian implementasi kontrak input (Phase 2, dibekukan di G1): baris dengan target kosong dikeluarkan dan dicatat sebagai peringatan, bukan ditolak; untuk BR-13, kolom float yang semua nilainya bilangan bulat (integer yang menjadi float karena ada nilai kosong) diperlakukan sebagai integer; kolom teks bebas (BR-14) = kolom non-numerik dengan median jumlah kata ≥ 5 (usulan awal); kolom datetime diubah menjadi jumlah hari sejak 01/01/1970; sampel BR-12 diambil berstrata menurut kelas. Rinciannya di `architecture.md` bagian 6.5. **[K]** Ambang BR-13 dan BR-15 ditetapkan di [ADR 0005](decisions/0005-ambang-kolom-id-dan-kebocoran-target.md) sebagai usulan awal, dikalibrasi pada prototipe Phase 2 dan dibekukan di G1. **[K]** Pohon probe memakai `max_depth` 4 dan `min_samples_leaf` 0,01 dengan ambang tetap 0,99 ([ADR 0007](decisions/0007-opsi-ambang-kebocoran-adaptif.md) Opsi A). Keputusan diambil pemilik repo pada 12/11/2026 berdasarkan kalibrasi di [ADR 0010](decisions/0010-gate-g1.md). Keterbatasannya: fitur yang menyalin label tercatat tetap terdeteksi, tetapi fitur yang menyalin label sebenarnya tidak terdeteksi bila label noise ≥ 0,1. **[T]** Korpus riset hanya berisi 2.000–50.000 baris dengan split acak, sedangkan BR-10 menerima sampai 1 juta baris; data di luar rentang korpus diperkirakan sering berstatus tidak yakin (lihat BR-33).

## 3. Estimasi dan interval

| ID | Aturan | Verifikasi |
| --- | --- | --- |
| BR-20 | **Quality profile** dihitung **hanya dari data kotor**. Tidak ada jalur kode yang memberi `dqprofile` akses ke versi bersih atau ke level korupsi asli. | Uji isolasi profil: tanda tangan fungsi hanya menerima satu dataset |
| BR-21 | Estimasi ΔAUC berasal dari meta-model yang dimuat sebagai artefak berversi. Tidak ada pelatihan ulang meta-model per pengguna. | Scan berjalan tanpa akses tulis ke model registry |
| BR-22 | **Interval 90%** memakai conformal prediction dengan kalibrasi berbasis grup: skor kalibrasi berasal dari dataset yang tidak dipakai melatih meta-model. | E3: coverage per dataset |
| BR-23 | Profil dan artefak model harus memiliki `profile_schema_version` yang sama. Jika berbeda, scan gagal dengan galat eksplisit, bukan estimasi. | Uji unit versi tidak cocok |
| BR-24 | **Skor OOD** = jarak kNN profil ke profil korpus pelatihan meta-model. Skor OOD bukan input meta-model. | Uji unit; daftar fitur meta-model |

**[K]** Kuantil conformal memberi bobot sama pada setiap dataset kalibrasi: skor run berbobot 1 / (jumlah run datasetnya), titik baru berbobot rata-rata bobot run, dan kuantil adalah skor terkecil yang bobot kumulatifnya mencapai 90% dari total bobot. Bila setiap dataset punya jumlah run yang sama, hasilnya sama dengan Contoh 3 (keputusan pemilik repo 12/11/2026, [ADR 0011](decisions/0011-phase-3-dan-gate-g2.md)). **[K]** Batas bawah interval tidak dipotong di nol, karena ΔAUC bisa negatif (misalnya saat missingness informatif) dan pemotongan menggeser coverage (ADR 0011). **[K]** Ambang "OOD tinggi" adalah persentil ke-95 skor OOD LODO bersarang di korpus E1, dan interval tidak dilebarkan saat OOD tinggi karena BR-33 sudah memaksa `tidak_yakin` (G3-2 dan G3-3, [ADR 0012](decisions/0012-phase-4-dan-gate-g3.md)). Klaim bahwa skor OOD menandai estimasi kurang andal (KL-05) belum dibuka.

## 4. Status hasil scan

![Diagram alur penentuan status hasil scan](diagrams/alur-status.png)

*Setiap scan berakhir di tepat satu status. Sumber diagram: [diagrams/src/alur-status.html](diagrams/src/alur-status.html).*

| ID | Aturan | Verifikasi |
| --- | --- | --- |
| BR-30 | Setiap scan yang lolos kontrak input menghasilkan tepat satu status: `material`, `tidak_material`, atau `tidak_yakin`. | Uji properti: status selalu satu dari tiga |
| BR-31 | `material` jika dan hanya jika batas bawah interval `lo > T`. | Contoh 2 |
| BR-32 | `tidak_material` jika dan hanya jika batas atas interval `hi < T`. | Contoh 2 |
| BR-33 | `tidak_yakin` jika interval memotong `T` (termasuk `lo = T` atau `hi = T`), jika skor OOD tinggi, atau jika BR-15 terpicu. OOD diperiksa lebih dulu dan mengalahkan BR-31 dan BR-32. | Contoh 2 |
| BR-34 | Interval yang memotong ambang **tidak pernah dibulatkan** ke material atau tidak material. | Uji properti pada interval acak |
| BR-35 | Sebelum gerbang G3, setiap status dan angka mode learned membawa `model.experimental = true`. Setelah G3, flag tetap `true` selama klaim interval (KL-02) atau status (KL-04) belum dibuka di register klaim ([ADR 0012](decisions/0012-phase-4-dan-gate-g3.md)). | Contract test pada artefak pra-G3 |

## 5. Potensi pemulihan dan prioritas

| ID | Aturan | Verifikasi |
| --- | --- | --- |
| BR-40 | **Potensi pemulihan** sebuah temuan = estimasi ΔAUC saat ini − estimasi ΔAUC setelah fitur profil temuan itu dinormalkan ke nilai "tanpa temuan". | Contoh 5 |
| BR-41 | Potensi pemulihan selalu berlabel **"potensi pemulihan ideal"**. Kalimat "naik X jika diperbaiki" dilarang, karena ini kontrafaktual model, bukan efek cleaning nyata. | Pemeriksaan teks laporan |
| BR-42 | Potensi pemulihan antar-temuan **tidak dijumlahkan** dan tidak dibandingkan dengan ΔAUC total sebagai persentase. | Tidak ada field total di `ScanReport` |
| BR-43 | Urutan temuan di laporan memakai potensi pemulihan, bukan volume (`rows_affected_pct`). | E2 (hipotesis H2b) |
| BR-44 | Setiap hasil simulator what-if melewati cek OOD dan berlabel "simulasi". Simulator berada di luar klaim yang dibuktikan skripsi. | Field `ood_score` wajib di respons simulasi |
| BR-45 | Potensi pemulihan ≤ 0 tampil **tanpa angka** (`recovery_potential = null`). Urutan temuan tetap memakai nilai aslinya. Angka ≤ 0 adalah artefak kontrafaktual: profil yang dinormalkan bisa jatuh di luar manifold korpus ([ADR 0012](decisions/0012-phase-4-dan-gate-g3.md) G3-6). | `test_br45_*` di `tests/test_recovery.py` |
| BR-46 | **Tingkat effort per temuan (F-L08).** Setiap `issue_type` diberi perkiraan effort ordinal dari tabel berversi: `duplicate_exact` **rendah** (deduplikasi deterministik); `missing` **sedang** (keputusan imputasi atau pengambilan ulang data); `duplicate_conflict` **sedang** (aturan penyelesaian konflik); `outlier` **sedang** (verifikasi domain); `label_noise` **tinggi** (pelabelan ulang manual). Effort tidak digabung dengan potensi pemulihan menjadi angka atau rasio; urutan prioritizer tetap BR-43, dan effort hanya ditampilkan serta bisa dipakai sebagai filter. Label tampilan "perkiraan effort"; tabel tidak bergantung data dan perubahan nilainya menaikkan versi tabel. **[K]** pemilik repo 11/12/2026 (hal terbuka #9) | Uji unit: setiap `issue_type` di `FINDING_FEATURES` punya tingkat effort; urutan prioritizer identik dengan urutan BR-43 untuk effort apa pun |
| BR-47 | **Pergeseran profil simulasi what-if (F-L07).** Simulasi "bagian *p* temuan X diperbaiki" (0 ≤ *p* ≤ 1) mengganti setiap fitur profil temuan X dengan *f* + *p* × (nilai "tanpa temuan" − *f*); fitur lain tidak berubah. Estimasi memakai fungsi estimasi scan dengan versi model dan ambang `T` scan itu sendiri (BR-16). Pergeseran linear adalah asumsi simulasi, bukan model efek cleaning; *p* = 1 untuk satu temuan sama dengan profil yang dinormalkan di BR-40. Hasil tidak disimpan. **[K]** pemilik repo 11/12/2026 (Phase 21, P21-3, P21-4) | Uji unit: *p* = 0 memberi estimasi scan semula; *p* = 1 untuk satu temuan memberi ΔAUC − potensi pemulihan mentah; hanya fitur temuan yang bergeser |

**[K]** Tabel effort per `issue_type` ditetapkan di BR-46 (11/12/2026); effort tidak membentuk rasio dengan potensi pemulihan. **[K]** Nilai "tanpa temuan" bersifat struktural dan tidak bergantung data (misalnya fraksi missing, duplikat, dan label noise estimasi = 0); fitur tanpa nilai ideal struktural tidak ikut dinormalkan, dan daftar akhirnya dibekukan di G1 ([ADR 0006](decisions/0006-kerangka-pengujian-rq2b-dan-h5.md)).

## 6. Gate

| ID | Aturan | Verifikasi |
| --- | --- | --- |
| BR-50 | Gate memakai aturan status bagian 4 dengan ambang `T_gate = max(T, ambang kebijakan)`. Ambang kebijakan di bawah `T` ditolak saat disimpan. | Contoh 5; uji API kebijakan |
| BR-51 | Pemetaan status ke keputusan: `tidak_material` → **allow**; `tidak_yakin` → **warn**; `material` → **warn** sampai klaim interval (KL-02) dan status (KL-04) dibuka di register klaim, lalu **block**. H3 gagal di E1, sehingga setelah G3 `material` tetap **warn** ([ADR 0012](decisions/0012-phase-4-dan-gate-g3.md)). | Uji tabel keputusan |
| BR-52 | Setiap keputusan gate menyertakan alasan dan tautan laporan. | Contract test `GET /gate/{id}` |
| BR-53 | Gate tidak pernah mengubah data. Quarantine dan saran fix hanya dijalankan atas persetujuan; auto-apply hanya opt-in dan tercatat di audit log. | Uji integrasi: tidak ada operasi tulis ke sumber |
| BR-54 | Perubahan kebijakan gate tercatat di audit log dengan aktor, waktu, dan nilai sebelum-sesudah. **[K]** (pemilik repo 11/12/2026): Phase 22 memakai tabel audit khusus perubahan kebijakan gate; Phase 23 memperluasnya untuk tindakan lain (F-L09, BR-75). Rahasia webhook tidak pernah masuk nilai sebelum-sesudah. | Uji integrasi |
| BR-55 | **[K]** (pemilik repo 11/12/2026) `fail_mode` ditentukan di klien CI, bukan di kebijakan dataset: `warn` (bawaan) atau `block`. Berlaku bila gate tidak memberi keputusan: layanan tidak terjangkau, waktu tunggu habis, galat 5xx, atau scan berakhir `failed` karena sebab di sisi Ceteris (kode selain `input_contract`). Dengan `warn` pipeline lanjut dan klien mencetak peringatan beserta sebabnya; dengan `block` pipeline berhenti. Gangguan layanan tidak pernah menghentikan pipeline lebih keras daripada data yang `material` kecuali pengguna memilih `block`. | Uji klien CI: tiap sebab × kedua mode |
| BR-56 | **[K]** (pemilik repo 11/12/2026) Scan yang ditolak kontrak input (BR-10 sampai BR-14, kode `input_contract`) memberi keputusan **warn** dengan alasan `input_contract` dan alasan penolakannya. Kebijakan dataset boleh memilih **block** (`on_rejected`). Berbeda dengan BR-51, block di sini tidak menunggu register klaim karena penolakan adalah fakta kontrak input, bukan estimasi model. | Uji tabel keputusan |

### 6.1 Tindak lanjut temuan **[K]** (pemilik repo 29/12/2026, F-L26)

| ID | Aturan | Verifikasi |
| --- | --- | --- |
| BR-57 | **Siklus hidup temuan.** Tindak lanjut melekat ke dataset: untuk scan dikenali dari dataset dan jenis temuan; untuk deret waktu dari dataset sumber, kunci seri, jenis, dan periode; untuk seri terlambat (BR-94) dari dataset sumber, kunci seri, dan `stale`. Semua temuan scan mendapat tindak lanjut; untuk deret waktu hanya temuan di jendela periode terbaru BR-95 dan seri `terlambat`. Statusnya `open`, `in_progress`, `reported`, `accepted`, `resolved`, atau `false_alarm`, dan boleh berpindah ke mana pun. Saat hasil baru selesai: temuan baru dibuat `open`; `resolved` yang muncul lagi di temuan yang memenuhi syarat di atas kembali `open` dengan tanda muncul lagi; status lain tetap; temuan yang tidak ada di hasil terbaru diberi keterangan dan tidak ditutup otomatis. Hasil yang lebih lama daripada hasil selesai lain yang belum dihapus tidak mengubah apa pun: untuk scan menurut waktu unggah, untuk deret waktu per seri menurut tanggal data lalu waktu unggah (ADR 0035 K4). Penanggung jawab adalah akun aktif berperan editor atau admin, atau kosong. Setiap perubahan menambah satu riwayat yang tidak diubah; catatan ≤ 500 karakter dan tidak masuk audit log atau log. Tindak lanjut tidak mengubah ΔAUC, status scan, urutan temuan, gate, atau trust signal. | Contoh 11; uji tiap transisi, hasil yang selesai tidak berurutan, dan perubahan bersamaan |
| BR-58 | **Ukuran tindak lanjut** (ADR 0034 A2.2, A2.3). Dari status saat ini, terpisah untuk deret waktu dan scan: *ditindaklanjuti* = (`reported` + `accepted` + `resolved` + `false_alarm`) / semua tindak lanjut; *ketepatan* = 1 − `false_alarm` / (`reported` + `accepted` + `resolved` + `false_alarm`). Pembagi nol memberi kosong. Keduanya hanya di laporan KPI operator; ketepatan tidak tampil di UI sebelum KT-02 dibuka. | Contoh 12; pembagi nol |

## 7. Versi, histori, dan klaim

| ID | Aturan | Verifikasi |
| --- | --- | --- |
| BR-60 | Setiap `ScanReport` menyimpan `schema_version`, `model.version`, dan `model.profile_schema_version`. Perubahan yang merusak kompatibilitas hanya di versi mayor. | Contract test |
| BR-61 | Scan lama tidak dihitung ulang otomatis saat meta-model naik versi; laporan lama tetap menunjuk versi lamanya. | Uji integrasi |
| BR-62 | Perbandingan antar-scan hanya dibuat pada versi model yang sama. Jika berbeda, profil lama yang tersimpan diestimasi ulang dengan model baru dan perbedaan versi disebutkan. | Uji integrasi |
| BR-63 | Artefak model baru hanya boleh dirilis bila tidak lebih buruk dari laporan akurasi artefak sebelumnya pada set uji regresi. | Gate CI rilis artefak |
| BR-64 | Produk hanya menampilkan klaim yang tercatat di register klaim beserta buktinya. Klaim akurasi dan interval baru boleh tampil setelah G3; akurasi pada data nyata setelah G4. | Tinjauan rilis terhadap register klaim |
| BR-65 | Klaim "interval 90%" berlaku untuk data di dalam distribusi korpus; karena itu flag OOD wajib tampil bersama interval. | Pemeriksaan laporan |
| BR-66 | **Penjelasan hasil [K] (pemilik repo 25/12/2026, F-L21).** Disusun server secara deterministik, tanpa LLM, dari laporan dan profil kolom yang tersimpan: alasan status, asal ambang (BR-05), temuan pertama menurut BR-43, kolom dengan persen kosong dan pencilan tertinggi, lalu peringatan input. Selalu disertai kalimat kondisi (BR-06) dan label eksperimental (BR-35). Penjelasan tidak menyatakan sebab per kolom atau per baris. | Uji urutan dan nilai; setiap kode punya teks di katalog; uji statis kata sebab-akibat |
| BR-67 | **Katalog [K] (pemilik repo 25/12/2026, F-L22).** Dataset scan dan deret waktu tampil dalam satu daftar, terbaru lebih dulu, masing-masing dengan kondisi terakhir menurut aturannya sendiri: status scan selesai terbaru, atau jumlah seri per tingkat (BR-95). Tidak ada skor gabungan dan tidak ada ΔAUC. Pengunggah adalah pembuat scan yang ditampilkan, atau pembuat penilaian dengan tanggal data terbaru untuk deret waktu. | Uji penggabungan, filter, scan yang dihapus, dan pengunggah kosong |
| BR-68 | **Drift antar-versi [K] (pemilik repo 29/12/2026, F-L24).** Dua scan selesai dari dataset yang sama dibandingkan per kolom dari profil kolom yang tersimpan (BR-18), saat diminta dan tanpa disimpan; aturannya berversi (`d1`). `a` = scan pembanding, bawaannya scan selesai tepat sebelumnya; `b` = scan yang dibuka. Kolom dicocokkan menurut nama. Yang ditandai: kolom baru atau hilang; jenis atau peran berubah; selisih persen kosong ≥ 5 poin dan > 3 × galat baku, dengan galat baku = √(p_a(1 − p_a)/n_a + p_b(1 − p_b)/n_b); \|median_b − median_a\| / IQR_a ≥ 0,5; IQR_b / IQR_a ≥ 1,5 atau ≤ 1/1,5; jumlah nilai unik kategori berbeda bila keduanya ≤ 20. Tanda persen kosong butuh ≥ 1.000 baris di kedua scan, dan tanda median, IQR, serta nilai unik butuh ≥ 1.000 nilai terisi; di bawah itu angkanya tampil dengan keterangan. Sebaran yang disembunyikan, atau IQR_a = 0, dinyatakan tidak bisa dibandingkan, bukan tidak berubah. Kolom tanggal, teks, dan kategori dengan > 20 nilai unik hanya dibandingkan persen kosongnya, dan itu dinyatakan. Untuk target, n dihitung dari semua baris, termasuk yang tanpa label. Bila kolom bertanda PII di salah satu scan, angka sebaran kedua scan tidak ditampilkan (BR-77). Tidak ada skor gabungan, tidak ada kata membaik atau memburuk, dan drift tidak memengaruhi ΔAUC, status, atau gate. Ambangnya usulan awal: tanda palsunya diukur lewat simulasi, sedangkan besar perubahan yang penting bagi pengguna belum diuji. | Contoh 9; uji tepat di setiap ambang; dua scan identik tanpa tanda |

## 8. Data dan privasi

| ID | Aturan | Verifikasi |
| --- | --- | --- |
| BR-70 | **Source-faithful advisory:** Ceteris menandai, mengukur, dan mengarantina. Ceteris tidak mengimputasi dan tidak memperbaiki data secara diam-diam. | Tidak ada jalur kode yang menulis ke data sumber |
| BR-71 | Default eksekusi adalah lokal atau self-host: data mentah tidak meninggalkan lingkungan pengguna. | Scan berjalan tanpa akses jaringan keluar |
| BR-72 | Pada mode hosted, data mentah dihapus paling lambat 24 jam setelah scan selesai. | Uji retensi otomatis |
| BR-73 | Profil hanya dikirim keluar bila diaktifkan pengguna; kolom yang terdeteksi sebagai PII tidak pernah ikut. Penjelasan di ekspor HTML hanya menyebut kolom yang sudah diperiksa dan tidak bertanda (BR-77). | Uji unit ekspor profil |
| BR-77 | **Deteksi PII [K] (pemilik repo 29/12/2026, F-L25).** Setiap kolom berkas, termasuk target dan kolom yang dikeluarkan, diperiksa di worker. **Terdeteksi** dari isi bila ≥ 20% nilai terisi dan ≥ 5 nilai cocok dengan pola NIK (16 digit; dua digit awal ≥ 11; hari 1–31 atau 41–71; bulan 1–12; empat digit akhir bukan 0000), NPWP (`99.999.999.9-999.999`), email, atau nomor seluler Indonesia (`08`, `62 8`, `+62 8`; spasi, `-`, `.`, dan kurung diabaikan). Teks kosong tidak dihitung sebagai nilai. Di kolom angka, bilangan 9–12 digit yang diawali 81–89 juga dihitung sebagai nomor seluler, karena CSV membuang 0 di depan; akibatnya kolom nominal di rentang itu bisa ikut ditandai **[K]** (pemilik repo 29/12/2026). **Dugaan** dari nama kolom, yang dicocokkan utuh, tanpa membedakan huruf besar, pemisah, dan angka di akhir, dengan daftar tetap `ceteris.pii.NAME_HINTS`, untuk jenis yang sama serta nama orang, alamat, dan tanggal lahir. Paling banyak 10.000 nilai per kolom diperiksa, dengan seed tetap. Yang disimpan hanya jenis dan dasarnya; nilai dan persen kecocokan tidak disimpan, ditampilkan, atau dicatat. Kolom bertanda tidak mendapat angka sebaran (BR-18). Scan, ΔAUC, dan status tidak berubah. Scan lama dinyatakan belum diperiksa. Tanpa tanda berarti tidak ada pola yang dikenali, bukan tidak ada PII. | Contoh 10; uji kebocoran nilai yang ditanam di database, respons, log, dan ekspor |

### 8.1 Akses dan audit **[K]** (pemilik repo 25/12/2026, F-L09)

| ID | Aturan | Verifikasi |
| --- | --- | --- |
| BR-74 | **Izin per peran.** Setiap akun punya satu peran: `viewer`, `editor`, atau `admin`. Viewer membaca, menjalankan simulasi, memberi umpan balik, dan mengelola token sendiri; editor juga membuat, mengunggah, menghapus scan, dan mengubah kebijakan gate; admin juga mengatur akun dan membaca audit log. Izin ditegakkan server pada setiap permintaan memakai peran akun saat itu, termasuk untuk token API yang sudah terbit. Endpoint tanpa peran yang dinyatakan ditolak untuk semua peran. | Uji matriks: setiap endpoint di OpenAPI × tiga peran |
| BR-75 | **Audit tindakan.** Membuat dataset, scan, dan penilaian; menghapus scan; mengubah kebijakan gate; mengubah tindak lanjut temuan (BR-57); membuat dan mencabut token; membuat dan mengubah akun; mengatur ulang kata sandi; dan login yang berhasil masing-masing menulis tepat satu peristiwa di transaksi yang sama dengan tindakannya. Perubahan tanpa beda nilai tidak dicatat. Peristiwa tidak memuat data mentah, nama berkas, kata sandi, teks token, atau rahasia webhook. Login gagal tidak dicatat karena kolom email bisa berisi kata sandi yang salah ketik. | Uji satu peristiwa per tindakan, pembatalan bila audit gagal, dan isi tanpa rahasia |
| BR-76 | **Admin terakhir.** Instans yang sudah punya admin aktif tidak bisa kehilangan admin aktif terakhirnya lewat API atau CLI, termasuk oleh dua permintaan bersamaan. | Uji API, CLI, dan permintaan bersamaan |

**[F]** cleanlab, pustaka estimasi label noise, berlisensi Apache-2.0 sejak versi 2.8.0 (08/01/2026); versi sampai 2.7.1 berlisensi AGPL-3.0 (dicek 12/11/2026 di PyPI dan GitHub; catatan 04/11/2026 sebelumnya hanya menyebut AGPL-3.0). **[K]** F-S05 memakai cleanlab `>=2.8.0,<3` dengan probabilitas out-of-fold 5 lipatan dari learner acuan ([ADR 0009](decisions/0009-paket-keputusan-g1.md)).

## 9. Aturan eksperimen

Aturan ini menjaga agar angka riset bisa dipercaya dan bisa diulang.

| ID | Aturan | Verifikasi |
| --- | --- | --- |
| BR-80 | Korupsi hanya diterapkan pada partisi latih; partisi uji tidak pernah diubah. | Hash partisi uji sebelum dan sesudah |
| BR-81 | Evaluasi memakai leave-one-dataset-out bersarang: dataset uji tidak dipakai untuk melatih, men-tuning, atau mengkalibrasi. | Uji pembagian fold: irisan dataset kosong |
| BR-82 | Setiap run mencatat level nominal dan `affected_row_frac` (proporsi baris latih yang terdampak). Perbandingan antar-jenis korupsi memakai `affected_row_frac`. | Contoh 4; uji properti corruption engine |
| BR-83 | Korupsi campuran diterapkan dengan urutan tetap: duplikat → label → outlier → missing. | Uji unit urutan |
| BR-84 | Seed setiap run diturunkan dari (`dataset_id`, `config_id`, indeks seed). | Uji determinisme |
| BR-85 | Unit analisis statistik adalah dataset, bukan run. Metrik dihitung per dataset lalu diringkas. | Notebook NB05 |
| BR-86 | Rencana analisis dibekukan di G2. Analisis yang ditambahkan sesudahnya berlabel eksploratif. | Dokumen bertanggal di repository |

## 9A. Penilaian deret waktu

**Status: [K]**, disetujui pemilik repo di G9 09/12/2026 ([ADR 0034](decisions/0034-discovery-ekosistem-phase-17.md) D-3; [g9-paket.md](design/reviews/g9-paket.md) G9-19–G9-26). Angka parameter bertanda "(usulan)" adalah **nilai awal** yang disetujui, bukan hasil pengukuran, dan ditinjau ulang dengan data uji coba G10 (bagian 11 butir 14). Tingkat berlaku: **modul penilaian deret waktu**. Aturan modul dampak (BR-01–BR-65) tidak mengikat modul ini, dan aturan ini tidak mengikat modul dampak.

Modul ini melayani keputusan persona ekosistem (ADR 0034 A1.2): mencari seri pengganti atau menyesuaikan metode, misalnya memotong periode yang bermasalah atau menangani *structural break*. Ceteris menunjuk periode atau seri yang janggal; tindakan atas analisis tetap di tangan analis (BR-70).

| ID | Aturan | Verifikasi |
| --- | --- | --- |
| BR-90 | **Unit dan lingkup.** Unit penilaian adalah satu **seri**: satu indikator pada satu wilayah dengan satu satuan, berurutan menurut periode, dibaca apa adanya dari berkas ekspor Terusan yang diunggah pengguna ([ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md)). Satu unggahan boleh berisi banyak seri; kunci seri adalah (`indicator_id`, `geo_id`, `commodity_id`, `unit`) dari berkas (ADR 0035 K3.2). Observasi berstatus `missing` dari Terusan tidak ikut dihitung sebagai titik seri dan tidak diisi; jumlahnya ditampilkan sebagai sinyal Terusan. Celah periode, revisi angka, dan kualitas struktural lain tidak dihitung; sinyal Terusan untuk hal itu dibaca dan ditampilkan sebagai sinyal (AGENTS.md butir 13). Seri dengan kurang dari **8** observasi (usulan) tidak dinilai untuk BR-91 dan BR-92, dengan alasan `too_short`. **[K] (pemilik repo 10/12/2026):** dua observasi dengan `observation_id` berbeda untuk periode yang sama dalam satu seri membuat seluruh unggahan ditolak (`duplicate_period`), karena urutan seri tidak bisa ditentukan tanpa menebak. **[K] (audit G10, 10/12/2026):** alasan penolakan memuat kode (`missing_columns`, `invalid_value`, `duplicate_period`, `conflicting_observation`, dan seterusnya), berkas, baris, dan kolom, tetapi tidak pernah isi sel (AC-6); observasi dengan `observation_id` sama dan isi berbeda dilaporkan sekali per ID. **[K] (pemilik repo 10/12/2026, G10-26):** `unit` boleh kosong, karena sebagian ekspor sumber tidak mengisinya. Satuan kosong adalah nilai kunci seri tersendiri. Seri itu tetap dinilai, tidak ikut BR-93, dan laporannya memuat `source_signals` `unit_missing`; tingkatnya tidak berubah karena sinyal ini. Sel wajib lain yang kosong diringkas per berkas dan kolom (jumlah baris dan baris pertama), bukan satu alasan per baris | Uji unit: seri 7 titik → `tidak_dinilai`/`too_short`; berkas berisi 4 indikator → 4 seri; observasi `missing` tidak dihitung sebagai titik; uji unit: `unit` kosong menjadi seri sendiri dan sel wajib kosong diringkas per kolom (`tests/test_terusan.py`), seri tanpa satuan punya sinyal `unit_missing` (`tests/test_timeseries.py`); pencarian kode: tidak ada perhitungan celah periode atau revisi; uji unit: periode ganda dalam satu seri → unggahan ditolak (`tests/test_terusan.py`) |
| BR-91 | **Lonjakan.** Untuk periode ke-*t* dengan *t* > *w*: residu *r*ₜ = *x*ₜ − median(*x*ₜ₋w … *x*ₜ₋₁), dengan jendela *w* = **4** periode (usulan). Skor *z*ₜ = (*r*ₜ − median(*r*)) / (1,4826 × MAD(*r*)), dihitung atas semua residu seri. Periode ditandai `spike` bila \|*z*ₜ\| > **3,5** (usulan). Bila MAD(*r*) = 0, penyebutnya diganti 1,2533 × rata-rata \|*r* − median(*r*)\|; bila itu juga 0, seri tidak dinilai untuk lonjakan (`zero_dispersion`) | Contoh 6; uji properti: menggeser atau mengalikan seluruh seri dengan konstanta positif tidak mengubah periode yang ditandai |
| BR-92 | **Pergeseran level (*structural break*).** Seri dibagi pada titik yang meminimalkan jumlah kuadrat galat terhadap rata-rata tiap segmen, dengan panjang segmen minimal **4** periode (usulan). Titik itu ditandai `level_shift` bila selisih median sesudah dan sebelum melebihi **3** × (1,4826 × MAD residu di dalam segmen) (usulan). Satu penilaian melaporkan paling banyak satu pergeseran per seri (metode satu titik, G9-21). Metode banyak titik hanya lewat versi aturan baru (`rule_version`). **[K] (Phase 19, 10/12/2026):** bila beberapa titik memberi galat sama, titik paling awal dipilih; bila sebaran di dalam segmen nol tetapi selisih median bukan nol (seri bertangga datar), titik tetap ditandai dengan skor kosong. **[K] (pemilik repo, G10 10/12/2026):** pengali 3 disimpan di laporan sebagai `parameters.shift_threshold` (`AssessmentReport` 1.1). **[K] (pemilik repo 11/12/2026, G10-05):** sebaran di dalam segmen memakai penyebut BR-91: 1,4826 × MAD residu, atau 1,2533 × rata-rata simpangan absolut bila MAD = 0. Tafsir harfiah (MAD murni) ditolak karena menandai seri bolak-balik sebagai pergeseran level | Uji unit dengan seri tangga sintetis: titik pergeseran tepat; seri datar: tidak ada temuan |
| BR-93 | **Pencilan antarwilayah.** Untuk satu indikator, satu periode, dan satu satuan, nilai sebuah wilayah dibandingkan dengan nilai wilayah lain pada periode yang sama memakai skor *z* robust seperti BR-91 (median dan MAD antarwilayah). Ditandai `cross_region_outlier` bila \|*z*\| > **3,5** (usulan). Tidak dinilai bila kurang dari **5** wilayah (usulan), satuan antarwilayah berbeda, atau satuan kosong (G10-26). **[K] (pemilik repo 11/12/2026, G10-17, G10-18):** satuan campuran membuat BR-93 tidak dinilai untuk seluruh indikator itu (wilayah tidak dikelompokkan per satuan); bila MAD antarwilayah nol dipakai pengganti BR-91, dan bila pengganti itu juga nol, periode tersebut tidak dinilai. **[T] (G10-28):** pada angka absolut (misalnya jumlah orang), ukuran wilayah yang berbeda jauh ikut memicu temuan; pembatasan ke satuan rasio atau persen diputuskan bersama tinjauan parameter uji coba (G10-19), sebelum KT-02 dibuka | Uji unit: 4 wilayah → tidak dinilai; satuan campuran → tidak dinilai |
| BR-94 | **Kesegaran.** Periode yang diharapkan tersedia adalah periode terakhir yang berakhir paling lambat pada (tanggal penilaian − jeda rilis). *Lag* = selisih periode antara periode yang diharapkan dan periode terakhir yang tersedia. `segar` bila *lag* ≤ 0; `terlambat` bila *lag* ≥ 1. Frekuensi diturunkan dari bentuk `period` di berkas (`YYYY` tahunan, `YYYY-Qn` kuartalan, `YYYY-MM` bulanan, `YYYY-MM-DD` harian) dan harus cocok dengan jarak `period_start`–`period_end`; bila tidak dikenali atau tidak cocok, frekuensi diisi pengunggah dari halaman dataset Terusan, dan bila tetap tidak ada, seri tidak dinilai (`frequency_unknown`). Jeda rilis diisi pengunggah **dalam hari** (ADR 0035 K3.3; **[K]** pemilik repo G10 10/12/2026) dan boleh kosong; tanpa jeda rilis, kesegaran tidak dinilai (`release_lag_unknown`). Kesegaran hanya dinilai bila pengunggah menyatakan unggahannya memuat observasi terbaru setiap seri; bila tidak, seri tidak dinilai untuk kesegaran (`coverage_unconfirmed`, ADR 0035 K3.8). Tanggal penilaian adalah tanggal unggahan menurut UTC (**[K]** pemilik repo 11/12/2026, G10-16; ditinjau ulang hanya bila uji coba menunjukkan selisih yang berarti). Bila Terusan sudah menilai keterlambatan rilis, nilai Terusan ditampilkan dan BR-94 tidak dihitung. **[K] (pemilik repo 10/12/2026, G10-27): jarak periode tetap.** Bila 3 jarak terakhir antarobservasi sama dan lebih dari 1 periode (minimal 4 observasi), seri dianggap berjarak tetap sebesar itu (`period_step`, misalnya 5 untuk sensus lima tahunan). Periode yang diharapkan hanya periode di kisi seri (periode terakhir + *k* × jarak), dan *lag* dihitung dalam langkah itu; alasan `stale` memuat periode kisi yang diharapkan. Seri dengan jarak tidak teratur atau kurang dari 4 observasi memakai jarak 1 | Contoh 7; uji unit jarak tetap dari 3 jarak terakhir dan *lag* dalam langkah (`tests/test_timeseries.py`, G10-27); uji unit tanpa metadata frekuensi; uji unit penurunan frekuensi dari `period` untuk keempat bentuk, termasuk bentuk tak dikenal; uji unit tanpa pernyataan cakupan → `coverage_unconfirmed` |
| BR-95 | **Tingkat trust signal** per seri hanya tiga: `perlu_ditinjau` bila ada temuan BR-91–BR-93 di **8** periode terakhir (usulan), seri `terlambat` (BR-94), atau sinyal Terusan menandai masalah; `tanpa_temuan` bila semua penilaian berjalan dan tidak ada yang di atas (label tampilan "Tanpa temuan terbaru", karena temuan di luar 8 periode terakhir tetap dilaporkan; **[K]** pemilik repo 11/12/2026, G10-24); `tidak_dinilai` bila penilaian tidak bisa dijalankan. Tidak ada skor angka gabungan. **[K] (pemilik repo 10/12/2026):** "semua penilaian berjalan" berarti lonjakan, pergeseran level, dan kesegaran; BR-93 hanya ikut bila berlaku (minimal 5 wilayah dengan satuan sama). Temuan apa pun di periode terbaru atau seri `terlambat` tetap membuat `perlu_ditinjau` walau penilaian lain tidak berjalan | Uji tabel: setiap kombinasi temuan memberi satu tingkat |
| BR-96 | **Trust signal selalu bersama alasannya.** Setiap tingkat tampil dengan daftar alasan beserta sumbernya (`ceteris` atau `terusan`) dan periode yang terkait. **[K] (Phase 19, 10/12/2026):** urutan alasan adalah temuan terbaru, `stale` (dengan periode yang diharapkan), lalu kode penilaian yang tidak berjalan (`too_short`, `zero_dispersion`, `frequency_unknown`, `release_lag_unknown`, `coverage_unconfirmed`, `no_observations`) tanpa periode, agar pengguna tahu apa yang belum diperiksa, juga pada tingkat `perlu_ditinjau`. **[K] (audit G10, 10/12/2026):** setiap masukan kesegaran yang hilang dilaporkan, bukan hanya yang pertama (misalnya `release_lag_unknown` dan `coverage_unconfirmed` bersama). Kata "terpercaya", "valid", atau "benar" tidak dipakai untuk tingkat mana pun (register klaim bagian 2) | Contract test: `reasons` minimal satu untuk `perlu_ditinjau` dan `tidak_dinilai`; uji teks UI |
| BR-97 | **Determinisme dan jejak.** Penilaian yang sama atas data dan versi aturan yang sama memberi hasil identik. Setiap hasil menyimpan `rule_version`, parameter yang dipakai, dan tanggal data yang dinyatakan pengunggah atau terbaca dari berkas, serta hash setiap berkas yang dinilai (ADR 0035 K3.7). Yang disimpan hanya temuan (periode, jenis, skor, besar pergeseran), bukan seri lengkap dan bukan nilai titik yang ditandai (AC-6, G9-26) | Uji determinisme; tinjauan skema |

## 10. Contoh perhitungan

Semua angka di bawah adalah ilustrasi untuk memeriksa aturan, bukan hasil eksperimen.

### Contoh 1 — ΔAUC dan ΔAUC relatif (BR-01, BR-02)

AUC model versi bersih 0,85; AUC model versi kotor 0,72; keduanya pada test set bersih yang sama.

- ΔAUC = 0,85 − 0,72 = **0,13**
- Headroom = 0,85 − 0,50 = 0,35
- ΔAUC relatif = 0,13 / 0,35 = **0,371** (37,1% headroom hilang)

Pembanding: dataset mudah dengan AUC bersih 0,98 dan AUC kotor 0,95 punya ΔAUC 0,03 tetapi ΔAUC relatif 0,03 / 0,48 = 0,0625. Karena itu keduanya dilaporkan.

### Contoh 2 — Ambang dan status (BR-05, BR-31 sampai BR-33)

| Kasus | Estimasi | Interval 90% `[lo; hi]` | Noise floor | `T = max(0,01; nf)` | OOD | Status | Alasan |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A | 0,031 | [0,012; 0,050] | 0,004 | 0,010 | rendah | **material** | `lo` 0,012 > 0,010 |
| B | 0,031 | [0,006; 0,056] | 0,004 | 0,010 | rendah | **tidak yakin** | interval memotong 0,010 |
| C | 0,031 | [0,012; 0,050] | 0,015 | 0,015 | rendah | **tidak yakin** | `lo` 0,012 < 0,015 < `hi` |
| D | 0,004 | [0,000; 0,008] | 0,004 | 0,010 | rendah | **tidak material** | `hi` 0,008 < 0,010 |
| E | 0,031 | [0,012; 0,050] | 0,004 | 0,010 | tinggi | **tidak yakin** | OOD mengalahkan BR-31 |

Kasus A dan C memakai estimasi dan interval yang sama; yang berubah hanya noise floor. Ini alasan noise floor estimasi harus divalidasi (H5).

### Contoh 3 — Interval conformal (BR-22)

Misalkan ada 19 run kalibrasi dengan skor nonconformity `|ΔAUC aktual − prediksi|`, diurutkan naik:

`0,001 0,002 0,002 0,003 0,004 0,004 0,005 0,006 0,007 0,008 0,009 0,010 0,011 0,012 0,014 0,015 0,017 0,019 0,027`

- Peringkat kuantil = ⌈(n + 1) × 0,90⌉ = ⌈20 × 0,90⌉ = **18**
- Skor ke-18 = **0,019**
- Prediksi untuk dataset baru 0,031 → interval = 0,031 ± 0,019 = **[0,012; 0,050]**

Skor terbesar (0,027) tidak dipakai; itulah yang membuat interval bercakupan 90%, bukan 100%. Dengan 9 run kalibrasi, peringkatnya ⌈10 × 0,90⌉ = 9, yaitu skor terbesar: makin sedikit data kalibrasi, makin lebar intervalnya.

### Contoh 4 — Proporsi baris terdampak (BR-82)

Dataset 10.000 baris, split 80/20 → 8.000 baris latih. Missing MCAR 10% disuntikkan ke 3 kolom secara independen.

- Peluang satu baris tidak terdampak = 0,9³ = 0,729
- `affected_row_frac` yang diharapkan = 1 − 0,729 = **0,271** → sekitar 8.000 × 0,271 = **2.168 baris**
- Label noise 10% pada data yang sama mengubah 8.000 × 0,10 = **800 baris** (`affected_row_frac` = 0,10)

Level nominal keduanya "10%", tetapi baris terdampaknya 27,1% berbanding 10%. Membandingkan dampak keduanya pada level nominal tidak setara; BR-82 mewajibkan perbandingan pada `affected_row_frac` yang sama.

### Contoh 5 — Potensi pemulihan dan gate (BR-40 sampai BR-43, BR-50, BR-51)

Scan menghasilkan estimasi 0,031, interval [0,012; 0,050], `T` = 0,010, OOD rendah (kasus A).

| Temuan | `rows_affected_pct` | Estimasi setelah fitur dinormalkan | Potensi pemulihan ideal |
| --- | --- | --- | --- |
| Label noise | 7% | 0,009 | 0,031 − 0,009 = **0,022** |
| Missing di kolom penting | 18% | 0,025 | 0,031 − 0,025 = **0,006** |

- Urutan menurut volume menaruh missing di atas (18% > 7%); urutan menurut potensi pemulihan menaruh label noise di atas (0,022 > 0,006). Laporan memakai urutan kedua (BR-43).
- 0,022 + 0,006 = 0,028 ≠ 0,031. Selisihnya bukan galat: potensi pemulihan tidak aditif dan tidak dijumlahkan (BR-42).

Keputusan gate untuk scan yang sama:

| Ambang kebijakan | `T_gate` | Status gate | Sebelum G3 | Sesudah G3 |
| --- | --- | --- | --- | --- |
| tidak diatur | 0,010 | material | warn | **block** |
| 0,020 | 0,020 | tidak yakin (0,012 < 0,020 < 0,050) | warn | warn |
| 0,005 | — | kebijakan ditolak saat disimpan (0,005 < `T`) | — | — |

### Contoh 6 — Lonjakan dalam seri (BR-91) — **ilustrasi**

Seri kuartalan 10 periode: 100, 103, 101, 105, 102, 106, 140, 104, 108, 105. Jendela *w* = 4, ambang 3,5.

| Periode | *x*ₜ | Median 4 periode sebelumnya | *r*ₜ | *z*ₜ |
| --- | --- | --- | --- | --- |
| 5 | 102 | 102,0 | 0,0 | −0,40 |
| 6 | 106 | 102,5 | 3,5 | 0,54 |
| 7 | 140 | 103,5 | 36,5 | **9,44** |
| 8 | 104 | 105,5 | −1,5 | −0,81 |
| 9 | 108 | 105,0 | 3,0 | 0,40 |
| 10 | 105 | 107,0 | −2,0 | −0,94 |

median(*r*) = 1,5; MAD(*r*) = 2,5; penyebut = 1,4826 × 2,5 = 3,7065. Hanya periode 7 yang ditandai `spike` (\|9,44\| > 3,5). Periode 1–4 tidak punya residu karena jendela belum penuh.

### Contoh 7 — Kesegaran (BR-94) — **ilustrasi**

Seri bulanan, jeda rilis 30 hari, periode terakhir yang tersedia Agustus 2026, tanggal penilaian 09/12/2026, cakupan dinyatakan.

- Tanggal penilaian − jeda rilis = 09/11/2026. Periode bulanan terakhir yang berakhir paling lambat pada tanggal itu adalah Oktober 2026.
- *Lag* = Oktober − Agustus = 2 periode → `terlambat` (`lag_periods` = 2), dan trust signal seri ini `perlu_ditinjau` dengan alasan `stale` berperiode `2026-10`, yaitu periode yang diharapkan (BR-95, BR-96).

### Contoh 8 — Profil kolom (BR-18) — **ilustrasi**

Satu fitur numerik dengan 60 baris: nilai 1 sampai 24 dan nilai 100 masing-masing muncul dua kali, dan 10 baris kosong.

- Persen kosong = 10 / 60 = 16,7%. Nilai terisi 50 (≥ 20) dan nilai unik 25 (> 20), jadi angka sebaran diisi.
- Rata-rata = (2 × 300 + 2 × 100) / 50 = 16. Simpangan baku populasi = √340 ≈ 18,44.
- Q1 = 7, median = 13, Q3 = 19. Pagar pencilan = [7 − 18; 19 + 18] = [−11; 37], jadi hanya dua nilai 100 yang di luar pagar: 2 / 50 = 4%.
- Nilai terkecil (1) dan terbesar (100) tidak disimpan.

### Contoh 9 — Drift antar-versi (BR-68) — **ilustrasi**

Kedua scan punya 2.000 baris. Kolom `pendapatan`: persen kosong 10% menjadi 16%; Q1, median, Q3 = 4, 6, 8 menjadi 5, 9, 10.

- Kosong: selisih 6 poin; galat baku = √(0,1 × 0,9 / 2.000 + 0,16 × 0,84 / 2.000) ≈ 1,06 poin; 3 × 1,06 ≈ 3,18 < 6 dan 6 ≥ 5 → ditandai.
- Median: |9 − 6| / 4 = 0,75 ≥ 0,5 → ditandai.
- IQR: 5 / 4 = 1,25, di antara 1/1,5 dan 1,5 → tidak ditandai.

### Contoh 10 — Deteksi PII (BR-77) — **ilustrasi, nilai buatan**

- Kolom `kontak` dengan 25 nilai terisi, 5 di antaranya email: 5 / 25 = 20% dan 5 nilai → `email`, terdeteksi. Dengan 4 email dari 20 nilai (20%, tetapi hanya 4 nilai) → tidak ditandai.
- `1111114101900001`: dua digit awal 11, hari 41 (perempuan, tanggal 1), bulan 01, akhir 0001 → cocok dengan pola NIK. `1111113213900001` tidak cocok karena hari 32 dan bulan 13 tidak sah.
- Kolom `nama_lengkap` → `person_name`, dugaan. Kolom `nama_produk` → tidak ditandai.

### Contoh 11 — Siklus hidup temuan (BR-57) — **ilustrasi**

- Scan 1 menemukan `missing` dan `outlier` → keduanya `open`. Pengguna menandai `missing` `resolved` dan `outlier` `accepted`.
- Scan 2 menemukan `missing`, `outlier`, dan `duplicate_exact` → `missing` kembali `open` dengan tanda muncul lagi, `outlier` tetap `accepted`, `duplicate_exact` `open`.

### Contoh 12 — Ukuran tindak lanjut (BR-58) — **ilustrasi**

- Dari 10 tindak lanjut deret waktu: 4 `open`, 1 `in_progress`, 1 `reported`, 1 `accepted`, 2 `resolved`, 1 `false_alarm`. Ditindaklanjuti = 5 / 10 = 50%. Ketepatan = 1 − 1 / 5 = 80%.

## 11. Daftar hal terbuka

| # | Hal terbuka | Aturan terdampak | Diputuskan paling lambat |
| --- | --- | --- | --- |
| 1 | **Ditutup [K]**: rata-rata \|selisih\| antar-pasangan seed; 10 seed terukur, 5 seed estimasi ([ADR 0011](decisions/0011-phase-3-dan-gate-g2.md)) | BR-04, BR-05 | — |
| 2 | **Ditutup [K]**: noise floor estimasi valid (H5 lolos); BR-05 tetap. Kappa tidak informatif karena hampir semua `T` = 0,01 ([ADR 0012](decisions/0012-phase-4-dan-gate-g3.md)) | BR-05, BR-31 sampai BR-33 | — |
| 3 | **Ditutup [K]**: persentil ke-95 skor OOD LODO; interval tidak dilebarkan ([ADR 0012](decisions/0012-phase-4-dan-gate-g3.md)) | BR-24, BR-33 | — |
| 4 | **Ditutup [K]**: kuantil conformal berbobot sama per dataset ([ADR 0011](decisions/0011-phase-3-dan-gate-g2.md)) | BR-22 | — |
| 5 | **Ditutup [K]**: interval tidak dipotong di nol ([ADR 0011](decisions/0011-phase-3-dan-gate-g2.md)) | BR-22 | — |
| 6 | **Ditutup [K]**: probe kebocoran memakai pohon `max_depth` 4, `min_samples_leaf` 0,01, dan ambang tetap 0,99 ([ADR 0010](decisions/0010-gate-g1.md)) | BR-15 | — |
| 7 | **Ditutup [K]**: data di luar rentang korpus (2.000–50.000 baris) diterima dalam batas BR-10 dengan peringatan `outside_corpus_range`; status mengikuti aturan biasa termasuk OOD ([ADR 0016](decisions/0016-paket-keputusan-pra-r1.md) K5) | BR-10 | — |
| 8 | **Ditutup [K] (pemilik repo 11/12/2026):** `fail_mode` di klien CI dengan bawaan warn (BR-55); scan ditolak memberi warn dan kebijakan boleh block (BR-56) | BR-51, BR-55, BR-56 | — |
| 9 | **Ditutup [K] (pemilik repo 11/12/2026):** tingkat effort ordinal tanpa rasio (BR-46) | BR-43, BR-46 | — |
| 10 | **Ditutup [K]**: estimator label noise memakai cleanlab `>=2.8.0,<3` ([ADR 0009](decisions/0009-paket-keputusan-g1.md)) | — (fitur F-S05) | — |
| 11 | **Ditutup [K]**: keacakan learner acuan lewat bagging baris ([ADR 0009](decisions/0009-paket-keputusan-g1.md)) dengan `bagging_fraction` 0,8, dibekukan di G1 ([ADR 0010](decisions/0010-gate-g1.md)) | BR-03, BR-04 | — |
| 12 | **Ditutup [K]**: scan CSV membaca tipe apa adanya dan memberi peringatan `csv_integer_low_cardinality` untuk kolom integer dengan ≤ 20 nilai unik; E4 memakai Parquet bertipe eksplisit ([ADR 0014](decisions/0014-phase-5-e4-dan-holdout.md)) | BR-10, BR-14, BR-16 | — |
| 13 | **Ditutup [K] (G9-21, 09/12/2026):** pergeseran level memakai metode satu titik; banyak titik hanya lewat versi aturan baru | BR-92 | — |
| 14 | Nilai parameter usulan BR-90–BR-95 (panjang minimal, *w*, ambang 3,5, jumlah wilayah, jendela 8 periode) ditinjau dengan data uji coba | BR-90–BR-95 | G10 |
| 15 | **Ditutup [K] (G9-26, 09/12/2026):** nilai titik yang ditandai tidak disimpan; hanya jenis, periode, dan skor (AC-6) | BR-97 | — |
