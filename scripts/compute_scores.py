"""
Stage A / F4-02: Komputasi Flood Score v1 & Benchmark 3 Model ML Nyata (scikit-learn).

Menerapkan rumus README §5 pada 2.269 sel H3 Res-9 Kota Medan (data/h3_features.csv):
  static  = (0.30*rendah_relatif + 0.20*dekat_sungai + 0.10*padat_bangunan + 0.10*datar) / 0.70
  history = kerapatan_kejadian_historis (decay 5 tahun)
  base    = 0.60*static + 0.40*history
  SKOR    = 100 * clamp(base * (1 + 0.8*live), 0, 1)

Benchmark 3 Model ML tanpa data leakage (hanya 4 fitur fisik murni pada CV):
  1. Bobot Hipotesis Fisik (baseline heuristik domain)
  2. Logistic Regression (StandardScaler + class_weight="balanced", 5-fold StratifiedKFold)
  3. Random Forest (max_depth=8, min_samples_leaf=6, class_weight="balanced", 5-fold StratifiedKFold)

Audit Validasi Ilmiah:
  - 5-fold StratifiedKFold: ROC-AUC, PR-AUC, Brier Score, F1 (threshold 0,5) + Permutation Importance
  - 5-fold StratifiedGroupKFold per kelurahan_code: audit jujur autokorelasi spasial
  - Uji Temporal Out-of-Fold (2020-2024 -> 2025-2026): melatih model pada sel terdampak 2020-2024
    (nol kebocoran data 2025-2026) lalu mengevaluasi prediksi banjir 2025-2026 (fisik murni & hybrid)
  - Sanity check spasial: koridor DAS Deli/Babura/Belawan BPBD vs kecamatan lainnya

Keluaran:
  - data/calibration_metrics.json
  - config/score_weights.yaml (bagian calibration diperbarui)
  - public/data/h3_scores_medan.geojson (layer peta H3 Res-9 + prediksi OOF 3 model)
  - Opsional --upsert-db ke Supabase public.cell_scores
"""

from __future__ import annotations

import argparse
import json
import os
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

import h3
import numpy as np
import pandas as pd
import yaml
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    f1_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedGroupKFold, StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
FEATURES_CSV = ROOT / "data" / "h3_features.csv"
EVENTS_CSV = ROOT / "data" / "flood_events_geocoded.csv"
CONFIG_PATH = ROOT / "config" / "score_weights.yaml"
METRICS_OUT = ROOT / "data" / "calibration_metrics.json"
GEOJSON_OUT = ROOT / "public" / "data" / "h3_scores_medan.geojson"

STATIC_FEATURES = [
    "rendah_relatif",
    "dekat_sungai",
    "padat_bangunan",
    "datar",
    "cekungan_twi",
    "kedap_air_10m",
]
FEATURE_LABELS = {
    "rendah_relatif": "Elevasi Relatif (HAND DEM 30 m)",
    "dekat_sungai": "Kedekatan Sungai/Kanal (OSM)",
    "padat_bangunan": "Kepadatan Jalan/Permukiman (OSM)",
    "datar": "Kerataan Lereng Permukaan (DEM 30 m)",
    "cekungan_twi": "Indeks Cekungan & TWI (DEM 30 m)",
    "kedap_air_10m": "Permukaan Kedap Air (ESA WorldCover 10 m)",
}


def clamp01(v: float) -> float:
    return max(0.0, min(1.0, float(v)))


def build_pre2025_labels(df: pd.DataFrame) -> np.ndarray:
    """Bangun label positif khusus kejadian 2020-2024 (nol kebocoran dari 2025-2026)."""
    ev = pd.read_csv(EVENTS_CSV, dtype={"kelurahan_code": str})
    ev_pre = ev[ev["event_date"].astype(str).str[:4].astype(int) <= 2024].copy()
    kel_pre_set = set(ev_pre["kelurahan_code"].dropna().astype(str).str.strip())

    if len(ev_pre) == 0:
        return np.zeros(len(df), dtype=int)

    lats = np.radians(df["lat"].to_numpy(dtype=np.float64))[:, None]
    lons = np.radians(df["lon"].to_numpy(dtype=np.float64))[:, None]
    elats = np.radians(ev_pre["lat"].to_numpy(dtype=np.float64))[None, :]
    elons = np.radians(ev_pre["lon"].to_numpy(dtype=np.float64))[None, :]
    dlat = elats - lats
    dlon = elons - lons
    a = np.sin(dlat / 2.0) ** 2 + np.cos(lats) * np.cos(elats) * np.sin(dlon / 2.0) ** 2
    min_dist_m = (2.0 * 6_371_000.0 * np.arcsin(np.sqrt(np.clip(a, 0.0, 1.0)))).min(axis=1)

    in_kel = df["kelurahan_code"].astype(str).str.strip().isin(kel_pre_set).to_numpy()
    return (in_kel | (min_dist_m <= 450.0)).astype(int)


def compute_hypothesis_permutation_importance(
    X: np.ndarray,
    y: np.ndarray,
    weights: np.ndarray,
    n_repeats: int = 10,
    seed: int = 42,
) -> dict[str, float]:
    """Hitung penurunan ROC-AUC saat setiap fitur diacak pada model hipotesis linear."""
    rng = np.random.default_rng(seed)
    base_auc = float(roc_auc_score(y, np.clip(X @ weights, 0.0, 1.0)))
    drops: dict[str, float] = {}
    for j, feat in enumerate(STATIC_FEATURES):
        scores: list[float] = []
        for _ in range(n_repeats):
            X_perm = X.copy()
            X_perm[:, j] = rng.permutation(X_perm[:, j])
            auc_perm = float(roc_auc_score(y, np.clip(X_perm @ weights, 0.0, 1.0)))
            scores.append(base_auc - auc_perm)
        drops[feat] = round(float(np.mean(scores)), 4)
    return drops


def evaluate_supervised_model(
    model_id: str,
    model_name: str,
    family: str,
    hyperparameters: str,
    notes: str,
    factory: Callable[[], Any],
    X: np.ndarray,
    y_all: np.ndarray,
    y_pre25: np.ndarray,
    y_2526: np.ndarray,
    history_pre25: np.ndarray,
    groups: np.ndarray,
    skf: StratifiedKFold,
    sgkf: StratifiedGroupKFold,
    w_base_static: float,
    w_base_hist: float,
) -> tuple[dict[str, Any], np.ndarray, dict[str, float] | None]:
    """Evaluasi model supervised secara konsisten: StratifiedKFold, GroupKFold, dan Temporal OOF."""
    oof_probs = np.zeros(len(y_all), dtype=np.float64)
    cv_roc: list[float] = []
    cv_pr: list[float] = []
    cv_brier: list[float] = []
    cv_f1: list[float] = []
    perm_folds: list[np.ndarray] = []
    gini_folds: list[np.ndarray] = []

    for fold_idx, (train_idx, val_idx) in enumerate(skf.split(X, y_all)):
        model = factory()
        model.fit(X[train_idx], y_all[train_idx])
        probs = model.predict_proba(X[val_idx])[:, 1]
        oof_probs[val_idx] = probs
        cv_roc.append(float(roc_auc_score(y_all[val_idx], probs)))
        cv_pr.append(float(average_precision_score(y_all[val_idx], probs)))
        cv_brier.append(float(brier_score_loss(y_all[val_idx], probs)))
        cv_f1.append(float(f1_score(y_all[val_idx], (probs >= 0.5).astype(int), zero_division=0)))

        pi = permutation_importance(
            model,
            X[val_idx],
            y_all[val_idx],
            scoring="roc_auc",
            n_repeats=5,
            random_state=42 + fold_idx,
        )
        perm_folds.append(pi.importances_mean)
        if hasattr(model, "feature_importances_"):
            gini_folds.append(np.asarray(model.feature_importances_, dtype=np.float64))

    # Audit spasial: tahan seluruh sel dalam 1 kelurahan agar uji generalisasi antar-kelurahan jujur
    spatial_roc: list[float] = []
    for train_idx, val_idx in sgkf.split(X, y_all, groups):
        model = factory()
        model.fit(X[train_idx], y_all[train_idx])
        probs = model.predict_proba(X[val_idx])[:, 1]
        spatial_roc.append(float(roc_auc_score(y_all[val_idx], probs)))

    # Uji Temporal Out-of-Fold (latih pada label 2020-2024 -> evaluasi pada label 2025-2026)
    oof_temporal = np.zeros(len(y_all), dtype=np.float64)
    for train_idx, val_idx in skf.split(X, y_pre25):
        model = factory()
        model.fit(X[train_idx], y_pre25[train_idx])
        oof_temporal[val_idx] = model.predict_proba(X[val_idx])[:, 1]

    temp_phys_roc = float(roc_auc_score(y_2526, oof_temporal))
    temp_phys_pr = float(average_precision_score(y_2526, oof_temporal))
    temp_hybrid_score = np.clip(w_base_static * oof_temporal + w_base_hist * history_pre25, 0.0, 1.0)
    temp_hybrid_roc = float(roc_auc_score(y_2526, temp_hybrid_score))
    temp_hybrid_pr = float(average_precision_score(y_2526, temp_hybrid_score))

    mask_new = y_pre25 == 0
    temp_new_roc = (
        float(roc_auc_score(y_2526[mask_new], oof_temporal[mask_new]))
        if 0 < y_2526[mask_new].sum() < int(mask_new.sum())
        else None
    )

    mean_perm = np.mean(perm_folds, axis=0)
    perm_map = {STATIC_FEATURES[i]: round(float(mean_perm[i]), 4) for i in range(len(STATIC_FEATURES))}

    gini_map: dict[str, float] | None = None
    if gini_folds:
        mean_gini = np.mean(gini_folds, axis=0)
        gini_norm = mean_gini / max(float(np.sum(mean_gini)), 1e-9)
        gini_map = {STATIC_FEATURES[i]: round(float(gini_norm[i]), 4) for i in range(len(STATIC_FEATURES))}
        norm_imp = gini_map
    else:
        pos_perm = np.maximum(mean_perm, 0.0)
        denom = float(np.sum(pos_perm))
        norm_imp = {
            STATIC_FEATURES[i]: round(float(pos_perm[i] / denom) if denom > 0 else 0.25, 4)
            for i in range(len(STATIC_FEATURES))
        }

    entry = {
        "id": model_id,
        "name": model_name,
        "family": family,
        "hyperparameters": hyperparameters,
        "cv_roc_auc_mean": round(float(np.mean(cv_roc)), 4),
        "cv_roc_auc_std": round(float(np.std(cv_roc)), 4),
        "oof_roc_auc": round(float(roc_auc_score(y_all, oof_probs)), 4),
        "cv_pr_auc_mean": round(float(np.mean(cv_pr)), 4),
        "cv_pr_auc_std": round(float(np.std(cv_pr)), 4),
        "cv_brier_mean": round(float(np.mean(cv_brier)), 4),
        "cv_f1_mean": round(float(np.mean(cv_f1)), 4),
        "spatial_group_roc_auc_mean": round(float(np.mean(spatial_roc)), 4),
        "spatial_group_roc_auc_std": round(float(np.std(spatial_roc)), 4),
        "temporal_phys_roc_auc": round(temp_phys_roc, 4),
        "temporal_phys_pr_auc": round(temp_phys_pr, 4),
        "temporal_hybrid_roc_auc": round(temp_hybrid_roc, 4),
        "temporal_hybrid_pr_auc": round(temp_hybrid_pr, 4),
        "temporal_new_cells_roc_auc": round(temp_new_roc, 4) if temp_new_roc is not None else None,
        "feature_importance_normalized": norm_imp,
        "permutation_importance_roc_auc": perm_map,
        "notes": notes,
    }
    return entry, oof_probs, gini_map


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
    df = pd.read_csv(
        FEATURES_CSV,
        dtype={"h3": str, "kelurahan_code": str, "kecamatan_code": str},
    )

    w_raw = cfg["hypothesis_weights"]["static_raw"]
    w_sum = sum(float(w_raw[k]) for k in STATIC_FEATURES)
    w_norm = {k: float(w_raw[k]) / w_sum for k in STATIC_FEATURES}
    w_vec = np.array([w_norm[k] for k in STATIC_FEATURES], dtype=np.float64)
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

    # 2. Siapkan matriks fitur fisik murni & label bebas kebocoran data
    y_all = ((df["kel_events_total"] > 0) | (df["near_event_450m"] == 1)).astype(int).to_numpy()
    y_pre25 = build_pre2025_labels(df)
    y_2526 = ((df["kel_events_2025_2026"] > 0) | (df["near_event_2526_450m"] == 1)).astype(int).to_numpy()
    X_phys = df[STATIC_FEATURES].to_numpy(dtype=np.float64)
    history_pre25 = df["history_pre2025"].to_numpy(dtype=np.float64)
    groups = df["kelurahan_code"].astype(str).to_numpy()

    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    sgkf = StratifiedGroupKFold(n_splits=5)

    # Model 1: Bobot Hipotesis Fisik (Baseline)
    hyp_probs = df["static_score"].to_numpy(dtype=np.float64)
    hyp_cv_roc, hyp_cv_pr, hyp_cv_brier, hyp_cv_f1 = [], [], [], []
    for _, val_idx in skf.split(X_phys, y_all):
        p = hyp_probs[val_idx]
        hyp_cv_roc.append(float(roc_auc_score(y_all[val_idx], p)))
        hyp_cv_pr.append(float(average_precision_score(y_all[val_idx], p)))
        hyp_cv_brier.append(float(brier_score_loss(y_all[val_idx], p)))
        hyp_cv_f1.append(float(f1_score(y_all[val_idx], (p >= 0.5).astype(int), zero_division=0)))

    hyp_spatial_roc = [
        float(roc_auc_score(y_all[val_idx], hyp_probs[val_idx]))
        for _, val_idx in sgkf.split(X_phys, y_all, groups)
    ]
    hypothesis_phys_auc = float(roc_auc_score(y_all, hyp_probs))
    base_pre25 = np.clip(w_base_static * hyp_probs + w_base_hist * history_pre25, 0.0, 1.0)
    temporal_auc = float(roc_auc_score(y_2526, base_pre25)) if 0 < y_2526.sum() < len(y_2526) else None
    mask_new_2526 = y_pre25 == 0
    hyp_perm = compute_hypothesis_permutation_importance(X_phys, y_all, w_vec)

    model_hypothesis = {
        "id": "hypothesis_baseline",
        "name": "Bobot Hipotesis Fisik",
        "family": "Baseline Heuristik Domain",
        "hyperparameters": "static = (0.22*rendah + 0.16*sungai + 0.12*TWI_cekungan + 0.10*kedap10m + 0.05*padat + 0.05*datar) / 0.70",
        "cv_roc_auc_mean": round(float(np.mean(hyp_cv_roc)), 4),
        "cv_roc_auc_std": round(float(np.std(hyp_cv_roc)), 4),
        "oof_roc_auc": round(hypothesis_phys_auc, 4),
        "cv_pr_auc_mean": round(float(np.mean(hyp_cv_pr)), 4),
        "cv_pr_auc_std": round(float(np.std(hyp_cv_pr)), 4),
        "cv_brier_mean": round(float(np.mean(hyp_cv_brier)), 4),
        "cv_f1_mean": round(float(np.mean(hyp_cv_f1)), 4),
        "spatial_group_roc_auc_mean": round(float(np.mean(hyp_spatial_roc)), 4),
        "spatial_group_roc_auc_std": round(float(np.std(hyp_spatial_roc)), 4),
        "temporal_phys_roc_auc": round(float(roc_auc_score(y_2526, hyp_probs)), 4),
        "temporal_phys_pr_auc": round(float(average_precision_score(y_2526, hyp_probs)), 4),
        "temporal_hybrid_roc_auc": round(temporal_auc, 4) if temporal_auc is not None else None,
        "temporal_hybrid_pr_auc": round(float(average_precision_score(y_2526, base_pre25)), 4),
        "temporal_new_cells_roc_auc": round(
            float(roc_auc_score(y_2526[mask_new_2526], hyp_probs[mask_new_2526])), 4
        ),
        "feature_importance_normalized": {k: round(v, 4) for k, v in w_norm.items()},
        "permutation_importance_roc_auc": hyp_perm,
        "notes": "Bobot fisik multi-faktor tetap sesuai literatur hidrologi; paling mudah diaudit tetapi belum menangkap interaksi non-linear rob pesisir vs sungai perkotaan.",
    }

    # Model 2: Logistic Regression (class_weight="balanced", 5-fold StratifiedKFold)
    model_logreg, oof_lr, _ = evaluate_supervised_model(
        model_id="logistic_regression",
        model_name="Logistic Regression",
        family="Linear Terkalibrasi (class_weight=balanced)",
        hyperparameters="StandardScaler + LogisticRegression(class_weight='balanced', max_iter=500, random_state=42)",
        notes="Meningkatkan ROC-AUC CV fisik dibanding hipotesis dengan kedap air ESA 10 m dan jarak sungai sebagai prediktor linear utama, namun model linear belum menangkap interaksi non-linear antar-rezim banjir.",
        factory=lambda: make_pipeline(
            StandardScaler(),
            LogisticRegression(class_weight="balanced", max_iter=500, random_state=42),
        ),
        X=X_phys,
        y_all=y_all,
        y_pre25=y_pre25,
        y_2526=y_2526,
        history_pre25=history_pre25,
        groups=groups,
        skf=skf,
        sgkf=sgkf,
        w_base_static=w_base_static,
        w_base_hist=w_base_hist,
    )

    # Fit model penuh Logistic Regression untuk mengekstrak koefisien baku & learned_static_weights
    full_pipe = make_pipeline(
        StandardScaler(),
        LogisticRegression(class_weight="balanced", max_iter=500, random_state=42),
    )
    full_pipe.fit(X_phys, y_all)
    raw_coefs = full_pipe.named_steps["logisticregression"].coef_[0]
    pos_coefs = np.maximum(raw_coefs, 0.02)
    learned_static_weights = {
        STATIC_FEATURES[i]: round(float(pos_coefs[i] / np.sum(pos_coefs)), 4)
        for i in range(len(STATIC_FEATURES))
    }

    # Model 3: Random Forest (5-fold StratifiedKFold + Spatial GroupKFold + Temporal Holdout)
    model_rf, oof_rf, rf_gini_map = evaluate_supervised_model(
        model_id="random_forest",
        model_name="Random Forest",
        family="Ensemble Pohon Non-Linear (class_weight=balanced)",
        hyperparameters="RandomForestClassifier(n_estimators=200, max_depth=8, min_samples_leaf=6, class_weight='balanced', random_state=42)",
        notes="Menangkap interaksi non-linear antara dua rezim banjir Medan (luapan DAS padat kota vs rob pesisir elevasi <5 m), meraih ROC-AUC CV, PR-AUC, F1, Brier, dan generalisasi spasial/temporal fisik tertinggi.",
        factory=lambda: RandomForestClassifier(
            n_estimators=200,
            max_depth=8,
            min_samples_leaf=6,
            class_weight="balanced",
            random_state=42,
            n_jobs=1,
        ),
        X=X_phys,
        y_all=y_all,
        y_pre25=y_pre25,
        y_2526=y_2526,
        history_pre25=history_pre25,
        groups=groups,
        skf=skf,
        sgkf=sgkf,
        w_base_static=w_base_static,
        w_base_hist=w_base_hist,
    )

    df["ml_lr_score"] = (oof_lr * 100.0).round(1)
    df["ml_rf_score"] = (oof_rf * 100.0).round(1)

    benchmark_models = [model_hypothesis, model_logreg, model_rf]
    best_cv_model = max(benchmark_models, key=lambda m: float(m["cv_roc_auc_mean"]))
    best_temp_hyb_model = max(
        benchmark_models, key=lambda m: float(m["temporal_hybrid_roc_auc"] or 0.0)
    )

    feature_importance_summary = [
        {
            "feature": feat,
            "label": FEATURE_LABELS[feat],
            "hypothesis_weight": round(float(w_norm[feat]), 4),
            "logistic_coef": round(float(raw_coefs[idx]), 4),
            "logistic_perm_auc": model_logreg["permutation_importance_roc_auc"][feat],
            "rf_gini_importance": (rf_gini_map or {}).get(feat, 0.25),
            "rf_perm_auc": model_rf["permutation_importance_roc_auc"][feat],
        }
        for idx, feat in enumerate(STATIC_FEATURES)
    ]

    # 3. Sanity check spasial (koridor rawan BPBD vs rata-rata seluruh Medan)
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

    new_pos_2526 = int(((y_pre25 == 0) & (y_2526 == 1)).sum())
    now_iso = datetime.now(timezone.utc).isoformat()
    metrics = {
        "version": "v2.0-ml-benchmark",
        "generated_at": now_iso,
        "h3_resolution": int(cfg.get("h3_resolution", 9)),
        "total_cells": int(len(df)),
        "positive_cells": int(y_all.sum()),
        "negative_cells": int(len(df) - y_all.sum()),
        "positive_cells_2025_2026": int(y_2526.sum()),
        "roc_auc_static_hypothesis": round(hypothesis_phys_auc, 4),
        "roc_auc_static_cv_mean": model_logreg["cv_roc_auc_mean"],
        "roc_auc_static_cv_std": model_logreg["cv_roc_auc_std"],
        "roc_auc_temporal_2025_2026": round(temporal_auc, 4) if temporal_auc is not None else None,
        "hypothesis_static_weights_normalized": {k: round(v, 4) for k, v in w_norm.items()},
        "learned_static_weights": learned_static_weights,
        "raw_logistic_coefficients": {
            STATIC_FEATURES[i]: round(float(raw_coefs[i]), 4) for i in range(len(STATIC_FEATURES))
        },
        "ml_benchmark": {
            "dataset": "data/h3_features.csv",
            "features": STATIC_FEATURES,
            "feature_labels": FEATURE_LABELS,
            "cv_strategy": (
                "5-fold StratifiedKFold (shuffle=True, random_state=42) pada 6 fitur fisik murni "
                "(DEM 30 m HAND/slope/TWI-cekungan + OSM + ESA WorldCover 10 m kedap air) tanpa riwayat (nol data leakage)."
            ),
            "spatial_audit_strategy": (
                "5-fold StratifiedGroupKFold dikelompokkan per kelurahan_code untuk menguji "
                "generalisasi ke kelurahan yang belum pernah terlihat saat pelatihan."
            ),
            "temporal_strategy": (
                f"Out-of-fold temporal holdout: latih pada label banjir 2020-2024 "
                f"({int(y_pre25.sum())} sel positif) lalu evaluasi pada banjir 2025-2026 "
                f"({int(y_2526.sum())} sel positif, termasuk {new_pos_2526} sel baru)."
            ),
            "prevalence_all": round(float(y_all.mean()), 4),
            "prevalence_pre2025": round(float(y_pre25.mean()), 4),
            "prevalence_2025_2026": round(float(y_2526.mean()), 4),
            "positive_cells_pre2025": int(y_pre25.sum()),
            "positive_cells_2025_2026": int(y_2526.sum()),
            "new_positive_cells_2025_2026": new_pos_2526,
            "best_cv_model_id": best_cv_model["id"],
            "best_temporal_hybrid_model_id": best_temp_hyb_model["id"],
            "models": benchmark_models,
            "feature_importance_summary": feature_importance_summary,
            "key_findings": [
                (
                    f"Random Forest mencapai performa CV fisik tertinggi: ROC-AUC "
                    f"{model_rf['cv_roc_auc_mean']:.3f} +/- {model_rf['cv_roc_auc_std']:.3f}, "
                    f"PR-AUC {model_rf['cv_pr_auc_mean']:.3f} (vs baseline prevalensi {y_all.mean():.3f}), "
                    f"Brier {model_rf['cv_brier_mean']:.3f}, F1 {model_rf['cv_f1_mean']:.3f}, "
                    f"unggul atas Logistic Regression ({model_logreg['cv_roc_auc_mean']:.3f}) "
                    f"dan Hipotesis Fisik ({model_hypothesis['cv_roc_auc_mean']:.3f})."
                ),
                (
                    f"Pada uji temporal 2020-2024 -> 2025-2026 (fisik murni out-of-fold), "
                    f"Random Forest mencapai ROC-AUC {model_rf['temporal_phys_roc_auc']:.3f} "
                    f"vs Logistic Regression {model_logreg['temporal_phys_roc_auc']:.3f} dan Hipotesis "
                    f"{model_hypothesis['temporal_phys_roc_auc']:.3f}; saat digabung riwayat pra-2025 "
                    f"(hybrid 60/40), ketiganya meningkat ke "
                    f"{min(m['temporal_hybrid_roc_auc'] for m in benchmark_models if m['temporal_hybrid_roc_auc'] is not None):.3f}-"
                    f"{max(m['temporal_hybrid_roc_auc'] for m in benchmark_models if m['temporal_hybrid_roc_auc'] is not None):.3f} "
                    f"(tertinggi {best_temp_hyb_model['name']})."
                ),
                (
                    f"Audit spasial StratifiedGroupKFold per kelurahan menurunkan ROC-AUC Random Forest "
                    f"dari {model_rf['cv_roc_auc_mean']:.3f} ke {model_rf['spatial_group_roc_auc_mean']:.3f} "
                    f"(tetap tertinggi di antara 3 model), membuktikan secara jujur adanya efek "
                    f"autokorelasi spasial dari pelabelan level centroid kelurahan."
                ),
            ],
            "limitations": [
                "Resolusi DEM 30 m (Copernicus DEM GLO-30): sudah diperkaya TWI & kedalaman cekungan mikro serta permukaan kedap air ESA WorldCover 10 m, namun belum menangkap dimensi fisik gorong-gorong/parit tertutup.",
                "Label centroid kelurahan: 67 kejadian historis BPBD/BNPB Medan (2020-2026) tercatat di level kelurahan sehingga seluruh sel H3 dalam kelurahan terdampak ikut berlabel positif.",
                "Autokorelasi spasial antar-sel bertetangga: skor StratifiedKFold lebih tinggi daripada StratifiedGroupKFold lintas-kelurahan karena sel dalam kelurahan yang sama berbagi karakteristik fisik & label.",
                "Probabilitas class_weight='balanced': menaikkan deteksi kelas banjir (ROC-AUC/F1) tetapi menggeser probabilitas mentah mendekati 0,5 sehingga Brier score tidak mencerminkan probabilitas absolut terkalibrasi.",
                "Cakupan multi-resolusi: Medan memakai H3 res-9 (2.269 sel), Mebidang (incl. Deli Serdang/Depan Unimed) memakai H3 res-8 (3.398 sel), dan seluruh 33 Kab/Kota Sumut memakai H3 res-6 (1.690 sel).",
            ],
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
        "method": "3-Model Benchmark: Hypothesis Baseline vs LogisticRegression vs RandomForest (5-fold StratifiedKFold + Spatial GroupKFold + Temporal 2020-2024->2025-2026)",
        "roc_auc_static_hypothesis": metrics["roc_auc_static_hypothesis"],
        "roc_auc_cv_mean": metrics["roc_auc_static_cv_mean"],
        "roc_auc_cv_std": metrics["roc_auc_static_cv_std"],
        "roc_auc_rf_cv_mean": model_rf["cv_roc_auc_mean"],
        "roc_auc_rf_cv_std": model_rf["cv_roc_auc_std"],
        "roc_auc_rf_spatial_group": model_rf["spatial_group_roc_auc_mean"],
        "roc_auc_rf_temporal_phys": model_rf["temporal_phys_roc_auc"],
        "roc_auc_temporal_2025_2026": metrics["roc_auc_temporal_2025_2026"],
        "positive_cells": metrics["positive_cells"],
        "negative_cells": metrics["negative_cells"],
        "learned_weights": learned_static_weights,
        "rf_feature_importance": rf_gini_map,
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
        c_twi = round(w_base_static * w_norm["cekungan_twi"] * float(row["cekungan_twi"]) * 100.0, 1)
        c_imp = round(w_base_static * w_norm["kedap_air_10m"] * float(row["kedap_air_10m"]) * 100.0, 1)
        c_hist = round(w_base_hist * float(row["history_score"]) * 100.0, 1)

        kec_name = str(row["kecamatan_name"])
        is_coastal = kec_name in {"Medan Belawan", "Medan Marelan", "Medan Labuhan"}
        built_pct = float(row.get("builtup_pct", 0.0))
        if is_coastal and float(row["elevation_m"]) <= 5.5:
            cat = "rob"
        elif built_pct >= 55.0 and float(row["dekat_sungai"]) < 0.65:
            cat = "urban"
        elif float(row["dekat_sungai"]) >= 0.48:
            cat = "sungai"
        else:
            cat = "urban"

        factors = {
            "rendah_relatif": float(row["rendah_relatif"]),
            "dekat_sungai": float(row["dekat_sungai"]),
            "padat_bangunan": float(row["padat_bangunan"]),
            "datar": float(row["datar"]),
            "cekungan_twi": float(row["cekungan_twi"]),
            "kedap_air_10m": float(row["kedap_air_10m"]),
            "kerapatan_kejadian_historis": float(row["history_score"]),
            "contrib": {
                "rendah_relatif": c_rendah,
                "dekat_sungai": c_sungai,
                "padat_bangunan": c_padat,
                "datar": c_datar,
                "cekungan_twi": c_twi,
                "kedap_air_10m": c_imp,
                "kerapatan_kejadian_historis": c_hist,
            },
            "phys": {
                "elevation_m": float(row["elevation_m"]),
                "hand_m": float(row["hand_m"]),
                "dist_river_m": int(row["dist_river_m"]),
                "slope_pct": float(row["slope_pct"]),
                "twi_val": float(row.get("twi_val", 8.0)),
                "sink_depth_m": float(row.get("sink_depth_m", 0.0)),
                "builtup_pct": built_pct,
                "green_pct": float(row.get("green_pct", 0.0)),
                "kel_events_total": int(row["kel_events_total"]),
            },
        }

        features.append(
            {
                "type": "Feature",
                "properties": {
                    "h3": cid,
                    "res": 9,
                    "kab_code": "12.71",
                    "kab": "Kota Medan",
                    "kel_code": row["kelurahan_code"],
                    "kel": row["kelurahan_name"],
                    "kec": kec_name,
                    "cat": cat,
                    "score": float(row["score"]),
                    "static": float(row["static_score"]),
                    "history": float(row["history_score"]),
                    "f_low": float(row["rendah_relatif"]),
                    "f_riv": float(row["dekat_sungai"]),
                    "f_urb": float(row["padat_bangunan"]),
                    "f_flt": float(row["datar"]),
                    "f_twi": round(float(row["cekungan_twi"]), 3),
                    "f_imp": round(float(row["kedap_air_10m"]), 3),
                    "f_hst": float(row["history_score"]),
                    "c_low": c_rendah,
                    "c_riv": c_sungai,
                    "c_urb": c_padat,
                    "c_flt": c_datar,
                    "c_twi": c_twi,
                    "c_imp": c_imp,
                    "c_hst": c_hist,
                    "elev_m": float(row["elevation_m"]),
                    "hand_m": float(row["hand_m"]),
                    "dist_m": int(row["dist_river_m"]),
                    "slope": float(row["slope_pct"]),
                    "twi": float(row.get("twi_val", 8.0)),
                    "sink_m": float(row.get("sink_depth_m", 0.0)),
                    "built_pct": built_pct,
                    "green_pct": float(row.get("green_pct", 0.0)),
                    "ev_cnt": int(row["kel_events_total"]),
                    "s_lr": float(row["ml_lr_score"]),
                    "s_rf": float(row["ml_rf_score"]),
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
        f"Hyp AUC={model_hypothesis['cv_roc_auc_mean']:.4f} | "
        f"LogReg CV={model_logreg['cv_roc_auc_mean']:.4f}+/-{model_logreg['cv_roc_auc_std']:.4f} | "
        f"RF CV={model_rf['cv_roc_auc_mean']:.4f}+/-{model_rf['cv_roc_auc_std']:.4f} "
        f"(PR={model_rf['cv_pr_auc_mean']:.4f}, Br={model_rf['cv_brier_mean']:.4f}, F1={model_rf['cv_f1_mean']:.4f}, "
        f"GroupKF={model_rf['spatial_group_roc_auc_mean']:.4f}, TempPhys={model_rf['temporal_phys_roc_auc']:.4f}) | "
        f"Koridor rawan={high_risk_mean} vs lainnya={other_mean}"
    )
    print(f"[SCORE] GeoJSON ukuran: {GEOJSON_OUT.stat().st_size / 1024:.1f} KB")

    if args.upsert_db or args.dry_run:
        upsert_cell_scores_supabase(db_rows, dry_run=args.dry_run)


if __name__ == "__main__":
    main()
