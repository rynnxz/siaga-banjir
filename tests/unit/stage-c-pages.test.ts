import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadCalibrationMetrics } from "@/lib/server/scoresData";

function readRepo(rel: string): string {
  return fs.readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("Stage C: /riwayat ML Benchmark ECharts & /referensi Data -> ML -> AI Architecture", () => {
  it("mounts ECharts 3-model ML comparison & feature importance in /riwayat using real calibration_metrics.json", () => {
    const metrics = loadCalibrationMetrics();
    expect(metrics?.ml_benchmark?.models).toHaveLength(3);
    expect(metrics?.ml_benchmark?.feature_importance_summary).toHaveLength(4);

    const riwayatPage = readRepo("src/app/riwayat/page.tsx");
    expect(riwayatPage).toContain("loadCalibrationMetrics");
    expect(riwayatPage).toContain("calibration={calibration}");

    const histDash = readRepo("src/components/history/HistoryDashboard.tsx");
    expect(histDash).toContain("MlBenchmarkSection");
    expect(histDash).toContain("HistoryCharts");
    expect(histDash).toContain("HistoryInteractiveMap");
    expect(histDash).toContain("GovDashboard");
    expect(histDash).not.toContain("recordBadgeActivity");

    const mlComp = readRepo("src/components/history/MlBenchmarkSection.tsx");
    expect(mlComp).toContain("echarts/core");
    expect(mlComp).toContain("BarChart");
    expect(mlComp).toContain("Perbandingan 3 Model ML");
    expect(mlComp).toContain("Feature Importance");
    expect(mlComp).toContain("cv_roc_auc_mean");
    expect(mlComp).toContain("cv_pr_auc_mean");
    expect(mlComp).toContain("cv_brier_mean");
    expect(mlComp).toContain("cv_f1_mean");
    expect(mlComp).toContain("spatial_group_roc_auc_mean");
    expect(mlComp).toContain("rf_gini_importance");
  });

  it("displays Data -> ML -> AI Grounded architecture, honest limits, 18 sources, and UU PDP in /referensi", () => {
    const refPage = readRepo("src/app/referensi/page.tsx");
    expect(refPage).toContain("Alur Data → ML (scikit-learn) → AI Grounded");
    expect(refPage).toContain("POST /api/ai-analyst");
    expect(refPage).toContain("Random Forest");
    expect(refPage).toContain("StratifiedGroupKFold");
    expect(refPage).toMatch(/DEM\s*30\s*m/i);
    expect(refPage).toMatch(/centroid\s+kelurahan/i);
    expect(refPage).toContain("UU PDP");
    expect(refPage).toContain("Nol data pribadi");
    expect(refPage).toContain('href="tel:112"');
  });
});
