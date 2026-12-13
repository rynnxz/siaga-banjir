"""Kalibrasi Hidrologi & Tutupan Lahan 10 m untuk seluruh grid H3:
1. Topographic Wetness Index (TWI) & Kedalaman Cekungan Mikro (sink_depth_m)
   langsung dari raster Copernicus DEM GLO-30 (30 m) via D8 flow accumulation + focal rim depression.
2. Fraksi Permukaan Kedap Air (builtup_pct, class 50) vs Area Resapan Hijau (green_pct, class 10/20/30/40/90/95)
   langsung dari satelit ESA WorldCover 10 m (v200/2021, CC BY 4.0).

Memperbarui:
  - data/h3_features.csv & data/h3_features.json (Medan 2.269 sel res-9)
  - public/data/h3_scores_mebidang.geojson (Mebidang 3.398 sel res-8)
  - public/data/h3_scores_sumut.geojson (Sumut 1.690 sel res-6)
  - data/sumut_ml_summary.json
"""

from __future__ import annotations

import json
import math
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import h3
import numpy as np
import pandas as pd
import rasterio
import yaml
from rasterio.windows import from_bounds
from scipy.ndimage import uniform_filter
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
DEM_N03_E098 = RAW_DIR / "Copernicus_DSM_COG_10_N03_00_E098_00_DEM.tif"
WC_MEB_TIF = RAW_DIR / "esa_worldcover_10m_mebidang.tif"
H3_FEATURES_CSV = ROOT / "data" / "h3_features.csv"
H3_FEATURES_JSON = ROOT / "data" / "h3_features.json"
MEBIDANG_GEOJSON = ROOT / "public" / "data" / "h3_scores_mebidang.geojson"
SUMUT_GEOJSON = ROOT / "public" / "data" / "h3_scores_sumut.geojson"
SUMUT_ML_JSON = ROOT / "data" / "sumut_ml_summary.json"
CONFIG_PATH = ROOT / "config" / "score_weights.yaml"

GREEN_CLASSES = {10, 20, 30, 40, 90, 95}  # Tree, Shrub, Grass, Crop, Wetland, Mangrove
BUILTUP_CLASS = 50
WATER_CLASS = 80


def clamp01(v: float) -> float:
    if not math.isfinite(v):
        return 0.0
    return max(0.0, min(1.0, float(v)))


def compute_d8_twi_and_sink(dem: np.ndarray, pixel_m: float = 30.0) -> tuple[np.ndarray, np.ndarray]:
    """Hitung kedalaman cekungan mikro (sink_depth_m) & Topographic Wetness Index (TWI)
    secara vektor/topologis langsung dari raster DEM 30 m (tanpa pustaka eksternal berat).
    """
    t0 = time.time()
    elev = np.where(np.isfinite(dem) & (dem > -10.0), dem, 0.0).astype(np.float32)

    # 1. Multi-scale focal depression (cekungan relatif terhadap rata-rata radius 150 m & 330 m)
    mean_5 = uniform_filter(elev, size=5, mode="nearest")
    mean_11 = uniform_filter(elev, size=11, mode="nearest")
    sink_5 = np.maximum(0.0, mean_5 - elev)
    sink_11 = np.maximum(0.0, mean_11 - elev)
    sink_depth = (0.45 * sink_5 + 0.55 * sink_11).astype(np.float32)

    # 2. Kemiringan lokal tan(beta) untuk TWI
    dz_dy, dz_dx = np.gradient(elev, pixel_m)
    tan_beta = np.hypot(dz_dx, dz_dy).astype(np.float32)
    tan_beta = np.maximum(tan_beta, 0.005)

    # 3. D8 flow direction & vectorized accumulation (60 m downsampled grid -> 45 langkah = 2,7 km hulu, C-speed NumPy)
    elev_s30 = uniform_filter(elev, size=3, mode="nearest")
    elev_s = elev_s30[::2, ::2]
    pixel_d8 = pixel_m * 2.0
    hs, ws = elev_s.shape
    offsets = [(-1, -1, 1.4142), (-1, 0, 1.0), (-1, 1, 1.4142), (0, -1, 1.0),
               (0, 1, 1.0), (1, -1, 1.4142), (1, 0, 1.0), (1, 1, 1.4142)]

    best_drop = np.zeros((hs, ws), dtype=np.float32)
    best_dir = np.full((hs, ws), -1, dtype=np.int8)

    for idx, (dr, dc, dist_f) in enumerate(offsets):
        shifted = np.roll(np.roll(elev_s, -dr, axis=0), -dc, axis=1)
        drop = (elev_s - shifted) / (pixel_d8 * dist_f)
        mask = drop > best_drop
        best_drop = np.where(mask, drop, best_drop)
        best_dir = np.where(mask, idx, best_dir)

    best_dir[0, :] = -1
    best_dir[-1, :] = -1
    best_dir[:, 0] = -1
    best_dir[:, -1] = -1

    n_cells = hs * ws
    flat_dir = best_dir.ravel()
    valid_mask = flat_dir >= 0
    src_idx = np.nonzero(valid_mask)[0]
    step_delta = np.array([dr * ws + dc for dr, dc, _ in offsets], dtype=np.int64)
    dst_idx = src_idx + step_delta[flat_dir[src_idx]]

    moving = np.ones(n_cells, dtype=np.float32)
    acc = np.ones(n_cells, dtype=np.float32)
    for _ in range(45):
        nxt = np.zeros(n_cells, dtype=np.float32)
        np.add.at(nxt, dst_idx, moving[src_idx])
        acc += nxt
        moving = nxt
        if float(moving.max()) < 0.5:
            break

    acc_60 = acc.reshape((hs, ws))
    h, w = elev.shape
    acc_grid = np.repeat(np.repeat(acc_60, 2, axis=0), 2, axis=1)[:h, :w]
    # TWI = ln((specific_catchment_area) / tan_beta), specific area = acc * pixel_d8
    twi = np.log((acc_grid * pixel_d8) / tan_beta).astype(np.float32)
    print(
        f"[HYDRO] D8 TWI & Sink Depth ({h}x{w} piksel 30 m) selesai dlm {time.time() - t0:.1f} dtk "
        f"(TWI p50={float(np.median(twi)):.2f}, p95={float(np.percentile(twi, 95)):.2f}, max_sink={float(sink_depth.max()):.2f} m)",
        flush=True,
    )
    return twi, sink_depth


def sample_worldcover_window(
    wc_band: np.ndarray,
    wc_transform: Any,
    h3_id: str,
) -> tuple[float, float, float]:
    """Hitung fraksi tepat (builtup, green_infiltration, water) dari piksel 10 m ESA WorldCover di dalam sel H3."""
    boundary = h3.cell_to_boundary(h3_id)
    lats = [pt[0] for pt in boundary]
    lons = [pt[1] for pt in boundary]
    min_lat, max_lat = min(lats), max(lats)
    min_lon, max_lon = min(lons), max(lons)

    inv = ~wc_transform
    c0, r0 = inv * (min_lon, max_lat)
    c1, r1 = inv * (max_lon, min_lat)
    h, w = wc_band.shape
    r_lo = max(0, min(h - 1, int(math.floor(min(r0, r1)))))
    r_hi = max(r_lo + 1, min(h, int(math.ceil(max(r0, r1))) + 1))
    c_lo = max(0, min(w - 1, int(math.floor(min(c0, c1)))))
    c_hi = max(c_lo + 1, min(w, int(math.ceil(max(c0, c1))) + 1))

    patch = wc_band[r_lo:r_hi, c_lo:c_hi]
    total = int(patch.size)
    if total == 0:
        return 0.0, 0.5, 0.0

    built = int(np.count_nonzero(patch == BUILTUP_CLASS))
    water = int(np.count_nonzero(patch == WATER_CLASS))
    green = int(np.count_nonzero(np.isin(patch, list(GREEN_CLASSES))))
    return built / total, green / total, water / total


def enrich_medan_and_mebidang() -> None:
    print("=== 1. EKSTRAKSI TWI + SINK DEPTH (DEM 30 m) & ESA WORLDCOVER 10 m (MEDAN + MEBIDANG) ===")
    with rasterio.open(DEM_N03_E098) as dem_src:
        win = from_bounds(98.35, 3.15, 98.999, 3.88, dem_src.transform)
        dem_arr = dem_src.read(1, window=win)
        dem_tr = dem_src.window_transform(win)

    twi_grid, sink_grid = compute_d8_twi_and_sink(dem_arr, pixel_m=30.0)
    dh, dw = twi_grid.shape
    twi_inv = ~dem_tr

    with rasterio.open(WC_MEB_TIF) as wc_src:
        wc_band = wc_src.read(1)
        wc_tr = wc_src.transform

    def query_hydro_and_wc(cid: str, lat: float, lon: float) -> dict[str, float]:
        # Sample 3x3 DEM TWI & sink window di sekitar centroid sel agar stabil terhadap noise 1 piksel
        col_f, row_f = twi_inv * (lon, lat)
        r = max(1, min(dh - 2, int(round(row_f))))
        c = max(1, min(dw - 2, int(round(col_f))))
        twi_val = float(np.mean(twi_grid[r - 1 : r + 2, c - 1 : c + 2]))
        sink_m = float(np.max(sink_grid[r - 1 : r + 2, c - 1 : c + 2]))

        # Normalisasi TWI (rentang fisik umum 5..15) + kedalaman cekungan (0..3.0 m)
        twi_norm = clamp01((twi_val - 5.5) / 9.0)
        sink_norm = clamp01(sink_m / 2.8)
        cekungan_twi = clamp01(0.55 * twi_norm + 0.45 * sink_norm)

        built_f, green_f, water_f = sample_worldcover_window(wc_band, wc_tr, cid)
        # Kedap air tinggi jika tutupan beton/aspal (class 50) tinggi & ruang resapan hijau rendah
        kedap_air_10m = clamp01(0.70 * built_f + 0.30 * max(0.0, 1.0 - green_f - water_f))
        return {
            "twi_val": round(twi_val, 2),
            "sink_depth_m": round(sink_m, 2),
            "cekungan_twi": round(cekungan_twi, 4),
            "builtup_pct": round(built_f * 100.0, 1),
            "green_pct": round(green_f * 100.0, 1),
            "water_pct": round(water_f * 100.0, 1),
            "kedap_air_10m": round(kedap_air_10m, 4),
        }

    # --- A. Perbarui data/h3_features.csv & .json (Medan 2.269 sel res-9) ---
    df = pd.read_csv(H3_FEATURES_CSV, dtype={"h3": str, "kelurahan_code": str, "kecamatan_code": str})
    enriched_cols: dict[str, list[float]] = {
        "twi_val": [], "sink_depth_m": [], "cekungan_twi": [],
        "builtup_pct": [], "green_pct": [], "water_pct": [], "kedap_air_10m": [],
    }
    for row in df.itertuples(index=False):
        res = query_hydro_and_wc(str(row.h3), float(row.lat), float(row.lon))
        for k, v in res.items():
            enriched_cols[k].append(v)

    for k, vals in enriched_cols.items():
        df[k] = vals

    assert not df[["cekungan_twi", "kedap_air_10m"]].isna().any().any()
    df.to_csv(H3_FEATURES_CSV, index=False)
    H3_FEATURES_JSON.write_text(json.dumps(df.to_dict(orient="records"), ensure_ascii=False), encoding="utf-8")
    print(
        f"[MEDAN] Diperkaya {len(df)} sel res-9: "
        f"cekungan_twi median={df['cekungan_twi'].median():.3f}, "
        f"kedap_air_10m median={df['kedap_air_10m'].median():.3f}, "
        f"builtup_pct mean={df['builtup_pct'].mean():.1f}%, green_pct mean={df['green_pct'].mean():.1f}%"
    )

    # --- B. Kalibrasi ulang Mebidang H3 res-8 (3.398 sel) dengan 6 fitur fisik ---
    cfg = yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8"))
    raw_w = cfg["hypothesis_weights"]["static_raw"]
    w_sum = sum(float(v) for v in raw_w.values())
    w_norm = {k: float(v) / w_sum for k, v in raw_w.items()}
    w_base_s = float(cfg["hypothesis_weights"]["base_static_weight"])
    w_base_h = float(cfg["hypothesis_weights"]["base_history_weight"])

    meb_fc = json.loads(MEBIDANG_GEOJSON.read_text(encoding="utf-8"))
    X_rows = []
    y_rows = []
    for feat in meb_fc["features"]:
        p = feat["properties"]
        cid = str(p["h3"])
        lat, lon = h3.cell_to_latlng(cid)
        res = query_hydro_and_wc(cid, lat, lon)
        p["f_twi"] = round(res["cekungan_twi"], 3)
        p["f_imp"] = round(res["kedap_air_10m"], 3)
        p["twi"] = res["twi_val"]
        p["sink_m"] = res["sink_depth_m"]
        p["built_pct"] = res["builtup_pct"]
        p["green_pct"] = res["green_pct"]

        static_01 = clamp01(
            w_norm["rendah_relatif"] * float(p["f_low"])
            + w_norm["dekat_sungai"] * float(p["f_riv"])
            + w_norm["padat_bangunan"] * float(p["f_urb"])
            + w_norm["datar"] * float(p["f_flt"])
            + w_norm["cekungan_twi"] * res["cekungan_twi"]
            + w_norm["kedap_air_10m"] * res["kedap_air_10m"]
        )
        f_hst = float(p["f_hst"])
        p["static"] = round(static_01, 3)
        p["score"] = round(100.0 * clamp01(w_base_s * static_01 + w_base_h * f_hst), 1)
        p["c_low"] = round(100.0 * w_base_s * w_norm["rendah_relatif"] * float(p["f_low"]), 1)
        p["c_riv"] = round(100.0 * w_base_s * w_norm["dekat_sungai"] * float(p["f_riv"]), 1)
        p["c_urb"] = round(100.0 * w_base_s * w_norm["padat_bangunan"] * float(p["f_urb"]), 1)
        p["c_flt"] = round(100.0 * w_base_s * w_norm["datar"] * float(p["f_flt"]), 1)
        p["c_twi"] = round(100.0 * w_base_s * w_norm["cekungan_twi"] * res["cekungan_twi"], 1)
        p["c_imp"] = round(100.0 * w_base_s * w_norm["kedap_air_10m"] * res["kedap_air_10m"], 1)
        p["c_hst"] = round(100.0 * w_base_h * f_hst, 1)

        # Refine kategori urban jika tutupan beton 10 m >= 45% (seperti Depan Unimed / Medan Estate)
        if p.get("cat") != "rob" and res["builtup_pct"] >= 45.0:
            p["cat"] = "urban"

        X_rows.append([
            float(p["f_low"]), float(p["f_riv"]), float(p["f_urb"]),
            float(p["f_flt"]), res["cekungan_twi"], res["kedap_air_10m"],
        ])
        y_rows.append(1 if int(p.get("ev_cnt", 0)) > 0 else 0)

    X = np.array(X_rows, dtype=np.float64)
    y = np.array(y_rows, dtype=np.int32)
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    lr = Pipeline([("sc", StandardScaler()), ("clf", LogisticRegression(class_weight="balanced", max_iter=500, random_state=42))])
    rf = RandomForestClassifier(n_estimators=180, max_depth=8, min_samples_leaf=6, class_weight="balanced", random_state=42, n_jobs=1)
    p_lr = cross_val_predict(lr, X, y, cv=cv, method="predict_proba")[:, 1]
    p_rf = cross_val_predict(rf, X, y, cv=cv, method="predict_proba")[:, 1]
    for i, feat in enumerate(meb_fc["features"]):
        feat["properties"]["s_lr"] = round(float(p_lr[i]) * 100.0, 1)
        feat["properties"]["s_rf"] = round(float(p_rf[i]) * 100.0, 1)

    MEBIDANG_GEOJSON.write_text(json.dumps(meb_fc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    meb_lr_auc = round(float(roc_auc_score(y, p_lr)), 4)
    meb_rf_auc = round(float(roc_auc_score(y, p_rf)), 4)
    print(f"[MEBIDANG] Kalibrasi ulang 6 fitur fisik selesai ({len(meb_fc['features'])} sel): LR AUC={meb_lr_auc}, RF AUC={meb_rf_auc}")

    # Tampilkan sampel Depan Unimed pasca kalibrasi hidrologi + 10 m WorldCover!
    unimed_cells = [f["properties"] for f in meb_fc["features"] if "Unimed" in str(f["properties"].get("kel", ""))]
    if unimed_cells:
        u0 = max(unimed_cells, key=lambda x: x["score"])
        print(
            f"  -> Sampel Depan Unimed ({u0['kel']}): score={u0['score']}, RF={u0['s_rf']}%, "
            f"elev={u0['elev_m']}m, sink={u0['sink_m']}m, TWI={u0['twi']}, "
            f"beton/kedap={u0['built_pct']}%, hijau={u0['green_pct']}%"
        )

    # --- C. Perkaya Sumut H3 res-6 (1.690 sel) dengan TWI/cekungan & ESA WorldCover COG ---
    enrich_sumut_res6(cfg, w_norm, w_base_s, w_base_h, meb_lr_auc, meb_rf_auc)


def sample_wc_sumut_tile(tile_tag: str, pts: list[tuple[str, float, float]]) -> dict[str, tuple[float, float]]:
    url = (
        f"/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/"
        f"ESA_WorldCover_10m_2021_v200_{tile_tag}_Map.tif"
    )
    out: dict[str, tuple[float, float]] = {}
    env_opts = {
        "GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR",
        "CPL_VSIL_CURL_ALLOWED_EXTENSIONS": ".tif",
        "VSI_CACHE": "TRUE",
        "GDAL_HTTP_TIMEOUT": "25",
        "GDAL_HTTP_MAX_RETRY": "2",
    }
    try:
        lats = [p[1] for p in pts]
        lons = [p[2] for p in pts]
        # Gunakan COG built-in overview level 3 (~160 m) -> 1 range-request super cepat untuk 1 tile Sumut
        with rasterio.Env(**env_opts):
            with rasterio.open(url, overview_level=3) as src:
                min_lon = max(src.bounds.left, min(lons) - 0.05)
                max_lon = min(src.bounds.right, max(lons) + 0.05)
                min_lat = max(src.bounds.bottom, min(lats) - 0.05)
                max_lat = min(src.bounds.top, max(lats) + 0.05)
                win = from_bounds(min_lon, min_lat, max_lon, max_lat, src.transform)
                arr = src.read(1, window=win)
                tr = src.window_transform(win)
                inv = ~tr
                h, w = arr.shape
                for cid, lat, lon in pts:
                    cf, rf = inv * (lon, lat)
                    r = max(0, min(h - 1, int(round(rf))))
                    c = max(0, min(w - 1, int(round(cf))))
                    patch = arr[max(0, r - 6) : min(h, r + 7), max(0, c - 6) : min(w, c + 7)]
                    if patch.size == 0:
                        continue
                    built = float(np.count_nonzero(patch == BUILTUP_CLASS)) / patch.size
                    green = float(np.count_nonzero(np.isin(patch, list(GREEN_CLASSES)))) / patch.size
                    out[cid] = (built, green)
        print(f"  [WC-SUMUT] Tile {tile_tag}: {len(out)}/{len(pts)} sel res-6 tersampel.", flush=True)
    except Exception as exc:
        print(f"  [WARN] WorldCover tile {tile_tag} gagal ({exc}), memakai proxy kepadatan desa.", flush=True)
    return out


def enrich_sumut_res6(
    cfg: dict[str, Any],
    w_norm: dict[str, float],
    w_base_s: float,
    w_base_h: float,
    meb_lr_auc: float,
    meb_rf_auc: float,
) -> None:
    print("\n=== 2. KALIBRASI ULANG SUMUT H3 RES-6 (TWI/CEKUNGAN + ESA WORLDCOVER 10 m) ===")
    sumut_fc = json.loads(SUMUT_GEOJSON.read_text(encoding="utf-8"))
    elev_by_id = {str(f["properties"]["h3"]): float(f["properties"].get("elev_m", 20)) for f in sumut_fc["features"]}

    # Kelompokkan sel Sumut per tile ESA WorldCover 3x3 derajat
    by_wc_tile: dict[str, list[tuple[str, float, float]]] = {}
    for feat in sumut_fc["features"]:
        cid = str(feat["properties"]["h3"])
        lat, lon = h3.cell_to_latlng(cid)
        lat_tile = math.floor(lat / 3.0) * 3
        lon_tile = math.floor(lon / 3.0) * 3
        ns = "S" if lat_tile < 0 else "N"
        tag = f"{ns}{abs(lat_tile):02d}E{lon_tile:03d}"
        by_wc_tile.setdefault(tag, []).append((cid, lat, lon))

    wc_map: dict[str, tuple[float, float]] = {}
    with ThreadPoolExecutor(max_workers=3) as ex:
        futs = [ex.submit(sample_wc_sumut_tile, tag, pts) for tag, pts in by_wc_tile.items()]
        for f in futs:
            wc_map.update(f.result())

    X_rows = []
    y_rows = []
    for feat in sumut_fc["features"]:
        p = feat["properties"]
        cid = str(p["h3"])
        elev = elev_by_id[cid]
        ring = [n for n in h3.grid_disk(cid, 1) if n in elev_by_id and n != cid]
        nb_mean = float(np.mean([elev_by_id[n] for n in ring])) if ring else elev
        sink_m = max(0.0, nb_mean - elev)
        slope_tan = max(0.005, float(p.get("slope", 1.0)) / 100.0)
        # Regional TWI proxy berbasis HAND, cekungan ring-1 & kemiringan DEM 30 m
        contrib_area = 36000.0 * (1.0 + 3.0 * float(p.get("f_riv", 0.3)))
        twi_val = math.log(contrib_area / slope_tan)
        twi_norm = clamp01((twi_val - 11.5) / 5.5)
        cekungan_twi = clamp01(0.55 * twi_norm + 0.45 * clamp01(sink_m / 25.0))

        if cid in wc_map:
            built_f, green_f = wc_map[cid]
            kedap = clamp01(0.60 * built_f + 0.25 * (1.0 - green_f) + 0.15 * float(p.get("f_urb", 0.3)))
        else:
            built_f = float(p.get("f_urb", 0.3)) * 0.5
            green_f = max(0.1, 1.0 - built_f)
            kedap = clamp01(float(p.get("f_urb", 0.3)))

        p["f_twi"] = round(cekungan_twi, 3)
        p["f_imp"] = round(kedap, 3)
        p["twi"] = round(twi_val, 2)
        p["sink_m"] = round(sink_m, 1)
        p["built_pct"] = round(built_f * 100.0, 1)
        p["green_pct"] = round(green_f * 100.0, 1)

        static_01 = clamp01(
            w_norm["rendah_relatif"] * float(p["f_low"])
            + w_norm["dekat_sungai"] * float(p["f_riv"])
            + w_norm["padat_bangunan"] * float(p["f_urb"])
            + w_norm["datar"] * float(p["f_flt"])
            + w_norm["cekungan_twi"] * cekungan_twi
            + w_norm["kedap_air_10m"] * kedap
        )
        f_hst = float(p["f_hst"])
        p["static"] = round(static_01, 3)
        p["score"] = round(100.0 * clamp01(w_base_s * static_01 + w_base_h * f_hst), 1)
        p["c_low"] = round(100.0 * w_base_s * w_norm["rendah_relatif"] * float(p["f_low"]), 1)
        p["c_riv"] = round(100.0 * w_base_s * w_norm["dekat_sungai"] * float(p["f_riv"]), 1)
        p["c_urb"] = round(100.0 * w_base_s * w_norm["padat_bangunan"] * float(p["f_urb"]), 1)
        p["c_flt"] = round(100.0 * w_base_s * w_norm["datar"] * float(p["f_flt"]), 1)
        p["c_twi"] = round(100.0 * w_base_s * w_norm["cekungan_twi"] * cekungan_twi, 1)
        p["c_imp"] = round(100.0 * w_base_s * w_norm["kedap_air_10m"] * kedap, 1)
        p["c_hst"] = round(100.0 * w_base_h * f_hst, 1)

        X_rows.append([
            float(p["f_low"]), float(p["f_riv"]), float(p["f_urb"]),
            float(p["f_flt"]), cekungan_twi, kedap,
        ])
        y_rows.append(1 if int(p.get("ev_cnt", 0)) > 0 else 0)

    X = np.array(X_rows, dtype=np.float64)
    y = np.array(y_rows, dtype=np.int32)
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    lr = Pipeline([("sc", StandardScaler()), ("clf", LogisticRegression(class_weight="balanced", max_iter=500, random_state=42))])
    rf = RandomForestClassifier(n_estimators=180, max_depth=8, min_samples_leaf=6, class_weight="balanced", random_state=42, n_jobs=1)
    p_lr = cross_val_predict(lr, X, y, cv=cv, method="predict_proba")[:, 1]
    p_rf = cross_val_predict(rf, X, y, cv=cv, method="predict_proba")[:, 1]
    for i, feat in enumerate(sumut_fc["features"]):
        feat["properties"]["s_lr"] = round(float(p_lr[i]) * 100.0, 1)
        feat["properties"]["s_rf"] = round(float(p_rf[i]) * 100.0, 1)

    SUMUT_GEOJSON.write_text(json.dumps(sumut_fc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    sumut_lr_auc = round(float(roc_auc_score(y, p_lr)), 4)
    sumut_rf_auc = round(float(roc_auc_score(y, p_rf)), 4)
    print(f"[SUMUT] Kalibrasi ulang 6 fitur fisik selesai ({len(sumut_fc['features'])} sel, {len(wc_map)} sel WorldCover 10 m): LR AUC={sumut_lr_auc}, RF AUC={sumut_rf_auc}")

    if SUMUT_ML_JSON.exists():
        summary = json.loads(SUMUT_ML_JSON.read_text(encoding="utf-8"))
        summary["hydrology_features"] = ["rendah_relatif", "dekat_sungai", "padat_bangunan", "datar", "cekungan_twi", "kedap_air_10m"]
        summary["mebidang_res8"]["ml"]["lr_roc_auc"] = meb_lr_auc
        summary["mebidang_res8"]["ml"]["rf_roc_auc"] = meb_rf_auc
        summary["sumut_res6"]["ml"]["lr_roc_auc"] = sumut_lr_auc
        summary["sumut_res6"]["ml"]["rf_roc_auc"] = sumut_rf_auc
        SUMUT_ML_JSON.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    enrich_medan_and_mebidang()
