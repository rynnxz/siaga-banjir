import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyLiveToBaseScore,
  computeLiveScoreMultiplier,
  loadCalibrationMetrics,
} from "@/lib/server/scoresData";

describe("Fase 4: Flood Score v1, H3 Res-9 GeoJSON & ROC-AUC Calibration", () => {
  it("computes live multiplier and clamps final Flood Score to [0, 100]", () => {
    expect(computeLiveScoreMultiplier(0, 0, 0)).toBe(0);
    expect(computeLiveScoreMultiplier(30, 40, 1)).toBe(1);
    expect(computeLiveScoreMultiplier(15, 20, 0)).toBeCloseTo(0.4, 2);

    expect(applyLiveToBaseScore(0.5, 0)).toBe(50);
    expect(applyLiveToBaseScore(0.5, 0.5)).toBe(70);
    expect(applyLiveToBaseScore(0.9, 1)).toBe(100);
    expect(applyLiveToBaseScore(-0.2, 0)).toBe(0);
  });

  it("loads calibrated ROC-AUC metrics with valid ranges and non-zero sample sizes", () => {
    const metrics = loadCalibrationMetrics();
    expect(metrics).not.toBeNull();
    if (!metrics) return;

    expect(metrics.total_cells).toBeGreaterThan(2000);
    expect(metrics.positive_cells).toBeGreaterThan(0);
    expect(metrics.negative_cells).toBeGreaterThan(0);
    expect(metrics.roc_auc_static_cv_mean).toBeGreaterThan(0.5);
    expect(metrics.roc_auc_static_cv_mean).toBeLessThanOrEqual(1);
    if (metrics.roc_auc_temporal_2025_2026 !== null) {
      expect(metrics.roc_auc_temporal_2025_2026).toBeGreaterThan(0.5);
    }
    expect(metrics.sanity_check.high_risk_corridor_mean_score).toBeGreaterThan(
      metrics.sanity_check.other_kecamatan_mean_score,
    );
  });

  it("publishes valid H3 res-9 GeoJSON with normalized [0,1] features and consistent factor contributions", () => {
    const geoPath = path.join(process.cwd(), "public", "data", "h3_scores_medan.geojson");
    expect(fs.existsSync(geoPath)).toBe(true);
    const gj = JSON.parse(fs.readFileSync(geoPath, "utf8")) as GeoJSON.FeatureCollection;
    expect(gj.features.length).toBeGreaterThan(2000);

    for (const feat of gj.features.slice(0, 50)) {
      const p = feat.properties as Record<string, number | string>;
      expect(typeof p.h3).toBe("string");
      expect(Number(p.score)).toBeGreaterThanOrEqual(0);
      expect(Number(p.score)).toBeLessThanOrEqual(100);
      for (const fk of ["f_low", "f_riv", "f_urb", "f_flt", "f_twi", "f_imp", "f_hst"]) {
        expect(Number(p[fk])).toBeGreaterThanOrEqual(0);
        expect(Number(p[fk])).toBeLessThanOrEqual(1);
      }
      const contribSum =
        Number(p.c_low) +
        Number(p.c_riv) +
        Number(p.c_urb) +
        Number(p.c_flt) +
        Number(p.c_twi) +
        Number(p.c_imp) +
        Number(p.c_hst);
      expect(Math.abs(contribSum - Number(p.score))).toBeLessThanOrEqual(0.6);
      expect(Number(p.s_lr)).toBeGreaterThanOrEqual(0);
      expect(Number(p.s_lr)).toBeLessThanOrEqual(100);
      expect(Number(p.s_rf)).toBeGreaterThanOrEqual(0);
      expect(Number(p.s_rf)).toBeLessThanOrEqual(100);
    }
  });

  it("exports 3-model ML benchmark (Hypothesis, LogisticRegression, RandomForest) with CV, PR-AUC, Brier, F1, temporal & limitations", () => {
    const metrics = loadCalibrationMetrics();
    expect(metrics).not.toBeNull();
    const bench = metrics?.ml_benchmark;
    expect(bench).toBeDefined();
    if (!bench) return;

    expect(bench.dataset).toBe("data/h3_features.csv");
    expect(bench.features).toEqual([
      "rendah_relatif",
      "dekat_sungai",
      "padat_bangunan",
      "datar",
      "cekungan_twi",
      "kedap_air_10m",
    ]);
    expect(bench.models).toHaveLength(3);
    expect(bench.models.map((m) => m.id)).toEqual([
      "hypothesis_baseline",
      "logistic_regression",
      "random_forest",
    ]);

    for (const model of bench.models) {
      expect(model.cv_roc_auc_mean).toBeGreaterThan(0.5);
      expect(model.cv_roc_auc_mean).toBeLessThanOrEqual(1);
      expect(model.cv_pr_auc_mean).toBeGreaterThan(0);
      expect(model.cv_pr_auc_mean).toBeLessThanOrEqual(1);
      expect(model.cv_brier_mean).toBeGreaterThan(0);
      expect(model.cv_brier_mean).toBeLessThan(0.5);
      expect(model.cv_f1_mean).toBeGreaterThan(0);
      expect(model.cv_f1_mean).toBeLessThanOrEqual(1);
      expect(model.spatial_group_roc_auc_mean).toBeGreaterThan(0.5);
      expect(model.temporal_phys_roc_auc).toBeGreaterThan(0.5);
      expect(model.temporal_hybrid_roc_auc ?? 0).toBeGreaterThan(0.65);
    }

    const hyp = bench.models[0];
    const lr = bench.models[1];
    const rf = bench.models[2];
    expect(lr.cv_roc_auc_mean).toBeGreaterThan(hyp.cv_roc_auc_mean);
    expect(rf.cv_roc_auc_mean).toBeGreaterThan(lr.cv_roc_auc_mean);
    expect(bench.feature_importance_summary).toHaveLength(6);
    expect(bench.limitations.join(" ")).toMatch(/DEM\s*30\s*m/i);
    expect(bench.limitations.join(" ")).toMatch(/centroid\s+kelurahan/i);
  });

  it("displays honest hypothesis, CV, and temporal ROC-AUC alongside DEM 30 m & centroid limits (A-05/K-5)", () => {
    const metrics = loadCalibrationMetrics();
    expect(metrics).not.toBeNull();
    expect(metrics?.roc_auc_static_hypothesis).toBeCloseTo(0.6025, 3);
    expect(metrics?.roc_auc_static_cv_mean).toBeCloseTo(0.6172, 3);
    expect(metrics?.roc_auc_temporal_2025_2026).toBeCloseTo(0.6728, 3);

    const sheetCode = fs.readFileSync(
      path.join(process.cwd(), "src", "components", "map", "ScoreExplanationSheet.tsx"),
      "utf8",
    );
    const refCode = fs.readFileSync(
      path.join(process.cwd(), "src", "app", "referensi", "page.tsx"),
      "utf8",
    );

    for (const src of [sheetCode, refCode]) {
      expect(src).toContain("roc_auc_static_hypothesis");
      expect(src).toContain("roc_auc_static_cv_mean");
      expect(src).toContain("roc_auc_temporal_2025_2026");
      expect(src).toMatch(/DEM.*30\s*m/i);
      expect(src).toMatch(/centroid/i);
    }
  });

  it("publishes official BNPB/Kemendagri kelurahan & Sumut kecamatan risk GeoJSONs with real rainfall & sering-banjir tiers", () => {
    const medanPath = path.join(process.cwd(), "public", "data", "kelurahan_risk_medan.geojson");
    const mebPath = path.join(process.cwd(), "public", "data", "kelurahan_risk_mebidang.geojson");
    const sumutPath = path.join(process.cwd(), "public", "data", "kecamatan_risk_sumut.geojson");

    const medan = JSON.parse(fs.readFileSync(medanPath, "utf8")) as GeoJSON.FeatureCollection;
    const meb = JSON.parse(fs.readFileSync(mebPath, "utf8")) as GeoJSON.FeatureCollection;
    const sumut = JSON.parse(fs.readFileSync(sumutPath, "utf8")) as GeoJSON.FeatureCollection;

    expect(medan.features).toHaveLength(151);
    expect(meb.features.length).toBeGreaterThanOrEqual(550);
    expect(sumut.features.length).toBeGreaterThanOrEqual(400);
    expect(new Set(sumut.features.map((f) => String((f.properties as Record<string, unknown>)?.kab_code))).size).toBe(33);

    const unimedKel = meb.features.find(
      (f) => String((f.properties as Record<string, unknown>)?.unit_id) === "12.07.26.2015",
    );
    expect(unimedKel).toBeDefined();
    const up = unimedKel?.properties as Record<string, unknown>;
    expect(String(up.kel)).toMatch(/Medan Estate/i);
    expect(Number(up.ev_cnt)).toBeGreaterThanOrEqual(3);
    expect(up.freq_tier).toBe("sering");
    expect(Number(up.rain_annual_mm)).toBeGreaterThan(1500);
    expect(Number(up.heavy_rain_days_yr)).toBeGreaterThan(20);
    expect(Number(up.area_km2)).toBeGreaterThan(0);

    for (const f of medan.features.slice(0, 30)) {
      const p = f.properties as Record<string, unknown>;
      expect(["Polygon", "MultiPolygon"]).toContain(f.geometry.type);
      expect(Number(p.score)).toBeGreaterThanOrEqual(0);
      expect(Number(p.score)).toBeLessThanOrEqual(100);
      expect(Number(p.area_km2)).toBeGreaterThan(0);
      expect(Number(p.rain_block_m)).toBeGreaterThan(0);
    }
  });
});
