"""Fase R5: Sinkronkan 296 kejadian banjir terverifikasi ke seluruh fitur H3 & latih ulang 3 model ML
tanpa menghapus fitur hidrologi Copernicus DEM 30 m (D8 TWI/cekungan) & ESA WorldCover 10 m.

Langkah:
1. Perbarui kolom riwayat di data/h3_features.csv & data/h3_features.json dari data/flood_events_geocoded.csv (113 Medan).
2. Jalankan scripts/compute_scores.py (3 model ML 6 fitur fisik pada 2.269 sel Medan -> calibration_metrics.json, score_weights.yaml, h3_scores_medan.geojson).
3. Pasang kembali tag kategori (`cat`: sungai/rob/urban & `kab`) pada h3_scores_medan.geojson.
4. Perbarui riwayat, skor & latih ulang 5-fold CV LR/RF 6 fitur fisik pada h3_scores_mebidang.geojson (3.398 sel) & h3_scores_sumut.geojson (1.690 sel) memakai 296 kejadian, lalu perbarui data/sumut_ml_summary.json.
5. Jalankan scripts/aggregate_kelurahan_risk.py untuk menyinkronkan 3 berkas poligon kelurahan/kecamatan.
"""

from __future__ import annotations

import csv
import json
import math
import subprocess
import sys
from datetime import date
from pathlib import Path
from typing import Any

import h3
import numpy as np
import pandas as pd
import yaml
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT / "scripts"
DATA_DIR = ROOT / "data"
PUB_DATA_DIR = ROOT / "public" / "data"

CONFIG_PATH = ROOT / "config" / "score_weights.yaml"
H3_FEATURES_CSV = DATA_DIR / "h3_features.csv"
H3_FEATURES_JSON = DATA_DIR / "h3_features.json"
MEDAN_EVENTS_CSV = DATA_DIR / "flood_events_geocoded.csv"
SUMUT_EVENTS_CSV = DATA_DIR / "sumut_flood_events.csv"
MEBIDANG_GEOJSON = PUB_DATA_DIR / "h3_scores_mebidang.geojson"
SUMUT_GEOJSON = PUB_DATA_DIR / "h3_scores_sumut.geojson"
SUMUT_ML_JSON = DATA_DIR / "sumut_ml_summary.json"


def clamp01(v: float) -> float:
    if not math.isfinite(v):
        return 0.0
    return max(0.0, min(1.0, float(v)))


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2.0) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2.0) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def load_all_events() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    medan: list[dict[str, Any]] = []
    with MEDAN_EVENTS_CSV.open("r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            dt = date.fromisoformat(row["event_date"][:10])
            medan.append({
                "kelurahan_code": row["kelurahan_code"].strip(),
                "kab_code": "12.71",
                "event_date": dt,
                "year": dt.year,
                "lat": float(row["lat"]),
                "lon": float(row["lon"]),
                "confidence": int(row.get("confidence") or 2),
                "cause": (row.get("cause") or "").lower(),
            })

    sumut: list[dict[str, Any]] = []
    with SUMUT_EVENTS_CSV.open("r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            dt = date.fromisoformat(row["event_date"][:10])
            sumut.append({
                "kelurahan_code": row.get("kab_code", "").strip(),
                "kab_code": row.get("kab_code", "").strip(),
                "event_date": dt,
                "year": dt.year,
                "lat": float(row["lat"]),
                "lon": float(row["lon"]),
                "confidence": int(row.get("confidence") or 2),
                "cause": (row.get("cause") or "").lower(),
            })
    return medan, medan + sumut


def sync_medan_h3_history(medan_events: list[dict[str, Any]], cfg: dict[str, Any]) -> None:
    df = pd.read_csv(H3_FEATURES_CSV, dtype={"h3": str, "kelurahan_code": str, "kecamatan_code": str})
    decay_years = float(cfg["history_decay_years"])
    ref_date = date(2026, 12, 14)

    kel_hist_all: dict[str, float] = {}
    kel_hist_pre25: dict[str, float] = {}
    kel_ev_count: dict[str, int] = {}
    kel_ev_2526: dict[str, int] = {}

    for ev in medan_events:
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

    raw_all: list[float] = []
    raw_pre25: list[float] = []
    kel_tot_col: list[int] = []
    kel_2526_col: list[int] = []
    near_450_col: list[int] = []
    near_2526_450_col: list[int] = []

    for row in df.itertuples(index=False):
        lat = float(row.lat)
        lon = float(row.lon)
        kcode = str(row.kelurahan_code).strip()
        spatial_all = 0.0
        spatial_pre25 = 0.0
        min_d_all = 99_999.0
        min_d_2526 = 99_999.0

        for ev in medan_events:
            d_m = haversine_m(lat, lon, ev["lat"], ev["lon"])
            if d_m < min_d_all:
                min_d_all = d_m
            if ev["year"] >= 2025 and d_m < min_d_2526:
                min_d_2526 = d_m
            if d_m <= 2500.0:
                age_y = max(0.0, (ref_date - ev["event_date"]).days / 365.25)
                kern = math.exp(-0.5 * (d_m / 850.0) ** 2) * math.exp(-age_y / decay_years)
                spatial_all += kern
                if ev["year"] <= 2024:
                    age_24 = max(0.0, (date(2024, 12, 31) - ev["event_date"]).days / 365.25)
                    spatial_pre25 += math.exp(-0.5 * (d_m / 850.0) ** 2) * math.exp(-age_24 / decay_years)

        raw_all.append(0.55 * kel_hist_all.get(kcode, 0.0) + 0.45 * spatial_all)
        raw_pre25.append(0.55 * kel_hist_pre25.get(kcode, 0.0) + 0.45 * spatial_pre25)
        kel_tot_col.append(kel_ev_count.get(kcode, 0))
        kel_2526_col.append(kel_ev_2526.get(kcode, 0))
        near_450_col.append(int(min_d_all <= 450.0))
        near_2526_450_col.append(int(min_d_2526 <= 450.0))

    pos_all = [x for x in raw_all if x > 0]
    p98_all = float(np.percentile(pos_all, 98)) if pos_all else 1.0
    pos_pre = [x for x in raw_pre25 if x > 0]
    p98_pre = float(np.percentile(pos_pre, 98)) if pos_pre else 1.0

    df["kel_events_total"] = kel_tot_col
    df["kel_events_2025_2026"] = kel_2526_col
    df["near_event_450m"] = near_450_col
    df["near_event_2526_450m"] = near_2526_450_col
    df["kerapatan_kejadian_historis"] = [
        round(clamp01(math.log1p(v) / math.log1p(max(p98_all, 0.25))), 4) for v in raw_all
    ]
    df["history_pre2025"] = [
        round(clamp01(math.log1p(v) / math.log1p(max(p98_pre, 0.25))), 4) for v in raw_pre25
    ]

    df.to_csv(H3_FEATURES_CSV, index=False)
    H3_FEATURES_JSON.write_text(json.dumps(df.to_dict(orient="records"), ensure_ascii=False), encoding="utf-8")
    pos_cells = int(((df["kel_events_total"] > 0) | (df["near_event_450m"] > 0)).sum())
    print(f"[MEDAN-H3] Sinkron 113 kejadian -> {len(df)} sel ({pos_cells} positif, {len(df)-pos_cells} negatif).")


def sync_regional_geojson(
    geojson_path: Path,
    events: list[dict[str, Any]],
    cfg: dict[str, Any],
    ev_radius_m: float,
    kernel_max_m: float,
    kernel_sigma_m: float,
    label_radius_m: float,
    scope_name: str,
) -> dict[str, Any]:
    fc = json.loads(geojson_path.read_text(encoding="utf-8"))
    feats = fc["features"]
    w_stat_raw = cfg["hypothesis_weights"]["static_raw"]
    w_sum = sum(w_stat_raw.values())
    w_norm = {k: v / w_sum for k, v in w_stat_raw.items()}
    w_base_s = float(cfg["hypothesis_weights"]["base_static_weight"])
    w_base_h = float(cfg["hypothesis_weights"]["base_history_weight"])
    decay_y = float(cfg["history_decay_years"])
    ref_date = date(2026, 12, 14)

    raw_h: list[float] = []
    y_list: list[int] = []
    ev_cnts: list[int] = []
    X_rows: list[list[float]] = []

    for feat in feats:
        p = feat["properties"]
        lat, lon = h3.cell_to_latlng(str(p["h3"]))
        h_val = 0.0
        ev_cnt = 0
        min_d = 999_999.0
        for ev in events:
            dm = haversine_m(lat, lon, ev["lat"], ev["lon"])
            if dm < min_d:
                min_d = dm
            if dm <= ev_radius_m:
                ev_cnt += 1
            if dm <= kernel_max_m:
                age_y = max(0.0, (ref_date - ev["event_date"]).days / 365.25)
                h_val += math.exp(-0.5 * (dm / kernel_sigma_m) ** 2) * math.exp(-age_y / decay_y)

        raw_h.append(h_val)
        ev_cnts.append(ev_cnt)
        y_list.append(1 if min_d <= label_radius_m else 0)
        X_rows.append([
            float(p.get("f_low", 0.0)),
            float(p.get("f_riv", 0.0)),
            float(p.get("f_urb", 0.0)),
            float(p.get("f_flt", 0.0)),
            float(p.get("f_twi", 0.5)),
            float(p.get("f_imp", 0.4)),
        ])

    pos_h = [v for v in raw_h if v > 0]
    p98 = float(np.percentile(pos_h, 98)) if pos_h else 1.0

    X = np.array(X_rows, dtype=np.float64)
    y = np.array(y_list, dtype=np.int32)
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    lr = Pipeline([
        ("sc", StandardScaler()),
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
    lr_auc = round(float(roc_auc_score(y, p_lr)), 4)
    rf_auc = round(float(roc_auc_score(y, p_rf)), 4)

    cat_counts = {"rob": 0, "sungai": 0, "urban": 0}
    for i, feat in enumerate(feats):
        p = feat["properties"]
        f_hst = clamp01(math.log1p(raw_h[i]) / math.log1p(max(p98, 0.25)))
        static_01 = clamp01(
            w_norm["rendah_relatif"] * X_rows[i][0]
            + w_norm["dekat_sungai"] * X_rows[i][1]
            + w_norm["padat_bangunan"] * X_rows[i][2]
            + w_norm["datar"] * X_rows[i][3]
            + w_norm["cekungan_twi"] * X_rows[i][4]
            + w_norm["kedap_air_10m"] * X_rows[i][5]
        )
        p["ev_cnt"] = ev_cnts[i]
        p["history"] = round(f_hst, 3)
        p["f_hst"] = round(f_hst, 3)
        p["c_hst"] = round(100.0 * w_base_h * f_hst, 1)
        p["static"] = round(static_01, 3)
        p["score"] = round(100.0 * clamp01(w_base_s * static_01 + w_base_h * f_hst), 1)
        p["s_lr"] = round(float(p_lr[i]) * 100.0, 1)
        p["s_rf"] = round(float(p_rf[i]) * 100.0, 1)
        cat = str(p.get("cat", "urban"))
        cat_counts[cat] = cat_counts.get(cat, 0) + 1

    geojson_path.write_text(json.dumps(fc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    pos_n = int(y.sum())
    print(f"[{scope_name}] {len(feats)} sel ({pos_n} pos): LR AUC={lr_auc}, RF AUC={rf_auc}")
    return {
        "cells": len(feats),
        "categories": cat_counts,
        "ml": {
            "lr_roc_auc": lr_auc,
            "rf_roc_auc": rf_auc,
            "positive_cells": pos_n,
            "total_cells": len(feats),
        },
    }


def main() -> None:
    cfg = yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8"))
    medan_events, all_events = load_all_events()
    print(f"[SYNC] Total kejadian terverifikasi: {len(all_events)} ({len(medan_events)} Medan + {len(all_events)-len(medan_events)} Sumut).")

    # 1. Update Medan H3 history columns (preserving DEM 30m + TWI + ESA 10m)
    sync_medan_h3_history(medan_events, cfg)

    # 2. Re-run compute_scores.py (3 ML models on 2.269 Medan res-9 cells)
    subprocess.run([sys.executable, str(SCRIPTS_DIR / "compute_scores.py")], check=True)

    # 3. Restore category/kab tags on h3_scores_medan.geojson
    sys.path.insert(0, str(SCRIPTS_DIR))
    from build_sumut_h3_scores import update_medan_categories
    update_medan_categories()

    # 4. Re-train Mebidang res-8 & Sumut res-6 6-feature ML on 296 events
    meb_events = [e for e in all_events if e["kab_code"] in {"12.71", "12.07", "12.75"}]
    meb_sum = sync_regional_geojson(
        MEBIDANG_GEOJSON, meb_events, cfg,
        ev_radius_m=2800.0, kernel_max_m=4500.0, kernel_sigma_m=1600.0, label_radius_m=2200.0,
        scope_name="MEBIDANG",
    )
    sumut_sum = sync_regional_geojson(
        SUMUT_GEOJSON, all_events, cfg,
        ev_radius_m=14_000.0, kernel_max_m=24_000.0, kernel_sigma_m=9500.0, label_radius_m=13_000.0,
        scope_name="SUMUT",
    )

    summary = {
        "generated_at": date.today().isoformat(),
        "total_verified_events": len(all_events),
        "hydrology_features": [
            "rendah_relatif",
            "dekat_sungai",
            "padat_bangunan",
            "datar",
            "cekungan_twi",
            "kedap_air_10m",
        ],
        "mebidang_res8": meb_sum,
        "sumut_res6": sumut_sum,
    }
    SUMUT_ML_JSON.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[DONE] Saved {SUMUT_ML_JSON.name} ({len(all_events)} events).")

    # 5. Re-aggregate per-kelurahan / kecamatan risk GeoJSONs with freshly retrained ML OOF
    subprocess.run([sys.executable, str(SCRIPTS_DIR / "aggregate_kelurahan_risk.py")], check=True)


if __name__ == "__main__":
    main()
