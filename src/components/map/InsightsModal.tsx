"use client";

import { useEffect } from "react";
import Link from "next/link";
import { CheckCircle2, Lightbulb, X } from "lucide-react";
import { MEDAN_KEY_INSIGHTS, MEDAN_RECOMMENDATIONS } from "@/lib/mockReports";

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
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-3 pb-24 backdrop-blur-[2px] md:items-center md:pb-6"
      onClick={onClose}
    >
      <div
        className="max-h-[78dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-[#1E3A8A]/15"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="insights-modal-title"
              className="font-editorial text-xl font-bold text-[#1E3A8A]"
            >
              Temuan Utama &amp; Rekomendasi Medan
            </h2>
            <p className="mt-0.5 text-xs font-medium text-slate-600">
              Ringkasan 67 kejadian tercatat Kota Medan (2020–2026).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel insight"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-[#1E3A8A]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#0E4A2E] uppercase">
            <Lightbulb className="h-4 w-4 text-[#F0A818]" aria-hidden="true" />
            <span>3 Insight Utama</span>
          </h3>
          {MEDAN_KEY_INSIGHTS.map((ins, i) => (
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
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#1E3A8A] uppercase">
            <CheckCircle2 className="h-4 w-4 text-[#0E4A2E]" aria-hidden="true" />
            <span>2 Rekomendasi Berbasis Data</span>
          </h3>
          {MEDAN_RECOMMENDATIONS.map((rec, i) => (
            <div
              key={rec.title}
              className="rounded-xl border border-[#0E4A2E]/20 bg-[#F6EFE0]/70 p-3"
            >
              <p className="text-xs font-bold text-[#0E4A2E]">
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
            Skor &amp; analisis bersifat indikatif · sumber BPBD/BNPB/BMKG.
          </span>
          <Link
            href="/riwayat"
            onClick={onClose}
            className="inline-flex min-h-11 items-center rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-bold text-white hover:bg-[#152c6c] focus-visible:outline-2 focus-visible:outline-[#F0A818]"
          >
            Buka Dashboard Riwayat
          </Link>
        </div>
      </div>
    </div>
  );
}
