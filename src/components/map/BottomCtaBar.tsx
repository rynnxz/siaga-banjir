"use client";

import Link from "next/link";
import { Camera, CloudRain, Hexagon } from "lucide-react";
import type { MapLayerVisibility } from "@/components/map/LayerToggle";

interface BottomCtaBarProps {
  mode: "3d" | "2d";
  layers: MapLayerVisibility;
  timelineOpen: boolean;
  timelineRainLabel?: string;
  onToggleLayer: (key: keyof MapLayerVisibility) => void;
  onToggleTimeline: () => void;
  onOpenReport: () => void;
}

export function BottomCtaBar({
  mode,
  layers,
  timelineOpen,
  timelineRainLabel,
  onToggleLayer,
  onToggleTimeline,
  onOpenReport,
}: BottomCtaBarProps) {
  return (
    <div className="pointer-events-none flex w-full flex-col items-center gap-1.5">
      {/* 1 kapsul rapi berisi 3 aksi utama yang langsung dipahami warga non-IT */}
      <div className="pointer-events-auto flex w-full max-w-[440px] items-center gap-1.5 rounded-2xl bg-white/95 p-1.5 shadow-[0_10px_26px_rgba(14,34,80,0.22)] ring-1 ring-[#16326E]/12 backdrop-blur-md">
        <button
          type="button"
          onClick={onToggleTimeline}
          aria-pressed={timelineOpen}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#F0A818] ${
            timelineOpen
              ? "bg-[#16326E] text-white shadow-xs"
              : "bg-[#EEF4FB] text-[#16326E] hover:bg-[#dce9f8]"
          }`}
        >
          <CloudRain className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {timelineRainLabel ? `Cuaca · ${timelineRainLabel}` : "Cuaca"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onToggleLayer("hexGrid")}
          aria-pressed={layers.hexGrid}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#F0A818] ${
            layers.hexGrid
              ? "bg-[#1B67D1] text-white shadow-xs"
              : "bg-[#FAF8F3] text-[#16326E] ring-1 ring-[#16326E]/12 hover:bg-[#EEF4FB]"
          }`}
        >
          <Hexagon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Skor Risiko</span>
        </button>

        <button
          type="button"
          onClick={onOpenReport}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#F0A818] px-4 text-xs font-extrabold text-[#0E2250] shadow-xs transition hover:bg-[#e39b0e] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#16326E] sm:text-[13px]"
        >
          <Camera className="h-4 w-4 shrink-0" strokeWidth={2.3} aria-hidden="true" />
          <span>Lapor Banjir</span>
        </button>
      </div>

      {/* Satu baris catatan & atribusi halus (patuh OSM ODbL, BMKG, Open-Meteo, disclaimer indikatif & skala 3D) */}
      <Link
        href="/referensi"
        className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-white/75 px-2.5 py-0.5 text-[9.5px] font-medium text-slate-700 backdrop-blur-xs transition hover:bg-white hover:text-[#16326E]"
      >
        <span>
          Skor indikatif{mode === "3d" ? " · skala 3D ×8" : ""}
        </span>
        <span aria-hidden="true">·</span>
        <span>© OSM (ODbL) · BMKG · Open-Meteo</span>
      </Link>
    </div>
  );
}
