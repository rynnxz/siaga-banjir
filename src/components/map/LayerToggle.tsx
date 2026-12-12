"use client";

import { useState } from "react";
import Link from "next/link";
import { FlaskConical, Layers, X } from "lucide-react";

export interface MapLayerVisibility {
  floodBlocks: boolean;
  useUnionedBlocks: boolean;
  heatmap: boolean;
  hexGrid: boolean;
}

interface LayerToggleProps {
  layers: MapLayerVisibility;
  onChange: (next: MapLayerVisibility) => void;
  liveReportCount: number;
  historicalCount: number;
}

export function LayerToggle({
  layers,
  onChange,
  liveReportCount,
  historicalCount,
}: LayerToggleProps) {
  const [open, setOpen] = useState(false);

  const activeCount = [
    layers.floodBlocks,
    layers.heatmap,
    layers.hexGrid,
  ].filter(Boolean).length;

  function toggle(key: keyof MapLayerVisibility) {
    onChange({ ...layers, [key]: !layers[key] });
  }

  return (
    <div className="relative flex flex-col items-end">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Atur lapisan peta banjir, heatmap, dan skor H3"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-extrabold text-[#16326E] shadow-[0_6px_16px_rgba(14,34,80,0.24)] ring-1 ring-[#16326E]/10 transition hover:bg-[#EEF4FB] focus-visible:outline-2 focus-visible:outline-[#F0A818]"
      >
        <Layers className="h-4 w-4 text-[#0E4A2E]" aria-hidden="true" />
        <span>Layer ({activeCount})</span>
      </button>

      {open ? (
        <div
          role="region"
          aria-label="Pengaturan layer peta"
          className="mt-2 w-[264px] rounded-2xl bg-white/97 p-3 shadow-[0_12px_28px_rgba(14,34,80,0.3)] ring-1 ring-[#16326E]/15 backdrop-blur-sm"
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <span className="text-xs font-extrabold text-[#16326E]">
              Lapisan Peta Banjir
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup panel layer"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1.5 text-xs">
            <label className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-[#F8FBFF] px-2.5 py-1.5">
              <div>
                <span className="block font-bold text-slate-900">
                  Blok Banjir 3D/2D
                </span>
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
                className="h-4 w-4 accent-[#1E3A8A]"
              />
            </label>

            <label className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-[#F8FBFF] px-2.5 py-1.5">
              <div>
                <span className="block font-bold text-slate-900">
                  Gabung Genangan (Union)
                </span>
                <span className="text-[10px] text-slate-600">
                  Satukan blok bersinggungan
                </span>
              </div>
              <input
                type="checkbox"
                checked={layers.useUnionedBlocks}
                onChange={() => toggle("useUnionedBlocks")}
                className="h-4 w-4 accent-[#1E3A8A]"
              />
            </label>

            <label className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-[#F8FBFF] px-2.5 py-1.5">
              <div>
                <span className="block font-bold text-slate-900">
                  Heatmap Sering Banjir
                </span>
                <span className="text-[10px] text-slate-600">
                  {historicalCount} riwayat + laporan live
                </span>
              </div>
              <input
                type="checkbox"
                checked={layers.heatmap}
                onChange={() => toggle("heatmap")}
                className="h-4 w-4 accent-[#1E3A8A]"
              />
            </label>

            <label className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-[#F8FBFF] px-2.5 py-1.5">
              <div>
                <span className="block font-bold text-slate-900">
                  Skor Kerawanan H3 (0–100)
                </span>
                <span className="text-[10px] text-slate-600">
                  Ketuk sel hex untuk &ldquo;Kenapa skor ini?&rdquo;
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
              <div className="rounded-xl bg-[#FAF8F3] px-2.5 py-2 text-[10px] text-slate-700 ring-1 ring-[#16326E]/10">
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
                <p className="mt-1 text-[10px] text-slate-600">
                  Skor indikatif, bukan peringatan resmi.
                </p>
              </div>
            ) : null}

            <div className="border-t border-slate-200 pt-2">
              <Link
                href="/labs"
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[#FFF8E6] px-2.5 text-[11px] font-bold text-[#7C2D12] ring-1 ring-[#F0A818]/60 transition hover:bg-[#fef0c7]"
              >
                <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Buka Labs: Rute Aman &amp; DEM</span>
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
