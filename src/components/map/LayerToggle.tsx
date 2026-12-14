"use client";

import { useState } from "react";
import {
  ExternalLink,
  Layers,
  Lightbulb,
  LocateFixed,
  PhoneCall,
  Scan,
  X,
} from "lucide-react";

export interface MapLayerVisibility {
  hexGrid: boolean;
  whatIf3d: boolean;
  heatmap: boolean;
}

interface LayerToggleProps {
  mode: "3d" | "2d";
  layers: MapLayerVisibility;
  onChange: (next: MapLayerVisibility) => void;
  onToggleMode: () => void;
  onLocateUser: () => void;
  onFitAll: () => void;
  onOpenInsights: () => void;
  locating: boolean;
  historicalCount: number;
  h3CellCount: number;
  scopeLabel?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function LayerToggle({
  mode,
  layers,
  onChange,
  onToggleMode,
  onLocateUser,
  onFitAll,
  onOpenInsights,
  locating,
  historicalCount,
  h3CellCount,
  scopeLabel = "Mebidang",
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

  const activeCount = [layers.hexGrid, layers.whatIf3d, layers.heatmap].filter(Boolean).length;
  const targetModeLabel = mode === "3d" ? "2D" : "3D";

  function toggle(key: keyof MapLayerVisibility) {
    onChange({ ...layers, [key]: !layers[key] });
  }

  return (
    <div className="pointer-events-auto relative flex flex-col items-end">
      {/* Satu kapsul vertikal tipis di kanan atas (tanpa glassmorphism berlebihan) */}
      <div className="flex flex-col overflow-hidden rounded-2xl bg-[#F3F6F5] shadow-[0_8px_22px_rgba(11,35,40,0.2)] ring-1 ring-[#0F2E35]/15">
        <button
          type="button"
          onClick={onToggleMode}
          title={`Beralih ke tampilan peta ${targetModeLabel}`}
          aria-label={`Ubah tampilan peta ke mode ${targetModeLabel}`}
          className="flex h-11 w-11 items-center justify-center text-sm font-black tracking-tight text-[#0F2E35] transition hover:bg-[#E7EFEE] active:scale-95 focus-visible:outline-2 focus-visible:outline-[#F26B1D]"
        >
          {targetModeLabel}
        </button>

        <div className="h-px w-full bg-[#0F2E35]/10" />

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          title="Menu kategori lapisan peta & pintasan"
          aria-label={`Atur lapisan peta (${activeCount} aktif)`}
          className={`relative flex h-11 w-11 items-center justify-center transition focus-visible:outline-2 focus-visible:outline-[#F26B1D] ${
            open ? "bg-[#0F2E35] text-white" : "text-[#0F2E35] hover:bg-[#E7EFEE]"
          }`}
        >
          <Layers className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden="true" />
          {activeCount > 0 && !open ? (
            <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#F26B1D] text-[9px] font-black text-[#0B2328]">
              {activeCount}
            </span>
          ) : null}
        </button>

        <div className="h-px w-full bg-[#0F2E35]/10" />

        <button
          type="button"
          onClick={onLocateUser}
          disabled={locating}
          title="Pusatkan peta ke lokasiku"
          aria-label="Pusatkan peta ke lokasiku"
          className="flex h-11 w-11 items-center justify-center text-[#0F2E35] transition hover:bg-[#E7EFEE] active:scale-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#F26B1D]"
        >
          <LocateFixed
            className={`h-[18px] w-[18px] ${locating ? "animate-spin text-[#1B67D1]" : ""}`}
            strokeWidth={2.2}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Popover Terklasifikasi: bottom-sheet di <640px, popover kanan di >=640px */}
      {open ? (
        <div
          role="region"
          aria-label="Pengaturan layer dan kategori peta"
          className="fixed inset-x-3 bottom-[calc(86px+env(safe-area-inset-bottom))] z-40 max-h-[calc(100dvh-244px)] overflow-y-auto rounded-2xl bg-[#F3F6F5] p-3 shadow-[0_14px_34px_rgba(11,35,40,0.34)] ring-1 ring-[#0F2E35]/18 sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-13 sm:top-0 sm:max-h-[calc(100dvh-110px)] sm:w-[280px]"
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <div>
              <span className="block text-xs font-extrabold text-[#0F2E35]">
                Layer Risiko &amp; Alat Peta
              </span>
              <span className="mt-0.5 block text-[10px] font-semibold text-slate-600">
                {scopeLabel} · {h3CellCount.toLocaleString("id-ID")} sel H3 · DEM 30 m
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup panel kategori peta"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3 text-xs">
            {/* Kategori 1: Analisis Risiko Spasial */}
            <div>
              <p className="mb-1.5 px-1 text-[10px] font-extrabold uppercase tracking-wider text-[#0F2E35]">
                1. Analisis Risiko Spasial
              </p>
              <div className="space-y-1.5">
                <label
                  title="Ketuk sel H3 untuk melihat 7 faktor skor & perbandingan 3 model ML"
                  className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5 ring-1 ring-[#0F2E35]/8"
                >
                  <span className="font-bold text-slate-900">
                    Skor Kerawanan H3 (0-100)
                  </span>
                  <input
                    type="checkbox"
                    checked={layers.hexGrid}
                    onChange={() => toggle("hexGrid")}
                    className="h-5 w-5 accent-[#0F2E35]"
                  />
                </label>

                {layers.hexGrid ? (
                  <div className="rounded-xl bg-white px-2.5 py-1.5 text-[10px] text-slate-700 ring-1 ring-[#0F2E35]/10">
                    <div className="flex items-center justify-between font-bold text-[#0F2E35]">
                      <span>Rendah</span>
                      <span>Sedang</span>
                      <span>Tinggi</span>
                      <span>Ekstrem</span>
                    </div>
                    <div className="mt-1 grid h-2 grid-cols-4 overflow-hidden rounded-full">
                      <span className="bg-[#A6E3FA]" />
                      <span className="bg-[#49ACEF]" />
                      <span className="bg-[#1B67D1]" />
                      <span className="bg-[#0D2C87]" />
                    </div>
                  </div>
                ) : null}

                <label
                  title="Tampilkan blok biru 3D simulasi hujan, rob & intervensi drainase (skala vertikal ×8)"
                  className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5 ring-1 ring-[#0F2E35]/8"
                >
                  <span className="font-bold text-slate-900">
                    Blok 3D Simulator What-If
                  </span>
                  <input
                    type="checkbox"
                    checked={layers.whatIf3d}
                    onChange={() => toggle("whatIf3d")}
                    className="h-5 w-5 accent-[#0F5257]"
                  />
                </label>

                <label
                  title="Sebaran titik banjir historis 2020-2026 (Medan & Pratinjau Sumut)"
                  className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5 ring-1 ring-[#0F2E35]/8"
                >
                  <span className="font-bold text-slate-900">
                    Heatmap Historis ({historicalCount})
                  </span>
                  <input
                    type="checkbox"
                    checked={layers.heatmap}
                    onChange={() => toggle("heatmap")}
                    className="h-5 w-5 accent-[#0F2E35]"
                  />
                </label>
              </div>
            </div>

            {/* Kategori 2: Eksplorasi & Alat */}
            <div className="border-t border-slate-200 pt-2.5">
              <p className="mb-1.5 px-1 text-[10px] font-extrabold uppercase tracking-wider text-[#B8460E]">
                2. Eksplorasi &amp; Alat
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onFitAll();
                  }}
                  className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-white px-2 text-[11px] font-bold text-[#0F2E35] ring-1 ring-slate-200 hover:bg-[#E7EFEE]"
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
                  className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-[#E7EFEE] px-2 text-[11px] font-bold text-[#0F2E35] hover:bg-[#dce9f8]"
                >
                  <Lightbulb className="h-3.5 w-3.5 text-[#F26B1D]" aria-hidden="true" />
                  <span>3 Insight</span>
                </button>
              </div>

              {/* Akses cepat darurat 112 (resmi nasional) & tautan resmi BPBD Medan */}
              <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-slate-200 pt-2">
                <a
                  href="tel:112"
                  className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-red-700 px-2 text-[11px] font-extrabold text-white transition hover:bg-red-800"
                >
                  <PhoneCall className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Darurat 112</span>
                </a>
                <a
                  href="https://bpbd.medan.go.id/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-white px-2 text-[11px] font-bold text-[#0F2E35] ring-1 ring-[#0F2E35]/20 transition hover:bg-[#E7EFEE]"
                >
                  <span>BPBD Medan</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
