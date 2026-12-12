"use client";

import { Camera, Clock, Flame, Hexagon, Layers } from "lucide-react";
import type { MapLayerVisibility } from "@/components/map/LayerToggle";

interface BottomCtaBarProps {
  mode: "3d" | "2d";
  layers: MapLayerVisibility;
  timelineOpen: boolean;
  timelineRainLabel?: string;
  onToggleLayer: (key: keyof MapLayerVisibility) => void;
  onToggleTimeline: () => void;
  onOpenReport: () => void;
  statusText?: string;
}

export function BottomCtaBar({
  mode,
  layers,
  timelineOpen,
  timelineRainLabel,
  onToggleLayer,
  onToggleTimeline,
  onOpenReport,
  statusText,
}: BottomCtaBarProps) {
  const defaultStatus =
    mode === "3d"
      ? "Skor indikatif · blok 3D skala vertikal ×8 dilebihkan · BMKG & OSM"
      : "Skor indikatif · mode 2D seluruh titik pantau Medan · BMKG & OSM";

  return (
    <div className="pointer-events-none flex w-full flex-col items-center gap-1.5">
      <div className="pointer-events-auto flex w-full max-w-[600px] flex-col gap-1.5">
        {/* Strip status ringkas */}
        <div
          role="status"
          className="rounded-xl bg-[#0E4A2E]/92 px-3 py-1.5 text-[11px] font-medium leading-snug text-[#F6EFE0] shadow-[0_6px_14px_rgba(10,35,24,0.28)] backdrop-blur-xs"
        >
          {statusText ?? defaultStatus}
        </div>

        {/* Dock Aksi Cepat (Quick Actions + Tombol Utama Lapor Banjir) */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-white/95 p-1.5 shadow-[0_10px_24px_rgba(14,34,80,0.26)] ring-1 ring-[#16326E]/12 backdrop-blur-md">
          {/* Tombol Aksi Cepat 1: Timeline Cuaca */}
          <button
            type="button"
            onClick={onToggleTimeline}
            aria-pressed={timelineOpen}
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 text-[11px] font-bold transition focus-visible:outline-2 focus-visible:outline-[#F0A818] sm:text-xs ${
              timelineOpen
                ? "bg-[#16326E] text-white shadow-xs"
                : "bg-[#EEF4FB] text-[#16326E] hover:bg-[#dce9f8]"
            }`}
          >
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {timelineRainLabel ? `Cuaca · ${timelineRainLabel}` : "Timeline Cuaca"}
            </span>
          </button>

          {/* Tombol Aksi Cepat 2: Skor H3 */}
          <button
            type="button"
            onClick={() => onToggleLayer("hexGrid")}
            aria-pressed={layers.hexGrid}
            className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2.5 text-[11px] font-bold transition focus-visible:outline-2 focus-visible:outline-[#F0A818] sm:px-3 sm:text-xs ${
              layers.hexGrid
                ? "bg-[#1B67D1] text-white shadow-xs"
                : "bg-[#FAF8F3] text-[#16326E] ring-1 ring-[#16326E]/12 hover:bg-[#EEF4FB]"
            }`}
          >
            <Hexagon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Skor H3</span>
          </button>

          {/* Tombol Aksi Cepat 3: Heatmap */}
          <button
            type="button"
            onClick={() => onToggleLayer("heatmap")}
            aria-pressed={layers.heatmap}
            aria-label="Tampilkan atau sembunyikan Heatmap banjir"
            title="Heatmap riwayat & laporan banjir"
            className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2.5 text-[11px] font-bold transition focus-visible:outline-2 focus-visible:outline-[#F0A818] sm:px-3 sm:text-xs ${
              layers.heatmap
                ? "bg-[#0E4A2E] text-white shadow-xs"
                : "bg-[#FAF8F3] text-[#16326E] ring-1 ring-[#16326E]/12 hover:bg-[#EEF4FB]"
            }`}
          >
            <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Heatmap</span>
          </button>

          {/* Tombol Aksi Cepat 4: Blok 3D */}
          <button
            type="button"
            onClick={() => onToggleLayer("floodBlocks")}
            aria-pressed={layers.floodBlocks}
            title="Tampilkan atau sembunyikan blok genangan biru 3D/2D"
            className={`hidden min-h-11 items-center justify-center gap-1 rounded-xl px-2.5 text-[11px] font-bold transition focus-visible:outline-2 focus-visible:outline-[#F0A818] sm:inline-flex sm:text-xs ${
              layers.floodBlocks
                ? "bg-[#0D2C87] text-white shadow-xs"
                : "bg-[#FAF8F3] text-[#16326E] ring-1 ring-[#16326E]/12 hover:bg-[#EEF4FB]"
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Blok 3D</span>
          </button>

          {/* CTA Utama: Lapor Banjir */}
          <button
            type="button"
            onClick={onOpenReport}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#F0A818] px-3.5 text-xs font-extrabold text-[#0E2250] shadow-xs transition hover:bg-[#e39b0e] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#16326E] sm:px-4 sm:text-[13px]"
          >
            <Camera className="h-4 w-4 shrink-0" strokeWidth={2.3} aria-hidden="true" />
            <span>Lapor Banjir</span>
          </button>
        </div>
      </div>
    </div>
  );
}
