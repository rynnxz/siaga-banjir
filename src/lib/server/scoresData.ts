import fs from "node:fs";
import path from "node:path";
import { getWeatherPayload } from "@/lib/server/weatherData";

export interface MlModelBenchmark {
  id: string;
  name: string;
  family: string;
  hyperparameters: string;
  cv_roc_auc_mean: number;
  cv_roc_auc_std: number;
  oof_roc_auc: number;
  cv_pr_auc_mean: number;
  cv_pr_auc_std: number;
  cv_brier_mean: number;
  cv_f1_mean: number;
  spatial_group_roc_auc_mean: number;
  spatial_group_roc_auc_std: number;
  temporal_phys_roc_auc: number;
  temporal_phys_pr_auc: number;
  temporal_hybrid_roc_auc: number | null;
  temporal_hybrid_pr_auc: number;
  temporal_new_cells_roc_auc: number | null;
  feature_importance_normalized: Record<string, number>;
  permutation_importance_roc_auc: Record<string, number>;
  notes: string;
}

export interface FeatureImportanceRow {
  feature: string;
  label: string;
  hypothesis_weight: number;
  logistic_coef: number;
  logistic_perm_auc: number;
  rf_gini_importance: number;
  rf_perm_auc: number;
}

export interface MlBenchmarkSummary {
  dataset: string;
  features: string[];
  feature_labels: Record<string, string>;
  cv_strategy: string;
  spatial_audit_strategy: string;
  temporal_strategy: string;
  prevalence_all: number;
  prevalence_pre2025: number;
  prevalence_2025_2026: number;
  positive_cells_pre2025: number;
  positive_cells_2025_2026: number;
  new_positive_cells_2025_2026: number;
  best_cv_model_id: string;
  best_temporal_hybrid_model_id: string;
  models: MlModelBenchmark[];
  feature_importance_summary: FeatureImportanceRow[];
  key_findings: string[];
  limitations: string[];
}

export interface CalibrationMetrics {
  version: string;
  generated_at: string;
  h3_resolution: number;
  total_cells: number;
  positive_cells: number;
  negative_cells: number;
  positive_cells_2025_2026: number;
  roc_auc_static_hypothesis: number;
  roc_auc_static_cv_mean: number;
  roc_auc_static_cv_std: number;
  roc_auc_temporal_2025_2026: number | null;
  hypothesis_static_weights_normalized: Record<string, number>;
  learned_static_weights: Record<string, number>;
  raw_logistic_coefficients: Record<string, number>;
  ml_benchmark?: MlBenchmarkSummary;
  score_summary: {
    min: number;
    median: number;
    mean: number;
    p90: number;
    max: number;
  };
  sanity_check: {
    high_risk_corridor_kecamatan: string[];
    high_risk_corridor_mean_score: number;
    other_kecamatan_mean_score: number;
    top_5_kecamatan_mean: Record<string, number>;
    inarisk_note: string;
  };
  disclaimer: string;
}

export interface LiveScoreContext {
  metrics: CalibrationMetrics | null;
  liveRain3hMm: number;
  liveForecast6hMm: number;
  liveSoilMoistureM3: number | null;
  liveSoilSaturationPct: number | null;
  liveSoilStatusLabel: string;
  liveWeatherComponent: number; // 0..1 (45% rain3h + 35% forecast6h + 20% soil saturation)
  geojsonUrl: string;
  fetchedAt: string;
}

export function computeLiveScoreMultiplier(
  rain3hMm: number,
  forecast6hMm: number,
  soilSaturation01: number,
): number {
  // Normalisasi 0..1: 30 mm/3j hujan sangat lebat, 40 mm/6j prakiraan ekstrem, kejenuhan tanah Open-Meteo 0..1
  const r3 = Math.max(0, Math.min(1, rain3hMm / 30));
  const f6 = Math.max(0, Math.min(1, forecast6hMm / 40));
  const soil = Math.max(0, Math.min(1, soilSaturation01));
  return Math.round((0.45 * r3 + 0.35 * f6 + 0.2 * soil) * 1000) / 1000;
}

export function applyLiveToBaseScore(baseScore01: number, live01: number): number {
  const raw = Math.max(0, Math.min(1, baseScore01 * (1 + 0.8 * Math.max(0, Math.min(1, live01)))));
  return Math.round(raw * 1000) / 10;
}

export function loadCalibrationMetrics(): CalibrationMetrics | null {
  const filePath = path.join(process.cwd(), "data", "calibration_metrics.json");
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as CalibrationMetrics;
  } catch {
    return null;
  }
}

export async function getLiveScoreContext(): Promise<LiveScoreContext> {
  const metrics = loadCalibrationMetrics();
  const weather = await getWeatherPayload("12.71.15.1001").catch(() => null);

  const hourly = weather?.hourlyRain ?? [];
  const rain3hMm =
    Math.round(hourly.slice(0, 3).reduce((sum, p) => sum + p.precipitationMm, 0) * 10) / 10;
  const forecast6hMm =
    Math.round(hourly.slice(3, 9).reduce((sum, p) => sum + p.precipitationMm, 0) * 10) / 10;

  const soilSatPct = weather?.rainSummary.soilSaturationPct ?? null;
  const soilSat01 = soilSatPct !== null ? soilSatPct / 100 : 0;
  const liveWeatherComponent = computeLiveScoreMultiplier(rain3hMm, forecast6hMm, soilSat01);

  return {
    metrics,
    liveRain3hMm: rain3hMm,
    liveForecast6hMm: forecast6hMm,
    liveSoilMoistureM3: weather?.rainSummary.soilMoistureM3 ?? null,
    liveSoilSaturationPct: soilSatPct,
    liveSoilStatusLabel: weather?.rainSummary.soilStatusLabel ?? "Tidak tersedia",
    liveWeatherComponent,
    geojsonUrl: "/data/h3_scores_medan.geojson",
    fetchedAt: new Date().toISOString(),
  };
}
