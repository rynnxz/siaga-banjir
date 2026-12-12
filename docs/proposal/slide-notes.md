# Catatan Dek Presentasi Final — 7 Slide (5 Menit Paparan + 3 Menit Demo Live)

> Format Final Guidebook Hal. 8: **5 menit presentasi + 3 menit demo produk + 5 menit tanya jawab (Total 13 menit)** · Nilai akhir = `70% karya + 30% final`.

## Slide 1 (0:00–0:35) | Sampul & Identitas
- **Judul**: **Peta Banjir Medan** (+ Pratinjau Sumut beta) — 3 halaman inti, 100% open data, non-komersial.
- **Kaitkan langsung ke tema lomba**: *"From Data to Insight, From Insight to Solution"*.

## Slide 2 (0:35–1:20) | Permasalahan & Tujuan Analisis (Relevansi 10%)
- **Masalah**: Banjir DAS Deli/Babura/Belawan dan rob Belawan–Marelan berulang tiap tahun, tetapi riwayat BPBD, cuaca BMKG, DEM, dan genangan jalan terpisah.
- **2 Pertanyaan Analisis**: (1) Kelurahan & bulan mana paling berulang (2020–2026)? (2) Seberapa andal skor fisik H3 30 m memetakan kerawanan secara jujur dan dapat diaudit?

## Slide 3 (1:20–2:10) | 18 Sumber Terbuka & Kualitas Data (Kualitas Data 15%)
- 151/151 kelurahan Medan (`12.71.*`), **67 kejadian unik Medan** + 32 Pratinjau Sumut (beta), Copernicus DEM GLO-30 (30 m), 280 sungai & 1.857 arteri OSM, BMKG 3 hari + Nowcast Sumut terfilter ketat, Open-Meteo CC BY 4.0.
- Patuh hukum & privasi: 0 `tile.openstreetmap.org`, nol salin teks berita, foto wajib WebP <500 KB tanpa EXIF, tanpa akun/PII (UU PDP), **57/57 tes lulus**, Lighthouse Mobile **A11y/BP/SEO 100/100/100**.

## Slide 4 (2:10–3:10) | Metodologi Flood Score H3 & Validasi Jujur (Analisis 20%)
- Rumus 5 faktor terbuka pada **2.269 sel H3 res-9** (`0,60×static + 0,40×history`, dikali sinyal live).
- **3 Angka ROC-AUC Jujur**: hipotesis fisik **`0,541`**, 5-fold CV **`0,609 ± 0,039`**, uji temporal 2025–2026 **`0,730`**; sanity check BPBD **`50,4`** vs **`43,8`**.
- **Keterbatasan Jujur**: DEM 30 m (saluran drainase mikro belum tertangkap), label riwayat berbasis centroid kelurahan, skor bersifat **indikatif, bukan peringatan resmi**.

## Slide 5 (3:10–4:10) | 3 Insight Utama & 2 Rekomendasi Aksi (Insight & Rekomendasi 15%)
- **3 Insight**: (1) **79% (53/67)** jatuh di Okt–Des, puncak **November (37)**; (2) **61%** terkonsentrasi di Top-10 kelurahan (Aur 8, Gedung Johor 7, Sei Mati 4, Belawan I 4, Beringin 4); (3) 2 mekanisme berbeda: luapan DAS vs rob pesisir `<5 m`.
- **2 Rekomendasi**: (1) Intervensi pra-Oktober terfokus di Top-10 (normalisasi DAS vs pintu klep rob); (2) Integrasi laporan warga berfoto bebas EXIF (blok 3D 24 jam) & rekap `Untuk Instansi` menuju 112 & `bpbd.medan.go.id`.

## Slide 6 (4:10–4:45) | Arsitektur 3 Halaman & Pengantar Demo Live (Produk & Visualisasi 30%)
- **3 Halaman Inti** (maks 1 tap pindah tab): **1. Peta (`/`)** · **2. Riwayat & Instansi (`/riwayat`)** · **3. Data & Info (`/referensi`)**.
- Lanjut **Demo Live 3 Menit** mengikuti 3 babak di [`docs/proposal/demo-script.md`](./demo-script.md).

## Slide 7 (4:45–5:00 / Penutup Q&A) | Kepatuhan, Batasan & Penutup
- Siap menjawab pertanyaan juri soal metodologi H3, validasi ROC-AUC, anti-spam laporan anonim (Turnstile fail-closed, konsensus surut ≥2 suara/foto bukti, EXIF=0), dan rencana sensor TMA bersama BPBD Medan.
