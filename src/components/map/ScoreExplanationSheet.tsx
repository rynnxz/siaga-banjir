"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Compass, Sparkles, X } from "lucide-react";
import type { CalibrationMetrics } from "@/lib/server/scoresData";
import { FLOOD_CATEGORY_META, type FloodRiskCategory } from "@/lib/map/whatIfSimulator";

export interface SelectedH3CellScore {
  h3: string;
  unitLevel?: "kelurahan" | "kecamatan" | "h3";
  areaKm2?: number;
  freqTier?: "sering" | "berulang" | "pernah" | "nihil";
  rainAnnualMm?: number;
  rainP95Mm?: number;
  heavyRainDaysYr?: number;
  res?: number;
  kab?: string;
  cat?: Exclude<FloodRiskCategory, "all">;
  kelCode: string;
  kel: string;
  kec: string;
  baseScore100: number;
  finalScore100: number;
  staticScore01: number;
  historyScore01: number;
  liveScore01: number;
  mlLrScore?: number;
  mlRfScore?: number;
  factors: {
    rendahRelatif: number;
    dekatSungai: number;
    cekunganTwi: number;
    kedapAir10m: number;
    padatBangunan: number;
    datar: number;
    kerapatanHistoris: number;
  };
  contributions: {
    rendahRelatif: number;
    dekatSungai: number;
    cekunganTwi: number;
    kedapAir10m: number;
    padatBangunan: number;
    datar: number;
    kerapatanHistoris: number;
  };
  phys: {
    elevationM: number;
    handM: number;
    distRiverM: number;
    slopePct: number;
    twiVal: number;
    sinkDepthM: number;
    builtupPct: number;
    greenPct: number;
    kelEventsTotal: number;
  };
}

interface ScoreExplanationSheetProps {
  onFlow: () => void;
  cell: SelectedH3CellScore | null;
  metrics: CalibrationMetrics | null;
  liveRain3hMm: number;
  liveForecast6hMm: number;
  liveSoilSaturationPct?: number;
  liveSoilStatusLabel?: string;
  onAskAiAboutCell?: (cell: SelectedH3CellScore) => void;
  onClose: () => void;
}

// Badge colors follow the hex fill ramp in FloodMap so the legend, map, and badge agree.
function getScoreTier(score: number): { label: string; bg: string; text: string; advice: string } {
  if (score >= 70)
    return {
      label: "Sangat Tinggi",
      bg: "bg-[#0D2C87]",
      text: "text-white",
      advice:
        "Termasuk yang paling rawan di peta ini. Saat BMKG memberi peringatan hujan lebat, pindahkan barang berharga ke tempat tinggi dan ikuti arahan BPBD. Darurat: 112.",
    };
  if (score >= 50)
    return {
      label: "Tinggi",
      bg: "bg-[#1B67D1]",
      text: "text-white",
      advice:
        "Wilayah ini pernah terdampak atau secara fisik mudah tergenang. Siapkan tas siaga (dokumen, obat, senter) dan kenali jalan menuju tempat yang lebih tinggi.",
    };
  if (score >= 30)
    return {
      label: "Sedang",
      bg: "bg-[#49ACEF]",
      text: "text-[#0B2328]",
      advice:
        "Genangan bisa muncul saat hujan lebat berjam-jam. Bersihkan saluran di depan rumah dan simpan dokumen penting di tempat yang tidak mudah basah.",
    };
  return {
    label: "Rendah",
    bg: "bg-[#A6E3FA]",
    text: "text-[#0B2328]",
    advice:
      "Risikonya relatif rendah dibanding wilayah lain di peta. Tetap pantau peringatan cuaca BMKG saat musim hujan (Oktober–Desember).",
  };
}

export function ScoreExplanationSheet({
  cell,
  metrics,
  liveRain3hMm,
  liveForecast6hMm,
  liveSoilSaturationPct = 0,
  liveSoilStatusLabel = "Normal",
  onFlow,
  onAskAiAboutCell,
  onClose,
}: ScoreExplanationSheetProps) {
  useEffect(() => {
    if (!cell) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cell, onClose]);

  if (!cell) return null;

  const tier = getScoreTier(cell.finalScore100);
  const catLabel = cell.cat ? FLOOD_CATEGORY_META[cell.cat].label : "Luapan Sungai / DAS";
  const rows = [
    {
      key: "rendah_relatif",
      label: "Rendah relatif (HAND DEM)",
      norm: cell.factors.rendahRelatif,
      contrib: cell.contributions.rendahRelatif,
      maxContrib: 18.9,
      meta: `Elevasi ${cell.phys.elevationM} m · +${cell.phys.handM} m dari saluran`,
      barColor: "bg-[#0F2E35]",
    },
    {
      key: "dekat_sungai",
      label: "Kedekatan ke sungai/lembah aliran",
      norm: cell.factors.dekatSungai,
      contrib: cell.contributions.dekatSungai,
      maxContrib: 13.7,
      meta: `Jarak ${cell.phys.distRiverM.toLocaleString("id-ID")} m`,
      barColor: "bg-[#1B67D1]",
    },
    {
      key: "cekungan_twi",
      label: "Cekungan mikro & TWI (DEM 30 m)",
      norm: cell.factors.cekunganTwi,
      contrib: cell.contributions.cekunganTwi,
      maxContrib: 10.3,
      meta: `TWI ${cell.phys.twiVal.toFixed(1)} · cekungan lokal ${cell.phys.sinkDepthM.toFixed(2)} m`,
      barColor: "bg-[#0284C7]",
    },
    {
      key: "kedap_air_10m",
      label: "Permukaan kedap air (ESA 10 m)",
      norm: cell.factors.kedapAir10m,
      contrib: cell.contributions.kedapAir10m,
      maxContrib: 8.6,
      meta: `Beton/terbangun ${cell.phys.builtupPct.toFixed(1)}% · resapan hijau ${cell.phys.greenPct.toFixed(1)}%`,
      barColor: "bg-[#6366F1]",
    },
    {
      key: "padat_bangunan",
      label: "Kepadatan kawasan terbangun (OSM)",
      norm: cell.factors.padatBangunan,
      contrib: cell.contributions.padatBangunan,
      maxContrib: 4.3,
      meta: "Indeks permukiman GADM 4.1 & OSM",
      barColor: "bg-[#49ACEF]",
    },
    {
      key: "datar",
      label: "Kerataan permukaan (datar)",
      norm: cell.factors.datar,
      contrib: cell.contributions.datar,
      maxContrib: 4.3,
      meta: `Kemiringan lokal ${cell.phys.slopePct}%`,
      barColor: "bg-[#0F5257]",
    },
    {
      key: "kerapatan_historis",
      label: "Riwayat banjir (decay 5 thn)",
      norm: cell.factors.kerapatanHistoris,
      contrib: cell.contributions.kerapatanHistoris,
      maxContrib: 40.0,
      meta: `${cell.phys.kelEventsTotal} kejadian tercatat di sekitar area`,
      barColor: "bg-[#F26B1D]",
    },
  ];

  const contribSum =
    Math.round(rows.reduce((sum, r) => sum + r.contrib, 0) * 10) / 10;

  return (
    <aside
      role="dialog"
      aria-label="Penjelasan Flood Score sel H3"
      className="pointer-events-auto fixed inset-x-3 bottom-[calc(86px+env(safe-area-inset-bottom))] z-30 max-h-[calc(100dvh-244px)] overflow-y-auto rounded-2xl bg-white p-3.5 shadow-[0_14px_38px_rgba(11,35,40,0.34)] ring-1 ring-[#0F2E35]/15 sm:inset-x-auto sm:right-4 sm:w-[372px] sm:max-h-[calc(100dvh-248px)] md:bottom-4 md:max-h-[calc(100dvh-168px)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#0F5257]">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Kenapa skor ini?
          </p>
          <h2 className="font-editorial mt-0.5 text-lg font-bold leading-snug text-[#0F2E35]">
            {cell.kel}, {cell.kec}
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold text-slate-600">
            {cell.kab ? <span>{cell.kab}</span> : null}
            <span className="rounded-full bg-[#E7EFEE] px-2 py-0.5 text-[9.5px] font-bold text-[#0F2E35]">
              {catLabel}
            </span>
            {cell.freqTier === "sering" ? (
              <span className="rounded-full bg-[#D9480F] px-2 py-0.5 text-[9.5px] font-extrabold text-white">
                Sering Banjir ({cell.phys.kelEventsTotal}×)
              </span>
            ) : cell.freqTier === "berulang" ? (
              <span className="rounded-full bg-[#FFF0E6] px-2 py-0.5 text-[9.5px] font-extrabold text-[#7A2A0C] ring-1 ring-[#F26B1D]/60">
                Berulang ({cell.phys.kelEventsTotal}×)
              </span>
            ) : null}
          </p>
          <p className="mt-0.5 font-mono text-[10.5px] text-slate-500">
            {cell.unitLevel === "kelurahan"
              ? `Batas Kelurahan · Kode ${cell.kelCode}${cell.areaKm2 ? ` · ${cell.areaKm2.toFixed(2)} km²` : ""}`
              : cell.unitLevel === "kecamatan"
                ? `Batas Kecamatan · Kode ${cell.kelCode}${cell.areaKm2 ? ` · ${cell.areaKm2.toFixed(1)} km²` : ""}`
                : `Sel ${cell.h3} · Kode ${cell.kelCode}`}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel penjelasan skor"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <button onClick={onFlow} className="mt-3 w-full rounded-xl bg-[#0f5257] p-3 text-sm font-bold text-white">Lihat aliran air & prakiraan hujan →</button>
      {/* Ringkasan Skor Utama */}
      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-[#E7EFEE] px-3.5 py-3">
        <div>
          <span className="text-[11px] font-bold text-[#0F2E35]">Skor kerawanan banjir (0–100)</span>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="text-3xl font-black text-[#0F2E35] tabular-nums">
              {cell.finalScore100.toFixed(1)}
            </span>
            <span className="text-xs font-semibold text-slate-600">/ 100</span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-700 tabular-nums">
            Dasar {cell.baseScore100.toFixed(1)} × faktor live {(1 + 0.8 * cell.liveScore01).toFixed(2)}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-extrabold ${tier.bg} ${tier.text}`}
        >
          {tier.label}
        </span>
      </div>

      <div className="mt-2 rounded-xl bg-[#FFFFFF] px-3.5 py-2.5 ring-1 ring-[#F26B1D]/60">
        <p className="text-[11px] font-extrabold text-[#0F2E35]">Artinya untukmu</p>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-slate-800">{tier.advice}</p>
      </div>

      {/* Profil Curah Hujan & Frekuensi Banjir Wilayah (Open-Meteo 2020-2026) */}
      {typeof cell.rainAnnualMm === "number" && cell.rainAnnualMm > 0 ? (
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl bg-[#EBF5FF] p-2.5 text-center ring-1 ring-[#1B67D1]/20 tabular-nums">
          <div className="rounded-lg bg-white px-1.5 py-1.5 ring-1 ring-[#1B67D1]/12">
            <span className="block text-[9px] font-semibold text-slate-600">Hujan/Tahun</span>
            <strong className="text-xs font-black text-[#0F2E35]">
              {Math.round(cell.rainAnnualMm).toLocaleString("id-ID")} mm
            </strong>
          </div>
          <div className="rounded-lg bg-white px-1.5 py-1.5 ring-1 ring-[#1B67D1]/12">
            <span className="block text-[9px] font-semibold text-slate-600">Hujan Lebat</span>
            <strong className="text-xs font-black text-[#1B67D1]">
              {cell.heavyRainDaysYr?.toFixed(0) ?? "-"} hr/thn
            </strong>
          </div>
          <div className="rounded-lg bg-white px-1.5 py-1.5 ring-1 ring-[#1B67D1]/12">
            <span className="block text-[9px] font-semibold text-slate-600">Tercatat</span>
            <strong className="text-xs font-black text-[#B8460E]">
              {cell.phys.kelEventsTotal}× banjir
            </strong>
          </div>
        </div>
      ) : null}

      {/* Perbandingan 3 Model ML untuk Sel Ini */}
      <div className="mt-3 rounded-xl bg-[#F3F6F5] p-2.5 ring-1 ring-[#0F2E35]/12">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#0F2E35]">
          Perbandingan 3 Model ML (Sel Ini · 6 Fitur Fisik)
        </p>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-center tabular-nums">
          <div className="rounded-lg bg-white px-1.5 py-1.5 ring-1 ring-slate-200">
            <span className="block text-[9px] font-semibold text-slate-600">Hipotesis</span>
            <strong className="text-xs font-black text-[#0F2E35]">
              {(cell.staticScore01 * 100).toFixed(1)}
            </strong>
            <span className="block text-[8.5px] text-slate-500">Fisik /100</span>
          </div>
          <div className="rounded-lg bg-white px-1.5 py-1.5 ring-1 ring-slate-200">
            <span className="block text-[9px] font-semibold text-slate-600">LogReg OOF</span>
            <strong className="text-xs font-black text-[#1B67D1]">
              {typeof cell.mlLrScore === "number" && Number.isFinite(cell.mlLrScore)
                ? `${cell.mlLrScore.toFixed(1)}%`
                : "N/A"}
            </strong>
            <span className="block text-[8.5px] text-slate-500">Prob. banjir</span>
          </div>
          <div className="rounded-lg bg-white px-1.5 py-1.5 ring-1 ring-[#0F5257]/25">
            <span className="block text-[9px] font-semibold text-[#0F5257]">Random Forest</span>
            <strong className="text-xs font-black text-[#0F5257]">
              {typeof cell.mlRfScore === "number" && Number.isFinite(cell.mlRfScore)
                ? `${cell.mlRfScore.toFixed(1)}%`
                : "N/A"}
            </strong>
            <span className="block text-[8.5px] text-slate-500">Non-linear</span>
          </div>
        </div>
      </div>

      {/* Rincian Kontribusi 7 Faktor */}
      <div className="mt-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-[#0F2E35]">
          <span>Kontribusi 7 Faktor (total dasar {contribSum.toFixed(1)} poin)</span>
          <span>Poin</span>
        </div>

        {rows.map((r) => {
          const widthPct = Math.max(4, Math.round(r.norm * 100));
          return (
            <div key={r.key} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900">{r.label}</span>
                <span className="font-extrabold text-[#0F2E35] tabular-nums">
                  +{r.contrib.toFixed(1)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${r.barColor}`}
                  style={{ width: `${widthPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-600 tabular-nums">
                <span>{r.meta}</span>
                <span>nilai {r.norm.toFixed(2)} / 1.00</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Faktor Live Cuaca & Kejenuhan Tanah */}
      <div className="mt-3 rounded-xl bg-[#F3F6F5] p-2.5 text-[11px] text-slate-700 ring-1 ring-slate-200 tabular-nums">
        <span className="font-bold text-[#0F2E35]">
          Pengali Live Cuaca &amp; Tanah ({cell.liveScore01.toFixed(2)}):
        </span>{" "}
        Hujan 3 jam {liveRain3hMm} mm · Prakiraan 6 jam {liveForecast6hMm} mm · Kejenuhan tanah {liveSoilSaturationPct}% ({liveSoilStatusLabel}) via BMKG/Open-Meteo.
      </div>

      {/* Metrik Benchmark 3 Model ML */}
      {metrics ? (
        <div className="mt-3 rounded-xl bg-[#E4F1EE] p-2.5 text-[11px] text-[#0F5257] ring-1 ring-[#0F5257]/20 tabular-nums">
          <p className="font-extrabold">
            Benchmark 3 Model ML (Pilot {metrics.total_cells.toLocaleString("id-ID")} sel H3 Medan)
          </p>
          {(() => {
            const rfModel = metrics.ml_benchmark?.models.find((m) => m.id === "random_forest");
            return (
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-lg bg-white/85 px-1.5 py-1 ring-1 ring-[#0F5257]/15">
                  <span className="block text-[9px] font-semibold text-slate-600">Hipotesis</span>
                  <strong className="text-xs font-extrabold text-[#0F2E35]">
                    {metrics.roc_auc_static_hypothesis.toFixed(3)}
                  </strong>
                  <span className="block text-[8.5px] text-slate-600">ROC-AUC</span>
                </div>
                <div className="rounded-lg bg-white/85 px-1.5 py-1 ring-1 ring-[#0F5257]/15">
                  <span className="block text-[9px] font-semibold text-slate-600">LogReg CV</span>
                  <strong className="text-xs font-extrabold text-[#0F2E35]">
                    {metrics.roc_auc_static_cv_mean.toFixed(3)}
                  </strong>
                  <span className="block text-[8.5px] text-slate-600">
                    ±{metrics.roc_auc_static_cv_std.toFixed(3)}
                  </span>
                </div>
                <div className="rounded-lg bg-white/95 px-1.5 py-1 ring-1 ring-[#0F5257]/30">
                  <span className="block text-[9px] font-semibold text-[#0F5257]">Random Forest</span>
                  <strong className="text-xs font-extrabold text-[#0F5257]">
                    {rfModel ? rfModel.cv_roc_auc_mean.toFixed(3) : "N/A"}
                  </strong>
                  <span className="block text-[8.5px] text-slate-600">
                    {rfModel ? `PR ${rfModel.cv_pr_auc_mean.toFixed(2)} · F1 ${rfModel.cv_f1_mean.toFixed(2)}` : ""}
                  </span>
                </div>
              </div>
            );
          })()}

          <p className="mt-1.5 text-[10px] font-semibold text-[#0F5257]">
            Uji temporal 2025-2026 (hybrid):{" "}
            <strong>
              {metrics.roc_auc_temporal_2025_2026 !== null
                ? metrics.roc_auc_temporal_2025_2026.toFixed(3)
                : "N/A"}
            </strong>{" "}
            (hipotesis) hingga{" "}
            <strong>
              {metrics.ml_benchmark?.models
                .find((m) => m.id === "logistic_regression")
                ?.temporal_hybrid_roc_auc?.toFixed(3) ?? "N/A"}
            </strong>{" "}
            (LogReg) · Audit spasial GroupKFold RF:{" "}
            <strong>
              {metrics.ml_benchmark?.models
                .find((m) => m.id === "random_forest")
                ?.spatial_group_roc_auc_mean.toFixed(3) ?? "N/A"}
            </strong>
            .
          </p>

          <details className="mt-2 rounded-lg bg-white/70 px-2 py-1.5 text-[10px] leading-relaxed text-slate-800 ring-1 ring-[#0F5257]/15">
            <summary className="cursor-pointer font-bold text-[#0F2E35]">
              Batasan DEM 30 m, tutupan 10 m, centroid kelurahan &amp; audit spasial
            </summary>
            <ul className="mt-1.5 list-disc space-y-1 pl-4">
              <li>
                <strong>Batas DEM 30 m:</strong> Copernicus DEM GLO-30 (termasuk TWI &amp; cekungan) belum menangkap parit/gorong-gorong mikro perkotaan meski sudah diperkaya tutupan kedap air ESA WorldCover 10 m.
              </li>
              <li>
                <strong>Label centroid kelurahan:</strong> kejadian historis 2020-2026 dicatat di tingkat kelurahan/kecamatan, bukan koordinat genangan persis.
              </li>
              <li>
                <strong>Linear vs Non-linear:</strong> Random Forest menangkap interaksi non-linear antara topografi cekungan, tutupan beton 10 m, rob pesisir, dan koridor DAS padat dibanding model linear.
              </li>
            </ul>
          </details>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/referensi"
              className="font-bold text-[#0F2E35] underline decoration-[#0F2E35]/40 hover:text-[#0B2328]"
            >
              Metodologi di Data &amp; Metode
            </Link>
            {onAskAiAboutCell ? (
              <button
                type="button"
                onClick={() => onAskAiAboutCell(cell)}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#F26B1D] px-3 text-[11px] font-extrabold text-[#0B2328] hover:bg-[#D95A10]"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tanya AI sel ini</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Disclaimer Wajib */}
      <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#FFF0E6] px-3 py-2 text-[11px] font-semibold text-[#7A2A0C] ring-1 ring-[#F26B1D]/60">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B8460E]" aria-hidden="true" />
        <span>
          Skor indikatif, bukan peringatan resmi. Ikuti selalu peringatan dini BMKG, BNPB, dan BPBD setempat.
        </span>
      </div>
    </aside>
  );
}
