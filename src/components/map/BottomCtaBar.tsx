"use client";

import Link from "next/link";
import { CloudRain, KeyRound, SlidersHorizontal, Sparkles } from "lucide-react";

interface BottomCtaBarProps {
  mode: "3d" | "2d";
  hexGridActive?: boolean;
  extrusionScaleLabel?: string;
  timelineOpen: boolean;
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
      <div className="pointer-events-auto flex w-full max-w-[468px] items-center gap-1.5 rounded-2xl bg-white/95 p-1.5 shadow-[0_10px_26px_rgba(11,35,40,0.22)] ring-1 ring-[#0F2E35]/12 backdrop-blur-md">
        <button
          type="button"
          onClick={onToggleTimeline}
          aria-pressed={timelineOpen}
          className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-bold transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#F26B1D] sm:gap-1.5 sm:px-2.5 sm:text-xs ${
            timelineOpen
              ? "bg-[#0F2E35] text-white shadow-xs"
              : "bg-[#E7EFEE] text-[#0F2E35] hover:bg-[#dce9f8]"
          }`}
        >
          <CloudRain className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Aliran air<span className="hidden sm:inline"> &amp; hujan</span></span>
        </button>

        <button
          type="button"
          onClick={onToggleWhatIf}
          aria-pressed={whatIfOpen}
          className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-bold transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#F26B1D] sm:gap-1.5 sm:px-2.5 sm:text-xs ${
            whatIfOpen
              ? "bg-[#0F5257] text-white shadow-xs"
              : "bg-[#E4F1EE] text-[#0F5257] hover:bg-[#dceddf]"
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
          className={`inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-extrabold shadow-xs transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#0F2E35] sm:gap-1.5 sm:px-2.5 sm:text-xs ${
            aiOpen
              ? isGeminiLive
                ? "bg-[#0F5257] text-emerald-200 ring-1 ring-emerald-400"
                : "bg-[#0F2E35] text-[#FFB27A] ring-1 ring-[#F26B1D]"
              : isGeminiLive
                ? "bg-[#0F5257] text-white hover:bg-[#08393D]"
                : "bg-[#F26B1D] text-[#0B2328] hover:bg-[#D95A10]"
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
        className="pointer-events-auto inline-flex max-w-full items-center rounded-full bg-[#F3F6F5]/95 px-2.5 py-1 text-[9.5px] font-semibold leading-tight text-slate-700 ring-1 ring-[#0F2E35]/10 transition hover:bg-white hover:text-[#0F2E35] focus-visible:outline-2 focus-visible:outline-[#0F2E35]"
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
