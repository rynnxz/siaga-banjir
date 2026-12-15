"use client";

import { useEffect } from "react";
import Link from "next/link";
import { CheckCircle2, Lightbulb, X } from "lucide-react";

const KEY_INSIGHTS = [
  {
    title: "Puncak musiman Oktober hingga Desember (82% beban banjir)",
    detail:
      "Rekap terverifikasi 2020-2026 lintas 33/33 Kab/Kota Sumut (113 Medan + 183 Sumut & Deli Serdang) menunjukkan lonjakan kuat menjelang akhir tahun dengan puncak konsisten di bulan November.",
  },
  {
    title: "Tiga rezim fisik: luapan DAS, rob pesisir, dan cekungan drainase urban",
    detail:
      "Medan Maimun-Johor-Sunggal didominasi luapan DAS padat; Medan Belawan-Marelan-Labuhan & Tanjungbalai dipicu rob elevasi <5 m dpl; sedangkan Depan Unimed (Jl. Willem Iskandar, Deli Serdang) dipicu cekungan mikro & permukaan kedap air.",
  },
  {
    title: "Data satelit tinggi tanah (DEM 30 m) + tutupan lahan 10 m menaikkan akurasi ML",
    detail:
      "Penambahan indeks cekungan TWI (Copernicus DEM 30 m) dan permukaan kedap air ESA WorldCover 10 m memperkuat pembedaan sel rawan pada Random Forest dibanding bobot heuristik biasa.",
  },
];

const KEY_RECOMMENDATIONS = [
  {
    title: "Pengerukan & pembersihan drainase pra-Oktober berbasis prioritas H3",
    detail:
      "Fokuskan pengerukan sedimen sungai dan rehabilitasi parit sebelum Oktober pada Top-10 kelurahan Medan, koridor Depan Unimed - Percut Sei Tuan, serta tanggul kritis Deli Serdang dan Langkat.",
  },
  {
    title: "Pisahkan paket mitigasi sungai, rob pesisir, dan peresapan urban",
    detail:
      "Padukan tanggul rob & pintu klep di pesisir utara, kolam retensi/sumur resapan di kawasan kedap air >60%, serta pemantauan nowcast BMKG & kelembapan tanah live Open-Meteo.",
  },
];

interface InsightsModalProps {
  open: boolean;
  onClose: () => void;
}

export function InsightsModal({ open, onClose }: InsightsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="insights-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={onClose}
    >
      <div
        className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-[#123F47]/15 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="insights-modal-title"
              className="font-editorial text-xl font-bold text-[#123F47]"
            >
              Temuan Utama &amp; Rekomendasi Sumut
            </h2>
            <p className="mt-0.5 text-xs font-medium text-slate-600">
              Ringkasan 296 kejadian banjir terverifikasi lintas 33/33 Kab/Kota Sumut (2020-2026).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel insight"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-[#123F47]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#0F5257] uppercase">
            <Lightbulb className="h-4 w-4 text-[#F26B1D]" aria-hidden="true" />
            <span>Yang kami temukan</span>
          </h3>
          {KEY_INSIGHTS.map((ins, i) => (
            <div
              key={ins.title}
              className="rounded-xl border border-slate-200 bg-[#F8FBFF] p-3"
            >
              <p className="text-xs font-bold text-slate-900">
                {i + 1}. {ins.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {ins.detail}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#123F47] uppercase">
            <CheckCircle2 className="h-4 w-4 text-[#0F5257]" aria-hidden="true" />
            <span>2 Rekomendasi Berbasis Data</span>
          </h3>
          {KEY_RECOMMENDATIONS.map((rec, i) => (
            <div
              key={rec.title}
              className="rounded-xl border border-[#0F5257]/20 bg-[#EEF2F0]/70 p-3"
            >
              <p className="text-xs font-bold text-[#0F5257]">
                {i + 1}. {rec.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                {rec.detail}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
          <span className="text-[11px] text-slate-600">
            Skor &amp; analisis bersifat indikatif · sumber BPBD/BNPB/BMKG/Copernicus/ESA.
          </span>
          <Link
            href="/riwayat"
            onClick={onClose}
            className="inline-flex min-h-11 items-center rounded-xl bg-[#123F47] px-4 py-2 text-xs font-bold text-white hover:bg-[#152c6c] focus-visible:outline-2 focus-visible:outline-[#F26B1D]"
          >
            Buka Analitik &amp; ML
          </Link>
        </div>
      </div>
    </div>
  );
}
