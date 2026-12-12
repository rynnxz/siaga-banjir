# Skrip Video Demo End-to-End (2 Menit 45 Detik)

> **Persiapan sebelum merekam**: Buka URL produksi Vercel (atau `localhost:3010`) pada Desktop (`1440×900`) dan siapkan 1 contoh foto banjir lokal untuk demo upload.

## 0:00 - 0:35 | Beranda Peta 3D/2D & Timeline Cuaca (`/`)
1. Tunjukkan beranda peta 3D Kota Medan & Sumatera Utara (bangunan 3D OSM, Sungai Deli, blok biru 3D Kampung Aur, maskot Istana Maimun, sidebar navigasi desktop).
2. Klik tombol **Timeline Cuaca** di dock aksi cepat bawah -> tekan **Play** atau geser slider waktu untuk menunjukkan perubahan prakiraan hujan 3 jam BMKG secara real-time.
3. Klik tombol **Skor H3** di dock aksi cepat -> peta langsung menampilkan 2.269 sel heksagon H3 res-9.
4. Klik salah satu sel heksagon dekat Sungai Deli -> panel **"Kenapa Skor Ini?"** terbuka menampilkan rincian 5 faktor (HAND DEM, sungai, kepadatan, datar, riwayat), nilai ROC-AUC (`0,609` CV / `0,730` temporal), dan disclaimer **"Skor indikatif, bukan peringatan resmi"**.

## 0:35 - 1:25 | Kirim Laporan Warga Berfoto -> Blok Biru 3D
1. Klik tombol kuning **Lapor Banjir** -> drawer **Vertical Timeline Stepper** terbuka (4 langkah terhubung).
2. **Langkah 1**: Unggah foto banjir -> tunjukkan badge kompresi WebP `<500 KB` & penghapusan EXIF otomatis.
3. **Langkah 2**: Pilih mode **Garis** -> gambar koridor pendek di ruas jalan Medan -> tunjukkan estimasi panjang (`± N m`) instan.
4. **Langkah 3 & 4**: Pilih kelas kedalaman (mis. `Paha · ~75 cm`), isi nama jalan, klik **Publikasikan Laporan Banjir**.
5. Tunjukkan blok biru 3D langsung muncul di peta, progres kartu **Paspor** naik otomatis, lalu klik **Saya juga lihat** untuk demo verifikasi warga.

## 1:25 - 2:05 | Analitik Riwayat (`/riwayat`) & Cuaca BMKG (`/cuaca`)
1. Klik **Riwayat** di sidebar -> tunjukkan 4 KPI, definisi `1 kejadian = unik (kelurahan, tanggal)`, 4 grafik ECharts (termasuk **Matriks Panas 21×12** + tombol unduh PNG), dan toggle koroplet **21 Kecamatan ↔ 151 Kelurahan**.
2. Ubah filter Tahun ke `2024` -> tunjukkan seluruh KPI, grafik, dan linimasa ber-`SourceChip` ikut berubah sinkron, lalu tunjukkan tombol **Ekspor CSV**.
3. Klik **Cuaca** -> ganti kecamatan/kelurahan untuk menampilkan prakiraan 3 hari BMKG (cache 3 jam), status Nowcast Sumut, tombol **Pantau Notifikasi Kelurahan**, dan grafik hujan 72 jam Open-Meteo.

## 2:05 - 2:45 | Transparansi Referensi, ePaspor & Ringkasan Instansi
1. Klik **Referensi** (`/referensi`) -> tunjukkan seluruh **18 sumber data** beserta hitungan catatan riil, metrik ROC-AUC, dan kebijakan privasi UU PDP.
2. Klik **Lencana** (`/lencana`) -> tunjukkan stempel ePaspor anonim yang baru terbuka tanpa meminta login/data pribadi.
3. Klik **Ringkasan Instansi** (`/pemerintah`) -> tunjukkan Top-10 kelurahan prioritas (`61%` kejadian), pembuat draft laporan resmi siap salin, dan 4 tautan kanal `.go.id` terverifikasi.
4. (Opsional 10 detik terakhir) Tunjukkan tampilan responsif **Mobile (`390×844`)** dengan floating bottom-nav pil biru tua.
