"use client";

import Link from "next/link";
import { Camera, CloudRain } from "lucide-react";

interface BottomCtaBarProps {
  mode: "3d" | "2d";
  hexGridActive?: boolean;
  timelineOpen: boolean;
  timelineRainLabel?: string;
  onToggleTimeline: () => void;
  onOpenReport: () => void;
}

export function BottomCtaBar({
  mode,
  hexGridActive = false,
  timelineOpen,
  timelineRainLabel,
  onToggleTimeline,
  onOpenReport,
}: BottomCtaBarProps) {
  return (
    <div className="pointer-events-none flex w-full flex-col items-center gap-1.5">
      {/* Dock super ramping: hanya 2 aksi warga (Timeline Cuaca + Lapor Banjir), nol duplikasi dengan menu Layer */}
      <div className="pointer-events-auto flex w-full max-w-[336px] items-center gap-1.5 rounded-2xl bg-white/95 p-1.5 shadow-[0_10px_26px_rgba(14,34,80,0.22)] ring-1 ring-[#16326E]/12 backdrop-blur-md">
        <button
          type="button"
          onClick={onToggleTimeline}
          aria-pressed={timelineOpen}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#F0A818] ${
            timelineOpen
              ? "bg-[#16326E] text-white shadow-xs"
              : "bg-[#EEF4FB] text-[#16326E] hover:bg-[#dce9f8]"
          }`}
        >
          <CloudRain className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {timelineRainLabel ? `Cuaca · ${timelineRainLabel}` : "Prediksi Cuaca"}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenReport}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#F0A818] px-3.5 text-xs font-extrabold text-[#0E2250] shadow-xs transition hover:bg-[#e39b0e] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#16326E] sm:text-[13px]"
        >
          <Camera className="h-4 w-4 shrink-0" strokeWidth={2.3} aria-hidden="true" />
          <span>Lapor Banjir</span>
        </button>
      </div>

      {/* Satu baris catatan & atribusi ringkas dengan area sentuh >=44px (A-08) */}
      <Link
        href="/referensi"
        className="pointer-events-auto inline-flex min-h-11 items-center px-1 focus-visible:outline-2 focus-visible:outline-[#16326E]"
      >
        <span className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full bg-[#FAF8F3]/95 px-2.5 py-1 text-[9.5px] font-semibold text-slate-700 ring-1 ring-[#16326E]/10 transition hover:bg-white hover:text-[#16326E]">
          <span>
            Indikatif{mode === "3d" ? " · 3D ×8" : ""}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            © OSM (ODbL) · BMKG · Open-Meteo
            {hexGridActive ? " · Copernicus DEM (ESA/Airbus)" : ""}
          </span>
        </span>
      </Link>
    </div>
  );
}
