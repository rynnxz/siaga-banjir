PROYEK: "Peta Banjir Medan" — web app peta 3D/2D multi-device (mobile, desktop, tablet) untuk lomba. UI mengikuti README §2b dan screenshot di docs/ref/.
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

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
