"""
F4-02: Komputasi Flood Score v1, Kalibrasi Regresi Logistik & Validasi ROC-AUC.

Menerapkan rumus README §5:
  static  = (0.30*rendah_relatif + 0.20*dekat_sungai + 0.10*padat_bangunan + 0.10*datar) / 0.70
  history = kerapatan_kejadian_historis (decay 5 tahun)
  base    = 0.60*static + 0.40*history
  SKOR    = 100 * clamp(base * (1 + 0.8*live), 0, 1)

Validasi ilmiah tanpa kebocoran data (zero data leakage):
  1. 5-fold Stratified Cross-Validation Logistic Regression pada 4 fitur fisik murni
     (rendah_relatif, dekat_sungai, padat_bangunan, datar) -> ROC-AUC fisik.
  2. Validasi temporal out-of-time: fitur fisik + riwayat 2020-2024 memprediksi sel banjir 2025-2026 -> ROC-AUC temporal.
  3. Sanity check spasial: membandingkan rata-rata skor koridor DAS Deli/Babura/Belawan vs wilayah tinggi minim kejadian.

Keluaran:
  - data/calibration_metrics.json
  - config/score_weights.yaml (bagian calibration diperbarui)
  - public/data/h3_scores_medan.geojson (layer peta H3 Res-9 untuk MapLibre)
  - Opsional --upsert-db ke Supabase public.cell_scores
"""

from __future__ import annotations

import argparse
import json
import os
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import h3
import numpy as np
import pandas as pd
import yaml
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
FEATURES_JSON = ROOT / "data" / "h3_features.json"
CONFIG_PATH = ROOT / "config" / "score_weights.yaml"
METRICS_OUT = ROOT / "data" / "calibration_metrics.json"
GEOJSON_OUT = ROOT / "public" / "data" / "h3_scores_medan.geojson"

STATIC_FEATURES = ["rendah_relatif", "dekat_sungai", "padat_bangunan", "datar"]


def clamp01(v: float) -> float:
    return max(0.0, min(1.0, float(v)))


def upsert_cell_scores_supabase(rows: list[dict[str, Any]], dry_run: bool = False) -> None:
    if dry_run:
        print(f"[DB] --dry-run: siap UPSERT {len(rows)} baris ke public.cell_scores.")
        return

    url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SECRET_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not url or not key:
        print("[DB] Lewati UPSERT: NEXT_PUBLIC_SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum diset.")
        return

    endpoint = f"{url}/rest/v1/cell_scores?on_conflict=h3"
    batch_size = 250
    total = 0
    for i in range(0, len(rows), batch_size):
        batch = rows[i : i + batch_size]
        req = urllib.request.Request(
            endpoint,
            data=json.dumps(batch).encode("utf-8"),
            method="POST",
            headers={
                "apikey": key,
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
                "Prefer": "resolution=merge-duplicates,return=minimal",
            },
        )
        with urllib.request.urlopen(req, timeout=25) as resp:
            if resp.status not in (200, 201, 204):
                raise RuntimeError(f"Supabase UPSERT cell_scores gagal: HTTP {resp.status}")
        total += len(batch)
    print(f"[DB] Berhasil UPSERT {total} baris ke public.cell_scores.")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--upsert-db", action="store_true", help="UPSERT skor ke Supabase public.cell_scores")
    parser.add_argument("--dry-run", action="store_true", help="Simulasi UPSERT tanpa menulis ke DB")
    args = parser.parse_args()

    cfg = yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8"))
    records: list[dict[str, Any]] = json.loads(FEATURES_JSON.read_text(encoding="utf-8"))
    df = pd.DataFrame(records)

    w_raw = cfg["hypothesis_weights"]["static_raw"]
    w_sum = sum(float(w_raw[k]) for k in STATIC_FEATURES)
    w_norm = {k: float(w_raw[k]) / w_sum for k in STATIC_FEATURES}
    w_base_static = float(cfg["hypothesis_weights"]["base_static_weight"])
    w_base_hist = float(cfg["hypothesis_weights"]["base_history_weight"])

    # 1. Hitung static, history, base, dan Flood Score baseline (live = 0)
    static_score = sum(df[k] * w_norm[k] for k in STATIC_FEATURES).clip(0.0, 1.0)
    history_score = df["kerapatan_kejadian_historis"].clip(0.0, 1.0)
    base_score = (w_base_static * static_score + w_base_hist * history_score).clip(0.0, 1.0)
    flood_score_100 = (base_score * 100.0).round(1)

    df["static_score"] = static_score.round(4)
    df["history_score"] = history_score.round(4)
    df["base_score"] = base_score.round(4)
    df["score"] = flood_score_100

    # 2. Kalibrasi ilmiah 1: 5-fold CV Regresi Logistik pada 4 fitur fisik murni (tanpa data leakage)
    # Positif: sel di kelurahan yang pernah mencatat kejadian banjir (atau <=450 m dari titik banjir)
    y_all = ((df["kel_events_total"] > 0) | (df["near_event_450m"] == 1)).astype(int).to_numpy()
    X_phys = df[STATIC_FEATURES].to_numpy(dtype=np.float64)

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    cv_aucs: list[float] = []
    oof_probs = np.zeros(len(df), dtype=np.float64)
    for train_idx, val_idx in cv.split(X_phys, y_all):
        pipe = make_pipeline(
            StandardScaler(),
            LogisticRegression(class_weight="balanced", C=1.0, max_iter=500, random_state=42),
        )
        pipe.fit(X_phys[train_idx], y_all[train_idx])
        probs = pipe.predict_proba(X_phys[val_idx])[:, 1]
        oof_probs[val_idx] = probs
        cv_aucs.append(float(roc_auc_score(y_all[val_idx], probs)))

    # Fit model penuh pada 4 fitur fisik untuk mengekstrak bobot terkalibrasi (non-negatif ternormalisasi)
    full_pipe = make_pipeline(
        StandardScaler(),
        LogisticRegression(class_weight="balanced", C=1.0, max_iter=500, random_state=42),
    )
    full_pipe.fit(X_phys, y_all)
    raw_coefs = full_pipe.named_steps["logisticregression"].coef_[0]
    pos_coefs = np.maximum(raw_coefs, 0.02)
    learned_static_weights = {
        STATIC_FEATURES[i]: round(float(pos_coefs[i] / np.sum(pos_coefs)), 4)
        for i in range(len(STATIC_FEATURES))
    }

    # Skor hipotesis fisik murni (tanpa history) terhadap label banjir
    hypothesis_phys_auc = float(roc_auc_score(y_all, df["static_score"].to_numpy()))

    # 3. Validasi ilmiah 2: Temporal Holdout (latih 2020-2024 -> prediksi sel terdampak 2025-2026)
    y_2526 = ((df["kel_events_2025_2026"] > 0) | (df["near_event_2526_450m"] == 1)).astype(int).to_numpy()
    base_pre25 = (w_base_static * df["static_score"] + w_base_hist * df["history_pre2025"]).to_numpy()
    temporal_auc = float(roc_auc_score(y_2526, base_pre25)) if 0 < y_2526.sum() < len(y_2526) else None

    # 4. Sanity check spasial (koridor rawan BPBD vs rata-rata seluruh Medan)
    kec_means = (
        df.groupby("kecamatan_name")["score"]
        .mean()
        .round(1)
        .sort_values(ascending=False)
        .to_dict()
    )
    high_risk_kec = ["Medan Maimun", "Medan Belawan", "Medan Johor", "Medan Sunggal"]
    high_risk_mean = round(float(df[df["kecamatan_name"].isin(high_risk_kec)]["score"].mean()), 1)
    other_mean = round(float(df[~df["kecamatan_name"].isin(high_risk_kec)]["score"].mean()), 1)

    now_iso = datetime.now(timezone.utc).isoformat()
    metrics = {
        "version": cfg.get("version", "v1.0"),
        "generated_at": now_iso,
        "h3_resolution": int(cfg.get("h3_resolution", 9)),
        "total_cells": int(len(df)),
        "positive_cells": int(y_all.sum()),
        "negative_cells": int(len(df) - y_all.sum()),
        "positive_cells_2025_2026": int(y_2526.sum()),
        "roc_auc_static_hypothesis": round(hypothesis_phys_auc, 4),
        "roc_auc_static_cv_mean": round(float(np.mean(cv_aucs)), 4),
        "roc_auc_static_cv_std": round(float(np.std(cv_aucs)), 4),
        "roc_auc_temporal_2025_2026": round(temporal_auc, 4) if temporal_auc is not None else None,
        "hypothesis_static_weights_normalized": {k: round(v, 4) for k, v in w_norm.items()},
        "learned_static_weights": learned_static_weights,
        "raw_logistic_coefficients": {
            STATIC_FEATURES[i]: round(float(raw_coefs[i]), 4) for i in range(len(STATIC_FEATURES))
        },
        "score_summary": {
            "min": round(float(df["score"].min()), 1),
            "median": round(float(df["score"].median()), 1),
            "mean": round(float(df["score"].mean()), 1),
            "p90": round(float(df["score"].quantile(0.90)), 1),
            "max": round(float(df["score"].max()), 1),
        },
        "sanity_check": {
            "high_risk_corridor_kecamatan": high_risk_kec,
            "high_risk_corridor_mean_score": high_risk_mean,
            "other_kecamatan_mean_score": other_mean,
            "top_5_kecamatan_mean": dict(list(kec_means.items())[:5]),
            "inarisk_note": (
                "Endpoint InaRISK ArcGIS port 6443 timeout saat audit sehingga pembandingan memakai "
                "rekap resmi koridor DAS Deli/Babura/Belawan BPBD Kota Medan."
            ),
        },
        "disclaimer": "Skor indikatif berbasis open data, bukan peringatan resmi pemerintah.",
    }

    METRICS_OUT.write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")

    # Perbarui bagian calibration di config/score_weights.yaml
    cfg["calibration"] = {
        "status": "calibrated",
        "generated_at": now_iso,
        "method": "LogisticRegression (5-fold StratifiedKFold, StandardScaler, class_weight=balanced)",
        "roc_auc_static_hypothesis": metrics["roc_auc_static_hypothesis"],
        "roc_auc_cv_mean": metrics["roc_auc_static_cv_mean"],
        "roc_auc_cv_std": metrics["roc_auc_static_cv_std"],
        "roc_auc_temporal_2025_2026": metrics["roc_auc_temporal_2025_2026"],
        "positive_cells": metrics["positive_cells"],
        "negative_cells": metrics["negative_cells"],
        "learned_weights": learned_static_weights,
        "inarisk_sanity_note": metrics["sanity_check"]["inarisk_note"],
    }
    CONFIG_PATH.write_text(yaml.safe_dump(cfg, sort_keys=False, allow_unicode=True), encoding="utf-8")

    # 5. Ekspor GeoJSON H3 Res-9 kompak untuk MapLibre (public/data/h3_scores_medan.geojson)
    features: list[dict[str, Any]] = []
    db_rows: list[dict[str, Any]] = []

    for row in df.to_dict(orient="records"):
        cid = str(row["h3"])
        boundary_latlng = h3.cell_to_boundary(cid)
        ring = [[round(lng, 5), round(lat, 5)] for lat, lng in boundary_latlng]
        ring.append(ring[0])

        # Kontribusi poin terhadap skor dasar (0-100) agar jumlahnya konsisten & explainable
        c_rendah = round(w_base_static * w_norm["rendah_relatif"] * float(row["rendah_relatif"]) * 100.0, 1)
        c_sungai = round(w_base_static * w_norm["dekat_sungai"] * float(row["dekat_sungai"]) * 100.0, 1)
        c_padat = round(w_base_static * w_norm["padat_bangunan"] * float(row["padat_bangunan"]) * 100.0, 1)
        c_datar = round(w_base_static * w_norm["datar"] * float(row["datar"]) * 100.0, 1)
        c_hist = round(w_base_hist * float(row["history_score"]) * 100.0, 1)

        factors = {
            "rendah_relatif": float(row["rendah_relatif"]),
            "dekat_sungai": float(row["dekat_sungai"]),
            "padat_bangunan": float(row["padat_bangunan"]),
            "datar": float(row["datar"]),
            "kerapatan_kejadian_historis": float(row["history_score"]),
            "contrib": {
                "rendah_relatif": c_rendah,
                "dekat_sungai": c_sungai,
                "padat_bangunan": c_padat,
                "datar": c_datar,
                "kerapatan_kejadian_historis": c_hist,
            },
            "phys": {
                "elevation_m": float(row["elevation_m"]),
                "hand_m": float(row["hand_m"]),
                "dist_river_m": int(row["dist_river_m"]),
                "slope_pct": float(row["slope_pct"]),
                "kel_events_total": int(row["kel_events_total"]),
            },
        }

        features.append(
            {
                "type": "Feature",
                "properties": {
                    "h3": cid,
                    "kel_code": row["kelurahan_code"],
                    "kel": row["kelurahan_name"],
                    "kec": row["kecamatan_name"],
                    "score": float(row["score"]),
                    "static": float(row["static_score"]),
                    "history": float(row["history_score"]),
                    "f_low": float(row["rendah_relatif"]),
                    "f_riv": float(row["dekat_sungai"]),
                    "f_urb": float(row["padat_bangunan"]),
                    "f_flt": float(row["datar"]),
                    "f_hst": float(row["history_score"]),
                    "c_low": c_rendah,
                    "c_riv": c_sungai,
                    "c_urb": c_padat,
                    "c_flt": c_datar,
                    "c_hst": c_hist,
                    "elev_m": float(row["elevation_m"]),
                    "hand_m": float(row["hand_m"]),
                    "dist_m": int(row["dist_river_m"]),
                    "slope": float(row["slope_pct"]),
                    "ev_cnt": int(row["kel_events_total"]),
                },
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [ring],
                },
            }
        )

        db_rows.append(
            {
                "h3": cid,
                "kelurahan_code": row["kelurahan_code"],
                "score": float(row["score"]),
                "static_score": float(row["static_score"]),
                "history_score": float(row["history_score"]),
                "live_score": 0.0,
                "factors": factors,
                "updated_at": now_iso,
            }
        )

    GEOJSON_OUT.parent.mkdir(parents=True, exist_ok=True)
    GEOJSON_OUT.write_text(
        json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")),
        encoding="utf-8",
    )

    print(
        f"[SCORE] Selesai: {len(features)} sel H3 | "
        f"AUC fisik CV={metrics['roc_auc_static_cv_mean']} +/- {metrics['roc_auc_static_cv_std']} | "
        f"AUC temporal 2025-2026={metrics['roc_auc_temporal_2025_2026']} | "
        f"Koridor rawan mean={high_risk_mean} vs lainnya={other_mean}"
    )
    print(f"[SCORE] GeoJSON ukuran: {GEOJSON_OUT.stat().st_size / 1024:.1f} KB")

    if args.upsert_db or args.dry_run:
        upsert_cell_scores_supabase(db_rows, dry_run=args.dry_run)


if __name__ == "__main__":
    main()
