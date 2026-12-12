"""
F4-01: Ekstraksi fitur H3 Res-9 untuk seluruh Kota Medan (21 kecamatan / 151 kelurahan).

Fitur ternormalisasi [0, 1] tanpa NaN:
  1. rendah_relatif             : HAND-like (elevasi sel - elevasi sungai terdekat) dari Copernicus DEM (Open-Meteo Elevation API)
  2. dekat_sungai               : jarak geodesik ke segmen sungai/kanal OSM (data/raw/osm_waterways_medan.json)
  3. padat_bangunan             : kepadatan jaringan permukiman/jalan/landuse terbangun OSM (data/raw/osm_urban_medan.json)
  4. datar                      : kerataan lereng dari gradien elevasi antar tetangga H3 ring-1
  5. kerapatan_kejadian_historis: kepadatan kejadian banjir 2020-2026 dengan decay eksponensial 5 tahun

Keluaran:
  - data/h3_features.json
  - data/h3_features.csv
  - data/h3_features.parquet (jika pyarrow tersedia)
"""

from __future__ import annotations

import csv
import json
import math
import time
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path
from typing import Any

import h3
import numpy as np
import pandas as pd
import rasterio
import yaml
from shapely.geometry import LineString, Point, shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parent.parent
ADMIN_PATH = ROOT / "data" / "admin_areas.geojson"
WATERWAYS_PATH = ROOT / "data" / "raw" / "osm_waterways_medan.json"
URBAN_PATH = ROOT / "data" / "raw" / "osm_urban_medan.json"
EVENTS_PATH = ROOT / "data" / "flood_events_geocoded.csv"
CONFIG_PATH = ROOT / "config" / "score_weights.yaml"
COPERNICUS_TIF_PATH = ROOT / "data" / "raw" / "Copernicus_DSM_COG_10_N03_00_E098_00_DEM.tif"
COPERNICUS_TIF_URL = (
    "https://copernicus-dem-30m.s3.amazonaws.com/"
    "Copernicus_DSM_COG_10_N03_00_E098_00_DEM/Copernicus_DSM_COG_10_N03_00_E098_00_DEM.tif"
)

OUT_JSON = ROOT / "data" / "h3_features.json"
OUT_CSV = ROOT / "data" / "h3_features.csv"
OUT_PARQUET = ROOT / "data" / "h3_features.parquet"

DEG_TO_M_LAT = 110_574.0
DEG_TO_M_LON = 111_320.0 * math.cos(math.radians(3.6))


def clamp01(val: float) -> float:
    if not math.isfinite(val):
        return 0.0
    return max(0.0, min(1.0, float(val)))


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1 - a)))


def load_or_fetch_dem(
    cell_coords: dict[str, tuple[float, float]],
    river_pts: list[tuple[float, float]],
) -> tuple[dict[str, float], dict[str, float], list[float]]:
    """
    Membaca elevasi (m) dan kemiringan 30 m (%) langsung dari tile resmi
    Copernicus DEM GLO-30 (N03_00_E098_00, 30 meter, ESA/Airbus Open Data).
    """
    if not COPERNICUS_TIF_PATH.exists():
        print(f"[DEM] Mengunduh Copernicus GLO-30 (30 m) dari AWS Open Data -> {COPERNICUS_TIF_PATH.name}...")
        COPERNICUS_TIF_PATH.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(COPERNICUS_TIF_URL, COPERNICUS_TIF_PATH)

    cell_elev: dict[str, float] = {}
    cell_slope_pct: dict[str, float] = {}
    river_elev: list[float] = []

    with rasterio.open(COPERNICUS_TIF_PATH) as src:
        band = src.read(1)
        h, w = band.shape

        for cid, (lat, lon) in cell_coords.items():
            row, col = src.index(lon, lat)
            row = max(1, min(h - 2, int(row)))
            col = max(1, min(w - 2, int(col)))
            elev = float(band[row, col])
            if not math.isfinite(elev) or elev < -10.0:
                elev = 0.0
            cell_elev[cid] = elev

            # Gradien 3x3 piksel 30 m untuk kemiringan permukaan lokal (%)
            dz_dx = (float(band[row, col + 1]) - float(band[row, col - 1])) / 60.0
            dz_dy = (float(band[row + 1, col]) - float(band[row - 1, col])) / 60.0
            slope = math.hypot(dz_dx, dz_dy) * 100.0
            cell_slope_pct[cid] = slope if math.isfinite(slope) else 0.5

        for lat, lon in river_pts:
            row, col = src.index(lon, lat)
            row = max(0, min(h - 1, int(row)))
            col = max(0, min(w - 1, int(col)))
            elev = float(band[row, col])
            river_elev.append(elev if math.isfinite(elev) and elev >= -10.0 else 0.0)

    print(
        f"[DEM] Copernicus GLO-30 (30 m) dibaca: {len(cell_elev)} sel H3, {len(river_elev)} titik sungai "
        f"(elevasi {min(cell_elev.values()):.1f}..{max(cell_elev.values()):.1f} m)."
    )
    return cell_elev, cell_slope_pct, river_elev


def load_waterways() -> tuple[list[LineString], list[tuple[float, float]]]:
    raw = json.loads(WATERWAYS_PATH.read_text(encoding="utf-8"))
    lines: list[LineString] = []
    sample_pts: list[tuple[float, float]] = []

    for el in raw.get("elements", []):
        geom = el.get("geometry")
        if not geom or len(geom) < 2:
            continue
        coords_xy = [(pt["lon"], pt["lat"]) for pt in geom if "lon" in pt and "lat" in pt]
        if len(coords_xy) < 2:
            continue
        lines.append(LineString(coords_xy))
        # Ambil titik tengah segmen sungai (hemat permintaan API elevasi ~280 titik)
        mid = coords_xy[len(coords_xy) // 2]
        sample_pts.append((mid[1], mid[0]))
    return lines, sample_pts


def load_urban_counts(h3_res: int) -> dict[str, int]:
    counts: dict[str, int] = {}
    if not URBAN_PATH.exists():
        print("[OSM] Peringatan: data/raw/osm_urban_medan.json tidak ditemukan, kepadatan terbangun memakai fallback 0.")
        return counts
    raw = json.loads(URBAN_PATH.read_text(encoding="utf-8"))
    for el in raw.get("elements", []):
        center = el.get("center")
        if not center:
            continue
        lat, lon = float(center["lat"]), float(center["lon"])
        cid = h3.latlng_to_cell(lat, lon, h3_res)
        counts[cid] = counts.get(cid, 0) + 1
    return counts


def load_flood_events() -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    with EVENTS_PATH.open("r", encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            try:
                lat = float(row["lat"])
                lon = float(row["lon"])
            except (KeyError, ValueError):
                continue
            ev_date = date.fromisoformat(row["event_date"][:10])
            rows.append(
                {
                    "event_date": ev_date,
                    "year": ev_date.year,
                    "kelurahan_code": row.get("kelurahan_code", "").strip(),
                    "kecamatan_code": row.get("kecamatan_code", "").strip(),
                    "lat": lat,
                    "lon": lon,
                    "confidence": int(row.get("confidence", "2") or 2),
                }
            )
    return rows


def main() -> None:
    cfg = yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8"))
    h3_res = int(cfg.get("h3_resolution", 9))
    norm_cfg = cfg["feature_normalization"]
    decay_years = float(cfg.get("history_decay_years", 5.0))

    admin_fc = json.loads(ADMIN_PATH.read_text(encoding="utf-8"))
    kec_names: dict[str, str] = {}
    kel_geoms: list[dict[str, Any]] = []
    for feat in admin_fc["features"]:
        props = feat["properties"]
        if props["level"] == "kecamatan":
            kec_names[props["code"]] = props["name"]
        elif props["level"] == "kelurahan":
            kel_geoms.append(
                {
                    "code": props["code"],
                    "name": props["name"],
                    "parent_code": props["parent_code"],
                    "geom": shape(feat["geometry"]),
                    "geojson": feat["geometry"],
                }
            )

    # 1. Generasi seluruh sel H3 res-9 yang beririsan dengan 151 kelurahan Kota Medan
    cell_meta: dict[str, dict[str, Any]] = {}
    for kel in kel_geoms:
        cells = list(h3.geo_to_cells(kel["geojson"], res=h3_res))
        if not cells:
            c = kel["geom"].representative_point()
            cells = [h3.latlng_to_cell(c.y, c.x, h3_res)]
        for cid in cells:
            if cid not in cell_meta:
                lat, lon = h3.cell_to_latlng(cid)
                cell_meta[cid] = {
                    "h3": cid,
                    "lat": lat,
                    "lon": lon,
                    "kelurahan_code": kel["code"],
                    "kelurahan_name": kel["name"],
                    "kecamatan_code": kel["parent_code"],
                    "kecamatan_name": kec_names.get(kel["parent_code"], ""),
                }

    # Pastikan setiap centroid kelurahan juga masuk agar seluruh 151 kelurahan tercakup 100%
    for kel in kel_geoms:
        c = kel["geom"].representative_point()
        cid = h3.latlng_to_cell(c.y, c.x, h3_res)
        if cid not in cell_meta:
            lat, lon = h3.cell_to_latlng(cid)
            cell_meta[cid] = {
                "h3": cid,
                "lat": lat,
                "lon": lon,
                "kelurahan_code": kel["code"],
                "kelurahan_name": kel["name"],
                "kecamatan_code": kel["parent_code"],
                "kecamatan_name": kec_names.get(kel["parent_code"], ""),
            }

    print(f"[H3] Total sel H3 res-{h3_res} Kota Medan: {len(cell_meta)} sel.")

    # 2. Sungai OSM + Copernicus DEM GLO-30 (30 m)
    river_lines, river_pts = load_waterways()
    river_tree = STRtree(river_lines)
    cell_coords = {cid: (m["lat"], m["lon"]) for cid, m in cell_meta.items()}
    cell_elev, cell_slope_pct, river_elev = load_or_fetch_dem(cell_coords, river_pts)
    river_pt_arr = np.array(river_pts, dtype=np.float64)  # (N, 2) lat, lon
    river_elev_arr = np.array(river_elev, dtype=np.float64)

    # 3. Kepadatan terbangun OSM + kekompakan kelurahan administratif (area_km2)
    urban_counts = load_urban_counts(h3_res)
    has_osm_urban = len(urban_counts) > 0
    kel_compactness: dict[str, float] = {}
    for kel in kel_geoms:
        area_km2 = max(0.08, kel["geom"].area * (DEG_TO_M_LAT * DEG_TO_M_LON) / 1_000_000.0)
        # Kelurahan padat pusat kota (~0.25-0.8 km2) -> tinggi; kelurahan pinggiran/pesisir (~6-18 km2) -> lebih rendah
        kel_compactness[kel["code"]] = clamp01(1.0 - math.log10(area_km2 + 0.25) / 1.35)

    # 4. Riwayat banjir terverifikasi (67 kejadian 2020-2026)
    events = load_flood_events()
    ref_date = date(2026, 12, 12)
    kel_hist_all: dict[str, float] = {}
    kel_hist_pre25: dict[str, float] = {}
    kel_ev_count: dict[str, int] = {}
    kel_ev_2526: dict[str, int] = {}

    for ev in events:
        age_y = max(0.0, (ref_date - ev["event_date"]).days / 365.25)
        w_decay = math.exp(-age_y / decay_years) * (0.75 + 0.25 * (ev["confidence"] / 3.0))
        kcode = ev["kelurahan_code"]
        kel_hist_all[kcode] = kel_hist_all.get(kcode, 0.0) + w_decay
        kel_ev_count[kcode] = kel_ev_count.get(kcode, 0) + 1
        if ev["year"] <= 2024:
            age_24 = max(0.0, (date(2024, 12, 31) - ev["event_date"]).days / 365.25)
            kel_hist_pre25[kcode] = kel_hist_pre25.get(kcode, 0.0) + math.exp(-age_24 / decay_years)
        else:
            kel_ev_2526[kcode] = kel_ev_2526.get(kcode, 0) + 1

    # Hitung fitur mentah + normalisasi untuk tiap sel
    raw_hist_all: list[float] = []
    raw_hist_pre25: list[float] = []
    records: list[dict[str, Any]] = []

    hand_max_m = float(norm_cfg["hand_max_m"])
    river_decay_m = float(norm_cfg["river_decay_m"])
    slope_flat_max_pct = float(norm_cfg["slope_flat_max_pct"])
    urban_ref = float(norm_cfg["urban_ref_density"])

    for cid, meta in cell_meta.items():
        lat, lon = meta["lat"], meta["lon"]
        elev = float(cell_elev[cid])

        # Jarak ke segmen sungai OSM terdekat (meter)
        pt = Point(lon, lat)
        nearest_idx = int(river_tree.nearest(pt))
        nearest_line = river_lines[nearest_idx]
        # Proyeksi sederhana derajat -> meter di 3.6° LU
        np_pt = nearest_line.interpolate(nearest_line.project(pt))
        dist_river_m = haversine_m(lat, lon, np_pt.y, np_pt.x)
        dekat_sungai = clamp01(math.exp(-dist_river_m / river_decay_m))

        # Elevasi titik sungai terdekat untuk estimasi HAND-like (rendah_relatif)
        dlat_m = (river_pt_arr[:, 0] - lat) * DEG_TO_M_LAT
        dlon_m = (river_pt_arr[:, 1] - lon) * DEG_TO_M_LON
        d2 = dlat_m * dlat_m + dlon_m * dlon_m
        k_near = np.argsort(d2)[:3]
        ref_river_elev = float(np.min(river_elev_arr[k_near]))
        hand_m = max(0.0, elev - ref_river_elev)
        # Bonus pesisir rob untuk dataran rendah pantai (<= 4 m dpl di Medan Utara)
        coastal_factor = clamp01((5.0 - elev) / 5.0) if elev <= 5.0 else 0.0
        rendah_relatif = clamp01(max(1.0 - (hand_m / hand_max_m), coastal_factor))

        # Kemiringan lokal 30 m langsung dari Copernicus GLO-30
        slope_pct = float(cell_slope_pct.get(cid, 0.5))
        datar = clamp01(1.0 - slope_pct / slope_flat_max_pct)

        # Kepadatan terbangun (OSM jaringan jalan + kekompakan kelurahan administratif)
        kel_comp = kel_compactness.get(meta["kelurahan_code"], 0.4)
        if has_osm_urban:
            ring2 = [n for n in h3.grid_disk(cid, 2) if n in cell_elev]
            self_u = float(urban_counts.get(cid, 0))
            nb_u = float(np.mean([urban_counts.get(n, 0) for n in ring2])) if ring2 else self_u
            urban_density = 0.55 * self_u + 0.45 * nb_u
            osm_norm = clamp01(math.log1p(urban_density) / math.log1p(urban_ref))
            padat_bangunan = clamp01(0.65 * osm_norm + 0.35 * kel_comp)
        else:
            urban_density = 0.0
            padat_bangunan = kel_comp

        # Kepadatan kejadian historis (kombinasi kecocokan kelurahan + kernel Gaussian spasial 850 m)
        spatial_all = 0.0
        spatial_pre25 = 0.0
        min_ev_dist_all = 99_999.0
        min_ev_dist_2526 = 99_999.0
        for ev in events:
            d_m = haversine_m(lat, lon, ev["lat"], ev["lon"])
            if d_m < min_ev_dist_all:
                min_ev_dist_all = d_m
            if ev["year"] >= 2025 and d_m < min_ev_dist_2526:
                min_ev_dist_2526 = d_m
            if d_m <= 2500.0:
                age_y = max(0.0, (ref_date - ev["event_date"]).days / 365.25)
                kern = math.exp(-0.5 * (d_m / 850.0) ** 2) * math.exp(-age_y / decay_years)
                spatial_all += kern
                if ev["year"] <= 2024:
                    age_24 = max(0.0, (date(2024, 12, 31) - ev["event_date"]).days / 365.25)
                    spatial_pre25 += math.exp(-0.5 * (d_m / 850.0) ** 2) * math.exp(-age_24 / decay_years)

        h_raw_all = 0.55 * kel_hist_all.get(meta["kelurahan_code"], 0.0) + 0.45 * spatial_all
        h_raw_pre25 = 0.55 * kel_hist_pre25.get(meta["kelurahan_code"], 0.0) + 0.45 * spatial_pre25
        raw_hist_all.append(h_raw_all)
        raw_hist_pre25.append(h_raw_pre25)

        records.append(
            {
                **meta,
                "elevation_m": round(elev, 1),
                "hand_m": round(hand_m, 1),
                "dist_river_m": round(dist_river_m, 0),
                "slope_pct": round(slope_pct, 2),
                "urban_osm_count": round(urban_density, 1),
                "kel_events_total": kel_ev_count.get(meta["kelurahan_code"], 0),
                "kel_events_2025_2026": kel_ev_2526.get(meta["kelurahan_code"], 0),
                "near_event_450m": int(min_ev_dist_all <= 450.0),
                "near_event_2526_450m": int(min_ev_dist_2526 <= 450.0),
                "rendah_relatif": round(rendah_relatif, 4),
                "dekat_sungai": round(dekat_sungai, 4),
                "padat_bangunan": round(padat_bangunan, 4),
                "datar": round(datar, 4),
                "_h_raw_all": h_raw_all,
                "_h_raw_pre25": h_raw_pre25,
            }
        )

    # Normalisasi log-persentil 98 untuk kerapatan_kejadian_historis -> [0, 1]
    pos_all = [x for x in raw_hist_all if x > 0]
    p98_all = float(np.percentile(pos_all, 98)) if pos_all else 1.0
    pos_pre25 = [x for x in raw_hist_pre25 if x > 0]
    p98_pre25 = float(np.percentile(pos_pre25, 98)) if pos_pre25 else 1.0

    for rec in records:
        rec["kerapatan_kejadian_historis"] = round(
            clamp01(math.log1p(rec.pop("_h_raw_all")) / math.log1p(max(p98_all, 0.25))),
            4,
        )
        rec["history_pre2025"] = round(
            clamp01(math.log1p(rec.pop("_h_raw_pre25")) / math.log1p(max(p98_pre25, 0.25))),
            4,
        )

    df = pd.DataFrame(records)
    feature_cols = [
        "rendah_relatif",
        "dekat_sungai",
        "padat_bangunan",
        "datar",
        "kerapatan_kejadian_historis",
    ]
    assert not df[feature_cols].isna().any().any(), "Ditemukan nilai NaN pada fitur H3!"
    assert ((df[feature_cols] >= 0.0) & (df[feature_cols] <= 1.0)).all().all(), "Fitur di luar [0, 1]!"

    OUT_JSON.write_text(json.dumps(records, ensure_ascii=False), encoding="utf-8")
    df.to_csv(OUT_CSV, index=False)
    try:
        df.to_parquet(OUT_PARQUET, index=False)
        print(f"[H3] Tersimpan: {OUT_JSON.name}, {OUT_CSV.name}, {OUT_PARQUET.name}")
    except Exception:
        print(f"[H3] Tersimpan: {OUT_JSON.name}, {OUT_CSV.name} (pyarrow tidak terpasang, parquet dilewati).")

    print(
        f"[H3] Ringkasan fitur ({len(df)} sel, {df['kelurahan_code'].nunique()} kelurahan, {df['kecamatan_code'].nunique()} kecamatan):"
    )
    for col in feature_cols:
        print(f"  - {col:28s}: min={df[col].min():.3f}, median={df[col].median():.3f}, max={df[col].max():.3f}")


if __name__ == "__main__":
    main()
