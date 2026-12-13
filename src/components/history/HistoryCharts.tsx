"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, HeatmapChart, LineChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  VisualMapComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { Download } from "lucide-react";
import type { HistoryAnalytics } from "@/lib/server/historyData";

echarts.use([
  BarChart,
  LineChart,
  HeatmapChart,
  GridComponent,
  TooltipComponent,
  VisualMapComponent,
  CanvasRenderer,
]);

interface ChartCardProps {
  title: string;
  subtitle: string;
  filename: string;
  option: echarts.EChartsCoreOption;
  heightClass?: string;
}

function EChartCard({
  title,
  subtitle,
  filename,
  option,
  heightClass = "h-[260px]",
}: ChartCardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const chart = echarts.init(containerRef.current);
    instanceRef.current = chart;

    const ro = new ResizeObserver(() => {
      chart.resize();
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      chart.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    instanceRef.current?.setOption(option, true);
  }, [option]);

  function handleExportPng() {
    const chart = instanceRef.current;
    if (!chart) return;
    const url = chart.getDataURL({
      type: "png",
      pixelRatio: 2,
      backgroundColor: "#FFFFFF",
    });
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename}.png`;
    a.click();
  }

  return (
    <section className="rounded-2xl border border-[#16326E]/12 bg-white p-4 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-editorial text-base font-bold text-[#16326E]">
            {title}
          </h3>
          <p className="mt-0.5 text-xs text-slate-600">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleExportPng}
          aria-label={`Unduh gambar grafik ${title}`}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#16326E]/15 bg-[#FAF8F3] px-3 text-xs font-bold text-[#16326E] transition hover:bg-[#EEF4FB]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">PNG</span>
        </button>
      </div>
      <div ref={containerRef} className={`mt-3 w-full ${heightClass}`} />
    </section>
  );
}

interface HistoryChartsProps {
  data: HistoryAnalytics;
}

export function HistoryCharts({ data }: HistoryChartsProps) {
  const monthlyOption: echarts.EChartsCoreOption = {
    tooltip: { trigger: "axis" },
    grid: { left: 8, right: 12, top: 16, bottom: 14, containLabel: true },
    xAxis: {
      type: "category",
      data: data.monthlySeries.map((m) => m.label),
      axisLabel: { color: "#334155", fontSize: 10, interval: 0, rotate: 35 },
    },
    yAxis: {
      type: "value",
      minInterval: 1,
      axisLabel: { color: "#334155", fontSize: 11 },
      splitLine: { lineStyle: { color: "#E2E8F0" } },
    },
    series: [
      {
        name: "Kejadian",
        type: "bar",
        barMaxWidth: 28,
        itemStyle: {
          color: (params: { value: number }) =>
            params.value >= data.kpis.peakMonthCount && params.value > 0
              ? "#F0A818"
              : "#1B67D1",
          borderRadius: [6, 6, 0, 0],
        },
        data: data.monthlySeries.map((m) => m.count),
      },
    ],
  };

  const yearlyOption: echarts.EChartsCoreOption = {
    tooltip: { trigger: "axis" },
    grid: { left: 8, right: 16, top: 18, bottom: 16, containLabel: true },
    xAxis: {
      type: "category",
      data: data.yearlySeries.map((y) => String(y.year)),
      axisLabel: { color: "#334155", fontSize: 10.5 },
    },
    yAxis: {
      type: "value",
      minInterval: 1,
      axisLabel: { color: "#334155", fontSize: 11 },
      splitLine: { lineStyle: { color: "#E2E8F0" } },
    },
    series: [
      {
        name: "Kejadian tercatat",
        type: "line",
        smooth: 0.25,
        symbolSize: 8,
        lineStyle: { width: 3, color: "#16326E" },
        itemStyle: { color: "#0E4A2E", borderColor: "#FFFFFF", borderWidth: 2 },
        areaStyle: { color: "rgba(73, 172, 239, 0.2)" },
        data: data.yearlySeries.map((y) => y.count),
      },
    ],
  };

  const isMedanFiltered = data.filtersApplied.kabkota === "12.71";
  const rankSource = isMedanFiltered ? data.kecamatanRank : data.kabkotaRank;
  const rankedActive = rankSource.filter((k) => k.count > 0).slice(0, 12);
  const rankDisplay = (rankedActive.length > 0 ? rankedActive : rankSource.slice(0, 8)).slice().reverse();

  const rankOption: echarts.EChartsCoreOption = {
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
    grid: { left: 8, right: 28, top: 10, bottom: 18, containLabel: true },
    xAxis: {
      type: "value",
      minInterval: 1,
      axisLabel: { color: "#334155", fontSize: 10.5 },
      splitLine: { lineStyle: { color: "#E2E8F0" } },
    },
    yAxis: {
      type: "category",
      data: rankDisplay.map((k) =>
        isMedanFiltered
          ? k.name.replace(/^Medan\s+/i, "")
          : k.name.replace(/^Kabupaten\s+/i, "Kab. ")
      ),
      axisLabel: {
        color: "#0F172A",
        fontSize: 10.5,
        fontWeight: 600,
        width: 104,
        overflow: "truncate",
      },
    },
    series: [
      {
        name: "Kejadian tercatat",
        type: "bar",
        barMaxWidth: 18,
        itemStyle: { color: "#0E4A2E", borderRadius: [0, 6, 6, 0] },
        label: { show: true, position: "right", color: "#16326E", fontSize: 11, fontWeight: 700 },
        data: rankDisplay.map((k) => k.count),
      },
    ],
  };

  const heatmapOption: echarts.EChartsCoreOption = {
    tooltip: {
      position: "top",
      formatter: (p: { value: [number, number, number] }) => {
        const [mIdx, kIdx, val] = p.value;
        return `${data.heatmapMatrix.kecamatanNames[kIdx]} · ${data.heatmapMatrix.monthLabels[mIdx]}: <strong>${val} kejadian</strong>`;
      },
    },
    grid: { left: 8, right: 10, top: 10, bottom: 56, containLabel: true },
    xAxis: {
      type: "category",
      data: data.heatmapMatrix.monthLabels,
      splitArea: { show: true },
      axisLabel: { color: "#334155", fontSize: 9.5, interval: 0, rotate: 40 },
    },
    yAxis: {
      type: "category",
      data: data.heatmapMatrix.kecamatanNames,
      splitArea: { show: true },
      axisLabel: {
        color: "#0F172A",
        fontSize: 9.5,
        width: 82,
        overflow: "truncate",
      },
    },
    visualMap: {
      min: 0,
      max: data.heatmapMatrix.maxCount,
      calculable: false,
      orient: "horizontal",
      left: "center",
      bottom: 4,
      itemHeight: 110,
      inRange: {
        color: ["#EEF4FB", "#A6E3FA", "#49ACEF", "#1B67D1", "#0D2C87"],
      },
      textStyle: { color: "#334155", fontSize: 10 },
    },
    series: [
      {
        name: "Kejadian",
        type: "heatmap",
        data: data.heatmapMatrix.cells,
        emphasis: {
          itemStyle: { shadowBlur: 6, shadowColor: "rgba(15, 23, 42, 0.35)" },
        },
      },
    ],
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <EChartCard
          title="Bulan mana puncak banjir tercatat?"
          subtitle="Distribusi kejadian unik (kelurahan, tanggal) per bulan Jan sampai Des."
          filename="banjir-medan-per-bulan"
          option={monthlyOption}
        />
        <EChartCard
          title="Bagaimana tren kejadian banjir per tahun?"
          subtitle="Jumlah kejadian unik tercatat setiap tahun sesuai filter aktif."
          filename="banjir-medan-per-tahun"
          option={yearlyOption}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <EChartCard
            title={
              isMedanFiltered
                ? "Kecamatan Medan mana paling sering terdampak?"
                : "Kab/Kota Sumatera Utara mana paling sering tercatat?"
            }
            subtitle={
              isMedanFiltered
                ? "Peringkat frekuensi kejadian tercatat pada pilot detail Kota Medan."
                : "Peringkat 12 teratas lintas 33 Kab/Kota Sumut (Kota Medan mencakup detail 151 kelurahan)."
            }
            filename="peringkat-wilayah-banjir-sumut"
            option={rankOption}
            heightClass="h-[420px]"
          />
        </div>
        <div className="lg:col-span-7">
          <EChartCard
            title="Matriks panas 21 kecamatan Kota Medan × 12 bulan"
            subtitle="Pilot resolusi tinggi Kota Medan: semakin gelap biru, semakin sering kelurahan mencatat banjir."
            filename="matriks-panas-banjir-medan"
            option={heatmapOption}
            heightClass="h-[460px]"
          />
        </div>
      </div>
    </div>
  );
}
