# 🤖 AGENT_PROMPTS.md — Alur kerja AI agent: **Plan dulu → setuju → bangun bertahap**

Tujuan: terarah, hemat token, hasil bagus. Pakai di Antigravity / Claude Code / Cursor.

## Cara pakai (urutan)
1. Taruh `README.md`, `DATA_SOURCES.md`, `AGENT_PROMPTS.md` + **3 screenshot referensi** di repo (`/docs/ref/`).
2. Tempel **§1 Master Context** ke `AGENTS.md` / `CLAUDE.md`.
3. Jalankan **§2 Prompt Planning** → agent hanya menulis rencana, lalu **BERHENTI**. Kamu baca & setujui.
4. Berikan akses Supabase (**§3**).
5. Jalankan prompt fase satu per satu (**§4**). Tiap fase: *kerjakan → verifikasi → update PROGRESS.md → berhenti & lapor ≤10 baris*.

## 1. Master Context (tempel di AGENTS.md)
```
PROYEK: "Peta Banjir Medan" — web app peta 3D/2D mobile-first untuk lomba. UI mengikuti README §2b dan screenshot di docs/ref/.
STACK: Next.js (App Router, TS), Tailwind, MapLibre GL JS + PMTiles, Terra Draw (gambar titik/garis/poligon), Turf.js, Supabase (Postgres+PostGIS, Storage, Auth, RLS, Edge Functions), Python jobs (geopandas, rasterio, h3) via GitHub Actions, ECharts/Recharts. Semua gratis/open data.

ATURAN KERJA
1. PLAN-FIRST: jangan menulis kode fitur sebelum docs/PLAN.md disetujui. Satu fase per giliran, lalu berhenti.
2. HEMAT TOKEN: jangan baca ulang seluruh README tiap giliran — baca docs/PROGRESS.md + bagian README yang relevan saja. Jangan menulis ulang file besar; pakai edit kecil. Jangan cetak data/log panjang (cukup jumlah baris & 5 contoh). Jawaban akhir ≤10 baris.
3. PRODUK: foto laporan WAJIB; banjir bisa titik/garis/area; area & garis tampil sebagai blok biru 3D (tinggi = kedalaman × eksagerasi, beri catatan "skala vertikal dilebihkan"); halaman Riwayat (per kecamatan/kelurahan, per bulan & tahun) + halaman Referensi (chip sumber di tiap kartu).
4. DATA: jangan mengarang data/URL/angka. Sumber tak terjangkau → tulis TODO & lapor. Jangan simpan teks artikel berita, hanya fakta terstruktur + source_url. Hormati robots.txt/ToS.
5. LEGAL/ETIKA: atribusi OSM (ODbL), BMKG, Open-Meteo wajib tampil. Skor banjir = indikatif, tampilkan disclaimer. Tanpa data pribadi; hapus EXIF foto; jangan simpan IP mentah.
6. TILE: jangan pakai tile.openstreetmap.org di produksi (pakai PMTiles/OpenFreeMap).
7. RAHASIA: kunci hanya dari .env.local (gitignored). Jangan pernah print/commit/log kunci. SUPABASE_SERVICE_ROLE_KEY hanya dipakai di script server/job lokal — tidak pernah di kode klien.
8. DEFINISI: 1 "kejadian banjir" = kombinasi unik (kelurahan, tanggal).
9. Setiap fase: update docs/PROGRESS.md (apa selesai, keputusan, TODO) dan centang tugas di docs/PLAN.md.
```

## 2. Prompt Planning (jalankan PERTAMA — lalu berhenti)
```
Baca README.md (terutama §2b, §3, §6, §7) dan lihat screenshot di docs/ref/. JANGAN menulis kode fitur.
Buat 3 file:
1) docs/PLAN.md — pecah fase P,0–6 menjadi tugas kecil ber-ID (mis. F2-04), tiap tugas: tujuan, file yang disentuh, kriteria selesai (testable), estimasi ukuran (S/M/L), dependensi. Sertakan struktur folder usulan, daftar library final (+alasan), dan 8 risiko teratas + mitigasi.
2) docs/DECISIONS.md — keputusan teknis yang perlu persetujuanku (maks 8, tiap satu beri rekomendasi + alasan 1 kalimat), mis. hosting PMTiles, library gambar (Terra Draw vs maplibre-gl-draw), skema kedalaman→meter, cara buffer garis.
3) docs/PROGRESS.md — template kosong (Selesai / Sedang / Blokir / Keputusan).
Di akhir, tulis "RINGKASAN UNTUK DISETUJUI" ≤15 baris dan tanyakan max 5 pertanyaan terbuka. Lalu BERHENTI menunggu persetujuan.
```

## 3. Serah-terima Supabase (aman & hemat token)
Beri ke agent: **Project URL**, **anon key** (aman di klien karena dilindungi RLS), dan **project ref**. **service_role key** hanya di `.env.local` lokal — *jangan ditempel ke chat*. Putar (rotate) kunci setelah lomba atau jika sempat bocor.
```
# .env.example (commit) — isi nilai asli di .env.local (JANGAN commit)
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # server/job saja
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=
```
```
Prompt: "Supabase sudah siap (nilai ada di .env.local). Buat supabase/migrations/0001_init.sql dari README §6 (idempoten, urut), policy RLS, bucket 'report-photos', dan scripts/seed_flood_events.py yang meng-UPSERT (aman dijalankan berulang) dari data/flood_events.csv + admin_areas. Setelah jalan, lapor HANYA jumlah baris per tabel dan 5 contoh baris. Jangan menampilkan isi .env."
```

## 4. Prompt per fase (setelah PLAN disetujui)
**Fase 0 — Data**
```
Kerjakan fase 0 sesuai docs/PLAN.md. Unduh sumber di DATA_SOURCES.md §F, bangun data/flood_events.csv (seed riwayat + kolom confidence, source_url), unduh batas kecamatan/kelurahan Medan → data/admin_areas.geojson, catat semua unduhan ke tabel sources. Cek apakah sumber 🔶 masih hidup & laporkan. Berhenti, lapor ≤10 baris.
```
**Fase 1 — UI peta (tiru screenshot)**
```
Kerjakan fase 1: halaman peta sesuai README §2b + screenshot docs/ref/. Wajib ada: kartu logo kiri-atas, tombol 3D/2D & lokasi kanan-atas, kartu Paspor Pelapor (lencana 0/6), banner kertas sobek, marker lingkaran berisi foto + lencana nomor + marker terdekat membesar dengan pil putih, label jalan mengikuti jalan, garis rute amber, dua CTA bawah (hijau tua & amber "Lapor Banjir"), bottom-nav pil biru (Peta·Riwayat·Cuaca·Referensi·Lencana), atribusi. Pakai data dummy dulu. Token desain dari §2b. Uji di viewport 390×844 & 360×740. Lapor + screenshot hasil.
```
**Fase 2 — Laporan & visual banjir**
```
Kerjakan fase 2: alur lapor 4 langkah (Foto → Gambar lokasi titik/garis/area → Tinggi air → Kirim). Foto WAJIB (1–3, kompres <500 KB, baca EXIF lalu hapus, cek jarak ke pin ≤300 m, pHash duplikat). Hitung length_m/area_m2 di server (PostGIS), buffer garis ±4 m → flood_geom. Render: titik=chip, garis=koridor biru 3D + label "± N m", area=blok biru 3D + label luas; gradien warna per level; gabungkan genangan yang bersinggungan. Edge Function: Turnstile + rate-limit; status pending→active→receded→expired. Tombol "Saya juga lihat" / "Sudah surut". Tes RLS & validasi. Lapor ≤10 baris.
```
**Fase 3 — Riwayat & Referensi & Cuaca**
```
Kerjakan fase 3: (a) Halaman Riwayat sesuai README §2b: filter, KPI, grafik kejadian per bulan, per tahun, peringkat kecamatan, matriks panas kecamatan×bulan, peta koroplet kecamatan↔kelurahan, linimasa, ekspor CSV; pakai view v_incidents_month/year. Tampilkan definisi "1 kejadian" & catatan "kejadian tercatat". (b) Halaman Referensi dari tabel sources (logo, lisensi, jumlah catatan, tanggal diperbarui) + chip sumber di semua kartu. (c) Cuaca: prakiraan BMKG per kelurahan lewat Edge Function (cache 3 jam, atribusi) + banner nowcast. Lapor ≤10 baris.
```
**Fase 4 — Flood Score**
```
Kerjakan fase 4: scripts/compute_scores.py (fitur H3 res-9: relatif elevasi DEM, jarak sungai OSM, kepadatan bangunan, kerapatan historis ber-decay; rumus README §5; bobot di config.yaml) → cell_scores. Kalibrasi regresi logistik (titik riwayat vs titik acak kering), simpan koefisien & AUC. UI: klik sel → panel "Kenapa skor ini?" (kontribusi tiap faktor) + disclaimer. Jangan klaim akurasi tanpa angka.
```
**Fase 5 — Polish**
```
Kerjakan fase 5: lencana kontribusi (ala ePaspor), PWA offline dasar, web push per kelurahan, dashboard Top-10 titik berulang, performa (cluster marker, lazy chart). Opsional di /labs: rute hindari banjir (Valhalla exclude_polygons dari laporan aktif).
```

## 5. Prompt riset (agent dengan akses web)
```
Cari & verifikasi (URL + tanggal akses): (1) ekspor DIBI BNPB Kota Medan masih ada & sampai tahun berapa; (2) endpoint CAP/nowcast BMKG Sumut; (3) layer InaRISK banjir via ArcGIS REST masih aktif; (4) kanal resmi pelaporan banjir Pemko Medan & Pemprovsu; (5) kejadian banjir Medan 2015–2026 dari BPBD/BNPB/berita kredibel; (6) batas kecamatan & kelurahan Medan (OSM admin_level / BPS) beserta kodenya. Keluaran: tabel markdown + CSV flood_events (confidence 1–3). Jangan menyalin teks artikel.
```

## 6. Prompt proposal lomba
```
Dari README & docs/PROGRESS.md buat outline proposal: masalah, solusi, fitur (demo: lapor foto → blok biru 3D → riwayat per kecamatan), arsitektur, metodologi skor + validasi (AUC), dampak, rencana kolaborasi BPBD/Pemko, keberlanjutan (free tier), roadmap. Pakai hanya angka yang tercatat di repo.
```
