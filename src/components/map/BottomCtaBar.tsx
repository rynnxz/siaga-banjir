"use client";

import Link from "next/link";
import { CloudRain, KeyRound, SlidersHorizontal, Sparkles } from "lucide-react";

interface BottomCtaBarProps {
  mode: "3d" | "2d";
  hexGridActive?: boolean;
  extrusionScaleLabel?: string;
  timelineOpen: boolean;
  timelineRainLabel?: string;
  whatIfOpen: boolean;
  whatIfImpactedCount?: number | null;
  aiOpen: boolean;
  geminiConfigured?: boolean | null;
  onToggleTimeline: () => void;
  onToggleWhatIf: () => void;
  onToggleAi: () => void;
}

export function BottomCtaBar({
  mode,
  hexGridActive = true,
  extrusionScaleLabel = "3D skala dilebihkan",
  timelineOpen,
  timelineRainLabel,
  whatIfOpen,
  whatIfImpactedCount,
  aiOpen,
  geminiConfigured,
  onToggleTimeline,
  onToggleWhatIf,
  onToggleAi,
}: BottomCtaBarProps) {
  const isGeminiLive = geminiConfigured === true;
  const isGeminiMissing = geminiConfigured === false;

  return (
    <div className="pointer-events-none flex w-full flex-col items-center gap-1.5">
      {/* Dock analitik utama: Cuaca 3 Hari BMKG · Simulator What-If · Tanya AI Analis */}
      <div className="pointer-events-auto flex w-full max-w-[468px] items-center gap-1.5 rounded-2xl bg-white/95 p-1.5 shadow-[0_10px_26px_rgba(14,34,80,0.22)] ring-1 ring-[#16326E]/12 backdrop-blur-md">
        <button
          type="button"
          onClick={onToggleTimeline}
          aria-pressed={timelineOpen}
          className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-bold transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#F0A818] sm:gap-1.5 sm:px-2.5 sm:text-xs ${
            timelineOpen
              ? "bg-[#16326E] text-white shadow-xs"
              : "bg-[#EEF4FB] text-[#16326E] hover:bg-[#dce9f8]"
          }`}
        >
          <CloudRain className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate sm:hidden">
            {timelineRainLabel ? timelineRainLabel : "Cuaca"}
          </span>
          <span className="hidden truncate sm:inline">
            {timelineRainLabel ? `Cuaca · ${timelineRainLabel}` : "Cuaca 3 Hari"}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleWhatIf}
          aria-pressed={whatIfOpen}
          className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-bold transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#F0A818] sm:gap-1.5 sm:px-2.5 sm:text-xs ${
            whatIfOpen
              ? "bg-[#0E4A2E] text-white shadow-xs"
              : "bg-[#EEF6F0] text-[#0E4A2E] hover:bg-[#dceddf]"
          }`}
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate sm:hidden">
            {whatIfOpen && typeof whatIfImpactedCount === "number"
              ? `(${whatIfImpactedCount})`
              : "What-If"}
          </span>
          <span className="hidden truncate sm:inline">
            {whatIfOpen && typeof whatIfImpactedCount === "number"
              ? `What-If (${whatIfImpactedCount})`
              : "Simulator What-If"}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleAi}
          aria-pressed={aiOpen}
          className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-extrabold shadow-xs transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#16326E] sm:gap-1.5 sm:px-2.5 sm:text-xs ${
            aiOpen
              ? isGeminiLive
                ? "bg-[#0E4A2E] text-emerald-200 ring-1 ring-emerald-400"
                : "bg-[#16326E] text-[#FCD34D] ring-1 ring-[#F0A818]"
              : isGeminiLive
                ? "bg-[#0E4A2E] text-white hover:bg-[#093520]"
                : "bg-[#F0A818] text-[#0E2250] hover:bg-[#e39b0e]"
          }`}
        >
          {isGeminiMissing ? (
            <KeyRound className="h-3.5 w-3.5 shrink-0" strokeWidth={2.3} aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4 shrink-0" strokeWidth={2.3} aria-hidden="true" />
          )}
          <span className="truncate sm:hidden">
            {isGeminiLive ? "AI Live" : "Tanya AI"}
          </span>
          <span className="hidden truncate sm:inline">
            {isGeminiLive ? "Tanya AI · Live" : isGeminiMissing ? "Tanya AI · Lokal" : "Tanya AI"}
          </span>
          {isGeminiLive ? (
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-emerald-300"
              aria-hidden="true"
            />
          ) : null}
        </button>
      </div>

      {/* Satu baris catatan & atribusi ringkas tanpa menumpuk BottomNav di mobile */}
      <Link
        href="/referensi"
        className="pointer-events-auto inline-flex max-w-full items-center rounded-full bg-[#FAF8F3]/95 px-2.5 py-1 text-[9.5px] font-semibold leading-tight text-slate-700 ring-1 ring-[#16326E]/10 transition hover:bg-white hover:text-[#16326E] focus-visible:outline-2 focus-visible:outline-[#16326E]"
      >
        <span className="truncate sm:hidden">
          Indikatif · © OSM · BMKG · Open-Meteo · ESA 10 m
        </span>
        <span className="hidden sm:inline">
          Indikatif{mode === "3d" ? ` · ${extrusionScaleLabel}` : ""} · © OSM (ODbL) · BMKG · Open-Meteo
          {hexGridActive ? " · Copernicus DEM (ESA/Airbus) · ESA WorldCover 10 m" : ""}
        </span>
      </Link>
    </div>
  );
}
