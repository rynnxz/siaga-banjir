# Skrip Video Demo End-to-End (2 Menit 45 Detik)

> **Persiapan sebelum merekam**: Buka URL produksi Vercel (atau `localhost:3010`) pada Desktop (`1440×900`) dan siapkan 1 contoh foto banjir lokal untuk demo upload.

## 0:00 - 0:35 | Beranda Peta 3D/2D, Pencarian Kelurahan & Timeline Cuaca (`/`)
1. Tunjukkan beranda peta 3D Kota Medan & Sumatera Utara yang bersih dan ramah pengguna non-IT (search bar kiri atas + sidebar 3 kategori + kapsul 3 kontrol kanan atas + dock bawah 2 aksi unik).
2. Ketik `"Aur"` di search bar kiri atas untuk terbang ke Kampung Aur, lalu klik tombol **Cuaca** di dock bawah -> tekan **Play** atau geser slider Timeline Cuaca BMKG 3 jam.
3. Klik ikon **Layer** kanan atas -> aktifkan **Skor Kerawanan H3 (0–100)** di kategori `2. Analisis Risiko` -> ketuk 1 sel H3 untuk membuka panel **"Kenapa Skor Ini?"** (rincian 5 faktor, ROC-AUC `0,609` CV / `0,730` temporal, dan disclaimer **"Skor indikatif, bukan peringatan resmi"**).

## 0:35 - 1:20 | Kirim Laporan Warga Berfoto -> Blok Biru 3D
1. Klik tombol kuning **Lapor Banjir** -> drawer **Vertical Timeline Stepper** terbuka (4 langkah terhubung).
2. **Langkah 1**: Unggah foto banjir -> tunjukkan kompresi WebP `<500 KB` & penghapusan EXIF otomatis.
3. **Langkah 2**: Pilih mode **Garis** -> gambar koridor pendek di ruas jalan Medan -> tunjukkan estimasi panjang (`± N m`) instan.
4. **Langkah 3 & 4**: Pilih kelas kedalaman (mis. `Paha · ~75 cm`), isi nama jalan, klik **Publikasikan Laporan Banjir**.
5. Tunjukkan blok biru 3D langsung muncul di peta, lalu klik **Saya juga lihat** untuk demo verifikasi komunitas.

## 1:20 - 2:00 | Analitik Riwayat (`/riwayat`), Labs (`/labs`) & Cuaca BMKG (`/cuaca`)
1. Klik **Riwayat** di sidebar -> tunjukkan 4 KPI, definisi `1 kejadian = unik (kelurahan, tanggal)`, 4 grafik ECharts (termasuk **Matriks Panas 21×12** + unduh PNG), koroplet **21 Kecamatan ↔ 151 Kelurahan**, filter Tahun `2024`, dan ekspor CSV.
2. Klik **Labs** (`/labs`) -> tunjukkan **Rute Aman Valhalla** (garis amber memutar menghindari 3 blok banjir, arah bahasa Indonesia) lalu pindah ke tab **Simulasi DEM 30 m** -> klik preset **Ekstrem Nov 2024** (`1.172/2.269` sel, `±123,4 km²`).
3. Klik **Cuaca** -> tunjukkan prakiraan 3 hari BMKG (cache 3 jam), status Nowcast Sumut, tombol pantau kelurahan favorit, dan grafik hujan 72 jam Open-Meteo.

## 2:00 - 2:45 | Referensi, ePaspor & Ringkasan Instansi
1. Klik **Referensi** (`/referensi`) -> tunjukkan seluruh **18 sumber data**, hitungan catatan riil, metrik ROC-AUC, dan privasi UU PDP.
2. Klik **Lencana** (`/lencana`) -> tunjukkan stempel ePaspor anonim yang baru terbuka tanpa meminta login/data pribadi.
3. Klik **Instansi** (`/pemerintah`) -> tunjukkan Top-10 kelurahan prioritas (`61%` kejadian), tombol **Cetak / PDF**, pembuat draft laporan resmi siap salin, dan 4 tautan kanal `.go.id` terverifikasi.
4. (10 detik terakhir) Tunjukkan tampilan responsif **Mobile (`390×844`)** yang bersih dengan dock 2 aksi & bottom-nav 5 tab.
