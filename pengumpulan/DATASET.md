# Data untuk Siaga Banjir — Kerawanan dan arah aliran permukaan di Medan

Riwayat mencakup 134 catatan kejadian pada 2020–2026 di 30 kabupaten/kota Sumatera Utara. Satu kejadian dihitung per kelurahan dan tanggal. Data memuat lokasi, tanggal, penyebab, dampak dan sumber laporan. Peta detail Medan menggunakan 2.269 sel H3.

Skor mempertimbangkan kondisi fisik dan riwayat. Perbandingan model menggunakan enam fitur fisik, antara lain ketinggian relatif, jarak sungai dan permukaan kedap air. Simulasi menelusuri sel yang berbagi sisi dan memilih tetangga paling rendah. Prakiraan hujan dicocokkan dengan kode kelurahan BMKG.

- [Katalog sumber dan atribusi](https://github.com/rynnxz/siaga-banjir/blob/main/data/sources.csv)
- [Riwayat Medan](https://github.com/rynnxz/siaga-banjir/blob/main/data/flood_events.csv)
- [Riwayat wilayah lain](https://github.com/rynnxz/siaga-banjir/blob/main/data/sumut_flood_events.csv)
- [Fitur fisik Medan](https://github.com/rynnxz/siaga-banjir/blob/main/data/h3_features.csv)
- [Validasi model](https://github.com/rynnxz/siaga-banjir/blob/main/data/calibration_metrics.json)
- [Penelusuran sel](https://github.com/rynnxz/siaga-banjir/blob/main/src/lib/map/surfaceFlow.ts)
- [BMKG](https://www.bmkg.go.id/data/prakiraan-cuaca)
- [Open-Meteo](https://open-meteo.com/)
- [OpenStreetMap](https://www.openstreetmap.org/copyright)

Animasi mengilustrasikan urutan aliran permukaan. Drainase, rembesan, luas, kedalaman dan waktu tiba banjir belum dihitung. Ikuti peringatan resmi BMKG dan BPBD.
