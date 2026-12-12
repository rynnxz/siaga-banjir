# 📚 DATA_SOURCES.md — Katalog sumber data banjir Medan

Legenda status: ✅ = dicek lewat pencarian web 11 Des 2026 · 🔶 = dari pengetahuan umum, **WAJIB dicek ulang** sebelum dipakai (URL/format bisa berubah).
Catatan: sandbox saya tidak bisa mengakses situs-situs ini langsung (jaringan dibatasi), jadi **scraping/unduh dijalankan di laptop kamu / GitHub Actions**. Skrip contoh ada di bagian akhir.

## A. Peta dasar & bangunan
| # | Sumber | Isi | Akses | Lisensi / catatan | Status |
|---|---|---|---|---|---|
| A1 | OpenStreetMap via **Geofabrik** extract Sumatra | bangunan, jalan, sungai, drainase (`waterway=*`) | unduh `.osm.pbf`, clip bbox Medan (osmium / ogr2ogr) lalu Planetiler → PMTiles | ODbL, wajib atribusi "© OpenStreetMap contributors" | 🔶 |
| A2 | OSM **Overpass API** | query kecil (sungai, drainase, titik) | `overpass-api.de` | jangan query kota besar berulang; cache hasil | 🔶 |
| A3 | Tile vektor | OpenFreeMap / Protomaps / hosting PMTiles sendiri | gratis | jangan pakai `tile.openstreetmap.org` untuk produksi | 🔶 |
| A4b | **Poligon batas kecamatan & kelurahan Medan** (untuk koroplet Riwayat) | OSM `boundary=administrative` (kecamatan ≈ admin_level 6, kelurahan ≈ 7) via Overpass, atau batas BPS/BIG | cocokkan ke kode Kemendagri `12.71.xx[.xxxx]`; ±21 kecamatan, ±151 kelurahan | 🔶 |
| A4 | Batas wilayah kecamatan/kelurahan + kode | `cahyadsn/wilayah` (MIT, rujukan Kepmendagri 2025) | GitHub | kode Medan = `12.71`; kecamatan `12.71.xx`; kelurahan `12.71.xx.xxxx` | ✅ (repo disebut di Apify BMKG actor) / kode 🔶 |

## B. Cuaca & hujan
| # | Sumber | Isi | Akses | Lisensi / limit | Status |
|---|---|---|---|---|---|
| B1 | **BMKG Prakiraan Cuaca** | per kelurahan, 3 hari, per 3 jam, update 2×/hari | `https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4={kode_kelurahan}` | **wajib cantumkan BMKG**; 60 req/menit/IP | ✅ data.bmkg.go.id/prakiraan-cuaca |
| B2 | **BMKG Peringatan Dini / Nowcast** (CAP) | hujan lebat/petir 0–6 jam per kecamatan | halaman `bmkg.go.id/cuaca/peringatan-dini-cuaca/12` (12 = Sumut); feed CAP/RSS di data.bmkg.go.id | atribusi BMKG | ✅ halaman, 🔶 URL feed CAP |
| B3 | **Open-Meteo Forecast + Historical Archive** | hujan per jam, riwayat sejak 1940, tanpa API key | `archive-api.open-meteo.com/v1/archive` | gratis non-komersial ≤10.000 call/hari, CC BY 4.0, cantumkan "Weather data by Open-Meteo.com" | ✅ |
| B4 | **Open-Meteo Flood API (GloFAS)** | debit sungai harian, 5 km | `flood-api.open-meteo.com/v1/flood` | sama seperti B3. **Resolusi kasar**: sungai kecil Medan tidak tertangkap → pakai hanya sebagai konteks | ✅ |
| B5 | NASA **GPM IMERG** / JAXA **GSMaP** / **CHIRPS** | hujan satelit (30 mnt–harian) | perlu akun Earthdata (IMERG) | gratis | 🔶 |

## C. Riwayat & risiko banjir
| # | Sumber | Isi | Akses | Catatan | Status |
|---|---|---|---|---|---|
| C1 | **DIBI BNPB** | database kejadian bencana per kab/kota, rentang 1815–2021 (per slide BNPB), korban & rumah | `dibi.bnpb.go.id` (filter: Sumut → Kota Medan → Banjir) | ekspor Excel/CSV; cek apakah situs pindah domain & sampai tahun berapa | ✅ eksistensi, 🔶 UI/export terkini |
| C2 | **Buku Data Bencana Indonesia** (PDF tahunan BNPB) | ringkasan tahunan, studi kasus | `bnpb.go.id` (mis. "Buku Data 2024") | ekstrak tabel pakai pdfplumber | ✅ |
| C3 | **Rencana Penanggulangan Bencana Kota Medan 2022–2027 + Kajian Risiko** (BPBD) | prioritas: banjir, banjir bandang, cuaca ekstrem; kajian per kecamatan | `ppid.medan.go.id` (PDF) | sumber legitimasi + daftar kecamatan rawan | ✅ |
| C4 | **InaRISK** (BNPB) | indeks & layer bahaya banjir (raster) | ArcGIS REST: `https://inarisk.bnpb.go.id:6443/arcgis/rest/services/inaRISK` → `INDEKS_BAHAYA_BANJIR/ImageServer`, `layer_bahaya_banjir/ImageServer` | alamat dari materi BNPB 2022 → **cek masih hidup**; dipakai sebagai pembanding/validasi | ✅ (materi) / 🔶 (masih aktif) |
| C5 | **Berita** (Antara Sumut, Okezone, JPNN, Metro, dll.) | tanggal, lokasi, jumlah rumah/KK/jiwa | cari via web + RSS | **simpan hanya fakta terstruktur + URL**, jangan salin artikel | ✅ |
| C6 | Skripsi/jurnal lokal (mis. UNIMED: banjir Kel. Lalang, Medan Sunggal 2020–2023 sumber BPBD Medan) | tabel kejadian per kelurahan | digilib.unimed.ac.id | rujukan sekunder, cantumkan sitasi | ✅ |
| C7 | **PetaBencana.id** (open source CogniCity) | skema & API laporan banjir (`/reports`, `/reports/archive`, `/floods`) | docs.petabencana.id | **contek desain skema/UX**; cakupan kota utama (cek apakah Medan ada) | ✅ |
| C8 | Sentinel-1 SAR / Global Flood Database (via Google Earth Engine / Copernicus) | peta genangan dari satelit untuk event besar | GEE (non-komersial) | bagus untuk validasi event besar; Medan sering berawan → SAR lebih cocok dari optik | 🔶 |

### Seed riwayat yang sudah ketemu (isi `flood_events.csv`, VERIFIKASI ke sumber asli sebelum dipakai)
| Tanggal | Lokasi | Fakta | Sumber (cek URL) |
|---|---|---|---|
| 25 Nov 2026 | Kel. Aur & Sei Mati, Medan Maimun | 237 rumah terendam, luapan sungai, ±00.10 WIB | Okezone/BNPB 28 Nov 2026 |
| 7 Sep 2026 | Kota Medan | 1.948 jiwa terdampak (Pusdalops Sumut) | Metro TV / Antara |
| s.d. 30 Okt 2026 | Kota Medan | 2.405 KK terdampak (Deli Serdang 7.615 KK) | JawaPos, BNPB |
| ~3 Des 2026 | 7 kab/kota Sumut termasuk Medan | 4.715 KK, 4.504 rumah (total 7 wilayah) | Antara 3 Des 2026 |
| tahun ? (era prokes) | Medan Johor, luapan Sungai Deli | 5 meninggal, 4.249 KK | Antara Sumut (**tahun perlu dicek**) |
| 2020–2023 | Kel. Lalang, Medan Sunggal | tabel kejadian per tanggal | BPBD Medan via skripsi UNIMED |

## D. Medan: topografi & hidrologi
| # | Sumber | Isi | Akses | Catatan | Status |
|---|---|---|---|---|---|
| D1 | **DEMNAS (BIG)** | DEM nasional ±8 m (0,27 arc-detik), GeoTIFF | `tanahair.indonesia.go.id/portal-web` → daftar/login → Unduh Data → DEMNAS | gratis, perlu registrasi (email + WhatsApp + OTP); unduh per lembar peta | ✅ |
| D2 | Fallback DEM: Copernicus GLO-30 / SRTM / AWS Terrain Tiles | ±30 m | terbuka | kalau DEMNAS ribet | 🔶 |
| D3 | **Pasut BIG** (`tides.big.go.id/pasut`) | pasang laut stasiun terdekat Belawan | web | relevan untuk banjir rob Medan Utara/Labuhan/Marelan | ✅ (URL disebut materi BIG) / 🔶 stasiun |
| D4 | Sungai utama Medan untuk dicek di OSM: Deli, Babura, Belawan, Percut, Sei Mati | garis sungai + drainase primer | Overpass | verifikasi nama tag di OSM | ✅ Deli/Sei Mati dari berita, sisanya 🔶 |
| D5 | BBWS Sumatera II / pos duga air (jika ada data terbuka) | tinggi muka air sungai real-time | cek portal PUPR | kemungkinan tidak ada API publik → **minta kolaborasi** (referensi: "BWS × DDD" di web inspirasi) | 🔶 |

## E. Bagaimana tiap data dipakai di app
- **Peta 3D**: A1 + A3 → PMTiles
- **Heatmap & skor**: C1, C5, C6 (historis) + D1 (relatif elevasi) + A1 (jarak sungai, kepadatan bangunan) + B3/B1/B2 (live)
- **Validasi**: C4 (InaRISK), C8 (Sentinel-1 untuk event besar)
- **Cuaca/peringatan**: B1, B2

## F. Skrip unduh contoh (jalankan lokal)
```bash
# 1) Hujan harian historis Medan (titik pusat kota ≈ 3.595, 98.672)
curl "https://archive-api.open-meteo.com/v1/archive?latitude=3.595&longitude=98.672&start_date=2015-01-01&end_date=2026-12-10&daily=precipitation_sum,rain_sum&timezone=Asia%2FBangkok" -o data/raw/openmeteo_rain_medan.json

# 2) Debit sungai model GloFAS (konteks)
curl "https://flood-api.open-meteo.com/v1/flood?latitude=3.595&longitude=98.672&daily=river_discharge&past_days=30&forecast_days=7" -o data/raw/openmeteo_flood_medan.json

# 3) Prakiraan BMKG satu kelurahan (ganti kode adm4; cari kode di repo cahyadsn/wilayah)
curl "https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=12.71.XX.XXXX" -o data/raw/bmkg_forecast_sample.json

# 4) OSM sungai/drainase dalam bbox Medan (sesuaikan bbox; ±S,W,N,E)
curl -G "https://overpass-api.de/api/interpreter" --data-urlencode 'data=[out:json][timeout:60];(way["waterway"~"river|stream|canal|drain|ditch"](3.42,98.52,3.72,98.78););out geom;' -o data/raw/osm_waterways_medan.json
```
```python
# scripts/geocode_flood_events.py  — pola: baca CSV seed → cocokkan kelurahan → centroid → simpan
# - tambahkan kolom confidence & source_url
# - JANGAN simpan teks artikel, hanya fakta terstruktur
```

## G. Checklist sebelum dipakai
- [ ] Cek lisensi & atribusi tiap sumber di footer app
- [ ] Cek apakah `inarisk.bnpb.go.id:6443` & DIBI masih aktif / berubah URL
- [ ] Daftar akun DEMNAS (email + WhatsApp + OTP)
- [ ] Cari kanal resmi pelaporan Pemko Medan / Pemprovsu (jangan hardcode nomor tanpa verifikasi)
- [ ] Putuskan: apakah lomba ini komersial? (mempengaruhi syarat Open-Meteo)

## H. Pemetaan sumber → tampilan "Referensi" di web
Setiap baris `sources` tampil di halaman Referensi (nama, jenis, lisensi, jumlah catatan, tanggal diperbarui, link) dan sebagai **chip sumber** di kartu kejadian/laporan.
| Kelompok | Contoh | Kepercayaan |
|---|---|---|
| Pemerintah | BNPB/DIBI, BPBD Kota Medan, BMKG | ●●● (3) |
| Berita kredibel | Antara Sumut, Okezone, JPNN, Metro TV | ●●○ (2, bila ≥2 sumber) / ●○○ (1) |
| Warga | laporan berfoto di app | ●○○ → naik bila dikonfirmasi |
| Open data | OSM, Open-Meteo, DEMNAS, InaRISK | konteks/fitur skor, bukan "kejadian" |
