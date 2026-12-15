"use client";

import { useEffect } from "react";
import {
  CloudRain,
  MapPin,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Waves,
  X,
} from "lucide-react";
import {
  DEFAULT_WHATIF_PARAMS,
  FLOOD_CATEGORY_META,
  REGION_SCOPE_META,
  WHATIF_PRESETS,
  type FloodRiskCategory,
  type RiskRegionScope,
  type SpatialUnitMode,
  type WhatIfParams,
  type WhatIfSimulationResult,
} from "@/lib/map/whatIfSimulator";

interface WhatIfSimulatorDrawerProps {
  open: boolean;
  regionScope: RiskRegionScope;
  unitMode?: SpatialUnitMode;
  floodCategory: FloodRiskCategory;
  params: WhatIfParams;
  result: WhatIfSimulationResult | null;
  loadingData: boolean;
  mode: "3d" | "2d";
  onChangeRegionScope: (scope: RiskRegionScope) => void;
  onChangeUnitMode?: (unit: SpatialUnitMode) => void;
  onChangeFloodCategory: (cat: FloodRiskCategory) => void;
  onChangeParams: (next: WhatIfParams) => void;
  onJumpToLocation: (coords: [number, number], label: string) => void;
  onAskAiAboutScenario: () => void;
  onClose: () => void;
}

const SCOPE_ORDER: RiskRegionScope[] = ["sumut", "mebidang", "medan"];
const CAT_ORDER: FloodRiskCategory[] = ["all", "sungai", "rob", "urban"];

export function WhatIfSimulatorDrawer({
  open,
  regionScope,
  unitMode = "kelurahan",
  floodCategory,
  params,
  result,
  loadingData,
  mode,
  onChangeRegionScope,
  onChangeUnitMode,
  onChangeFloodCategory,
  onChangeParams,
  onJumpToLocation,
  onAskAiAboutScenario,
  onClose,
}: WhatIfSimulatorDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const scopeMeta = REGION_SCOPE_META[regionScope];

  return (
    <aside
      role="dialog"
      aria-label="Simulator What-If Risiko Banjir Sumatera Utara"
      className="pointer-events-auto fixed inset-x-3 bottom-[calc(86px+env(safe-area-inset-bottom))] z-30 max-h-[calc(100dvh-244px)] overflow-y-auto rounded-2xl bg-[#F3F6F5] p-3.5 shadow-[0_14px_38px_rgba(11,35,40,0.34)] ring-1 ring-[#0F2E35]/18 sm:inset-x-auto sm:right-4 sm:w-[404px] sm:max-h-[calc(100dvh-248px)] md:bottom-4 md:max-h-[calc(100dvh-168px)]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#0F5257]">
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Simulator What-If ·{" "}
              {unitMode === "kelurahan"
                ? `Per ${scopeMeta.unitLabel} · Batas Resmi`
                : `H3 Res-${scopeMeta.h3Res} · DEM 30 m`}
            </span>
          </p>
          <h2 className="font-editorial mt-0.5 text-lg font-bold text-[#0F2E35]">
            Simulasi Hujan, Rob &amp; Drainase
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup Simulator What-If"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Pemilih Cakupan Wilayah & Kategori Banjir (Bebas Region-Lock!) */}
      <div className="mt-2.5 space-y-2 rounded-xl bg-white p-2.5 ring-1 ring-[#0F2E35]/12">
        <div>
          <span className="block text-[9.5px] font-extrabold uppercase tracking-wider text-[#0F2E35]">
            Cakupan Wilayah (Tanpa Kunci Medan)
          </span>
          <div className="mt-1 grid grid-cols-3 gap-1">
            {SCOPE_ORDER.map((sc) => {
              const active = sc === regionScope;
              return (
                <button
                  key={sc}
                  type="button"
                  onClick={() => onChangeRegionScope(sc)}
                  className={`min-h-11 rounded-lg px-1.5 py-1 text-[10px] font-extrabold transition ${
                    active
                      ? "bg-[#0F2E35] text-white"
                      : "bg-[#E7EFEE] text-[#0F2E35] hover:bg-[#dce9f8]"
                  }`}
                >
                  {REGION_SCOPE_META[sc].shortLabel}
                </button>
              );
            })}
          </div>
          {onChangeUnitMode ? (
            <div className="mt-1.5 grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => onChangeUnitMode("kelurahan")}
                className={`min-h-9 rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                  unitMode === "kelurahan"
                    ? "bg-[#1B67D1] text-white"
                    : "bg-[#F3F6F5] text-slate-700 ring-1 ring-slate-200 hover:bg-[#E7EFEE]"
                }`}
              >
                Blok Per Kelurahan
              </button>
              <button
                type="button"
                onClick={() => onChangeUnitMode("h3")}
                className={`min-h-9 rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                  unitMode === "h3"
                    ? "bg-[#1B67D1] text-white"
                    : "bg-[#F3F6F5] text-slate-700 ring-1 ring-slate-200 hover:bg-[#E7EFEE]"
                }`}
              >
                Grid H3 (Detail)
              </button>
            </div>
          ) : null}
        </div>

        <div className="border-t border-slate-100 pt-2">
          <span className="block text-[9.5px] font-extrabold uppercase tracking-wider text-[#0F5257]">
            Kategori Risiko Banjir
          </span>
          <div className="mt-1 grid grid-cols-2 gap-1">
            {CAT_ORDER.map((cat) => {
              const active = cat === floodCategory;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onChangeFloodCategory(cat)}
                  className={`min-h-11 rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                    active
                      ? "bg-[#0F5257] text-white"
                      : "bg-[#F3F6F5] text-slate-700 ring-1 ring-slate-200 hover:bg-[#E4F1EE]"
                  }`}
                >
                  {FLOOD_CATEGORY_META[cat].shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Preset cepat 1-ketuk */}
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        {WHATIF_PRESETS.map((preset) => {
          const isCurrent =
            params.rainMmHour === preset.params.rainMmHour &&
            params.tideSurgeM === preset.params.tideSurgeM &&
            params.drainageReductionPct === preset.params.drainageReductionPct;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChangeParams(preset.params)}
              className={`flex min-h-11 flex-col items-start justify-center rounded-xl px-2.5 py-1.5 text-left transition focus-visible:outline-2 focus-visible:outline-[#F26B1D] ${
                isCurrent
                  ? "bg-[#0F2E35] text-white shadow-xs"
                  : "bg-white text-slate-800 ring-1 ring-[#0F2E35]/12 hover:bg-[#E7EFEE]"
              }`}
            >
              <span className="text-[11px] font-extrabold leading-tight">{preset.label}</span>
              <span
                className={`text-[9.5px] leading-tight ${
                  isCurrent ? "text-blue-100" : "text-slate-600"
                }`}
              >
                {preset.shortDesc}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3 Slider Utama */}
      <div className="mt-2.5 space-y-3 rounded-xl bg-white p-3 ring-1 ring-[#0F2E35]/12">
        <label className="block">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold text-[#0F2E35]">
              <CloudRain className="h-3.5 w-3.5 text-[#1B67D1]" aria-hidden="true" />
              Curah Hujan
            </span>
            <span className="font-black text-[#0F2E35] tabular-nums">
              {params.rainMmHour} mm/jam
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={params.rainMmHour}
            onChange={(e) =>
              onChangeParams({ ...params, rainMmHour: Number(e.target.value) })
            }
            aria-label="Slider curah hujan mm per jam"
            className="mt-1.5 h-2 w-full cursor-pointer accent-[#1B67D1]"
          />
          <div className="mt-0.5 flex justify-between text-[9.5px] text-slate-500">
            <span>0 mm/jam</span>
            <span>50 Lebat</span>
            <span>100 Ekstrem</span>
          </div>
        </label>

        <label className="block border-t border-slate-100 pt-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold text-[#0F2E35]">
              <Waves className="h-3.5 w-3.5 text-[#0F5257]" aria-hidden="true" />
              Pasang Rob Pesisir
            </span>
            <span className="font-black text-[#0F5257] tabular-nums">
              +{params.tideSurgeM.toFixed(1)} m dpl
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={2.5}
            step={0.1}
            value={params.tideSurgeM}
            onChange={(e) =>
              onChangeParams({ ...params, tideSurgeM: Number(e.target.value) })
            }
            aria-label="Slider pasang rob pesisir meter"
            className="mt-1.5 h-2 w-full cursor-pointer accent-[#0F5257]"
          />
          <div className="mt-0.5 flex justify-between text-[9.5px] text-slate-500">
            <span>0,0 m</span>
            <span>1,2 m Pesisir</span>
            <span>2,5 m Maks</span>
          </div>
        </label>

        <label className="block border-t border-slate-100 pt-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold text-[#0F2E35]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#B8460E]" aria-hidden="true" />
              Intervensi Drainase &amp; Pompa
            </span>
            <span className="font-black text-[#B8460E] tabular-nums">
              -{params.drainageReductionPct}% limpasan
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={50}
            step={5}
            value={params.drainageReductionPct}
            onChange={(e) =>
              onChangeParams({
                ...params,
                drainageReductionPct: Number(e.target.value),
              })
            }
            aria-label="Slider intervensi drainase persen"
            className="mt-1.5 h-2 w-full cursor-pointer accent-[#F26B1D]"
          />
          <div className="mt-0.5 flex justify-between text-[9.5px] text-slate-500">
            <span>0% Baseline</span>
            <span>25% Pengerukan</span>
            <span>50% DAS + Rob</span>
          </div>
        </label>
      </div>

      {/* Ringkasan Dampak Nyata pada Grid H3 Wilayah Aktif */}
      {loadingData || !result ? (
        <div className="mt-3 rounded-xl bg-[#E7EFEE] p-3 text-center text-xs font-semibold text-[#0F2E35]">
          Menyiapkan grid H3 {scopeMeta.shortLabel} (Copernicus DEM 30 m)...
        </div>
      ) : (
        <div className="mt-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[#E7EFEE] p-2.5 ring-1 ring-[#0F2E35]/12">
              <span className="block text-[10px] font-bold text-slate-600">
                {unitMode === "kelurahan"
                  ? `${scopeMeta.unitLabel.charAt(0).toUpperCase()}${scopeMeta.unitLabel.slice(1)} Terdampak`
                  : "Sel H3 Terdampak"}
              </span>
              <strong className="mt-0.5 block text-xl font-black text-[#0F2E35] tabular-nums">
                {result.impactedCells.toLocaleString("id-ID")}
                <span className="ml-1 text-[11px] font-semibold text-slate-600">
                  / {result.totalCells.toLocaleString("id-ID")}
                </span>
              </strong>
              <span className="text-[10px] font-semibold text-slate-700 tabular-nums">
                Luas ±{result.estimatedAreaKm2.toLocaleString("id-ID")} km²
              </span>
            </div>

            <div className="rounded-xl bg-[#E4F1EE] p-2.5 ring-1 ring-[#0F5257]/20">
              <span className="block text-[10px] font-bold text-[#0F5257]">
                Efek Intervensi ({params.drainageReductionPct}%)
              </span>
              <strong className="mt-0.5 block text-xl font-black text-[#0F5257] tabular-nums">
                {result.cellsAvoided > 0
                  ? `-${result.cellsAvoided.toLocaleString("id-ID")}`
                  : "0"}
                <span className="ml-1 text-[11px] font-bold">
                  ({result.reductionPct > 0 ? `-${result.reductionPct}%` : "baseline"})
                </span>
              </strong>
              <span className="text-[10px] font-semibold text-slate-700 tabular-nums">
                {result.areaSavedKm2 > 0
                  ? `Hemat ±${result.areaSavedKm2.toLocaleString("id-ID")} km²`
                  : `DAS ${result.fluvialCells} · Rob ${result.coastalCells} sel`}
              </span>
            </div>
          </div>

          {result.topKelurahan.length > 0 ? (
            <div className="rounded-xl bg-white p-2.5 ring-1 ring-[#0F2E35]/10">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#0F2E35]">
                Top-5 Wilayah Terdampak ({scopeMeta.shortLabel})
              </p>
              <div className="mt-1.5 space-y-1">
                {result.topKelurahan.map((k) => (
                  <button
                    key={`${k.kel}-${k.kec}`}
                    type="button"
                    onClick={() =>
                      onJumpToLocation(k.centroid, `${k.kel}, ${k.kec}`)
                    }
                    className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg bg-[#F3F6F5] px-2.5 py-1.5 text-left text-xs transition hover:bg-[#E7EFEE]"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <MapPin
                        className="h-3.5 w-3.5 shrink-0 text-[#1B67D1]"
                        aria-hidden="true"
                      />
                      <span className="truncate font-bold text-slate-900">
                        {k.kel}
                      </span>
                      <span className="hidden truncate text-[10px] text-slate-600 sm:inline">
                        ({k.kec})
                      </span>
                    </span>
                    <span className="shrink-0 font-extrabold text-[#0F2E35] tabular-nums">
                      {unitMode === "kelurahan"
                        ? `±${k.maxDepthM.toFixed(1)} m`
                        : `${k.cells} sel · ${k.maxDepthM.toFixed(1)} m`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white p-2.5 text-xs text-slate-700 ring-1 ring-slate-200">
              Tidak ada sel melebihi ambang 0,1 m pada skenario &amp; kategori ini. Naikkan hujan/rob atau pilih kategori &quot;Semua&quot;.
            </div>
          )}
        </div>
      )}

      {/* Aksi bawah */}
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChangeParams(DEFAULT_WHATIF_PARAMS)}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-[#0F2E35] ring-1 ring-slate-200 hover:bg-[#E7EFEE]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset</span>
        </button>

        <button
          type="button"
          onClick={onAskAiAboutScenario}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#F26B1D] px-3 text-xs font-extrabold text-[#0B2328] hover:bg-[#D95A10]"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Analisis Skenario di AI</span>
        </button>
      </div>

      <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
        Simulasi indikatif berbasis Copernicus DEM 30 m (bukan model hidrodinamika 2D).
        {mode === "3d"
          ? ` Blok biru 3D memakai skala vertikal dilebihkan ×${scopeMeta.extrusionScale} agar jelas terbaca pada skala peta.`
          : " Beralih ke 3D untuk melihat tinggi genangan ter-ekstrusi (skala vertikal dilebihkan)."}
      </p>
    </aside>
  );
}
