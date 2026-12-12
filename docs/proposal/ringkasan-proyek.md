# RINGKASAN PROYEK: PETA BANJIR MEDAN

> **Format PDF Final (Guidebook Hal. 11)**: Ukuran **A4**, font **Times New Roman 12 pt**, spasi **1,5**, maksimal **3 halaman** (`RINGKASAN_NamaTim_NamaKampus.pdf`). Versi siap cetak PDF tersedia di [`RINGKASAN_A4_SIAP_PDF.html`](./RINGKASAN_A4_SIAP_PDF.html).

- **Judul Karya**: Peta Banjir Medan: Dashboard 3D/2D Open Data, Pelaporan Warga Berfoto, Analitik Riwayat, dan Flood Score H3 Terkalibrasi
- **Nama Tim / Anggota**: `[Isi Nama Tim - Ketua & Anggota]`
- **Perguruan Tinggi**: `[Isi Nama Universitas / Politeknik]`
- **URL Dashboard Publik**: `[Isi URL Produksi Vercel]` · **Repo**: `https://github.com/rynnxz/siaga-banjir`

## 1. Permasalahan & Tujuan Analisis
Kota Medan (21 kecamatan, 151 kelurahan) berulang kali dilanda banjir luapan DAS Deli, Babura, Belawan, dan Percut serta banjir rob pesisir Belawan–Marelan. Namun rekap historis, peringatan cuaca BMKG, elevasi DEM, dan kondisi genangan jalan masih terpisah tanpa peta terbuka. **Peta Banjir Medan** (+ *Pratinjau Sumut beta*) menjawab dua pertanyaan utama: (1) kelurahan dan bulan mana yang paling sering terdampak (2020–2026)? (2) seberapa andal skor kerawanan H3 berbasis open data memetakan risiko sekaligus memfasilitasi pelaporan warga anonim secara cepat?

## 2. Dataset & Kualitas Data (18 Sumber Terverifikasi)
Seluruh 18 sumber terbuka teraudit di `/referensi`: (a) batas Kemendagri `12.71.*` 21 kecamatan & 151 kelurahan Medan + 33 Kab/Kota Sumut (GADM 4.1 + `cahyadsn/wilayah`, 0 unmatched); (b) **67 kejadian unik Kota Medan** + 32 kejadian *Pratinjau Sumut (beta)* (2020–2026) dari BPBD, BNPB/DIBI, serta fakta terstruktur + `source_url` dari 8 media (tanpa menyalin teks berita), dengan definisi baku **1 kejadian = kombinasi unik (kelurahan, tanggal WIB)**; (c) **Copernicus DEM GLO-30 (30 m)**, 280 segmen sungai & 1.857 arteri OSM pada **2.269 sel H3 res-9** (~0,1 km²); (d) API Prakiraan 3 Hari BMKG (cache 3 jam), RSS Nowcast Sumut terfilter ketat, dan Open-Meteo (CC BY 4.0). Laporan warga mewajibkan foto WebP <500 KB tanpa EXIF, cek duplikasi 64-bit dHash, tanpa akun/PII (UU PDP), dan auto-expire 24 jam.

## 3. Metodologi Flood Score H3 & Validasi Jujur
Skor 0–100 per sel H3 dapat diaudit lewat panel *"Kenapa Skor Ini?"*: `base = 0,60×static + 0,40×history` (`static`: 30% HAND DEM 30 m, 20% jarak sungai OSM, 10% kepadatan bangunan, 10% lereng; `history`: kerapatan kejadian decay 5 tahun), dikali pengali live hujan 3–6 jam dan laporan radius 500 m. Validasi regresi logistik (*5-fold StratifiedKFold* tanpa data leakage) mencatat secara transparan: **ROC-AUC hipotesis fisik = 0,541**, **5-fold CV = 0,609 ± 0,039**, dan **uji temporal 2025–2026 = 0,730** (koridor rawan BPBD rata-rata **50,4** vs wilayah lain **43,8**). Keterbatasan dicatat jujur: DEM 30 m belum menangkap drainase mikro dan label riwayat berbasis centroid kelurahan; skor berlabel **"indikatif, bukan peringatan resmi"**.

## 4. Produk 3 Halaman & Visualisasi Utama
- **Halaman 1 — Peta 3D/2D & Lapor (`/`)**: Bangunan 3D OSM gratis (OpenFreeMap, 0 `tile.openstreetmap.org`, auto-2D pada perangkat lambat), cari 151 kelurahan (sync `adm4` cuaca), layer H3 lazy-fetch, blok biru 3D (×8 skala vertikal dilebihkan), alur lapor **≤4 ketukan** (foto → tinggi air → kirim) + Bagikan WA + aturan surut ≥2 suara/foto bukti, serta modal Cuaca, Paspor 0/6, Rute Aman Valhalla (manual + cache 10 mnt), dan Simulasi DEM 30 m.
- **Halaman 2 — Analitik Riwayat & Instansi (`/riwayat`)**: Filter sinkron, 4 KPI, 3 Insight & 2 Rekomendasi terbuka langsung, 4 grafik ECharts (bulanan, tahunan, peringkat kecamatan, **Matriks Panas 21×12** + PNG), peta koroplet, ekspor CSV, serta sub-tab **Untuk Instansi** (Top-10 Medan, Cetak/PDF, draf laporan resmi & kanal 112/`.go.id`).
- **Halaman 3 — Data, Metodologi & Sumber (`/referensi`)**: Ringkasan masalah/tujuan, validasi ROC-AUC jujur, katalog 18 sumber, akses darurat 112, dan privasi UU PDP. Teruji **57/57 tes** & Lighthouse Mobile **A11y/BP/SEO 100/100/100**.

## 5. Insight Utama (3) & Rekomendasi Berbasis Data (2)
1. **Puncak Musiman Tajam**: **79% (53/67)** kejadian Medan terjadi pada Oktober–Desember dengan puncak **November (37 kejadian)**.
2. **Konsentrasi Spasial Tinggi**: **61% kejadian** terkonsentrasi di 10 kelurahan teratas (Aur 8, Gedung Johor 7, Sei Mati 4, Belawan I 4, Beringin 4).
3. **Dua Mekanisme Berbeda**: Maimun–Johor–Sunggal didominasi luapan DAS Deli/Babura/Sunggal, sedangkan Belawan–Marelan–Labuhan dipicu rob pesisir (<5 m).
4. **Rekomendasi 1 (Pra-Oktober)**: Prioritaskan pengerukan drainase, pompa bergerak, dan papan ukur air di 10 kelurahan teratas sebelum Oktober, dibedakan antara normalisasi DAS dan pintu klep rob pesisir.
5. **Rekomendasi 2 (Posko BPBD & Warga)**: Integrasikan laporan berfoto bebas EXIF (blok koridor jalan 3D 24 jam) dan rekap `Untuk Instansi` untuk pemetaan ruas putus cepat menuju kanal resmi 112 dan `bpbd.medan.go.id`.

## 6. Tools & Lampiran 2: AI Assistance Disclosure
**Tools**: Next.js 16 (TypeScript), Tailwind v4, MapLibre GL v6 + OpenFreeMap, Terra Draw, Turf.js, ECharts v6, Valhalla, Supabase (PostGIS/RLS/Realtime), Python (`h3`, `rasterio`, `scikit-learn`), Vitest, Vercel.

| No. | Tools AI | Tujuan penggunaan | Bagian karya yang terkait |
|---|---|---|---|
| 1 | Antigravity AI Coding Assistant | Membantu arsitektur, skema PostGIS/RLS, kode 3 halaman web, optimasi performa, dan pengujian otomatis (seluruh keputusan, audit, dan data diverifikasi tim). | Halaman `/`, `/riwayat`, `/referensi`, migrasi SQL, API/Edge Functions, 57 unit & smoke test |
| 2 | Antigravity AI Coding Assistant | Membantu skrip Python ekstraksi Copernicus DEM 30 m, grid H3 res-9, dan kalibrasi regresi logistik tanpa data leakage (nol data fiktif). | `build_h3_features.py`, `compute_scores.py`, `calibration_metrics.json`, panel Skor H3 |
| 3 | AI Image Generator (Antigravity) | Menghasilkan draf ilustrasi logo maskot tetes air + Istana Maimun sesuai palet tim, lalu diseleksi dan dikompres ke WebP 3,6 KB. | `logo-siaga-medan.webp`, `MascotLogo`, ikon PWA |
