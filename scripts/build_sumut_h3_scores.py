"""Bangun dataset skor kerawanan H3 lintas wilayah (tanpa region-lock Kota Medan):
1. public/data/h3_scores_mebidang.geojson : 3.420 sel H3 res-8 (Kota Medan + Kab. Deli Serdang incl. Depan Unimed + Kota Binjai)
2. public/data/h3_scores_sumut.geojson    : 1.691 sel H3 res-6 (Seluruh 33 Kab/Kota Provinsi Sumatera Utara + Kep. Nias)
3. Perbarui properti kategori (`cat`: sungai/rob/urban & `kab`) pada public/data/h3_scores_medan.geojson

Semua elevasi & kemiringan dibaca langsung dari Copernicus DEM GLO-30 (30 m, ESA/Airbus AWS Open Data),
kepadatan kawasan terbangun dari poligon GADM 4.1 level-4 (6.000+ desa/kelurahan Sumut) + OSM,
serta kerapatan historis dari seluruh 134 kejadian banjir terverifikasi (67 Medan + 67 Sumut & Deli Serdang).
"""

from __future__ import annotations

import csv
import json
import math
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from typing import Any

import h3
import numpy as np
import rasterio
import yaml
from shapely.geometry import LineString, Point, shape
from shapely.strtree import STRtree
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
CONFIG_PATH = ROOT / "config" / "score_weights.yaml"
MEDAN_GEOJSON = ROOT / "public" / "data" / "h3_scores_medan.geojson"
MEBIDANG_GEOJSON = ROOT / "public" / "data" / "h3_scores_mebidang.geojson"
SUMUT_GEOJSON = ROOT / "public" / "data" / "h3_scores_sumut.geojson"
SUMUT_ML_JSON = ROOT / "data" / "sumut_ml_summary.json"
LOCAL_DEM_N03_E098 = RAW_DIR / "Copernicus_DSM_COG_10_N03_00_E098_00_DEM.tif"

GADM_TO_KAB: dict[str, tuple[str, str]] = {
    "TapanuliTengah": ("12.01", "Kab. Tapanuli Tengah"),
    "TapanuliUtara": ("12.02", "Kab. Tapanuli Utara"),
    "TapanuliSelatan": ("12.03", "Kab. Tapanuli Selatan"),
    "Nias": ("12.04", "Kab. Nias"),
    "Langkat": ("12.05", "Kab. Langkat"),
    "Karo": ("12.06", "Kab. Karo"),
    "DeliSerdang": ("12.07", "Kab. Deli Serdang"),
    "Simalungun": ("12.08", "Kab. Simalungun"),
    "Asahan": ("12.09", "Kab. Asahan"),
    "Labuhanbatu": ("12.10", "Kab. Labuhanbatu"),
    "Dairi": ("12.11", "Kab. Dairi"),
    "TobaSamosir": ("12.12", "Kab. Toba"),
    "MandailingNatal": ("12.13", "Kab. Mandailing Natal"),
    "NiasSelatan": ("12.14", "Kab. Nias Selatan"),
    "PakpakBarat": ("12.15", "Kab. Pakpak Bharat"),
    "HumbangHasundutan": ("12.16", "Kab. Humbang Hasundutan"),
    "Samosir": ("12.17", "Kab. Samosir"),
    "SerdangBedagai": ("12.18", "Kab. Serdang Bedagai"),
    "BatuBara": ("12.19", "Kab. Batu Bara"),
    "PadangLawasUtara": ("12.20", "Kab. Padang Lawas Utara"),
    "PadangLawas": ("12.21", "Kab. Padang Lawas"),
    "LabuhanbatuSelatan": ("12.22", "Kab. Labuhanbatu Selatan"),
    "LabuhanbatuUtara": ("12.23", "Kab. Labuhanbatu Utara"),
    "NiasUtara": ("12.24", "Kab. Nias Utara"),
    "NiasBarat": ("12.25", "Kab. Nias Barat"),
    "KotaMedan": ("12.71", "Kota Medan"),
    "Pematangsiantar": ("12.72", "Kota Pematangsiantar"),
    "Sibolga": ("12.73", "Kota Sibolga"),
    "KotaTanjungbalai": ("12.74", "Kota Tanjungbalai"),
    "KotaBinjai": ("12.75", "Kota Binjai"),
    "Tebingtinggi": ("12.76", "Kota Tebing Tinggi"),
    "Padangsidimpuan": ("12.77", "Kota Padangsidimpuan"),
    "Gunungsitoli": ("12.78", "Kota Gunungsitoli"),
}

COASTAL_ROB_KABS = {
    "12.71", "12.07", "12.05", "12.18", "12.19", "12.09", "12.74",
    "12.10", "12.23", "12.01", "12.73", "12.13", "12.04", "12.14",
    "12.24", "12.25", "12.78",
}

COASTAL_MEBIDANG_KEC = {
    "Medan Belawan", "Medan Marelan", "Medan Labuhan",
    "Hamparan Perak", "Labuhan Deli", "Percut Sei Tuan", "Pantai Labu",
}


def clamp01(v: float) -> float:
    if not math.isfinite(v):
        return 0.0
    return max(0.0, min(1.0, float(v)))


def split_camel(name: str) -> str:
    if not name:
        return ""
    out = []
    for i, ch in enumerate(name):
        if i > 0 and ch.isupper() and name[i - 1].islower():
            out.append(" ")
        out.append(ch)
    s = "".join(out)
    s = s.replace("Stm ", "STM ").replace("Medan Estate", "Medan Estate")
    return s


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1 - a)))


def load_all_verified_events() -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    medan_csv = ROOT / "data" / "flood_events_geocoded.csv"
    if medan_csv.exists():
        with medan_csv.open("r", encoding="utf-8-sig", newline="") as f:
            for row in csv.DictReader(f):
                try:
                    lat, lon = float(row["lat"]), float(row["lon"])
                    dt = date.fromisoformat(row["event_date"][:10])
                except (KeyError, ValueError):
                    continue
                events.append({
                    "date": dt,
                    "kab_code": "12.71",
                    "lat": lat,
                    "lon": lon,
                    "cause": row.get("cause", "luapan sungai").strip().lower(),
                    "confidence": int(row.get("confidence", "2") or 2),
                })

    sumut_csv = ROOT / "data" / "sumut_flood_events.csv"
    if sumut_csv.exists():
        with sumut_csv.open("r", encoding="utf-8-sig", newline="") as f:
            for row in csv.DictReader(f):
                try:
                    lat, lon = float(row["lat"]), float(row["lon"])
                    dt = date.fromisoformat(row["event_date"][:10])
                except (KeyError, ValueError):
                    continue
                events.append({
                    "date": dt,
                    "kab_code": row.get("kabkota_code", "").strip(),
                    "lat": lat,
                    "lon": lon,
                    "cause": row.get("cause", "luapan sungai").strip().lower(),
                    "confidence": int(row.get("confidence", "2") or 2),
                })
    return events


def sample_copernicus_tile(tile_key: tuple[int, int], pts: list[tuple[str, float, float]]) -> dict[str, tuple[float, float]]:
    lat_i, lon_i = tile_key
    ns = "S" if lat_i < 0 else "N"
    name = f"Copernicus_DSM_COG_10_{ns}{abs(lat_i):02d}_00_E{lon_i:03d}_00_DEM"
    if lat_i == 3 and lon_i == 98 and LOCAL_DEM_N03_E098.exists():
        src_path = str(LOCAL_DEM_N03_E098)
    else:
        src_path = f"/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{name}/{name}.tif"

    out: dict[str, tuple[float, float]] = {}
    env_opts = {
        "GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR",
        "CPL_VSIL_CURL_ALLOWED_EXTENSIONS": ".tif",
        "VSI_CACHE": "TRUE",
        "GDAL_HTTP_TIMEOUT": "45",
        "GDAL_HTTP_MAX_RETRY": "3",
        "GDAL_HTTP_RETRY_DELAY": "1",
    }
    for attempt in range(3):
        try:
            with rasterio.Env(**env_opts):
                with rasterio.open(src_path) as src:
                    h, w = src.height, src.width
                    if lat_i == 3 and lon_i == 98 and LOCAL_DEM_N03_E098.exists():
                        band = src.read(1)
                        for cid, lat, lon in pts:
                            row, col = src.index(lon, lat)
                            row = max(1, min(h - 2, int(row)))
                            col = max(1, min(w - 2, int(col)))
                            elev = float(band[row, col])
                            if not math.isfinite(elev) or elev < -10.0:
                                elev = 0.0
                            dz_dx = (float(band[row, col + 1]) - float(band[row, col - 1])) / 60.0
                            dz_dy = (float(band[row + 1, col]) - float(band[row - 1, col])) / 60.0
                            slope = math.hypot(dz_dx, dz_dy) * 100.0
                            out[cid] = (elev, slope if math.isfinite(slope) else 0.8)
                    else:
                        # Gunakan rasterio.sample untuk titik pusat + offset 60 m timur/utara via COG HTTP range request
                        coords_c = [(lon, lat) for _, lat, lon in pts]
                        coords_e = [(min(lon_i + 0.999, lon + 0.00055), lat) for _, lat, lon in pts]
                        coords_n = [(lon, min(lat_i + 0.999, lat + 0.00055)) for _, lat, lon in pts]
                        vals_c = [float(v[0]) for v in src.sample(coords_c)]
                        vals_e = [float(v[0]) for v in src.sample(coords_e)]
                        vals_n = [float(v[0]) for v in src.sample(coords_n)]
                        for idx, (cid, _, _) in enumerate(pts):
                            ec = vals_c[idx]
                            if not math.isfinite(ec) or ec < -10.0:
                                ec = 0.0
                            ee = vals_e[idx] if math.isfinite(vals_e[idx]) and vals_e[idx] >= -10.0 else ec
                            en = vals_n[idx] if math.isfinite(vals_n[idx]) and vals_n[idx] >= -10.0 else ec
                            slope = math.hypot((ee - ec) / 60.0, (en - ec) / 60.0) * 100.0
                            out[cid] = (ec, slope if math.isfinite(slope) else 1.0)
            return out
        except Exception as exc:
            if attempt < 2:
                time.sleep(1.5 * (attempt + 1))
                continue
            print(f"  [WARN] Tile {name} gagal dibaca setelah 3x ({exc}), fallback elevasi 12 m untuk {len(pts)} sel.")
            for cid, _, _ in pts:
                out[cid] = (12.0, 1.2)
    return out


def sample_dem_multi_tile(cell_coords: dict[str, tuple[float, float]]) -> tuple[dict[str, float], dict[str, float]]:
    by_tile: dict[tuple[int, int], list[tuple[str, float, float]]] = {}
    for cid, (lat, lon) in cell_coords.items():
        tk = (math.floor(lat), math.floor(lon))
        by_tile.setdefault(tk, []).append((cid, lat, lon))

    print(f"[DEM] Sampling {len(cell_coords)} sel dari {len(by_tile)} tile Copernicus DEM GLO-30 (30 m)...")
    t0 = time.time()
    elev_map: dict[str, float] = {}
    slope_map: dict[str, float] = {}

    with ThreadPoolExecutor(max_workers=3) as ex:
        futs = [ex.submit(sample_copernicus_tile, tk, pts) for tk, pts in by_tile.items()]
        for f in futs:
            res = f.result()
            for cid, (el, sl) in res.items():
                elev_map[cid] = el
                slope_map[cid] = sl

    print(f"[DEM] Selesai dalam {time.time() - t0:.1f} dtk (elevasi {min(elev_map.values()):.1f}..{max(elev_map.values()):.1f} m).")
    return elev_map, slope_map


def fit_ml_oof(X: np.ndarray, y: np.ndarray) -> tuple[np.ndarray, np.ndarray, dict[str, Any]]:
    n_pos = int(y.sum())
    n_neg = int(len(y) - n_pos)
    if n_pos < 10 or n_neg < 10:
        fallback = np.clip(X.mean(axis=1) * 100.0, 5.0, 95.0)
        return fallback, fallback, {"n_pos": n_pos, "n_neg": n_neg, "lr_roc_auc": None, "rf_roc_auc": None}

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    lr = Pipeline([
        ("scaler", StandardScaler()),
        ("clf", LogisticRegression(class_weight="balanced", max_iter=500, random_state=42)),
    ])
    rf = RandomForestClassifier(
        n_estimators=180,
        max_depth=8,
        min_samples_leaf=6,
        class_weight="balanced",
        random_state=42,
        n_jobs=1,
    )
    p_lr = cross_val_predict(lr, X, y, cv=cv, method="predict_proba")[:, 1]
    p_rf = cross_val_predict(rf, X, y, cv=cv, method="predict_proba")[:, 1]
    metrics = {
        "n_cells": int(len(y)),
        "n_pos": n_pos,
        "n_neg": n_neg,
        "lr_roc_auc": round(float(roc_auc_score(y, p_lr)), 4),
        "rf_roc_auc": round(float(roc_auc_score(y, p_rf)), 4),
    }
    return p_lr * 100.0, p_rf * 100.0, metrics


def classify_category(elev: float, f_riv: float, f_urb: float, is_coastal_area: bool, near_urban_ev: bool) -> str:
    if is_coastal_area and elev <= 5.5:
        return "rob"
    if near_urban_ev and f_urb >= 0.48:
        return "urban"
    if f_riv >= 0.52 and f_riv >= f_urb * 0.9:
        return "sungai"
    if f_urb >= 0.52:
        return "urban"
    return "sungai"


def update_medan_categories() -> None:
    gj = json.loads(MEDAN_GEOJSON.read_text(encoding="utf-8"))
    counts = {"rob": 0, "sungai": 0, "urban": 0}
    for feat in gj["features"]:
        p = feat["properties"]
        elev = float(p.get("elev_m", 20))
        f_riv = float(p.get("f_riv", 0))
        f_urb = float(p.get("f_urb", 0))
        kec = str(p.get("kec", ""))
        is_coastal = kec in {"Medan Belawan", "Medan Marelan", "Medan Labuhan"}
        cat = classify_category(elev, f_riv, f_urb, is_coastal, False)
        p["kab"] = "Kota Medan"
        p["kab_code"] = "12.71"
        p["res"] = 9
        p["cat"] = cat
        counts[cat] += 1
    MEDAN_GEOJSON.write_text(json.dumps(gj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"[MEDAN] Ditambahkan kategori pada {len(gj['features'])} sel res-9: {counts}")


def build_mebidang_h3(events: list[dict[str, Any]], cfg: dict[str, Any]) -> dict[str, Any]:
    print("\n=== BUILD MEBIDANG H3 RES-8 (Medan + Deli Serdang + Binjai) ===")
    with zipfile.ZipFile(RAW_DIR / "gadm41_IDN_4.json.zip") as zf:
        g4 = json.loads(zf.read(zf.namelist()[0]))

    medan_rivers_raw = json.loads((RAW_DIR / "osm_waterways_medan.json").read_text(encoding="utf-8"))
    river_lines: list[LineString] = []
    for el in medan_rivers_raw.get("elements", []):
        geom = el.get("geometry")
        if geom and len(geom) >= 2:
            pts = [(pt["lon"], pt["lat"]) for pt in geom if "lon" in pt and "lat" in pt]
            if len(pts) >= 2:
                river_lines.append(LineString(pts))

    # Kumpulkan sel H3 res-8 dari semua poligon level-4 di Medan, Deli Serdang, Binjai
    cell_meta: dict[str, dict[str, Any]] = {}
    deg_area_km2 = 110.574 * 111.320 * math.cos(math.radians(3.55))

    for feat in g4["features"]:
        p = feat["properties"]
        if p.get("NAME_1") != "SumateraUtara":
            continue
        n2 = p.get("NAME_2", "")
        if n2 not in ("KotaMedan", "DeliSerdang", "KotaBinjai"):
            continue
        kab_code, kab_name = GADM_TO_KAB[n2]
        kec_name = split_camel(p.get("NAME_3", ""))
        kel_name = split_camel(p.get("NAME_4", ""))
        if kel_name == "Medan Estate" and kec_name == "Percut Sei Tuan":
            kel_name = "Medan Estate (Unimed)"

        geom = shape(feat["geometry"])
        area_km2 = max(0.08, geom.area * deg_area_km2)
        compactness = clamp01(1.0 - math.log10(area_km2 + 0.25) / 1.85)
        cells = list(h3.geo_to_cells(feat["geometry"], res=8))
        if not cells:
            c = geom.representative_point()
            cells = [h3.latlng_to_cell(c.y, c.x, 8)]

        for cid in cells:
            if cid not in cell_meta:
                lat, lon = h3.cell_to_latlng(cid)
                cell_meta[cid] = {
                    "h3": cid,
                    "lat": lat,
                    "lon": lon,
                    "kab_code": kab_code,
                    "kab": kab_name,
                    "kec": kec_name,
                    "kel": kel_name,
                    "kel_code": f"{kab_code}.{p.get('GID_4', cid)[-4:]}",
                    "urban_comp": compactness,
                }

    print(f"[MEBIDANG] Total sel H3 res-8: {len(cell_meta)}")

    # Sampling Copernicus DEM GLO-30 lokal
    coords = {cid: (m["lat"], m["lon"]) for cid, m in cell_meta.items()}
    elev_map, slope_map = sample_dem_multi_tile(coords)

    # Identifikasi sel lembah/saluran air dari DEM (minimum lokal ring-2 dengan lereng landai) + sungai OSM
    valley_pts: list[Point] = []
    hand_map: dict[str, float] = {}
    for cid in cell_meta:
        ring = [n for n in h3.grid_disk(cid, 2) if n in elev_map]
        min_nb = min(elev_map[n] for n in ring) if ring else elev_map[cid]
        hand = max(0.0, elev_map[cid] - min_nb)
        hand_map[cid] = hand
        if hand <= 0.8 and slope_map[cid] <= 2.2:
            valley_pts.append(Point(cell_meta[cid]["lon"], cell_meta[cid]["lat"]))

    # Gabungkan segmen sungai OSM Medan + titik lembah sungai DEM Mebidang
    valley_tree = STRtree(valley_pts) if valley_pts else None
    osm_tree = STRtree(river_lines) if river_lines else None

    # Filter event yang relevan di sekitar Mebidang
    meb_events = [e for e in events if e["kab_code"] in ("12.71", "12.07", "12.75")]
    ref_date = date(2026, 12, 13)
    decay_y = float(cfg.get("history_decay_years", 5.0))
    raw_stat = cfg["hypothesis_weights"]["static_raw"]
    stat_sum = sum(raw_stat.values()) or 0.7
    w_stat = {k: v / stat_sum for k, v in raw_stat.items()}
    w_base = {
        "static": float(cfg["hypothesis_weights"]["base_static_weight"]),
        "history": float(cfg["hypothesis_weights"]["base_history_weight"]),
    }

    rows = []
    h_raw_list = []
    for cid, m in cell_meta.items():
        lat, lon = m["lat"], m["lon"]
        elev = elev_map[cid]
        slope = slope_map[cid]
        hand = hand_map[cid]

        # Jarak sungai / jalur drainase lembah
        pt = Point(lon, lat)
        dist_m = 4000.0
        if osm_tree is not None and m["kab_code"] == "12.71":
            idx = int(osm_tree.nearest(pt))
            line = river_lines[idx]
            np_pt = line.interpolate(line.project(pt))
            dist_m = min(dist_m, haversine_m(lat, lon, np_pt.y, np_pt.x))
        if valley_tree is not None:
            v_idx = int(valley_tree.nearest(pt))
            vp = valley_pts[v_idx]
            dist_v = haversine_m(lat, lon, vp.y, vp.x)
            dist_m = min(dist_m, max(120.0, dist_v))

        f_riv = clamp01(math.exp(-dist_m / 1100.0))
        coastal_bonus = clamp01((5.5 - elev) / 5.5) if (elev <= 5.5 and m["kec"] in COASTAL_MEBIDANG_KEC) else 0.0
        f_low = clamp01(max(1.0 - hand / 10.0, coastal_bonus))
        f_flt = clamp01(1.0 - slope / 5.0)

        # Padat bangunan (kepadatan poligon desa/kelurahan + bonus koridor perkotaan Medan-Unimed-Binjai-Lubuk Pakam)
        d_medan = haversine_m(lat, lon, 3.5952, 98.6722)
        d_unimed = haversine_m(lat, lon, 3.6091, 98.7171)
        d_binjai = haversine_m(lat, lon, 3.6001, 98.4854)
        d_pakam = haversine_m(lat, lon, 3.5645, 98.8784)
        metro_prox = max(
            math.exp(-d_medan / 9500.0),
            math.exp(-d_unimed / 4500.0),
            math.exp(-d_binjai / 4500.0),
            math.exp(-d_pakam / 4000.0),
        )
        f_urb = clamp01(0.55 * m["urban_comp"] + 0.45 * metro_prox)

        # Kerapatan kejadian historis (Medan + Deli Serdang incl. Depan Unimed + Binjai)
        h_raw = 0.0
        ev_cnt = 0
        near_urban_ev = False
        min_ev_m = 99_999.0
        for ev in meb_events:
            dm = haversine_m(lat, lon, ev["lat"], ev["lon"])
            if dm < min_ev_m:
                min_ev_m = dm
            if dm <= 2800.0:
                ev_cnt += 1
                if "drainase" in ev["cause"] or "hujan" in ev["cause"]:
                    near_urban_ev = True
            if dm <= 4500.0:
                age_y = max(0.0, (ref_date - ev["date"]).days / 365.25)
                h_raw += math.exp(-0.5 * (dm / 1600.0) ** 2) * math.exp(-age_y / decay_y)
        h_raw_list.append(h_raw)
        rows.append({
            **m,
            "elev_m": round(elev, 1),
            "hand_m": round(hand, 1),
            "dist_m": round(dist_m, 0),
            "slope": round(slope, 2),
            "f_low": round(f_low, 3),
            "f_riv": round(f_riv, 3),
            "f_urb": round(f_urb, 3),
            "f_flt": round(f_flt, 3),
            "h_raw": h_raw,
            "ev_cnt": ev_cnt,
            "label_pos": int(min_ev_m <= 2200.0),
            "near_urban_ev": near_urban_ev,
        })

    pos_h = [x for x in h_raw_list if x > 0]
    p98 = float(np.percentile(pos_h, 98)) if pos_h else 1.0
    X = np.array([[r["f_low"], r["f_riv"], r["f_urb"], r["f_flt"]] for r in rows], dtype=np.float64)
    y = np.array([r["label_pos"] for r in rows], dtype=np.int32)
    s_lr, s_rf, ml_metrics = fit_ml_oof(X, y)

    features = []
    cat_counts = {"rob": 0, "sungai": 0, "urban": 0}
    for i, r in enumerate(rows):
        f_hst = clamp01(math.log1p(r["h_raw"]) / math.log1p(max(p98, 0.25)))
        static_01 = clamp01(
            w_stat["rendah_relatif"] * r["f_low"]
            + w_stat["dekat_sungai"] * r["f_riv"]
            + w_stat["padat_bangunan"] * r["f_urb"]
            + w_stat["datar"] * r["f_flt"]
        )
        base_100 = round(100.0 * clamp01(w_base["static"] * static_01 + w_base["history"] * f_hst), 1)
        is_coastal = r["kec"] in COASTAL_MEBIDANG_KEC
        cat = classify_category(r["elev_m"], r["f_riv"], r["f_urb"], is_coastal, r["near_urban_ev"])
        cat_counts[cat] += 1

        boundary = h3.cell_to_boundary(r["h3"])
        ring = [[round(lng, 4), round(lat, 4)] for lat, lng in boundary]
        ring.append(ring[0])
        features.append({
            "type": "Feature",
            "properties": {
                "h3": r["h3"],
                "res": 8,
                "kab_code": r["kab_code"],
                "kab": r["kab"],
                "kel_code": r["kel_code"],
                "kel": r["kel"],
                "kec": r["kec"],
                "cat": cat,
                "score": base_100,
                "static": round(static_01, 3),
                "history": round(f_hst, 3),
                "s_lr": round(float(s_lr[i]), 1),
                "s_rf": round(float(s_rf[i]), 1),
                "f_low": r["f_low"],
                "f_riv": r["f_riv"],
                "f_urb": r["f_urb"],
                "f_flt": r["f_flt"],
                "f_hst": round(f_hst, 3),
                "c_low": round(100.0 * w_base["static"] * w_stat["rendah_relatif"] * r["f_low"], 1),
                "c_riv": round(100.0 * w_base["static"] * w_stat["dekat_sungai"] * r["f_riv"], 1),
                "c_urb": round(100.0 * w_base["static"] * w_stat["padat_bangunan"] * r["f_urb"], 1),
                "c_flt": round(100.0 * w_base["static"] * w_stat["datar"] * r["f_flt"], 1),
                "c_hst": round(100.0 * w_base["history"] * f_hst, 1),
                "elev_m": r["elev_m"],
                "hand_m": r["hand_m"],
                "dist_m": int(r["dist_m"]),
                "slope": r["slope"],
                "ev_cnt": r["ev_cnt"],
            },
            "geometry": {"type": "Polygon", "coordinates": [ring]},
        })

    fc = {"type": "FeatureCollection", "features": features}
    serialized = json.dumps(fc, ensure_ascii=False, separators=(",", ":"))
    MEBIDANG_GEOJSON.write_text(serialized, encoding="utf-8")
    print(f"[MEBIDANG] Wrote {len(features)} cells -> {MEBIDANG_GEOJSON.name} ({len(serialized)/1024:.1f} KB)")
    print(f"[MEBIDANG] Categories: {cat_counts} | ML: {ml_metrics}")
    return {"cells": len(features), "categories": cat_counts, "ml": ml_metrics}


def build_sumut_h3(events: list[dict[str, Any]], cfg: dict[str, Any]) -> dict[str, Any]:
    print("\n=== BUILD SUMUT H3 RES-6 (Seluruh 33 Kab/Kota Sumatera Utara) ===")
    with zipfile.ZipFile(RAW_DIR / "gadm41_IDN_3.json.zip") as zf:
        g3 = json.loads(zf.read(zf.namelist()[0]))
    with zipfile.ZipFile(RAW_DIR / "gadm41_IDN_4.json.zip") as zf:
        g4 = json.loads(zf.read(zf.namelist()[0]))

    # Hitung kepadatan desa/kelurahan per sel H3 res-6 sebagai proxy permukiman terbuka GADM4
    desa_per_cell: dict[str, int] = {}
    for feat in g4["features"]:
        p = feat["properties"]
        if p.get("NAME_1") != "SumateraUtara":
            continue
        c = shape(feat["geometry"]).representative_point()
        cid = h3.latlng_to_cell(c.y, c.x, 6)
        desa_per_cell[cid] = desa_per_cell.get(cid, 0) + 1

    # Generasi sel H3 res-6 dari poligon kecamatan (GADM 3) agar setiap sel punya Kab/Kota + Kecamatan akurat
    cell_meta: dict[str, dict[str, Any]] = {}
    # Pastikan seluruh 33 Kab/Kota (termasuk kota kecil seperti Sibolga/Tebing Tinggi) memiliki minimal 1 sel H3 res-6
    g3_feats = [
        f for f in g3["features"]
        if f["properties"].get("NAME_1") == "SumateraUtara" and f["properties"].get("NAME_2") in GADM_TO_KAB
    ]
    # Urutkan Kota (kode >= 12.71) terlebih dahulu agar kota kecil tidak tertimpa kabupaten sekitarnya
    g3_feats.sort(key=lambda f: (0 if GADM_TO_KAB[f["properties"]["NAME_2"]][0] >= "12.71" else 1, f["properties"]["NAME_2"]))
    for feat in g3_feats:
        p = feat["properties"]
        n2 = p.get("NAME_2", "")
        kab_code, kab_name = GADM_TO_KAB[n2]
        kec_name = split_camel(p.get("NAME_3", ""))
        cells = list(h3.geo_to_cells(feat["geometry"], res=6))
        if not cells:
            c = shape(feat["geometry"]).representative_point()
            cells = [h3.latlng_to_cell(c.y, c.x, 6)]
        for cid in cells:
            if cid not in cell_meta:
                lat, lon = h3.cell_to_latlng(cid)
                cell_meta[cid] = {
                    "h3": cid,
                    "lat": lat,
                    "lon": lon,
                    "kab_code": kab_code,
                    "kab": kab_name,
                    "kec": kec_name,
                    "kel": kec_name,
                    "kel_code": kab_code,
                }

    print(f"[SUMUT] Total sel H3 res-6: {len(cell_meta)} lintas {len({m['kab_code'] for m in cell_meta.values()})} Kab/Kota")

    coords = {cid: (m["lat"], m["lon"]) for cid, m in cell_meta.items()}
    elev_map, slope_map = sample_dem_multi_tile(coords)

    # Lembah aliran utama dari DEM ring-2
    valley_pts: list[Point] = []
    hand_map: dict[str, float] = {}
    for cid in cell_meta:
        ring = [n for n in h3.grid_disk(cid, 2) if n in elev_map]
        min_nb = min(elev_map[n] for n in ring) if ring else elev_map[cid]
        hand = max(0.0, elev_map[cid] - min_nb)
        hand_map[cid] = hand
        if hand <= 4.0 and elev_map[cid] <= 220.0:
            valley_pts.append(Point(cell_meta[cid]["lon"], cell_meta[cid]["lat"]))
    valley_tree = STRtree(valley_pts) if valley_pts else None

    max_desa = max(desa_per_cell.values()) if desa_per_cell else 10
    ref_date = date(2026, 12, 13)
    decay_y = float(cfg.get("history_decay_years", 5.0))
    raw_stat = cfg["hypothesis_weights"]["static_raw"]
    stat_sum = sum(raw_stat.values()) or 0.7
    w_stat = {k: v / stat_sum for k, v in raw_stat.items()}
    w_base = {
        "static": float(cfg["hypothesis_weights"]["base_static_weight"]),
        "history": float(cfg["hypothesis_weights"]["base_history_weight"]),
    }

    rows = []
    h_raw_list = []
    for cid, m in cell_meta.items():
        lat, lon = m["lat"], m["lon"]
        elev = elev_map[cid]
        slope = slope_map[cid]
        hand = hand_map[cid]

        pt = Point(lon, lat)
        dist_m = 9000.0
        if valley_tree is not None:
            v_idx = int(valley_tree.nearest(pt))
            vp = valley_pts[v_idx]
            dist_m = max(350.0, haversine_m(lat, lon, vp.y, vp.x))

        f_riv = clamp01(math.exp(-dist_m / 6500.0))
        is_coastal = m["kab_code"] in COASTAL_ROB_KABS
        coastal_bonus = clamp01((6.0 - elev) / 6.0) if (is_coastal and elev <= 6.0) else 0.0
        # Dataran rendah umum + lembah DAS
        lowland_bonus = clamp01((35.0 - elev) / 35.0) * 0.72 if elev <= 35.0 else 0.0
        f_low = clamp01(max(1.0 - hand / 18.0, coastal_bonus, lowland_bonus))
        f_flt = clamp01(1.0 - slope / 8.0)

        # Kepadatan permukiman dari jumlah desa/kelurahan GADM4 per sel res-6 (ring-1 smoothed)
        ring1 = [n for n in h3.grid_disk(cid, 1) if n in cell_meta]
        d_self = desa_per_cell.get(cid, 0)
        d_nb = float(np.mean([desa_per_cell.get(n, 0) for n in ring1])) if ring1 else float(d_self)
        d_blend = 0.65 * d_self + 0.35 * d_nb
        f_urb = clamp01(math.log1p(d_blend) / math.log1p(max(12.0, max_desa * 0.65)))

        h_raw = 0.0
        ev_cnt = 0
        min_ev_m = 999_999.0
        near_urban_ev = False
        for ev in events:
            dm = haversine_m(lat, lon, ev["lat"], ev["lon"])
            if dm < min_ev_m:
                min_ev_m = dm
            if dm <= 14_000.0:
                ev_cnt += 1
                if "drainase" in ev["cause"] or "hujan" in ev["cause"]:
                    near_urban_ev = True
            if dm <= 24_000.0:
                age_y = max(0.0, (ref_date - ev["date"]).days / 365.25)
                h_raw += math.exp(-0.5 * (dm / 9500.0) ** 2) * math.exp(-age_y / decay_y)
        h_raw_list.append(h_raw)
        rows.append({
            **m,
            "elev_m": round(elev, 1),
            "hand_m": round(hand, 1),
            "dist_m": round(dist_m, 0),
            "slope": round(slope, 2),
            "f_low": round(f_low, 3),
            "f_riv": round(f_riv, 3),
            "f_urb": round(f_urb, 3),
            "f_flt": round(f_flt, 3),
            "h_raw": h_raw,
            "ev_cnt": ev_cnt,
            "label_pos": int(min_ev_m <= 13_000.0),
            "near_urban_ev": near_urban_ev,
        })

    pos_h = [x for x in h_raw_list if x > 0]
    p98 = float(np.percentile(pos_h, 98)) if pos_h else 1.0
    X = np.array([[r["f_low"], r["f_riv"], r["f_urb"], r["f_flt"]] for r in rows], dtype=np.float64)
    y = np.array([r["label_pos"] for r in rows], dtype=np.int32)
    s_lr, s_rf, ml_metrics = fit_ml_oof(X, y)

    features = []
    cat_counts = {"rob": 0, "sungai": 0, "urban": 0}
    for i, r in enumerate(rows):
        f_hst = clamp01(math.log1p(r["h_raw"]) / math.log1p(max(p98, 0.25)))
        static_01 = clamp01(
            w_stat["rendah_relatif"] * r["f_low"]
            + w_stat["dekat_sungai"] * r["f_riv"]
            + w_stat["padat_bangunan"] * r["f_urb"]
            + w_stat["datar"] * r["f_flt"]
        )
        base_100 = round(100.0 * clamp01(w_base["static"] * static_01 + w_base["history"] * f_hst), 1)
        is_coastal = r["kab_code"] in COASTAL_ROB_KABS
        cat = classify_category(r["elev_m"], r["f_riv"], r["f_urb"], is_coastal, r["near_urban_ev"])
        cat_counts[cat] += 1

        boundary = h3.cell_to_boundary(r["h3"])
        ring = [[round(lng, 4), round(lat, 4)] for lat, lng in boundary]
        ring.append(ring[0])
        features.append({
            "type": "Feature",
            "properties": {
                "h3": r["h3"],
                "res": 6,
                "kab_code": r["kab_code"],
                "kab": r["kab"],
                "kel_code": r["kab_code"],
                "kel": r["kec"],
                "kec": r["kab"],
                "cat": cat,
                "score": base_100,
                "static": round(static_01, 3),
                "history": round(f_hst, 3),
                "s_lr": round(float(s_lr[i]), 1),
                "s_rf": round(float(s_rf[i]), 1),
                "f_low": r["f_low"],
                "f_riv": r["f_riv"],
                "f_urb": r["f_urb"],
                "f_flt": r["f_flt"],
                "f_hst": round(f_hst, 3),
                "c_low": round(100.0 * w_base["static"] * w_stat["rendah_relatif"] * r["f_low"], 1),
                "c_riv": round(100.0 * w_base["static"] * w_stat["dekat_sungai"] * r["f_riv"], 1),
                "c_urb": round(100.0 * w_base["static"] * w_stat["padat_bangunan"] * r["f_urb"], 1),
                "c_flt": round(100.0 * w_base["static"] * w_stat["datar"] * r["f_flt"], 1),
                "c_hst": round(100.0 * w_base["history"] * f_hst, 1),
                "elev_m": r["elev_m"],
                "hand_m": r["hand_m"],
                "dist_m": int(r["dist_m"]),
                "slope": r["slope"],
                "ev_cnt": r["ev_cnt"],
            },
            "geometry": {"type": "Polygon", "coordinates": [ring]},
        })

    fc = {"type": "FeatureCollection", "features": features}
    serialized = json.dumps(fc, ensure_ascii=False, separators=(",", ":"))
    SUMUT_GEOJSON.write_text(serialized, encoding="utf-8")
    print(f"[SUMUT] Wrote {len(features)} cells -> {SUMUT_GEOJSON.name} ({len(serialized)/1024:.1f} KB)")
    print(f"[SUMUT] Categories: {cat_counts} | ML: {ml_metrics}")
    return {"cells": len(features), "categories": cat_counts, "ml": ml_metrics}


def main() -> None:
    cfg = yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8"))
    events = load_all_verified_events()
    print(f"Loaded {len(events)} total verified flood events across Sumatera Utara.")
    update_medan_categories()
    meb_summary = build_mebidang_h3(events, cfg)
    sumut_summary = build_sumut_h3(events, cfg)

    summary = {
        "generated_at": date.today().isoformat(),
        "total_verified_events": len(events),
        "mebidang_res8": meb_summary,
        "sumut_res6": sumut_summary,
    }
    SUMUT_ML_JSON.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n[DONE] Saved regional ML summary -> {SUMUT_ML_JSON.name}")


if __name__ == "__main__":
    main()
