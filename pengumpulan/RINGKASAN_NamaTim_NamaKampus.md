# Siaga Banjir — Kerawanan dan arah aliran permukaan di Medan

**Nama tim** [NamaTim]<br>
**Perguruan tinggi** [NamaKampus]

## Masalah dan tujuan

Warga perlu memahami mengapa lokasi berdekatan dapat memiliki tingkat kerawanan berbeda. Di mana kejadian sering tercatat, kapan konsentrasinya meningkat, dan ke arah mana limpasan mungkin bergerak mengikuti ketinggian tanah?

## Data dan metode

Riwayat mencakup 134 catatan kejadian pada 2020–2026 di 30 kabupaten/kota Sumatera Utara. Satu kejadian dihitung per kelurahan dan tanggal. Data memuat lokasi, tanggal, penyebab, dampak dan sumber laporan. Peta detail Medan menggunakan 2.269 sel H3.

Skor mempertimbangkan kondisi fisik dan riwayat. Perbandingan model menggunakan enam fitur fisik, antara lain ketinggian relatif, jarak sungai dan permukaan kedap air. Simulasi menelusuri sel yang berbagi sisi dan memilih tetangga paling rendah. Prakiraan hujan dicocokkan dengan kode kelurahan BMKG.

## Visualisasi utama

Peta menampilkan kerawanan pada sel di Kota Medan. Putar aliran dari Pahlawan (25,5 m) ke Tegalrejo (17,6 m) melalui enam titik contoh. Riwayat memperlihatkan puncak November dan filter wilayah.

**Perangkat yang digunakan.** Next.js, TypeScript, MapLibre GL, ECharts, Python dan scikit-learn.

[Sumber data dan berkas analisis](https://github.com/rynnxz/siaga-banjir/blob/main/pengumpulan/DATASET.md) · [Dashboard](https://siaga-banjir-kappa.vercel.app/)

<!-- halaman -->

## Hasil analisis

1. Sebanyak 105 dari 134 kejadian tercatat pada Oktober–Desember (78%). November menyumbang 73 catatan.
2. Kota Medan menyumbang 67 catatan. Medan Maimun mencatat 18 kejadian. Perbedaan cakupan pelaporan dapat memengaruhi peringkat.
3. ROC-AUC Random Forest turun dari 0,751 dalam validasi acak menjadi 0,655 saat wilayah dipisahkan. Kinerja pada lokasi baru lebih terbatas.

![Putar aliran dari Pahlawan (25,5 m) ke Tegalrejo (17,6 m) melalui enam titik contoh.](gambar/02-aliran.png)

*Putar aliran dari Pahlawan (25,5 m) ke Tegalrejo (17,6 m) melalui enam titik contoh.*

## Rekomendasi

1. Prioritaskan pemeriksaan saluran dan kesiapan posko sebelum Oktober. Cocokkan daftar lokasi dengan laporan BPBD terbaru.
2. Gunakan jalur contoh untuk menentukan titik survei lapangan. Periksa saluran, tanggul dan kondisi setempat sebelum menyusun tindakan.

<!-- halaman -->

## Membaca hasil di dashboard

![Diagram batang membandingkan tiga metode dan kontribusi fitur.](gambar/05-grafik.png)

*Diagram batang membandingkan tiga metode dan kontribusi fitur.*

## Deklarasi penggunaan AI

| No. | Tools AI | Tujuan penggunaan | Bagian karya yang terkait |
|---|---|---|---|
| 1 | Claude | Menyederhanakan bahasa dan menguji antarmuka. | Legenda dan penjelasan skor. |
| 2 | OpenAI Codex | Membantu kode, pemeriksaan dan dokumentasi. | Simulasi aliran, prakiraan, PDF dan demo. |
| 3 | Antigravity | Membantu arsitektur, fitur H3 dan uji model. | Dashboard dan skrip Python. |
| 4 | Gemini dan Image Gen | Menjawab pertanyaan saat layanan aktif dan membuat draf maskot. | Analis opsional dan desain awal. |

[Kode sumber](https://github.com/rynnxz/siaga-banjir/tree/main) · [Video demo](https://github.com/rynnxz/siaga-banjir/blob/main/pengumpulan/DEMO.mp4)
