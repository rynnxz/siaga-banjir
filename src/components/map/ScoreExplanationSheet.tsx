"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Compass, X } from "lucide-react";
import type { CalibrationMetrics } from "@/lib/server/scoresData";

export interface SelectedH3CellScore {
  h3: string;
  kelCode: string;
  kel: string;
  kec: string;
  baseScore100: number;
  finalScore100: number;
  staticScore01: number;
  historyScore01: number;
  liveScore01: number;
  nearbyActiveReports: number;
  factors: {
    rendahRelatif: number;
    dekatSungai: number;
    padatBangunan: number;
    datar: number;
    kerapatanHistoris: number;
  };
  contributions: {
    rendahRelatif: number;
    dekatSungai: number;
    padatBangunan: number;
    datar: number;
    kerapatanHistoris: number;
  };
  phys: {
    elevationM: number;
    handM: number;
    distRiverM: number;
    slopePct: number;
    kelEventsTotal: number;
  };
}

interface ScoreExplanationSheetProps {
  cell: SelectedH3CellScore | null;
  metrics: CalibrationMetrics | null;
  liveRain3hMm: number;
  liveForecast6hMm: number;
  onClose: () => void;
}

function getScoreTier(score: number): { label: string; bg: string; text: string } {
  if (score >= 70) return { label: "Sangat Tinggi", bg: "bg-[#0D2C87]", text: "text-white" };
  if (score >= 50) return { label: "Tinggi", bg: "bg-[#1B67D1]", text: "text-white" };
  if (score >= 30) return { label: "Sedang", bg: "bg-[#F0A818]", text: "text-[#0E2250]" };
  return { label: "Rendah", bg: "bg-[#0E4A2E]", text: "text-white" };
}

export function ScoreExplanationSheet({
  cell,
  metrics,
  liveRain3hMm,
  liveForecast6hMm,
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
  const rows = [
    {
      key: "rendah_relatif",
      label: "Rendah relatif (HAND DEM)",
      norm: cell.factors.rendahRelatif,
      contrib: cell.contributions.rendahRelatif,
      maxContrib: 25.7,
      meta: `Elevasi ${cell.phys.elevationM} m · +${cell.phys.handM} m dari sungai`,
      barColor: "bg-[#16326E]",
    },
    {
      key: "dekat_sungai",
      label: "Kedekatan ke sungai/kanal OSM",
      norm: cell.factors.dekatSungai,
      contrib: cell.contributions.dekatSungai,
      maxContrib: 17.1,
      meta: `Jarak ${cell.phys.distRiverM.toLocaleString("id-ID")} m`,
      barColor: "bg-[#1B67D1]",
    },
    {
      key: "padat_bangunan",
      label: "Kepadatan kawasan terbangun",
      norm: cell.factors.padatBangunan,
      contrib: cell.contributions.padatBangunan,
      maxContrib: 8.6,
      meta: "Indeks jaringan jalan/permukiman OSM",
      barColor: "bg-[#49ACEF]",
    },
    {
      key: "datar",
      label: "Kerataan permukaan (datar)",
      norm: cell.factors.datar,
      contrib: cell.contributions.datar,
      maxContrib: 8.6,
      meta: `Kemiringan lokal ${cell.phys.slopePct}%`,
      barColor: "bg-[#0E4A2E]",
    },
    {
      key: "kerapatan_historis",
      label: "Riwayat banjir (decay 5 thn)",
      norm: cell.factors.kerapatanHistoris,
      contrib: cell.contributions.kerapatanHistoris,
      maxContrib: 40.0,
      meta: `${cell.phys.kelEventsTotal} kejadian tercatat di kelurahan ini`,
      barColor: "bg-[#F0A818]",
    },
  ];

  const contribSum =
    Math.round(rows.reduce((sum, r) => sum + r.contrib, 0) * 10) / 10;

  return (
    <aside
      role="dialog"
      aria-label="Penjelasan Flood Score sel H3"
      className="pointer-events-auto fixed inset-x-3 bottom-[84px] z-30 max-h-[68dvh] overflow-y-auto rounded-2xl bg-white p-3.5 shadow-[0_14px_38px_rgba(14,34,80,0.34)] ring-1 ring-[#16326E]/15 sm:inset-x-auto sm:right-4 sm:w-[360px] md:bottom-4 md:max-h-[80dvh]"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#0E4A2E]">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Kenapa Skor Ini? · H3 Res-9
          </p>
          <h2 className="font-editorial mt-0.5 text-lg font-bold text-[#16326E]">
            Kel. {cell.kel}, {cell.kec}
          </h2>
          <p className="font-mono text-[11px] text-slate-600">
            Sel {cell.h3} · Kode {cell.kelCode}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel penjelasan skor"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FAF8F3] text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Ringkasan Skor Utama */}
      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-[#EEF4FB] px-3.5 py-3">
        <div>
          <span className="text-[11px] font-bold text-[#16326E]">Flood Score Indikatif</span>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="text-3xl font-black text-[#16326E] tabular-nums">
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

      {/* Rincian Kontribusi 5 Faktor */}
      <div className="mt-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-[#16326E]">
          <span>Kontribusi 5 Faktor (total dasar {contribSum.toFixed(1)} poin)</span>
          <span>Poin</span>
        </div>

        {rows.map((r) => {
          const widthPct = Math.max(4, Math.round(r.norm * 100));
          return (
            <div key={r.key} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900">{r.label}</span>
                <span className="font-extrabold text-[#16326E] tabular-nums">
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

      {/* Faktor Live */}
      <div className="mt-3 rounded-xl bg-[#FAF8F3] p-2.5 text-[11px] text-slate-700 ring-1 ring-slate-200 tabular-nums">
        <span className="font-bold text-[#16326E]">Pengali Live ({cell.liveScore01.toFixed(2)}):</span>{" "}
        Hujan 3 jam {liveRain3hMm} mm · Prakiraan 6 jam {liveForecast6hMm} mm ·{" "}
        {cell.nearbyActiveReports} laporan aktif radius 500 m.
      </div>

      {/* Metrik Kalibrasi Ilmiah (Transparansi A-05 / K-5) */}
      {metrics ? (
        <div className="mt-3 rounded-xl bg-[#EEF6F0] p-2.5 text-[11px] text-[#0E4A2E] ring-1 ring-[#0E4A2E]/20 tabular-nums">
          <p className="font-extrabold">
            Validasi Ilmiah ({metrics.total_cells.toLocaleString("id-ID")} sel H3 Kota Medan)
          </p>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-lg bg-white/85 px-1.5 py-1 ring-1 ring-[#0E4A2E]/15">
              <span className="block text-[9px] font-semibold text-slate-600">AUC Hipotesis</span>
              <strong className="text-xs font-extrabold text-[#16326E]">
                {metrics.roc_auc_static_hypothesis.toFixed(3)}
              </strong>
            </div>
            <div className="rounded-lg bg-white/85 px-1.5 py-1 ring-1 ring-[#0E4A2E]/15">
              <span className="block text-[9px] font-semibold text-slate-600">AUC 5-Fold CV</span>
              <strong className="text-xs font-extrabold text-[#16326E]">
                {metrics.roc_auc_static_cv_mean.toFixed(3)}
              </strong>
              <span className="block text-[9px] text-slate-600">
                ±{metrics.roc_auc_static_cv_std.toFixed(3)}
              </span>
            </div>
            <div className="rounded-lg bg-white/85 px-1.5 py-1 ring-1 ring-[#0E4A2E]/15">
              <span className="block text-[9px] font-semibold text-slate-600">AUC Temporal</span>
              <strong className="text-xs font-extrabold text-[#0E4A2E]">
                {metrics.roc_auc_temporal_2025_2026 !== null
                  ? metrics.roc_auc_temporal_2025_2026.toFixed(3)
                  : "N/A"}
              </strong>
              <span className="block text-[9px] text-slate-600">2025-2026</span>
            </div>
          </div>

          <details className="mt-2 rounded-lg bg-white/70 px-2 py-1.5 text-[10px] leading-relaxed text-slate-800 ring-1 ring-[#0E4A2E]/15">
            <summary className="cursor-pointer font-bold text-[#16326E]">
              Batasan DEM 30 m, centroid &amp; bobot kalibrasi
            </summary>
            <ul className="mt-1.5 list-disc space-y-1 pl-4">
              <li>
                <strong>Batas DEM 30 m:</strong> Copernicus DEM GLO-30 belum menangkap saluran drainase mikro atau tanggul sempit perkotaan.
              </li>
              <li>
                <strong>Label centroid kelurahan:</strong> kejadian historis 2020-2026 dicatat di tingkat kelurahan/centroid, bukan koordinat genangan persis.
              </li>
              <li>
                <strong>Bobot hipotesis vs kalibrasi:</strong> 3 dari 4 koefisien regresi logistik fitur fisik bernilai negatif sehingga bobot terkalibrasi didominasi jarak sungai (
                {Math.round((metrics.learned_static_weights.dekat_sungai ?? 0) * 100)}%). Skor peta memakai bobot hipotesis multi-faktor (60% fisik + 40% riwayat) dengan ketiga AUC ditampilkan terbuka.
              </li>
            </ul>
          </details>

          <Link
            href="/referensi"
            className="mt-1.5 inline-block font-bold text-[#16326E] underline decoration-[#16326E]/40 hover:text-[#0E2250]"
          >
            Baca metodologi &amp; sumber lengkap di Referensi
          </Link>
        </div>
      ) : null}

      {/* Disclaimer Wajib */}
      <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#FFF8E6] px-3 py-2 text-[11px] font-semibold text-[#7C2D12] ring-1 ring-[#F0A818]/60">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
        <span>
          Skor indikatif, bukan peringatan resmi. Ikuti selalu peringatan dini BMKG, BNPB, dan BPBD Kota Medan.
        </span>
      </div>
    </aside>
  );
}
