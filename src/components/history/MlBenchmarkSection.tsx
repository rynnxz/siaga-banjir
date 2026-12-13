"use client";

import { useEffect, useMemo, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { BrainCircuit, Download, ShieldAlert } from "lucide-react";
import type { CalibrationMetrics } from "@/lib/server/scoresData";

echarts.use([
  BarChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  CanvasRenderer,
]);

interface ChartPanelProps {
  title: string;
  subtitle: string;
  filename: string;
  option: echarts.EChartsCoreOption;
  heightClass?: string;
}

function MlChartPanel({
  title,
  subtitle,
  filename,
  option,
  heightClass = "h-[280px]",
}: ChartPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const chart = echarts.init(containerRef.current);
    instanceRef.current = chart;
    chart.setOption(option);

    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(containerRef.current);
    const onResize = () => chart.resize();
    window.addEventListener("resize", onResize);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", onResize);
      chart.dispose();
      instanceRef.current = null;
    };
  }, [option]);

  function handleExportPng() {
    const chart = instanceRef.current;
    if (!chart) return;
    const dataUrl = chart.getDataURL({
      type: "png",
      pixelRatio: 2,
      backgroundColor: "#FFFFFF",
    });
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    a.click();
  }

  return (
    <div className="rounded-xl border border-[#16326E]/12 bg-[#FAF8F3]/60 p-3.5">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-extrabold text-[#16326E]">{title}</h3>
          <p className="mt-0.5 text-[11px] text-slate-600">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleExportPng}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-white px-2.5 text-[11px] font-bold text-[#16326E] ring-1 ring-[#16326E]/15 transition hover:bg-[#EEF4FB]"
          title="Unduh grafik PNG"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">PNG</span>
        </button>
      </div>
      <div
        ref={containerRef}
        className={`w-full ${heightClass}`}
        role="img"
        aria-label={title}
      />
    </div>
  );
}

interface MlBenchmarkSectionProps {
  calibration: CalibrationMetrics | null;
}

export function MlBenchmarkSection({ calibration }: MlBenchmarkSectionProps) {
  const bench = calibration?.ml_benchmark;

  const modelComparisonOption = useMemo<echarts.EChartsCoreOption>(() => {
    const models = bench?.models ?? [];
    const names = models.map((m) =>
      m.id === "hypothesis_baseline"
        ? "Hipotesis\nFisik"
        : m.id === "logistic_regression"
          ? "Logistic\nRegression"
          : "Random\nForest"
    );

    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
      },
      legend: {
        top: 0,
        type: "scroll",
        textStyle: { color: "#1E293B", fontSize: 10 },
      },
      grid: { left: 8, right: 12, top: 42, bottom: 14, containLabel: true },
      xAxis: {
        type: "category",
        data: names,
        axisLabel: { color: "#16326E", fontSize: 10.5, fontWeight: "bold", interval: 0 },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 1,
        axisLabel: { color: "#475569", fontSize: 10 },
        splitLine: { lineStyle: { color: "#E2E8F0" } },
      },
      series: [
        {
          name: "ROC-AUC CV",
          type: "bar",
          data: models.map((m) => m.cv_roc_auc_mean),
          itemStyle: { color: "#16326E", borderRadius: [5, 5, 0, 0] },
        },
        {
          name: "PR-AUC CV",
          type: "bar",
          data: models.map((m) => m.cv_pr_auc_mean),
          itemStyle: { color: "#1B67D1", borderRadius: [5, 5, 0, 0] },
        },
        {
          name: "F1 Score",
          type: "bar",
          data: models.map((m) => m.cv_f1_mean),
          itemStyle: { color: "#49ACEF", borderRadius: [5, 5, 0, 0] },
        },
        {
          name: "GroupKFold Spasial",
          type: "bar",
          data: models.map((m) => m.spatial_group_roc_auc_mean),
          itemStyle: { color: "#0E4A2E", borderRadius: [5, 5, 0, 0] },
        },
        {
          name: "Temporal Fisik 25-26",
          type: "bar",
          data: models.map((m) => m.temporal_phys_roc_auc),
          itemStyle: { color: "#F0A818", borderRadius: [5, 5, 0, 0] },
        },
      ],
    };
  }, [bench]);

  const featureImportanceOption = useMemo<echarts.EChartsCoreOption>(() => {
    const rows = [...(bench?.feature_importance_summary ?? [])].sort(
      (a, b) => a.rf_gini_importance - b.rf_gini_importance
    );
    const shortLabels = rows.map((r) => {
      switch (r.feature) {
        case "padat_bangunan":
          return "Padat Bangunan (OSM)";
        case "dekat_sungai":
          return "Dekat Sungai (OSM)";
        case "rendah_relatif":
          return "HAND DEM 30 m";
        case "datar":
          return "Lereng Datar (DEM)";
        case "cekungan_twi":
          return "Cekungan & TWI (DEM)";
        case "kedap_air_10m":
          return "Kedap Air (ESA 10 m)";
        default:
          return r.label;
      }
    });

    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
      },
      legend: {
        top: 0,
        type: "scroll",
        textStyle: { color: "#1E293B", fontSize: 10 },
      },
      grid: { left: 8, right: 16, top: 40, bottom: 20, containLabel: true },
      xAxis: {
        type: "value",
        name: "%",
        nameTextStyle: { color: "#475569", fontSize: 10 },
        axisLabel: { color: "#475569", fontSize: 10 },
        splitLine: { lineStyle: { color: "#E2E8F0" } },
      },
      yAxis: {
        type: "category",
        data: shortLabels,
        axisLabel: {
          color: "#0F172A",
          fontSize: 10,
          fontWeight: "bold",
          width: 118,
          overflow: "truncate",
        },
      },
      series: [
        {
          name: "RF Gini (%)",
          type: "bar",
          data: rows.map((r) => Math.round(r.rf_gini_importance * 1000) / 10),
          itemStyle: { color: "#0E4A2E", borderRadius: [0, 5, 5, 0] },
        },
        {
          name: "Bobot Hipotesis (%)",
          type: "bar",
          data: rows.map((r) => Math.round(r.hypothesis_weight * 1000) / 10),
          itemStyle: { color: "#1B67D1", borderRadius: [0, 5, 5, 0] },
        },
        {
          name: "RF Perm Drop (x100)",
          type: "bar",
          data: rows.map((r) => Math.round(Math.max(0, r.rf_perm_auc) * 1000) / 10),
          itemStyle: { color: "#F0A818", borderRadius: [0, 5, 5, 0] },
        },
      ],
    };
  }, [bench]);

  if (!calibration || !bench) return null;

  return (
    <section
      aria-label="Perbandingan 3 Model ML dan Feature Importance"
      className="mt-4 rounded-2xl border border-[#16326E]/15 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0E4A2E]">
            <BrainCircuit className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Benchmark ML Nyata (scikit-learn) · Nol Data Leakage</span>
          </p>
          <h2 className="font-editorial mt-0.5 text-lg font-bold text-[#16326E] sm:text-xl">
            Perbandingan 3 Model ML &amp; Feature Importance
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Dievaluasi pada{" "}
            <strong>{calibration.total_cells.toLocaleString("id-ID")} sel H3 res-9 Kota Medan</strong>{" "}
            ({calibration.positive_cells} positif / {calibration.negative_cells} negatif, prevalensi{" "}
            {(bench.prevalence_all * 100).toFixed(1)}%) dengan {bench.features.length} fitur fisik murni (DEM 30 m HAND/TWI/cekungan + ESA WorldCover 10 m + OSM) pada 5-fold CV, audit spasial per kelurahan, dan holdout temporal 2020-2024 ke 2025-2026.
          </p>
        </div>

        <span className="rounded-full bg-[#EEF6F0] px-3 py-1 text-[11px] font-extrabold text-[#0E4A2E] ring-1 ring-[#0E4A2E]/20">
          Sumber: data/calibration_metrics.json
        </span>
      </div>

      {/* 2 Grafik ECharts Nyata */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <MlChartPanel
          title="Perbandingan Metrik 3 Model ML"
          subtitle="ROC-AUC CV, PR-AUC, F1, GroupKFold lintas kelurahan & Temporal fisik 2025-2026"
          filename="perbandingan-3-model-ml-medan.png"
          option={modelComparisonOption}
          heightClass="h-[300px]"
        />
        <MlChartPanel
          title={`Feature Importance ${bench.features.length} Faktor Fisik`}
          subtitle="Kontribusi Random Forest (Gini & Permutation Drop) dibanding Bobot Hipotesis"
          filename="feature-importance-banjir-medan.png"
          option={featureImportanceOption}
          heightClass="h-[300px]"
        />
      </div>

      {/* Kartu Audit Metrik Mobile (<768px) agar bebas geser tabel sempit */}
      <div className="mt-4 space-y-2.5 md:hidden">
        {bench.models.map((m) => {
          const isBestCv = m.id === bench.best_cv_model_id;
          return (
            <article
              key={m.id}
              className={`rounded-xl p-3 text-xs tabular-nums ring-1 ${
                isBestCv
                  ? "bg-[#EEF6F0]/75 ring-[#0E4A2E]/25"
                  : "bg-[#FAF8F3]/75 ring-slate-200"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-extrabold text-[#16326E]">
                    {m.name}
                    {isBestCv ? (
                      <span className="ml-1.5 rounded-full bg-[#0E4A2E] px-2 py-0.5 text-[9px] font-bold text-white">
                        Terbaik CV
                      </span>
                    ) : null}
                  </p>
                  <p className="text-[10px] text-slate-600">{m.family}</p>
                </div>
                <span className="rounded-lg bg-white px-2 py-1 text-xs font-black text-[#16326E] ring-1 ring-[#16326E]/12">
                  AUC {m.cv_roc_auc_mean.toFixed(3)}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5 text-center text-[10.5px]">
                <div className="rounded-lg bg-white px-1.5 py-1 ring-1 ring-slate-200/80">
                  <span className="block text-[9px] text-slate-500">PR-AUC</span>
                  <strong className="text-slate-900">{m.cv_pr_auc_mean.toFixed(3)}</strong>
                </div>
                <div className="rounded-lg bg-white px-1.5 py-1 ring-1 ring-slate-200/80">
                  <span className="block text-[9px] text-slate-500">Brier / F1</span>
                  <strong className="text-slate-900">
                    {m.cv_brier_mean.toFixed(2)} / {m.cv_f1_mean.toFixed(2)}
                  </strong>
                </div>
                <div className="rounded-lg bg-white px-1.5 py-1 ring-1 ring-slate-200/80">
                  <span className="block text-[9px] text-slate-500">GroupKF</span>
                  <strong className="text-[#0E4A2E]">{m.spatial_group_roc_auc_mean.toFixed(3)}</strong>
                </div>
              </div>
              <p className="mt-1.5 text-[10.5px] font-semibold text-slate-700">
                Temporal 2025-26: Fisik{" "}
                <strong className="text-[#1B67D1]">{m.temporal_phys_roc_auc.toFixed(3)}</strong> · Hybrid{" "}
                <strong className="text-[#0E4A2E]">
                  {m.temporal_hybrid_roc_auc !== null ? m.temporal_hybrid_roc_auc.toFixed(3) : "N/A"}
                </strong>
              </p>
            </article>
          );
        })}
      </div>

      {/* Tabel Audit Metrik Lengkap (>=768px) */}
      <div className="mt-4 hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
        <table className="w-full border-collapse text-left text-xs tabular-nums">
          <thead>
            <tr className="border-b border-slate-200 bg-[#FAF8F3] text-[10.5px] font-extrabold uppercase text-[#16326E]">
              <th className="px-3 py-2">Model ({bench.features.length} Fitur Fisik)</th>
              <th className="px-2.5 py-2 text-right">ROC-AUC CV</th>
              <th className="px-2.5 py-2 text-right">PR-AUC</th>
              <th className="px-2.5 py-2 text-right">Brier ↓</th>
              <th className="px-2.5 py-2 text-right">F1</th>
              <th className="px-2.5 py-2 text-right">GroupKFold</th>
              <th className="px-2.5 py-2 text-right">Temp. Fisik</th>
              <th className="px-2.5 py-2 text-right">Temp. Hybrid</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {bench.models.map((m) => {
              const isBestCv = m.id === bench.best_cv_model_id;
              return (
                <tr
                  key={m.id}
                  className={isBestCv ? "bg-[#EEF6F0]/60" : "bg-white"}
                >
                  <td className="px-3 py-2.5">
                    <span className="block font-extrabold text-[#16326E]">
                      {m.name}
                      {isBestCv ? (
                        <span className="ml-1.5 rounded-full bg-[#0E4A2E] px-2 py-0.5 text-[9px] font-bold text-white">
                          Terbaik CV
                        </span>
                      ) : null}
                    </span>
                    <span className="text-[10px] text-slate-600">{m.family}</span>
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-extrabold text-[#16326E]">
                    {m.cv_roc_auc_mean.toFixed(3)}{" "}
                    <span className="text-[10px] font-normal text-slate-500">
                      ±{m.cv_roc_auc_std.toFixed(3)}
                    </span>
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-bold text-slate-800">
                    {m.cv_pr_auc_mean.toFixed(3)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-bold text-slate-800">
                    {m.cv_brier_mean.toFixed(3)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-bold text-slate-800">
                    {m.cv_f1_mean.toFixed(3)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-bold text-[#0E4A2E]">
                    {m.spatial_group_roc_auc_mean.toFixed(3)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-bold text-[#1B67D1]">
                    {m.temporal_phys_roc_auc.toFixed(3)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-extrabold text-[#0E4A2E]">
                    {m.temporal_hybrid_roc_auc !== null
                      ? m.temporal_hybrid_roc_auc.toFixed(3)
                      : "N/A"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Ringkasan Temuan & Batasan Jujur */}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="rounded-xl bg-[#EEF4FB]/70 p-3 text-xs text-slate-800">
          <p className="font-extrabold text-[#16326E]">Temuan Kunci Evaluasi Model</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed">
            {bench.key_findings.map((finding) => (
              <li key={finding}>{finding}</li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl bg-[#FFF8E6] p-3 text-xs text-slate-800 ring-1 ring-[#F0A818]/45">
          <p className="flex items-center gap-1.5 font-extrabold text-[#7C2D12]">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
            <span>Keterbatasan Model Jujur (DEM 30 m &amp; Centroid Kelurahan)</span>
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed">
            {bench.limitations.slice(0, 4).map((lim) => (
              <li key={lim}>{lim}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
