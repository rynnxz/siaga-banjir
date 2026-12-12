"use client";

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
  onChangeRegionScope,
  onChangeFloodCategory,
  onJumpKelurahan,
  onOpenWeather,
  alertBanner,
}: MapControlsProps) {
  return (
    <div className="pointer-events-none flex max-w-[calc(100vw-72px)] flex-col items-start gap-1.5 sm:max-w-[440px]">
      <KelurahanQuickJump onSelect={onJumpKelurahan} />

      {/* Pembagian Wilayah (Sumut 33 Kab/Kota · Mebidang + Deli Serdang · Medan Res-9) & Kategori Risiko */}
      <div
        role="group"
        aria-label="Filter cakupan wilayah dan kategori banjir"
        className="pointer-events-auto flex w-full flex-col gap-1 rounded-2xl bg-[#FAF8F3]/95 p-1.5 shadow-[0_6px_18px_rgba(14,34,80,0.16)] ring-1 ring-[#16326E]/15"
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          {SCOPES.map((sc) => {
            const active = sc === regionScope;
            return (
              <button
                key={sc}
                type="button"
                aria-pressed={active}
                disabled={loadingScope}
                onClick={() => onChangeRegionScope(sc)}
                className={`min-h-8 shrink-0 rounded-xl px-2.5 py-1 text-[10.5px] font-extrabold transition focus-visible:outline-2 focus-visible:outline-[#F0A818] ${
                  active
                    ? "bg-[#16326E] text-white shadow-xs"
                    : "bg-white text-[#16326E] ring-1 ring-[#16326E]/12 hover:bg-[#EEF4FB]"
                }`}
              >
                {REGION_SCOPE_META[sc].shortLabel}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto">
          {CATEGORIES.map((cat) => {
            const active = cat === floodCategory;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeFloodCategory(cat)}
                className={`min-h-8 shrink-0 rounded-xl px-2 py-0.5 text-[10px] font-bold transition focus-visible:outline-2 focus-visible:outline-[#F0A818] ${
                  active
                    ? "bg-[#0E4A2E] text-white shadow-xs"
                    : "bg-[#EEF4FB]/70 text-slate-700 hover:bg-[#EEF6F0] hover:text-[#0E4A2E]"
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
        <TornBanner
          headline={alertBanner.headline}
          subline={alertBanner.subline || "NOWCAST BMKG"}
          onClick={onOpenWeather}
        />
      ) : null}
    </div>
  );
}
