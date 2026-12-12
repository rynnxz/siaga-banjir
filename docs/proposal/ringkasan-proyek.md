# RINGKASAN PROYEK: PETA BANJIR MEDAN & SUMATERA UTARA

> **Petunjuk format PDF final (Guidebook AI & Coding Dashboard Challenge 2026)**: Salin dokumen ini ke Word/Google Docs, atur ukuran **A4**, font **Times New Roman 12 pt**, spasi **1,5**, maksimal **3 halaman**, lalu ekspor sebagai `RINGKASAN_NamaTim_NamaKampus.pdf`.

- **Judul Proyek**: Peta Banjir Medan & Sumut: Dashboard Peta 3D/2D Interaktif, Pelaporan Warga Berfoto, Analitik Riwayat, dan Flood Score H3 Terkalibrasi
- **Nama Tim / Anggota**: `[Isi Nama Tim & Anggota]`
- **Asal Perguruan Tinggi**: `[Isi Nama Kampus]`
- **Tautan Dashboard Publik**: `[Isi URL Vercel setelah deploy]`
- **Repositori**: `https://github.com/rynnxz/siaga-banjir`

---

## 1. Latar Belakang & Permasalahan
Kota Medan dan wilayah Sumatera Utara berulang kali menghadapi banjir sungai (DAS Deli, Babura, Belawan, Percut) serta banjir rob pesisir (Medan Belawan, Marelan, Labuhan). Namun, informasi risiko dan kejadian banjir saat ini tersebar terpisah antara rekap berita, dokumen instansi per kecamatan, dan peringatan cuaca singkat tanpa pemetaan spasial presisi level kelurahan/ruas jalan. Akibatnya, warga kesulitan memantau genangan real-time di sekitar rutenya, sementara perencana sulit melihat pola berulang lintas tahun secara terbuka.

## 2. Sumber Data & Kualitas Data (18 Sumber Terverifikasi)
Seluruh data bersifat terbuka (non-komersial) dan dapat diaudit langsung di halaman `/referensi` dengan tautan sumber asli:
1. **Batas Administratif**: Poligon **21/21 kecamatan & 151/151 kelurahan** Kota Medan berkode Kemendagri `12.71.*` (GADM 4.1 + `cahyadsn/wilayah`, 0 unmatched).
2. **Riwayat Banjir 2020–2026**: **67 kejadian unik** terkurasi (definisi konsisten: `1 kejadian = kombinasi unik (kelurahan, tanggal WIB)`) dari BPBD Kota Medan, BNPB/DIBI, serta fakta terstruktur + `source_url` dari 8 media kredibel (tanpa menyalin teks artikel).
3. **Topografi & Hidrologi**: Tile resmi **Copernicus DEM GLO-30 (30 m)** (`N03_00_E098_00`, rentang elevasi `0,0..75,2 m`), **280 segmen sungai/kanal OSM**, dan **1.857 ruas jalan arteri/kolektor OSM** diekstrak ke **2.269 sel H3 res-9**.
4. **Cuaca & Peringatan Dini**: API Prakiraan Cuaca 3 Hari BMKG (`adm4`, cache server 3 jam agar patuh batas 60 req/mnt), RSS Nowcast BMKG Sumatera Utara (interval 15 mnt), dan Open-Meteo (arsip hujan 4.362 hari 2015–2026 + prakiraan 72 jam).
5. **Laporan Warga Anonim (Live 24 Jam)**: Wajib unggah foto (kompresi WebP `<500 KB`, EXIF GPS dicek lokal ≤300 m lalu **dihapus total via Canvas**, duplikasi dicek dengan 64-bit dHash, tanpa login/PII, auto-expire 24 jam).

## 3. Metodologi, Pemodelan Flood Score v1 & Kalibrasi Ilmiah
Setiap sel H3 res-9 (~0,1 km²) dihitung dengan rumus transparan yang dapat diperiksa pada panel **"Kenapa Skor Ini?"**:
- `static` (60%): `rendah_relatif` (HAND terhadap elevasi sungai dari Copernicus DEM 30 m, 30%), `dekat_sungai` (jarak sungai OSM, 20%), `padat_bangunan` (kepadatan arteri OSM & kekompakan kelurahan, 10%), `datar` (kemiringan 30 m, 10%).
- `history` (40%): kerapatan kejadian 2020–2026 dengan decay eksponensial 5 tahun.
- `live`: pengali `(1 + 0,8 × live)` dari curah hujan 3 jam, prakiraan 6 jam, dan laporan warga aktif radius 500 m.
- **Kalibrasi Tanpa Data Leakage**: Regresi logistik (`5-fold StratifiedKFold`, `StandardScaler`, `class_weight=balanced`) pada 4 fitur fisik murni menghasilkan **ROC-AUC CV = `0,609 ± 0,039`** (mengidentifikasi kedekatan sungai sebagai prediktor fisik paling dominan). Validasi **out-of-time** (melatih riwayat 2020–2024 untuk memprediksi sel banjir 2025–2026) menghasilkan **ROC-AUC = `0,730`**. Rata-rata skor koridor rawan BPBD (Maimun, Belawan, Johor, Sunggal) adalah **`50,4`** dibanding wilayah lain **`43,8`**. Skor diberi label terbuka **"Skor indikatif, bukan peringatan resmi"**.

## 4. Fitur Produk & Visualisasi Multi-Device
- **Peta Interaktif 3D/2D (`/`)**: Bangunan 3D OSM gratis (OpenFreeMap), terkunci ke Sumatera Utara, pencarian cepat 151 kelurahan, blok biru 3D genangan (`kedalaman × 8`, catatan skala vertikal dilebihkan), kontrol kanan atas ringkas (3 ikon + popover layer terklasifikasi 3 kategori & filter status titik), dock bawah 2 aksi unik (`Cuaca` dengan **Timeline Cuaca BMKG interaktif** + `Lapor Banjir` bergaya **vertical timeline stepper** + Terra Draw), dan panel **"Kenapa Skor Ini?"** per sel H3.
- **Analitik Riwayat (`/riwayat`)**: Filter sinkron (tahun, kecamatan, kelurahan, penyebab, sumber), 4 KPI, 4 grafik ECharts + **matriks panas 21×12** dengan ekspor PNG, peta koroplet toggle 21 kecamatan ↔ 151 kelurahan, linimasa ber-`SourceChip`, dan ekspor CSV UTF-8.
- **Labs Spasial (`/labs`), Cuaca (`/cuaca`), Referensi (`/referensi`), ePaspor (`/lencana`) & Instansi (`/pemerintah`)**: Routing hindari banjir Valhalla (`exclude_polygons`, mis. rute aman `4,52 km` menghindari 3 blok genangan vs rute normal `3,14 km` dengan arah bahasa Indonesia), simulator hujan & rob berbasis **Copernicus DEM GLO-30** (`1.172/2.269` sel / `±123,4 km²` pada skenario ekstrem Nov 2024), prakiraan 151 kelurahan + PWA/offline, katalog 18 sumber, 6 lencana anonim, serta ringkasan Top-10 kelurahan berulang + cetak PDF & draft laporan resmi ke kanal `.go.id`.

## 5. Insight Utama (≥3) & Rekomendasi Berbasis Data (≥2)
- **Insight 1 (Puncak Musiman Tajam)**: Dari 67 kejadian unik (2020–2026), **79% (53 kejadian)** terjadi pada Oktober hingga Desember dengan puncak absolut di **November (37 kejadian)**.
- **Insight 2 (Konsentrasi Spasial Tinggi)**: **61% kejadian** terkonsentrasi pada **10 kelurahan teratas** (dipimpin Kel. Aur 8 kejadian, Gedung Johor 7, Sei Mati 4, Belawan I 4, Beringin 4).
- **Insight 3 (Dua Mekanisme Berbeda)**: Medan Maimun–Johor–Sunggal didominasi luapan DAS Deli/Babura/Sunggal (koridor sungai menjadi faktor fisik terkuat dalam regresi logistik), sedangkan Medan Belawan–Marelan–Labuhan didominasi banjir rob pesisir elevasi `<5 m`.
- **Rekomendasi 1 (Kesiapsiagaan Pra-Oktober di 10 Kelurahan Prioritas)**: Fokuskan pengerukan drainase, penempatan pompa bergerak, dan papan ukur tinggi air di Kel. Aur, Gedung Johor, Sei Mati, Belawan I, dan Beringin sebelum puncak Oktober–Desember.
- **Rekomendasi 2 (Adopsi Laporan Berfoto Bebas EXIF & Integrasi Kanal Resmi)**: Memanfaatkan bukti foto terverifikasi komunitas + segmen koridor jalan 3D (24 jam auto-expire) dan draft terstruktur `/pemerintah` untuk mempercepat pemetaan ruas putus lalu lintas di posko BPBD.

## 6. Tools & Lampiran 2: AI Assistance Disclosure
**Stack**: Next.js 16 (App Router, TypeScript), Tailwind CSS v4, MapLibre GL JS v6 + OpenFreeMap, Terra Draw, Turf.js, ECharts v6, Supabase (PostGIS, Storage, RLS, Edge Functions), Python (`h3`, `rasterio`, `shapely`, `scikit-learn`, `pandas`), GitHub Actions, Vercel.

| Tahap / Aktivitas | Alat AI yang Digunakan | Peran AI | Verifikasi & Keputusan Manusia |
|---|---|---|---|
| Perencanaan arsitektur & skema DB | Antigravity AI Coding Assistant | Menyusun draf `PLAN.md`, `DECISIONS.md`, dan migrasi PostGIS/RLS | Meninjau & menyetujui seluruh keputusan teknis (D-01 s.d. D-08), mengganti R2 ke OpenFreeMap gratis |
| Pengembangan UI & komponen web | Antigravity AI Coding Assistant | Implementasi Next.js, MapLibre 3D/2D, ECharts, vertical timeline wizard, `/labs` Valhalla + DEM, PWA | Evaluasi visual langsung di browser, penyederhanaan beranda non-IT, klasifikasi kategori, serta uji 35/35 unit & compliance test |
| Pipeline data & kalibrasi ML | Antigravity AI Coding Assistant | Penulisan skrip akuisisi Copernicus DEM GLO-30, H3 res-9, dan regresi logistik | Memastikan 0 data fiktif, verifikasi sumber resmi 18 katalog, serta validasi ROC-AUC tanpa kebocoran data |
| Aset visual maskot | AI Image Generator (via Antigravity) | Menghasilkan ilustrasi dasar logo maskot tetes air + Istana Maimun | Menentukan prompt/palet warna merek, memangkas & menguji keterbacaan pada ukuran 32px & ikon PWA |
