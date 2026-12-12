"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Database,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import type { SelectedH3CellScore } from "@/components/map/ScoreExplanationSheet";
import type { WhatIfSimulationResult } from "@/lib/map/whatIfSimulator";

const QUICK_PROMPTS = [
  "Kelurahan mana paling prioritas pra-Oktober?",
  "Bandingkan risiko DAS Deli vs rob Belawan",
  "Jelaskan performa model ML & batasannya",
  "Buat ringkasan rekomendasi untuk BPBD Medan",
] as const;

const MANDATORY_LABEL =
  "Analisis AI berbasis data terbuka · indikatif, bukan peringatan resmi";

interface ChatTurn {
  id: string;
  question: string;
  answer: string;
  mode: "gemini" | "deterministic-grounded" | "refused-offtopic" | "error";
  model: string;
  citations: string[];
}

interface AiAnalystPanelProps {
  open: boolean;
  adm4Code: string;
  selectedCell: SelectedH3CellScore | null;
  whatIfActive: boolean;
  whatIfResult: WhatIfSimulationResult | null;
  pendingQuestion?: string | null;
  onConsumePendingQuestion?: () => void;
  onClose: () => void;
}

export function AiAnalystPanel({
  open,
  adm4Code,
  selectedCell,
  whatIfActive,
  whatIfResult,
  pendingQuestion,
  onConsumePendingQuestion,
  onClose,
}: AiAnalystPanelProps) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [turns, loading]);

  async function submitQuestion(rawQuestion: string) {
    const question = rawQuestion.trim();
    if (!question || loading) return;

    setLoading(true);
    setInput("");

    try {
      const payload = {
        question,
        adm4: adm4Code,
        selectedCell: selectedCell
          ? {
              h3: selectedCell.h3,
              kel: selectedCell.kel,
              kec: selectedCell.kec,
              score: selectedCell.finalScore100,
              staticScore: selectedCell.staticScore01,
              historyScore: selectedCell.historyScore01,
              mlLrScore:
                typeof selectedCell.mlLrScore === "number" && Number.isFinite(selectedCell.mlLrScore)
                  ? selectedCell.mlLrScore
                  : undefined,
              mlRfScore:
                typeof selectedCell.mlRfScore === "number" && Number.isFinite(selectedCell.mlRfScore)
                  ? selectedCell.mlRfScore
                  : undefined,
              elevationM: selectedCell.phys.elevationM,
              handM: selectedCell.phys.handM,
              distRiverM: selectedCell.phys.distRiverM,
              kelEventsTotal: selectedCell.phys.kelEventsTotal,
            }
          : null,
        whatIf:
          whatIfActive && whatIfResult
            ? {
                rainMmHour: whatIfResult.params.rainMmHour,
                tideSurgeM: whatIfResult.params.tideSurgeM,
                drainageReductionPct: whatIfResult.params.drainageReductionPct,
                impactedCells: whatIfResult.impactedCells,
                baselineImpactedCells: whatIfResult.baselineImpactedCells,
                estimatedAreaKm2: whatIfResult.estimatedAreaKm2,
                topKelurahan: whatIfResult.topKelurahan.map((k) => `${k.kel} (${k.cells} sel)`),
              }
            : null,
      };

      const resp = await fetch("/api/ai-analyst", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await resp.json().catch(() => null)) as {
        answer?: string;
        error?: string;
        mode?: "gemini" | "deterministic-grounded" | "refused-offtopic";
        model?: string;
        citations?: string[];
      } | null;

      if (!resp.ok || !data?.answer) {
        setTurns((prev) => [
          ...prev,
          {
            id: `${Date.now()}`,
            question,
            answer:
              data?.error ||
              "AI Analis sedang tidak dapat dijangkau. Coba ulangi beberapa detik lagi.",
            mode: "error",
            model: "error",
            citations: [],
          },
        ]);
      } else {
        setTurns((prev) => [
          ...prev,
          {
            id: `${Date.now()}`,
            question,
            answer: data.answer as string,
            mode: data.mode ?? "deterministic-grounded",
            model: data.model ?? "grounded-data-engine",
            citations: data.citations ?? [],
          },
        ]);
      }
    } catch {
      setTurns((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          question,
          answer: "Koneksi gagal saat menghubungi /api/ai-analyst.",
          mode: "error",
          model: "offline",
          citations: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  const lastPendingRef = useRef<string | null>(null);
  useEffect(() => {
    if (!pendingQuestion) {
      lastPendingRef.current = null;
      return;
    }
    if (!open || lastPendingRef.current === pendingQuestion) return;
    lastPendingRef.current = pendingQuestion;
    onConsumePendingQuestion?.();
    void submitQuestion(pendingQuestion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pendingQuestion]);

  if (!open) return null;

  return (
    <aside
      role="dialog"
      aria-label="Panel Tanya AI Analis Risiko Banjir"
      className="pointer-events-auto fixed inset-x-3 bottom-[80px] z-30 flex max-h-[74dvh] flex-col overflow-hidden rounded-2xl bg-[#FAF8F3] shadow-[0_14px_38px_rgba(14,34,80,0.36)] ring-1 ring-[#16326E]/20 sm:inset-x-auto sm:right-4 sm:w-[408px] md:bottom-4 md:max-h-[84dvh]"
    >
      {/* Header Navy */}
      <div className="flex items-center justify-between gap-2 bg-[#16326E] px-3.5 py-2.5 text-white">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F0A818] text-[#0E2250]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-editorial truncate text-base font-bold leading-tight text-white">
              Tanya AI Analis
            </h2>
            <p className="truncate text-[10px] font-medium text-blue-100">
              Grounded 100% pada KPI, ML H3 &amp; BMKG Live
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel Tanya AI Analis"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white transition hover:bg-white/25"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Konteks aktif yang di-grounding */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#16326E]/10 bg-[#EEF4FB] px-3 py-2 text-[10px] font-bold text-[#16326E]">
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 ring-1 ring-[#16326E]/12">
          <Database className="h-3 w-3 text-[#0E4A2E]" aria-hidden="true" />
          67 Medan · 2.269 H3 · 3 Model ML
        </span>
        {selectedCell ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF8E6] px-2 py-0.5 text-[#7C2D12] ring-1 ring-[#F0A818]/60">
            Sel: {selectedCell.kel} ({selectedCell.finalScore100.toFixed(1)})
          </span>
        ) : null}
        {whatIfActive && whatIfResult ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF6F0] px-2 py-0.5 text-[#0E4A2E] ring-1 ring-[#0E4A2E]/25">
            What-If: {whatIfResult.params.rainMmHour}mm/j · {whatIfResult.impactedCells} sel
          </span>
        ) : null}
      </div>

      {/* Area percakapan & 4 tombol 1-tap juri */}
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3">
        {turns.length === 0 ? (
          <div className="rounded-xl bg-white p-3 text-xs leading-relaxed text-slate-700 ring-1 ring-[#16326E]/10">
            <p className="font-bold text-[#16326E]">
              Pilih 1 pertanyaan cepat atau ketik pertanyaan analisis banjir Medan:
            </p>
            <p className="mt-1 text-[11px] text-slate-600">
              Setiap jawaban dikunci pada data terbuka (BPBD, BNPB/DIBI, BMKG, Open-Meteo, Copernicus DEM 30 m, dan benchmark 3 model ML). Topik di luar data banjir akan ditolak.
            </p>
          </div>
        ) : null}

        {/* 4 Tombol Pertanyaan Cepat (1-tap) */}
        <div className="grid grid-cols-1 gap-1.5">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => submitQuestion(prompt)}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-left text-xs font-bold text-[#16326E] ring-1 ring-[#16326E]/15 transition hover:bg-[#EEF4FB] disabled:opacity-60"
            >
              <span>{prompt}</span>
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
            </button>
          ))}
        </div>

        {/* Riwayat jawaban */}
        {turns.map((turn) => (
          <div key={turn.id} className="space-y-2">
            <div className="ml-6 rounded-2xl rounded-tr-sm bg-[#16326E] px-3 py-2 text-xs font-semibold text-white">
              {turn.question}
            </div>
            <div className="rounded-2xl rounded-tl-sm bg-white p-3 text-xs leading-relaxed text-slate-800 shadow-xs ring-1 ring-[#16326E]/12">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#0E4A2E]">
                  <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  {turn.mode === "gemini"
                    ? `Gemini API (${turn.model})`
                    : turn.mode === "refused-offtopic"
                      ? "Guardrail Topik Banjir"
                      : turn.mode === "error"
                        ? "Pemberitahuan"
                        : "Mesin Data Terverifikasi"}
                </span>
              </div>
              <div className="whitespace-pre-line text-xs leading-relaxed text-slate-800">
                {turn.answer}
              </div>
              {turn.citations.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-100 pt-2">
                  {turn.citations.map((cit) => (
                    <span
                      key={cit}
                      className="rounded-full bg-[#EEF4FB] px-2 py-0.5 text-[9.5px] font-semibold text-[#16326E]"
                    >
                      {cit}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ))}

        {loading ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl bg-white px-3 py-2.5 text-xs font-semibold text-[#16326E] ring-1 ring-[#16326E]/12"
          >
            Menyusun analisis grounded dari data banjir &amp; metrik ML...
          </div>
        ) : null}
      </div>

      {/* Form Input + Label Disclaimer Wajib */}
      <div className="border-t border-[#16326E]/12 bg-white p-2.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(input);
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={320}
            placeholder="Tanya soal kelurahan, ML, rob, atau BPBD..."
            aria-label="Pertanyaan untuk AI Analis Banjir Medan"
            className="min-h-11 flex-1 rounded-xl border border-[#16326E]/20 bg-[#FAF8F3] px-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-[#16326E] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || input.trim().length < 3}
            aria-label="Kirim pertanyaan ke AI Analis"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#16326E] text-white transition hover:bg-[#0E2250] disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        <p className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-[#7C2D12]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
          <span>{MANDATORY_LABEL}</span>
        </p>
      </div>
    </aside>
  );
}
