# Peta Banjir Medan

Seberapa rawan banjir kelurahan tempat kamu tinggal, dan apa yang perlu disiapkan? Peta ini menjawabnya untuk 151 kelurahan di Kota Medan, dengan pratinjau Medan dan sekitarnya (Deli Serdang, Binjai) serta 33 kabupaten/kota di Sumatera Utara.

Cari kelurahanmu atau ketuk kotak segi enam di peta. Makin gelap warnanya, makin rawan. Panel yang terbuka menunjukkan skor 0–100, alasan di balik skor itu, dan langkah yang bisa dilakukan.

> Skor di sini bersifat indikatif dan disusun dari data terbuka. Ini bukan peringatan dini resmi. Dalam keadaan darurat, hubungi 112 atau ikuti BMKG dan [BPBD Kota Medan](https://bpbd.medan.go.id/).

## Isi aplikasi

| Halaman | Rute | Isi |
|---|---|---|
| Peta & AI | `/` | Peta 3D/2D skor kerawanan per sel, cuaca 3 hari BMKG, kelembapan tanah Open-Meteo, simulator hujan/drainase, dan tanya-jawab berbasis data |
| Analitik & ML | `/riwayat` | 134 kejadian banjir 2020–2026 (67 di Kota Medan), pola bulanan, tiga temuan, dua rekomendasi, perbandingan model, ekspor CSV |
| Data & Metode | `/referensi` | Masalah, tujuan, 18 sumber data, rumus skor, validasi, keterbatasan, privasi |

Fitur tanya-jawab memakai Gemini bila `GEMINI_API_KEY` terpasang. Tanpa kunci, jawaban disusun langsung dari data lokal, jadi halaman tetap berfungsi.

## Cara skor dihitung

Setiap sel heksagon (H3 resolusi 9, sekitar 0,1 km²) diberi tujuh faktor fisik: ketinggian relatif terhadap saluran terdekat (HAND), jarak ke sungai, cekungan dan indeks kebasahan (TWI) dari DEM 30 m, persentase permukaan kedap air dari ESA WorldCover 10 m, kepadatan bangunan, dan kelandaian. Skor dasar lalu dikalikan faktor cuaca saat ini (hujan dan kelembapan tanah).

Untuk menguji apakah faktor tersebut memang membedakan wilayah yang pernah banjir, tiga model dibandingkan pada 2.269 sel Kota Medan (640 pernah terdampak). Model hanya diberi enam fitur fisik, tanpa data kejadian, supaya tidak "menyontek" label.

| Model | ROC-AUC (5-fold) | Uji per wilayah (GroupKFold) | Uji waktu 2025–2026 |
|---|---:|---:|---:|
| Bobot hipotesis | 0,573 ± 0,030 | 0,574 | 0,587 |
| Logistic Regression | 0,654 ± 0,039 | 0,614 | 0,655 |
| Random Forest | 0,751 ± 0,037 | 0,655 | 0,693 |

Angka lengkap ada di [`data/calibration_metrics.json`](./data/calibration_metrics.json).

Keterbatasan:
1. DEM 30 m belum menangkap gorong-gorong dan parit tertutup.
2. Kejadian banjir tercatat per kelurahan, bukan per titik. Turunnya ROC-AUC dari 0,751 ke 0,655 saat diuji per wilayah menunjukkan sel yang bertetangga saling mirip, sehingga angka 0,751 terlalu optimistis.
3. Cakupan Sumatera Utara dan Medan-sekitarnya masih tahap pratinjau.

## Menjalankan

```bash
npm install
npm run dev          # http://localhost:3000
```

Variabel lingkungan bersifat opsional (salin `.env.example` ke `.env.local`): `GEMINI_API_KEY`, `GEMINI_MODEL`, serta kunci Supabase untuk cache cuaca. Jangan commit kunci.

Pemeriksaan:

```bash
npm run typecheck
npm run lint
npm test             # 10 file, 36 tes
npm run build
```

Membangun ulang data dan model (Python):

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r scripts/requirements.txt
python scripts/build_admin_areas.py         # 21 kecamatan, 151 kelurahan
python scripts/geocode_flood_events.py      # 67 kejadian Kota Medan
python scripts/build_h3_features.py         # 2.269 sel + DEM 30 m
python scripts/fetch_worldcover_mebidang.py # ESA WorldCover 10 m
python scripts/enrich_h3_hydrology.py       # TWI, cekungan, kedap air
python scripts/compute_scores.py --dry-run  # benchmark model + GeoJSON skor
```

## Sumber data dan privasi

Daftar lengkap ada di [`data/sources.csv`](./data/sources.csv) dan halaman `/referensi`.

- Peta dasar: © OpenStreetMap contributors (ODbL) melalui OpenFreeMap.
- Cuaca: BMKG (prakiraan per kelurahan, nowcast Sumut) dan Open-Meteo (CC BY 4.0).
- Elevasi dan tutupan lahan: Copernicus DEM GLO-30, ESA WorldCover 10 m (CC BY 4.0), GADM 4.1, kode wilayah Kemendagri.
- Kejadian banjir: BNPB/DIBI, BPBD Kota Medan, dan liputan media yang dicatat sebagai fakta beserta tautan sumbernya.

Aplikasi tidak memakai akun dan tidak menyimpan data pribadi. Pembatasan permintaan AI memakai hash IP sementara di memori.

## AI & Coding Dashboard Challenge 2026

[Paket pengumpulan versi 14 Desember 2026](pengumpulan/README.md) · [Demo](pengumpulan/DEMO.mp4) · [Tampilan](pengumpulan/TAMPILAN.md)
