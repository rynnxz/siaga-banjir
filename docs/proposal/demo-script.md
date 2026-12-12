# Skrip Demo 3 Babak — Peta Banjir Medan (≤ 3 Menit)

> **Aturan navigasi demo**: Seluruh alur hanya memakai **3 tab inti** (`Peta & AI · Analitik & ML · Data & Metode`) dengan **maksimal 1 tap pindah tab** antar babak. Tanpa alur lapor warga, tanpa login, dan tanpa ketergantungan Turnstile.
> **Persiapan sebelum merekam**: Buka URL produksi Vercel (atau build lokal `http://localhost:3000`) pada viewport **Desktop (`1440×900`)** lalu tutup dengan cuplikan **Mobile (`390×844`)**. Pastikan koneksi internet aktif untuk tile OpenFreeMap & prakiraan BMKG.

---

## Babak 1 (0:00 – 0:55) | Peta Risiko 3D Default H3 + Panel "Kenapa Skor Ini?"
*Lokasi: Tab **Peta & AI** (`/`) — **0 pindah tab***

1. **Buka Peta Risiko 3D Kota Medan**: Tunjukkan kanvas peta 3D penuh (`pitch 60°`, bangunan OSM via OpenFreeMap tanpa `tile.openstreetmap.org`) dengan layer **Skor Kerawanan H3 (0–100, 2.269 sel Medan)** sudah aktif default dan atribusi `© OSM (ODbL) · BMKG · Open-Meteo · Copernicus DEM (ESA/Airbus)`.
2. **Cari 151 Kelurahan & Sinkron Cuaca BMKG**: Ketik `"Aur"` pada kolom pencarian kiri-atas → peta terbang ke **Kel. Aur (Medan Maimun)** sekaligus menyinkronkan kode `adm4` untuk tombol **Cuaca 3 Hari** di dock bawah (klik 1× untuk menampilkan timeline 3 jam BMKG).
3. **Buka Panel "Kenapa Skor Ini?"**: Ketuk 1 sel heksagon H3 di tepi Sungai Deli → tunjukkan:
   - Rincian 5 faktor kontribusi (HAND DEM 30 m, jarak sungai OSM, kepadatan bangunan, kemiringan, riwayat 5 tahun).
   - **Perbandingan 3 Model ML untuk sel ini**: skor fisik Hipotesis, probabilitas **Logistic Regression OOF**, dan probabilitas **Random Forest OOF**.
   - **Validasi Jujur & Batasan**: ROC-AUC CV `0,541` (Hipotesis) · `0,609 ± 0,039` (LogReg) · **`0,716 ± 0,027`** (Random Forest, PR-AUC `0,469`, GroupKFold `0,594`), plus catatan batas Copernicus DEM 30 m & label centroid kelurahan dan disclaimer **"indikatif, bukan peringatan resmi"**.

---

## Babak 2 (0:55 – 1:55) | Simulator What-If 3D + Tanya AI Analis Grounded
*Lokasi: Tetap di Tab **Peta & AI** (`/`) — **0 pindah tab***

1. **Buka Simulator What-If**: Ketuk tombol **Simulator What-If** di dock bawah.
2. **Uji Skenario Badai vs Mitigasi Drainase**:
   - Klik preset **Badai Nov 2024** (`75 mm/jam · Rob +0,9 m`) → ratusan sel H3 langsung muncul sebagai **blok biru 3D** (`skala vertikal dilebihkan ×8`) beserta estimasi luas `km²` dan Top-5 kelurahan terdampak.
   - Geser slider **Intervensi Drainase & Pompa** ke **35%** (atau klik preset **Badai + Mitigasi 35%**) → tunjukkan langsung **delta sel & luas km² yang terselamatkan** dibanding baseline `0%`.
   - Klik **Rob Pesisir** (`20 mm/jam · Rob +1,8 m`) untuk menunjukkan pergeseran genangan ke pesisir rendah Medan Belawan–Marelan.
3. **Buka Tanya AI Analis**: Ketuk tombol amber **Tanya AI** (atau klik *"Analisis Skenario di AI"* dari drawer What-If).
   - Klik 1 tombol cepat juri, mis. **"Jelaskan performa model ML & batasannya"** atau **"Bandingkan risiko DAS Deli vs rob Belawan"** → tunjukkan jawaban terstruktur yang 100% grounded pada JSON data nyata + pil sitasi sumber + label wajib **"Analisis AI berbasis data terbuka · indikatif, bukan peringatan resmi"**.
   - *(Opsional 5 detik)*: Ketik pertanyaan di luar topik (mis. *"Resep nasi goreng"*) untuk membuktikan guardrail penolakan topik off-topic berjalan aktif.

---

## Babak 3 (1:55 – 2:55) | Analitik & Benchmark ML (`/riwayat`) + Data & Metode (`/referensi`) + Mobile
*Navigasi: **1 tap** ke **Analitik & ML**, lalu **1 tap** ke **Data & Metode***

1. **Pindah ke Tab Analitik & ML (1 tap)**: Ketuk **Analitik & ML** (`/riwayat`).
   - Tunjukkan definisi **`1 kejadian = kombinasi unik (kelurahan, tanggal)`**, 4 KPI dari **67 kejadian unik Medan** (+ 32 *Pratinjau Sumut beta*), serta **3 Insight Utama & 2 Rekomendasi Aksi** yang langsung terbuka.
   - Sorot kartu **Perbandingan 3 Model ML & Feature Importance** (2 grafik **ECharts** nyata dari `data/calibration_metrics.json` + tabel audit 8 metrik + tombol unduh PNG).
   - Gulir singkat ke **Matriks Panas 21×12**, peta koroplet interaktif, tombol **Ekspor CSV**, lalu klik sub-tab **Untuk Instansi** (Top-10 Medan, tombol **Cetak / PDF**, draf laporan resmi & kanal `112`/`bpbd.medan.go.id`).
2. **Pindah ke Tab Data & Metode (1 tap)**: Ketuk **Data & Metode** (`/referensi`).
   - Tunjukkan kartu alur **Data → ML (scikit-learn) → AI Grounded**, ringkasan keterbatasan jujur (DEM 30 m, centroid kelurahan, GroupKFold), **18 sumber terbuka terverifikasi**, dan kepatuhan **UU PDP** (nol login/PII, nol IP mentah).
3. **Penutup Mobile (10 detik)**: Tampilkan viewport **Mobile (`390×844`)** — 3 tab bottom-nav rapi (`Peta & AI · Analitik & ML · Data & Metode`) dan seluruh tombol sentuh `≥44 px`.

---

## Ceklis Cepat Sebelum Tampil / Rekam
- [ ] Pastikan layer Skor H3 tampil mulus di 3D (atau auto-2D pada perangkat ringan).
- [ ] Pastikan tidak ada `tile.openstreetmap.org` di tab Network DevTools.
- [ ] Pastikan `POST /api/ai-analyst` merespons cepat (Gemini API bila `GEMINI_API_KEY` diset, atau fallback deterministik grounded).
- [ ] Kalimat penutup 10 detik: *"Peta Banjir Medan menyatukan 18 sumber terbuka, benchmark 3 model ML tanpa data leakage, Simulator What-If 3D, dan AI Analis Grounded — jujur pada batasannya dan siap dipakai BPBD tanpa hambatan login."*
