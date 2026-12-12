"use client";

import { useState } from "react";
import Link from "next/link";
import {
  FlaskConical,
  Layers,
  Lightbulb,
  LocateFixed,
  Scan,
  X,
} from "lucide-react";

import type { RealtimeSyncState } from "@/lib/hooks/useRealtimeReports";

export type MarkerStatusFilter = "all" | "active" | "receded";

export interface MapLayerVisibility {
  floodBlocks: boolean;
  useUnionedBlocks: boolean;
  heatmap: boolean;
  hexGrid: boolean;
}

interface LayerToggleProps {
  mode: "3d" | "2d";
  layers: MapLayerVisibility;
  markerFilter: MarkerStatusFilter;
  onChange: (next: MapLayerVisibility) => void;
  onChangeMarkerFilter: (next: MarkerStatusFilter) => void;
  onToggleMode: () => void;
  onLocateUser: () => void;
  onFitAll: () => void;
  onOpenInsights: () => void;
  locating: boolean;
  liveReportCount: number;
  historicalCount: number;
  syncState?: RealtimeSyncState;
  lastSyncedLabel?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function LayerToggle({
  mode,
  layers,
  markerFilter,
  onChange,
  onChangeMarkerFilter,
  onToggleMode,
  onLocateUser,
  onFitAll,
  onOpenInsights,
  locating,
  liveReportCount,
  historicalCount,
  syncState = "template",
  lastSyncedLabel = "--:--",
  open: controlledOpen,
  onOpenChange,
}: LayerToggleProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === "function" ? next(open) : next;
    if (onOpenChange) {
      onOpenChange(resolved);
    } else {
      setInternalOpen(resolved);
    }
  };

  const activeCount = [
    layers.floodBlocks,
    layers.heatmap,
    layers.hexGrid,
  ].filter(Boolean).length;

  const targetModeLabel = mode === "3d" ? "2D" : "3D";

  function toggle(key: keyof MapLayerVisibility) {
    onChange({ ...layers, [key]: !layers[key] });
  }

  return (
    <div className="pointer-events-auto relative flex flex-col items-end">
      {/* Satu kapsul vertikal tipis di kanan atas (3 kontrol esensial, tanpa tumpukan ramai) */}
      <div className="flex flex-col overflow-hidden rounded-2xl bg-white/95 shadow-[0_8px_22px_rgba(14,34,80,0.2)] ring-1 ring-[#16326E]/12 backdrop-blur-md">
        <button
          type="button"
          onClick={onToggleMode}
          title={`Beralih ke tampilan peta ${targetModeLabel}`}
          aria-label={`Ubah tampilan peta ke mode ${targetModeLabel}`}
          className="flex h-11 w-11 items-center justify-center text-sm font-black tracking-tight text-[#16326E] transition hover:bg-[#EEF4FB] active:scale-95 focus-visible:outline-2 focus-visible:outline-[#F0A818]"
        >
          {targetModeLabel}
        </button>

        <div className="h-px w-full bg-[#16326E]/10" />

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          title="Menu kategori lapisan peta & pintasan"
          aria-label={`Atur lapisan peta (${activeCount} aktif)`}
          className={`relative flex h-11 w-11 items-center justify-center transition focus-visible:outline-2 focus-visible:outline-[#F0A818] ${
            open ? "bg-[#16326E] text-white" : "text-[#16326E] hover:bg-[#EEF4FB]"
          }`}
        >
          <Layers className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden="true" />
          {activeCount > 1 && !open ? (
            <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#F0A818] text-[9px] font-black text-[#0E2250]">
              {activeCount}
            </span>
          ) : null}
        </button>

        <div className="h-px w-full bg-[#16326E]/10" />

        <button
          type="button"
          onClick={onLocateUser}
          disabled={locating}
          title="Pusatkan peta ke lokasiku"
          aria-label="Pusatkan peta ke lokasiku"
          className="flex h-11 w-11 items-center justify-center text-[#16326E] transition hover:bg-[#EEF4FB] active:scale-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#F0A818]"
        >
          <LocateFixed
            className={`h-[18px] w-[18px] ${locating ? "animate-spin text-[#1B67D1]" : ""}`}
            strokeWidth={2.2}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Popover Terklasifikasi 3 Kategori (Pantau Lapangan · Analisis Risiko · Eksplorasi) */}
      {open ? (
        <div
          role="region"
          aria-label="Pengaturan layer dan kategori peta"
          className="absolute right-13 top-0 z-30 max-h-[75dvh] w-[272px] overflow-y-auto rounded-2xl bg-white/98 p-3 shadow-[0_14px_34px_rgba(14,34,80,0.3)] ring-1 ring-[#16326E]/15 backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <div>
              <span className="block text-xs font-extrabold text-[#16326E]">
                Kategori Tampilan Peta
              </span>
              <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    syncState === "realtime-db"
                      ? "bg-emerald-500"
                      : syncState === "polling-db"
                        ? "bg-[#1B67D1]"
                        : "bg-[#F0A818]"
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {syncState === "realtime-db"
                    ? `Live Realtime · ${lastSyncedLabel}`
                    : syncState === "polling-db"
                      ? `Live DB · ${lastSyncedLabel}`
                      : `Mode Template · Siap DB (${lastSyncedLabel})`}
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup panel kategori peta"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3 text-xs">
            {/* Kategori 1: Pantau Lapangan */}
            <div>
              <p className="mb-1.5 px-1 text-[10px] font-extrabold uppercase tracking-wider text-[#0E4A2E]">
                1. Pantau Lapangan
              </p>
              <div className="space-y-1.5">
                <label className="flex min-h-10 items-center justify-between gap-2 rounded-xl bg-[#F8FBFF] px-2.5 py-1.5">
                  <div>
                    <span className="block font-bold text-slate-900">Blok Banjir 3D/2D</span>
                    <span className="text-[10px] text-slate-600">
                      {liveReportCount > 0
                        ? `${liveReportCount} laporan warga aktif`
                        : "Pratinjau blok 3D (×8)"}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={layers.floodBlocks}
                    onChange={() => toggle("floodBlocks")}
                    className="h-4 w-4 accent-[#16326E]"
                  />
                </label>

                <label className="flex min-h-10 items-center justify-between gap-2 rounded-xl bg-[#F8FBFF] px-2.5 py-1.5">
                  <div>
                    <span className="block font-bold text-slate-900">Gabung Genangan (Union)</span>
                    <span className="text-[10px] text-slate-600">Satukan blok bersinggungan</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={layers.useUnionedBlocks}
                    onChange={() => toggle("useUnionedBlocks")}
                    className="h-4 w-4 accent-[#16326E]"
                  />
                </label>

                {/* Filter status pin peta */}
                <div className="rounded-xl bg-[#FAF8F3] p-1.5 ring-1 ring-[#16326E]/10">
                  <span className="block px-1 pb-1 text-[10px] font-bold text-slate-600">
                    Filter Status Titik
                  </span>
                  <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="Filter status titik banjir">
                    {(
                      [
                        { id: "all", label: "Semua" },
                        { id: "active", label: "Aktif" },
                        { id: "receded", label: "Surut" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={markerFilter === opt.id}
                        onClick={() => onChangeMarkerFilter(opt.id)}
                        className={`min-h-8 rounded-lg text-[11px] font-bold transition ${
                          markerFilter === opt.id
                            ? "bg-[#16326E] text-white"
                            : "bg-white text-slate-700 hover:bg-[#EEF4FB]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Kategori 2: Analisis Risiko */}
            <div className="border-t border-slate-200 pt-2.5">
              <p className="mb-1.5 px-1 text-[10px] font-extrabold uppercase tracking-wider text-[#16326E]">
                2. Analisis Risiko
              </p>
              <div className="space-y-1.5">
                <label className="flex min-h-10 items-center justify-between gap-2 rounded-xl bg-[#F8FBFF] px-2.5 py-1.5">
                  <div>
                    <span className="block font-bold text-slate-900">Skor Kerawanan H3 (0–100)</span>
                    <span className="text-[10px] text-slate-600">
                      Ketuk sel untuk &ldquo;Kenapa skor ini?&rdquo;
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={layers.hexGrid}
                    onChange={() => toggle("hexGrid")}
                    className="h-4 w-4 accent-[#16326E]"
                  />
                </label>

                {layers.hexGrid ? (
                  <div className="rounded-xl bg-[#FAF8F3] px-2.5 py-1.5 text-[10px] text-slate-700 ring-1 ring-[#16326E]/10">
                    <div className="flex items-center justify-between font-bold text-[#16326E]">
                      <span>Rendah</span>
                      <span>Sedang</span>
                      <span>Tinggi</span>
                      <span>Sangat Tinggi</span>
                    </div>
                    <div className="mt-1 grid h-2 grid-cols-4 overflow-hidden rounded-full">
                      <span className="bg-[#A6E3FA]" />
                      <span className="bg-[#49ACEF]" />
                      <span className="bg-[#1B67D1]" />
                      <span className="bg-[#0D2C87]" />
                    </div>
                  </div>
                ) : null}

                <label className="flex min-h-10 items-center justify-between gap-2 rounded-xl bg-[#F8FBFF] px-2.5 py-1.5">
                  <div>
                    <span className="block font-bold text-slate-900">Heatmap Riwayat</span>
                    <span className="text-[10px] text-slate-600">
                      {historicalCount} titik banjir 2020–2026
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={layers.heatmap}
                    onChange={() => toggle("heatmap")}
                    className="h-4 w-4 accent-[#16326E]"
                  />
                </label>
              </div>
            </div>

            {/* Kategori 3: Eksplorasi & Alat */}
            <div className="border-t border-slate-200 pt-2.5">
              <p className="mb-1.5 px-1 text-[10px] font-extrabold uppercase tracking-wider text-[#B45309]">
                3. Eksplorasi &amp; Alat
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onFitAll();
                  }}
                  className="flex min-h-9 items-center justify-center gap-1 rounded-xl bg-[#FAF8F3] px-2 text-[11px] font-bold text-[#16326E] ring-1 ring-slate-200 hover:bg-[#EEF4FB]"
                >
                  <Scan className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset Peta</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenInsights();
                  }}
                  className="flex min-h-9 items-center justify-center gap-1 rounded-xl bg-[#EEF4FB] px-2 text-[11px] font-bold text-[#16326E] hover:bg-[#dce9f8]"
                >
                  <Lightbulb className="h-3.5 w-3.5 text-[#F0A818]" aria-hidden="true" />
                  <span>3 Insight</span>
                </button>
              </div>

              <Link
                href="/labs"
                className="mt-1.5 flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[#FFF8E6] px-2.5 text-[11px] font-bold text-[#7C2D12] ring-1 ring-[#F0A818]/60 transition hover:bg-[#fef0c7]"
              >
                <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Labs: Rute Aman &amp; Simulasi DEM</span>
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
