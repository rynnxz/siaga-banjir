# Siaga Banjir — Kerawanan dan arah aliran permukaan di Medan

## Presentasi 5 menit

**0.00–0.45 · Siapa yang menghadapi masalah ini?** Warga perlu memahami mengapa lokasi berdekatan dapat memiliki tingkat kerawanan berbeda. Di mana kejadian sering tercatat, kapan konsentrasinya meningkat, dan ke arah mana limpasan mungkin bergerak mengikuti ketinggian tanah?

**0.45–2.00 · Data dan keputusan analisis.** Riwayat mencakup 134 catatan kejadian pada 2020–2026 di 30 kabupaten/kota Sumatera Utara. Satu kejadian dihitung per kelurahan dan tanggal. Data memuat lokasi, tanggal, penyebab, dampak dan sumber laporan. Peta detail Medan menggunakan 2.269 sel H3.

Skor mempertimbangkan kondisi fisik dan riwayat. Perbandingan model menggunakan enam fitur fisik, antara lain ketinggian relatif, jarak sungai dan permukaan kedap air. Simulasi menelusuri sel yang berbagi sisi dan memilih tetangga paling rendah. Prakiraan hujan dicocokkan dengan kode kelurahan BMKG.

**2.00–4.00 · Tunjukkan angka pada grafik.**

1. Sebanyak 105 dari 134 kejadian tercatat pada Oktober–Desember (78%). November menyumbang 73 catatan.
2. Kota Medan menyumbang 67 catatan. Medan Maimun mencatat 18 kejadian. Perbedaan cakupan pelaporan dapat memengaruhi peringkat.
3. ROC-AUC Random Forest turun dari 0,751 dalam validasi acak menjadi 0,655 saat wilayah dipisahkan. Kinerja pada lokasi baru lebih terbatas.

**4.00–5.00 · Keputusan yang bisa diambil.**

1. Prioritaskan pemeriksaan saluran dan kesiapan posko sebelum Oktober. Cocokkan daftar lokasi dengan laporan BPBD terbaru.
2. Gunakan jalur contoh untuk menentukan titik survei lapangan. Periksa saluran, tanggul dan kondisi setempat sebelum menyusun tindakan.

## Demo langsung 3 menit

**0.00–0.40.** Peta menampilkan kerawanan pada sel di Kota Medan.

**0.40–1.40.** Putar aliran dari Pahlawan (25,5 m) ke Tegalrejo (17,6 m) melalui enam titik contoh. Ketuk satu sel untuk menelusuri faktor yang membentuk skor.

**1.40–2.30.** Riwayat memperlihatkan puncak November dan filter wilayah. Diagram batang membandingkan tiga metode dan kontribusi fitur.

**2.30–3.00.** Animasi mengilustrasikan urutan aliran permukaan. Drainase, rembesan, luas, kedalaman dan waktu tiba banjir belum dihitung. Ikuti peringatan resmi BMKG dan BPBD.

## Tanya jawab 5 menit

**Mengapa memilih metode ini?** Uji per wilayah mengurangi pengaruh kemiripan sel berdekatan dalam data latih dan data uji.

**Apa yang paling mungkin membuat kesimpulan keliru?** Animasi mengilustrasikan urutan aliran permukaan. Drainase, rembesan, luas, kedalaman dan waktu tiba banjir belum dihitung. Ikuti peringatan resmi BMKG dan BPBD.

**Bagaimana juri dapat menguji hasilnya?** Pilih semua tahun dan wilayah. Periksa 105 / 134 = 78,4% serta perbedaan antara skor kerawanan dan prakiraan hujan.

**Apa peran AI?** Gunakan [tabel pengungkapan](AI_DISCLOSURE.md) dan tunjukkan bagian kode yang benar-benar dikuasai tim.
