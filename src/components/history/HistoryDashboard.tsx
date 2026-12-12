"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  CheckCircle2,
  Compass,
  Download,
  Info,
  LayoutGrid,
  Lightbulb,
  Map as MapIcon,
  MapPin,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import type { HistoryAnalytics, HistoryFilters } from "@/lib/server/historyData";
import { buildHistoryCsv } from "@/lib/exportCsv";
import { recordBadgeActivity } from "@/lib/badges";
import { useRealtimeReports } from "@/lib/hooks/useRealtimeReports";
import { HistoryCharts } from "@/components/history/HistoryCharts";
import { HistoryInteractiveMap } from "@/components/history/HistoryInteractiveMap";
import { SourceChip } from "@/components/layout/SourceChip";
import { AttributionFooter } from "@/components/layout/AttributionFooter";

interface HistoryDashboardProps {
  initialData: HistoryAnalytics;
}

type HistoryViewMode = "all" | "map" | "charts";

export function HistoryDashboard({ initialData }: HistoryDashboardProps) {
  const [data, setData] = useState<HistoryAnalytics>(initialData);
  const [filters, setFilters] = useState<Required<HistoryFilters>>(
    initialData.filtersApplied
  );
  const [viewMode, setViewMode] = useState<HistoryViewMode>("all");
  const [focusedEventId, setFocusedEventId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtersRef = useRef(filters);
  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  useEffect(() => {
    recordBadgeActivity({ type: "history_explored" });
  }, []);

  const availableKelurahan = useMemo(() => {
    if (filters.kecamatan === "all") return data.filterOptions.kelurahan;
    return data.filterOptions.kelurahan.filter(
      (k) => k.parentCode === filters.kecamatan
    );
  }, [data.filterOptions.kelurahan, filters.kecamatan]);

  const fetchWithFilters = useCallback(
    async (next: Required<HistoryFilters>, silent = false) => {
      if (!silent) {
        setLoading(true);
        setErrorMsg(null);
      }
      try {
        const qs = new URLSearchParams(next).toString();
        const resp = await fetch(`/api/history?${qs}`, { cache: "no-store" });
        if (!resp.ok) throw new Error("Gagal menyaring data riwayat.");
        const json = (await resp.json()) as HistoryAnalytics;
        setData(json);
      } catch (err) {
        if (!silent) {
          setErrorMsg(
            err instanceof Error ? err.message : "Gagal memuat data."
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    []
  );

  const applyFilters = useCallback(
    async (next: Required<HistoryFilters>) => {
      setFilters(next);
      setFocusedEventId(null);
      await fetchWithFilters(next, false);
    },
    [fetchWithFilters]
  );

  const handleRealtimeRefresh = useCallback(async () => {
    await fetchWithFilters(filtersRef.current, true);
  }, [fetchWithFilters]);

  const { syncState, lastSyncedLabel, markSynced } = useRealtimeReports({
    storageMode: data.storageMode,
    onRefresh: handleRealtimeRefresh,
  });

  const handleManualRefresh = async () => {
    await fetchWithFilters(filters, false);
    markSynced();
  };

  const handleChangeYear = useCallback(
    (year: string) => {
      void applyFilters({ ...filtersRef.current, year });
    },
    [applyFilters]
  );

  const handleSelectAreaFilter = useCallback(
    (level: "kabkota" | "kecamatan" | "kelurahan", code: string) => {
      if (level === "kabkota") {
        void applyFilters({
          ...filtersRef.current,
          kabkota: code,
          kecamatan: "all",
          kelurahan: "all",
        });
      } else if (level === "kecamatan") {
        void applyFilters({
          ...filtersRef.current,
          kabkota: "12.71",
          kecamatan: code,
          kelurahan: "all",
        });
      } else {
        const kelObj = data.filterOptions.kelurahan.find(
          (k) => k.code === code
        );
        void applyFilters({
          ...filtersRef.current,
          kabkota: "12.71",
          kecamatan: kelObj?.parentCode ?? filtersRef.current.kecamatan,
          kelurahan: code,
        });
      }
    },
    [applyFilters, data.filterOptions.kelurahan]
  );

  const handleFocusEventOnMap = useCallback((eventId: string) => {
    setFocusedEventId(eventId);
    setViewMode((cur) => (cur === "charts" ? "all" : cur));
    window.setTimeout(() => {
      const el = document.getElementById("peta-riwayat");
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }, []);

  const handleClearFocusedEvent = useCallback(() => {
    setFocusedEventId(null);
  }, []);

  function handleExportCsv() {
    const csv = buildHistoryCsv(data.timeline);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `riwayat-banjir-medan-${filters.year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const hasCustomFilter =
    filters.year !== "all" ||
    filters.kabkota !== "all" ||
    filters.kecamatan !== "all" ||
    filters.kelurahan !== "all" ||
    filters.cause !== "all" ||
    filters.source !== "all";

  const isMedanOnly = filters.kabkota === "12.71";
  const allowMedanDrilldown = filters.kabkota === "all" || filters.kabkota === "12.71";

  const syncBadge =
    syncState === "realtime-db"
      ? {
          dot: "bg-emerald-500",
          bg: "bg-emerald-50 text-[#0E4A2E] ring-emerald-200",
          label: `Live Realtime · PostGIS (${lastSyncedLabel} WIB)`,
        }
      : syncState === "polling-db"
        ? {
            dot: "bg-[#1B67D1]",
            bg: "bg-[#EEF4FB] text-[#16326E] ring-[#16326E]/15",
            label: `Live DB · Sinkron ${lastSyncedLabel} WIB`,
          }
        : {
            dot: "bg-[#F0A818]",
            bg: "bg-[#FFF8E6] text-[#7C2D12] ring-[#F0A818]/45",
            label: `Arsip Sumut + Mode Template · Auto-sinkron (${lastSyncedLabel} WIB)`,
          };

  return (
    <main className="mx-auto min-h-dvh max-w-6xl px-4 pb-28 pt-5 md:pb-10 sm:px-6">
      {/* Header halaman editorial + status sinkronisasi jujur */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#16326E]/15 pb-4">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${syncBadge.bg}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${syncBadge.dot}`}
                aria-hidden="true"
              />
              <span>{syncBadge.label}</span>
            </span>
          </div>
          <h1 className="font-editorial text-2xl font-bold text-[#16326E] sm:text-3xl">
            Riwayat Banjir Sumatera Utara
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-700">
            Jelajahi langsung peta riwayat banjir (2020–2026) lintas 33 Kabupaten/Kota Sumatera Utara serta pilot resolusi tinggi 21 kecamatan &amp; 151 kelurahan Kota Medan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={loading}
            title="Segarkan data riwayat sekarang"
            aria-label="Segarkan data riwayat sekarang"
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-[#16326E] shadow-xs ring-1 ring-[#16326E]/15 transition hover:bg-[#EEF4FB] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Segarkan</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={data.timeline.length === 0}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0E4A2E] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#0b3c25] disabled:bg-slate-300 disabled:text-slate-600"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Ekspor CSV ({data.timeline.length} baris)</span>
          </button>
        </div>
      </header>

      {/* Filter interaktif 33 Kab/Kota Sumut + detail Kota Medan */}
      <section
        aria-label="Filter riwayat banjir Sumatera Utara"
        className="mt-4 rounded-2xl border border-[#16326E]/12 bg-white p-4 shadow-xs"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label
              htmlFor="f-year"
              className="block text-[11px] font-bold text-[#16326E] uppercase"
            >
              Tahun
            </label>
            <select
              id="f-year"
              value={filters.year}
              onChange={(e) => applyFilters({ ...filters, year: e.target.value })}
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-xs font-semibold text-slate-900"
            >
              <option value="all">Semua tahun (2020–2026)</option>
              {data.filterOptions.years.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="f-kabkota"
              className="block text-[11px] font-bold text-[#16326E] uppercase"
            >
              Kab/Kota Sumut
            </label>
            <select
              id="f-kabkota"
              value={filters.kabkota}
              onChange={(e) =>
                applyFilters({
                  ...filters,
                  kabkota: e.target.value,
                  kecamatan: "all",
                  kelurahan: "all",
                })
              }
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-xs font-semibold text-slate-900"
            >
              <option value="all">Semua 33 Kab/Kota Sumut</option>
              {data.filterOptions.kabkota.map((k) => (
                <option key={k.code} value={k.code}>
                  {k.shortName}
                  {k.hasHighResPilot ? " (Detail Kel)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="f-kec"
              className="block text-[11px] font-bold text-[#16326E] uppercase"
            >
              Kecamatan Medan
            </label>
            <select
              id="f-kec"
              value={filters.kecamatan}
              disabled={!allowMedanDrilldown}
              onChange={(e) =>
                applyFilters({
                  ...filters,
                  kabkota: e.target.value === "all" ? filters.kabkota : "12.71",
                  kecamatan: e.target.value,
                  kelurahan: "all",
                })
              }
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-xs font-semibold text-slate-900 disabled:opacity-55"
            >
              <option value="all">
                {allowMedanDrilldown ? "Semua 21 kec. Medan" : "Khusus Kota Medan"}
              </option>
              {data.filterOptions.kecamatan.map((k) => (
                <option key={k.code} value={k.code}>
                  {k.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="f-kel"
              className="block text-[11px] font-bold text-[#16326E] uppercase"
            >
              Kelurahan Medan
            </label>
            <select
              id="f-kel"
              value={filters.kelurahan}
              disabled={!allowMedanDrilldown}
              onChange={(e) =>
                applyFilters({
                  ...filters,
                  kabkota: e.target.value === "all" ? filters.kabkota : "12.71",
                  kelurahan: e.target.value,
                })
              }
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-xs font-semibold text-slate-900 disabled:opacity-55"
            >
              <option value="all">
                {allowMedanDrilldown
                  ? `Semua kelurahan (${availableKelurahan.length})`
                  : "Khusus Kota Medan"}
              </option>
              {availableKelurahan.map((k) => (
                <option key={k.code} value={k.code}>
                  {k.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="f-cause"
              className="block text-[11px] font-bold text-[#16326E] uppercase"
            >
              Jenis Penyebab
            </label>
            <select
              id="f-cause"
              value={filters.cause}
              onChange={(e) =>
                applyFilters({ ...filters, cause: e.target.value })
              }
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-xs font-semibold text-slate-900"
            >
              <option value="all">Semua penyebab</option>
              {data.filterOptions.causes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="f-source"
              className="block text-[11px] font-bold text-[#16326E] uppercase"
            >
              Sumber
            </label>
            <select
              id="f-source"
              value={filters.source}
              onChange={(e) =>
                applyFilters({ ...filters, source: e.target.value })
              }
              className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-xs font-semibold text-slate-900"
            >
              <option value="all">Semua sumber</option>
              {data.filterOptions.sources.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span role="status" className="text-slate-600">
            {loading
              ? "Memperbarui peta riwayat dan grafik..."
              : `Menampilkan ${data.kpis.totalIncidents} kejadian unik tercatat${
                  data.liveReportCount > 0
                    ? ` (termasuk ${data.liveReportCount} laporan warga terbaru)`
                    : ""
                }.`}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {/* Switcher tampilan halaman Riwayat: Semua / Peta Langsung / Grafik */}
            <div
              role="tablist"
              aria-label="Mode tampilan halaman riwayat"
              className="inline-flex rounded-xl bg-[#EEF4FB] p-1"
            >
              {(
                [
                  { id: "all", label: "Semua", icon: LayoutGrid },
                  { id: "map", label: "Peta Langsung", icon: MapIcon },
                  { id: "charts", label: "Grafik & Data", icon: BarChart3 },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = viewMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setViewMode(tab.id)}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold transition ${
                      active
                        ? "bg-[#16326E] text-white shadow-xs"
                        : "text-[#16326E] hover:bg-white/75"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {hasCustomFilter ? (
              <button
                type="button"
                onClick={() =>
                  applyFilters({
                    year: "all",
                    kabkota: "all",
                    kecamatan: "all",
                    kelurahan: "all",
                    cause: "all",
                    source: "all",
                  })
                }
                className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-[#FFF8E6] px-3 font-bold text-[#7C2D12] ring-1 ring-[#F0A818]/50 hover:bg-[#fef0c7]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {errorMsg ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800"
        >
          {errorMsg}
        </div>
      ) : null}

      {/* 4 Kartu KPI */}
      <section
        aria-label="Ringkasan angka utama"
        className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <div className="rounded-2xl bg-[#16326E] p-4 text-white shadow-xs">
          <p className="text-[11px] font-semibold text-blue-200 uppercase">
            Total Kejadian Tercatat
          </p>
          <p className="tabular-nums mt-1 text-3xl font-black">
            {data.kpis.totalIncidents}
          </p>
          <p className="mt-1 text-[11px] text-blue-100">
            Kombinasi unik kelurahan &amp; tanggal
          </p>
        </div>

        <div className="rounded-2xl border border-[#16326E]/12 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold text-slate-600 uppercase">
            Rumah / Jiwa Terdampak
          </p>
          <p className="tabular-nums mt-1 text-2xl font-black text-[#16326E]">
            {data.kpis.totalHouses.toLocaleString("id-ID")}
          </p>
          <p className="tabular-nums mt-1 text-[11px] font-medium text-slate-600">
            rumah · {data.kpis.totalPeople.toLocaleString("id-ID")} jiwa tercatat
          </p>
        </div>

        <div className="rounded-2xl border border-[#16326E]/12 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold text-slate-600 uppercase">
            {isMedanOnly ? "Kecamatan Terbanyak" : "Cakupan Kab/Kota Sumut"}
          </p>
          <p className="mt-1 text-base leading-tight font-black text-[#0E4A2E] sm:text-xl">
            {isMedanOnly
              ? data.kpis.topKecamatanName
              : `${data.kpis.coveredKabKotaCount} / 33 Kab/Kota`}
          </p>
          <p className="tabular-nums mt-1 text-[11px] font-medium text-slate-600">
            {isMedanOnly
              ? `${data.kpis.topKecamatanCount} kejadian tercatat`
              : `Tertinggi: ${data.kpis.topKabKotaName} (${data.kpis.topKabKotaCount})`}
          </p>
        </div>

        <div className="rounded-2xl border border-[#F0A818]/40 bg-[#FFF8E6] p-4 shadow-xs">
          <p className="text-[11px] font-bold text-slate-700 uppercase">
            Bulan Puncak
          </p>
          <p className="mt-1 text-2xl font-black text-[#16326E]">
            {data.kpis.peakMonthLabel}
          </p>
          <p className="tabular-nums mt-1 text-[11px] font-semibold text-[#0E4A2E]">
            {data.kpis.peakMonthCount} kejadian tercatat
          </p>
        </div>
      </section>

      {/* Peta Riwayat Langsung (diutamakan agar bisa langsung jelajah lokasi & tahun) */}
      {viewMode !== "charts" ? (
        <div
          className={`mt-5 ${
            viewMode === "map" ? "grid grid-cols-1 gap-4 lg:grid-cols-12" : ""
          }`}
        >
          <div className={viewMode === "map" ? "min-w-0 lg:col-span-8" : "min-w-0"}>
            <HistoryInteractiveMap
              kabkotaCounts={data.choroplethKabKota}
              kecCounts={data.choroplethKec}
              kelCounts={data.choroplethKel}
              events={data.timeline}
              years={data.filterOptions.years}
              activeYear={filters.year}
              activeKabKota={filters.kabkota}
              onChangeYear={handleChangeYear}
              onSelectAreaFilter={handleSelectAreaFilter}
              focusedEventId={focusedEventId}
              onClearFocusedEvent={handleClearFocusedEvent}
              tall={viewMode === "map"}
            />
          </div>

          {viewMode === "map" ? (
            <aside
              aria-label="Daftar cepat kejadian di peta"
              className="flex max-h-[540px] min-w-0 flex-col rounded-2xl border border-[#16326E]/12 bg-white p-4 shadow-xs lg:col-span-4 lg:max-h-[630px]"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                <div>
                  <h2 className="font-editorial text-base font-bold text-[#16326E]">
                    Daftar Titik Riwayat
                  </h2>
                  <p className="text-[11px] text-slate-600">
                    Ketuk baris untuk menyorot lokasi di peta.
                  </p>
                </div>
                <span className="tabular-nums rounded-full bg-[#EEF4FB] px-2.5 py-0.5 text-[11px] font-extrabold text-[#16326E]">
                  {data.timeline.length}
                </span>
              </div>

              <div className="mt-2.5 flex-1 space-y-2 overflow-y-auto pr-1">
                {data.timeline.length === 0 ? (
                  <p className="rounded-xl bg-[#FAF8F3] p-4 text-center text-xs text-slate-600">
                    Tidak ada kejadian untuk filter ini.
                  </p>
                ) : (
                  data.timeline.map((ev) => {
                    const isFocused = focusedEventId === ev.id;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => handleFocusEventOnMap(ev.id)}
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          isFocused
                            ? "border-[#F0A818] bg-[#FFF8E6] shadow-xs"
                            : "border-slate-200 bg-[#FAF8F3]/60 hover:bg-[#EEF4FB]/70"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="tabular-nums rounded-md bg-[#16326E] px-2 py-0.5 text-[10px] font-bold text-white">
                            {ev.eventDate}
                          </span>
                          <span className="text-[10px] font-bold text-[#0E4A2E] capitalize">
                            {ev.cause}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs font-extrabold text-slate-900">
                          {ev.locationLabel}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-600">
                          {ev.kelurahanName ? `Kel. ${ev.kelurahanName}, ` : ""}
                          {ev.kecamatanName}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>
          ) : null}
        </div>
      ) : null}

      {/* Kotak Definisi Wajib */}
      <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#0E4A2E]/20 bg-[#F6EFE0] p-3.5 text-xs text-slate-800">
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-[#0E4A2E]"
          aria-hidden="true"
        />
        <p className="leading-relaxed">
          <strong>Definisi resmi halaman ini:</strong> 1 kejadian banjir = kombinasi unik (kelurahan, tanggal). Laporan warga pada kelurahan dan hari yang sama digabung menjadi 1 kejadian. Seluruh angka merepresentasikan <strong>kejadian tercatat</strong> dari sumber terbuka dan BPBD/BNPB, bukan jumlah kejadian sebenarnya karena data historis tidak lengkap.
        </p>
      </div>

      {/* 4 Grafik ECharts + Panel Insight & Rekomendasi */}
      {viewMode !== "map" ? (
        <>
          <div className="mt-5">
            <HistoryCharts data={data} />
          </div>

          <section
            aria-label="Insight dan rekomendasi berbasis data"
            className="mt-5 grid gap-5 rounded-2xl border border-[#16326E]/12 bg-white p-5 shadow-xs lg:grid-cols-2"
          >
            <div className="space-y-3">
              <h2 className="font-editorial flex items-center gap-2 text-lg font-bold text-[#16326E]">
                <Lightbulb
                  className="h-5 w-5 text-[#F0A818]"
                  aria-hidden="true"
                />
                <span>3 Insight Utama Berbasis Data</span>
              </h2>
              {data.insights.map((ins, i) => (
                <div key={ins.title} className="rounded-xl bg-[#EEF4FB]/70 p-3">
                  <p className="text-xs font-extrabold text-[#16326E]">
                    {i + 1}. {ins.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">
                    {ins.detail}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
              <h3 className="font-editorial flex items-center gap-2 text-lg font-bold text-[#0E4A2E]">
                <CheckCircle2
                  className="h-5 w-5 text-[#0E4A2E]"
                  aria-hidden="true"
                />
                <span>2 Rekomendasi Aksi</span>
              </h3>
              {data.recommendations.map((rec, i) => (
                <div key={rec.title} className="rounded-xl bg-[#F6EFE0]/80 p-3">
                  <p className="text-xs font-bold text-[#0E4A2E]">
                    {i + 1}. {rec.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">
                    {rec.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Daftar Linimasa Kejadian dengan pintasan Lihat di Peta & Peta 3D */}
          <section
            aria-label="Daftar linimasa kejadian"
            className="mt-5 rounded-2xl border border-[#16326E]/12 bg-white p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-editorial text-lg font-bold text-[#16326E]">
                  Linimasa Kejadian Tercatat
                </h2>
                <p className="text-xs text-slate-600">
                  Ketuk <strong>Lihat di Peta</strong> untuk menyorot lokasi langsung atau <strong>Peta 3D</strong> untuk melihat kondisi bangunan di sekitarnya.
                </p>
              </div>
            </div>

            {data.timeline.length === 0 ? (
              <div className="mt-4 rounded-xl bg-[#FAF8F3] p-6 text-center text-xs text-slate-700">
                <p className="font-bold text-[#16326E]">
                  Tidak ada kejadian untuk kombinasi filter ini.
                </p>
                <p className="mt-1">
                  Ubah pilihan tahun, kecamatan, atau klik tombol Reset di atas.
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-200">
                {data.timeline.slice(0, 30).map((ev) => {
                  const hasCoord =
                    typeof ev.lat === "number" && typeof ev.lon === "number";
                  return (
                    <article key={ev.id} className="py-3.5 first:pt-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <time className="tabular-nums rounded-md bg-[#16326E] px-2 py-0.5 text-[11px] font-bold text-white">
                              {ev.eventDate}
                            </time>
                            <span className="rounded-md bg-[#EEF4FB] px-2 py-0.5 text-[11px] font-bold text-[#16326E] capitalize">
                              {ev.cause}
                            </span>
                            {ev.origin === "report" ? (
                              <span className="rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">
                                Laporan Warga Live
                              </span>
                            ) : null}
                            {ev.housesAffected ? (
                              <span className="tabular-nums text-[11px] font-bold text-[#0E4A2E]">
                                {ev.housesAffected.toLocaleString("id-ID")} rumah
                              </span>
                            ) : null}
                            {ev.peopleAffected ? (
                              <span className="tabular-nums text-[11px] font-semibold text-slate-700">
                                {ev.peopleAffected.toLocaleString("id-ID")} jiwa
                              </span>
                            ) : null}
                          </div>
                          <h3 className="mt-1.5 text-sm font-bold text-slate-900">
                            {ev.locationLabel}
                          </h3>
                          <p className="text-xs text-slate-600">
                            {ev.kelurahanName ? `Kel. ${ev.kelurahanName}, ` : ""}
                            {ev.kecamatanName}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <SourceChip
                            sourceName={ev.sourceName}
                            dateLabel={ev.eventDate}
                            confidence={ev.confidence}
                            sourceUrl={ev.sourceUrl}
                          />
                          {hasCoord ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleFocusEventOnMap(ev.id)}
                                className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-[#EEF4FB] px-2.5 text-[11px] font-bold text-[#16326E] transition hover:bg-[#dce9f8]"
                              >
                                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Lihat di Peta</span>
                              </button>
                              <Link
                                href={`/?lat=${(ev.lat as number).toFixed(5)}&lon=${(ev.lon as number).toFixed(5)}&label=${encodeURIComponent(ev.locationLabel)}`}
                                className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-[#16326E] px-2.5 text-[11px] font-bold text-white transition hover:bg-[#0e2250]"
                              >
                                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Peta 3D</span>
                              </Link>
                            </>
                          ) : null}
                        </div>
                      </div>
                      {ev.notes ? (
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                          {ev.notes}
                        </p>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : null}

      <footer className="mt-6 flex justify-end">
        <AttributionFooter />
      </footer>
    </main>
  );
}
