"use client";

import { useEffect, useRef } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import {
  KelurahanQuickJump,
  type KelurahanJumpTarget,
} from "@/components/map/KelurahanQuickJump";
import { TornBanner } from "@/components/map/TornBanner";
import {
  FLOOD_CATEGORY_META,
  REGION_SCOPE_META,
  type FloodRiskCategory,
  type RiskRegionScope,
} from "@/lib/map/whatIfSimulator";

interface MapControlsProps {
  regionScope: RiskRegionScope;
  floodCategory: FloodRiskCategory;
  loadingScope?: boolean;
  mobileFilterOpen?: boolean;
  hideAlertOnMobile?: boolean;
  onMobileFilterOpenChange?: (open: boolean) => void;
  onChangeRegionScope: (scope: RiskRegionScope) => void;
  onChangeFloodCategory: (cat: FloodRiskCategory) => void;
  onJumpKelurahan: (target: KelurahanJumpTarget) => void;
  onOpenWeather: () => void;
  alertBanner?: {
    isAlert: boolean;
    headline: string;
    subline?: string;
    href?: string;
  };
}

const SCOPES: RiskRegionScope[] = ["sumut", "mebidang", "medan"];
const CATEGORIES: FloodRiskCategory[] = ["all", "sungai", "rob", "urban"];

export function MapControls({
  regionScope,
  floodCategory,
  loadingScope = false,
  mobileFilterOpen = false,
  hideAlertOnMobile = false,
  onMobileFilterOpenChange,
  onChangeRegionScope,
  onChangeFloodCategory,
  onJumpKelurahan,
  onOpenWeather,
  alertBanner,
}: MapControlsProps) {
  const filterWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mobileFilterOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onMobileFilterOpenChange?.(false);
    };
    const onOutside = (e: MouseEvent) => {
      if (filterWrapRef.current && !filterWrapRef.current.contains(e.target as Node)) {
        onMobileFilterOpenChange?.(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onOutside);
    };
  }, [mobileFilterOpen, onMobileFilterOpenChange]);

  return (
    <div className="pointer-events-none flex min-w-0 flex-1 flex-col items-start gap-1.5 sm:max-w-[440px]">
      <KelurahanQuickJump onSelect={onJumpKelurahan} />

      {/* Mobile (<640px): 1 pil filter ringkas 44px agar peta lega & tidak bertumpuk */}
      <div ref={filterWrapRef} className="pointer-events-auto relative w-full max-w-[360px] sm:hidden">
        <button
          type="button"
          aria-expanded={mobileFilterOpen}
          onClick={() => onMobileFilterOpenChange?.(!mobileFilterOpen)}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl bg-[#F3F6F5]/95 px-3 py-1.5 text-left text-[11px] font-bold text-[#0F2E35] shadow-[0_6px_16px_rgba(11,35,40,0.16)] ring-1 ring-[#0F2E35]/15 transition hover:bg-white focus-visible:outline-2 focus-visible:outline-[#F26B1D]"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#0F5257]" aria-hidden="true" />
            <span className="truncate font-extrabold">
              {REGION_SCOPE_META[regionScope].shortLabel}
            </span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="truncate rounded-full bg-[#E4F1EE] px-2 py-0.5 text-[10px] font-bold text-[#0F5257]">
              {FLOOD_CATEGORY_META[floodCategory].shortLabel}
            </span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[#0F2E35] transition-transform ${
              mobileFilterOpen ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>

        {mobileFilterOpen ? (
          <div
            role="group"
            aria-label="Filter cakupan wilayah dan kategori banjir mobile"
            className="absolute inset-x-0 top-full z-40 mt-1.5 space-y-2.5 rounded-2xl bg-[#F3F6F5] p-3 shadow-[0_14px_34px_rgba(11,35,40,0.3)] ring-1 ring-[#0F2E35]/18"
          >
            <div>
              <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0F2E35]">
                Cakupan Wilayah
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {SCOPES.map((sc) => {
                  const active = sc === regionScope;
                  return (
                    <button
                      key={sc}
                      type="button"
                      aria-pressed={active}
                      disabled={loadingScope}
                      onClick={() => {
                        onChangeRegionScope(sc);
                        onMobileFilterOpenChange?.(false);
                      }}
                      className={`min-h-11 rounded-xl px-2 py-1 text-[10.5px] font-extrabold transition focus-visible:outline-2 focus-visible:outline-[#F26B1D] ${
                        active
                          ? "bg-[#0F2E35] text-white shadow-xs"
                          : "bg-white text-[#0F2E35] ring-1 ring-[#0F2E35]/15 hover:bg-[#E7EFEE]"
                      }`}
                    >
                      {REGION_SCOPE_META[sc].shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-2">
              <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0F5257]">
                Kategori Risiko Banjir
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {CATEGORIES.map((cat) => {
                  const active = cat === floodCategory;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        onChangeFloodCategory(cat);
                        onMobileFilterOpenChange?.(false);
                      }}
                      className={`min-h-11 rounded-xl px-2.5 py-1 text-[11px] font-bold transition focus-visible:outline-2 focus-visible:outline-[#F26B1D] ${
                        active
                          ? "bg-[#0F5257] text-white shadow-xs"
                          : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-[#E4F1EE] hover:text-[#0F5257]"
                      }`}
                    >
                      {FLOOD_CATEGORY_META[cat].shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Tablet & Desktop (>=640px): 2 baris cepat tanpa perlu klik ekstra */}
      <div
        role="group"
        aria-label="Filter cakupan wilayah dan kategori banjir"
        className="pointer-events-auto hidden w-full flex-col gap-1 rounded-2xl bg-[#F3F6F5]/95 p-1.5 shadow-[0_6px_18px_rgba(11,35,40,0.16)] ring-1 ring-[#0F2E35]/15 sm:flex"
      >
        <div className="flex flex-wrap items-center gap-1">
          {SCOPES.map((sc) => {
            const active = sc === regionScope;
            return (
              <button
                key={sc}
                type="button"
                aria-pressed={active}
                disabled={loadingScope}
                onClick={() => onChangeRegionScope(sc)}
                className={`min-h-9 shrink-0 rounded-xl px-2.5 py-1 text-[10.5px] font-extrabold transition focus-visible:outline-2 focus-visible:outline-[#F26B1D] ${
                  active
                    ? "bg-[#0F2E35] text-white shadow-xs"
                    : "bg-white text-[#0F2E35] ring-1 ring-[#0F2E35]/12 hover:bg-[#E7EFEE]"
                }`}
              >
                {REGION_SCOPE_META[sc].shortLabel}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {CATEGORIES.map((cat) => {
            const active = cat === floodCategory;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeFloodCategory(cat)}
                className={`min-h-9 shrink-0 rounded-xl px-2.5 py-0.5 text-[10.5px] font-bold transition focus-visible:outline-2 focus-visible:outline-[#F26B1D] ${
                  active
                    ? "bg-[#0F5257] text-white shadow-xs"
                    : "bg-[#E7EFEE]/70 text-slate-700 hover:bg-[#E4F1EE] hover:text-[#0F5257]"
                }`}
              >
                {FLOOD_CATEGORY_META[cat].shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sobekan kertas tipis tampil kondisional HANYA saat ada nowcast/peringatan dini aktif */}
      {alertBanner?.isAlert ? (
        <div className={hideAlertOnMobile ? "hidden sm:block" : "block"}>
          <TornBanner
            headline={alertBanner.headline}
            subline={alertBanner.subline || "NOWCAST BMKG"}
            onClick={onOpenWeather}
          />
        </div>
      ) : null}
    </div>
  );
}
