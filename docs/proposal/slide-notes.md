# Catatan Dek Presentasi Final (5 Menit Paparan + 3 Menit Demo Live)

## Slide 1: Sampul & Masalah (0:00 - 0:45)
- **Visual**: Logo maskot Istana Maimun + screenshot Peta 3D Kota Medan.
- **Pesan kunci**: Banjir Medan berulang setiap tahun (DAS Deli/Babura/Belawan & rob pesisir), namun data riwayat, cuaca BMKG, dan laporan genangan jalan masih terpisah.

## Slide 2: Arsitektur Open Data End-to-End (0:45 - 1:30)
- **Visual**: Diagram alur 18 sumber terbuka (Copernicus DEM 30 m, OSM 280 sungai + 1.857 arteri, 67 kejadian 2020–2026, BMKG 3 hari + Nowcast RSS, Open-Meteo) -> Python H3 + PostGIS -> Next.js + MapLibre 3D/2D.
- **Pesan kunci**: 100% open data, biaya tile Rp 0 (OpenFreeMap), patuh lisensi (OSM ODbL, BMKG, CC BY 4.0) dan privasi UU PDP (tanpa login, EXIF foto dihapus lokal).

## Slide 3: Metodologi Flood Score v1 & Kalibrasi Ilmiah (1:30 - 2:45)
- **Visual**: Rumus 5 faktor H3 res-9 (`2.269` sel Kota Medan) + hasil kalibrasi `data/calibration_metrics.json`.
- **Angka wajib disebut**:
  - **ROC-AUC 5-fold CV fitur fisik (tanpa data leakage)**: **`0,609 ± 0,039`** (kedekatan sungai adalah prediktor fisik terkuat).
  - **Validasi temporal out-of-time (2020–2024 memprediksi 2025–2026)**: **`0,730`**.
  - **Sanity check**: rata-rata skor koridor rawan BPBD **`50,4`** vs kecamatan lain **`43,8`**.
  - **Disclaimer**: Skor indikatif, bukan peringatan resmi pemerintah.

## Slide 4: 3 Insight Utama dari 67 Kejadian Unik (2:45 - 3:45)
- **Visual**: Grafik puncak bulanan + Matriks Panas 21 Kecamatan × 12 Bulan (`/riwayat`).
- **3 Insight**:
  1. **79% kejadian** jatuh pada Oktober–Desember (puncak November: 37 kejadian).
  2. **61% kejadian** terkonsentrasi di Top-10 kelurahan (Aur 8, Gedung Johor 7, Sei Mati 4, Belawan I 4, Beringin 4).
  3. Dua pola berbeda: luapan bantaran Sungai Deli/Babura/Sunggal vs banjir rob pesisir Belawan–Marelan (`<5 m`).

## Slide 5: 2 Rekomendasi & Kesiapan Instansi (3:45 - 4:30)
- **Visual**: Tangkapan layar `/pemerintah` (Top-10 prioritas + pembuat draft laporan resmi) & `/lencana` (ePaspor 6 stempel).
- **2 Rekomendasi**:
  1. Siagakan pompa bergerak & rambu tinggi air di 10 kelurahan prioritas pra-Oktober.
  2. Integrasikan laporan warga berfoto bebas EXIF (blok koridor jalan 3D, auto-expire 24 jam) ke posko BPBD/SP4N-LAPOR!.

## Slide 6: Demo Live (4:30 - 7:30) -> Lihat `docs/proposal/demo-script.md`
## Slide 7: Penutup & Keterbatasan Jujur (7:30 - 8:00)
- Keterbatasan: data historis bergantung laporan publik; InaRISK ArcGIS `:6443` timeout saat audit; solusi bersifat indikatif pendamping peringatan resmi BMKG/BPBD.
