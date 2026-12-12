import fs from "node:fs";
import path from "node:path";
import { getReportsFeed } from "@/lib/server/reportsStore";
import { getWeatherPayload } from "@/lib/server/weatherData";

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
  liveWeatherComponent: number; // 0..0.8 (45% rain3h + 35% forecast6h)
  activeReports: {
    id: string;
    lon: number;
    lat: number;
    depthClass: number;
  }[];
  geojsonUrl: string;
  fetchedAt: string;
}

export function computeLiveScoreMultiplier(
  rain3hMm: number,
  forecast6hMm: number,
  nearbyActiveReports500m: number,
): number {
  // Normalisasi 0..1: 30 mm/3j dianggap hujan sangat lebat, 40 mm/6j prakiraan ekstrem, >=3 laporan sekitar = 1
  const r3 = Math.max(0, Math.min(1, rain3hMm / 30));
  const f6 = Math.max(0, Math.min(1, forecast6hMm / 40));
  const rep = Math.max(0, Math.min(1, nearbyActiveReports500m / 3));
  return Math.round((0.45 * r3 + 0.35 * f6 + 0.2 * rep) * 1000) / 1000;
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
  const [feed, weather] = await Promise.all([
    getReportsFeed(),
    getWeatherPayload("12.71.15.1001").catch(() => null),
  ]);

  const hourly = weather?.hourlyRain ?? [];
  const rain3hMm =
    Math.round(hourly.slice(0, 3).reduce((sum, p) => sum + p.precipitationMm, 0) * 10) / 10;
  const forecast6hMm =
    Math.round(hourly.slice(3, 9).reduce((sum, p) => sum + p.precipitationMm, 0) * 10) / 10;

  const activeReports = feed.reports
    .filter((r) => r.status === "active")
    .map((r) => ({
      id: r.id,
      lon: r.centroid[0],
      lat: r.centroid[1],
      depthClass: r.depthClass,
    }));

  const liveWeatherComponent = computeLiveScoreMultiplier(rain3hMm, forecast6hMm, 0);

  return {
    metrics,
    liveRain3hMm: rain3hMm,
    liveForecast6hMm: forecast6hMm,
    liveWeatherComponent,
    activeReports,
    geojsonUrl: "/data/h3_scores_medan.geojson",
    fetchedAt: new Date().toISOString(),
  };
}
