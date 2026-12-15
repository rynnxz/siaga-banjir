"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Database,
  Info,
  KeyRound,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import type { SelectedH3CellScore } from "@/components/map/ScoreExplanationSheet";
import {
  FLOOD_CATEGORY_META,
  REGION_SCOPE_META,
  type FloodRiskCategory,
  type RiskRegionScope,
  type WhatIfSimulationResult,
} from "@/lib/map/whatIfSimulator";

const QUICK_PROMPTS = [
  "Kelurahan mana paling prioritas pra-Oktober?",
  "Analisis titik banjir Depan Unimed & Deli Serdang",
  "Bandingkan risiko DAS Deli vs rob Belawan",
  "Jelaskan performa model ML & batasannya",
] as const;

const MANDATORY_LABEL =
  "Analisis AI berbasis data terbuka · indikatif, bukan peringatan resmi";

export interface AiKeyStatusPayload {
  geminiConfigured: boolean;
  configuredModel: string;
  activeProviderLabel: string;
  localFallbackLabel: string;
  envHint: string;
}

interface ChatTurn {
  id: string;
  question: string;
  answer: string;
  mode: "gemini" | "deterministic-grounded" | "refused-offtopic" | "error";
  model: string;
  fallbackReason?: string | null;
  citations: string[];
}

interface AiAnalystPanelProps {
  open: boolean;
  adm4Code: string;
  regionScope: RiskRegionScope;
  floodCategory: FloodRiskCategory;
  aiStatus: AiKeyStatusPayload | null;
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
  regionScope,
  floodCategory,
  aiStatus,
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
  const [showKeyPopup, setShowKeyPopup] = useState(false);
  const [dismissedMissingPopup, setDismissedMissingPopup] = useState(false);
  const [forceLocalMode, setForceLocalMode] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const geminiConfigured = aiStatus?.geminiConfigured ?? false;

  // Tampilkan pop-up pembeda otomatis saat panel AI dibuka dan kunci Gemini server belum terpasang
  useEffect(() => {
    if (!open || !aiStatus) return;
    if (!aiStatus.geminiConfigured && !dismissedMissingPopup) {
      queueMicrotask(() => setShowKeyPopup(true));
    }
  }, [open, aiStatus, dismissedMissingPopup]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showKeyPopup) {
          setShowKeyPopup(false);
          setDismissedMissingPopup(true);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, showKeyPopup]);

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
        regionScope,
        floodCategory,
        forceLocalMode: geminiConfigured ? forceLocalMode : false,
        selectedCell: selectedCell
          ? {
              h3: selectedCell.h3,
              kel: selectedCell.kel,
              kec: selectedCell.kec,
              kab: selectedCell.kab,
              cat: selectedCell.cat,
              res: selectedCell.res,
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
                scope: whatIfResult.scope,
                category: whatIfResult.category,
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
        fallbackReason?: string | null;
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
            fallbackReason: data.fallbackReason ?? null,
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

  const isLiveGeminiSelected = geminiConfigured && !forceLocalMode;

  return (
    <>
      <aside
        role="dialog"
        aria-label="Panel Tanya AI Analis Risiko Banjir"
        className="pointer-events-auto fixed inset-x-3 bottom-[calc(86px+env(safe-area-inset-bottom))] z-30 flex max-h-[calc(100dvh-244px)] flex-col overflow-hidden rounded-2xl bg-[#F3F6F5] shadow-[0_14px_38px_rgba(11,35,40,0.36)] ring-1 ring-[#0F2E35]/20 sm:inset-x-auto sm:right-4 sm:w-[416px] sm:max-h-[calc(100dvh-248px)] md:bottom-4 md:max-h-[calc(100dvh-168px)]"
      >
        {/* Header Navy dengan Pembeda Status API Key Gemini */}
        <div
          className={`flex items-center justify-between gap-2 px-3.5 py-2.5 text-white ${
            isLiveGeminiSelected ? "bg-[#0F5257]" : "bg-[#0F2E35]"
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                isLiveGeminiSelected
                  ? "bg-emerald-300 text-[#0F5257]"
                  : "bg-[#F26B1D] text-[#0B2328]"
              }`}
            >
              {isLiveGeminiSelected ? (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              ) : (
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-editorial truncate text-base font-bold leading-tight text-white">
                  Tanya AI Analis
                </h2>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider ${
                    isLiveGeminiSelected
                      ? "bg-emerald-300 text-[#0F5257]"
                      : "bg-[#F26B1D] text-[#0B2328]"
                  }`}
                >
                  {isLiveGeminiSelected ? "Gemini Live" : "Mode Lokal"}
                </span>
              </div>
              <p className="truncate text-[10px] font-medium text-white/85">
                {isLiveGeminiSelected
                  ? `API Key Gemini aktif (${aiStatus?.configuredModel ?? "gemini"}) · Grounded`
                  : "Tanpa API Key Gemini · Mesin Data Deterministik"}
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

        {/* Strip Pembeda Jelas: Sebelum vs Sesudah Pasang API Key Gemini */}
        <div
          className={`flex flex-wrap items-center justify-between gap-1.5 border-b px-3 py-2 text-[10.5px] font-bold ${
            isLiveGeminiSelected
              ? "border-emerald-200 bg-[#E4F1EE] text-[#0F5257]"
              : "border-[#F26B1D]/45 bg-[#FFF0E6] text-[#7A2A0C]"
          }`}
        >
          <span className="flex items-center gap-1.5">
            {isLiveGeminiSelected ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
            ) : (
              <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#B8460E]" aria-hidden="true" />
            )}
            <span>
              {geminiConfigured
                ? forceLocalMode
                  ? "Pratinjau Mode Lokal (Key Terpasang)"
                  : "Gemini API Key Terpasang · Penalaran AI Live"
                : "API Key Gemini Belum Terpasang"}
            </span>
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            {geminiConfigured ? (
              <button
                type="button"
                onClick={() => setForceLocalMode((v) => !v)}
                className="min-h-9 rounded-lg bg-white px-2.5 py-1 text-[10px] font-extrabold text-[#0F2E35] ring-1 ring-[#0F2E35]/20 hover:bg-[#E7EFEE]"
              >
                {forceLocalMode ? "Aktifkan Gemini Live" : "Bandingkan Lokal"}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setShowKeyPopup(true)}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[10px] font-extrabold text-[#0F2E35] ring-1 ring-[#0F2E35]/20 hover:bg-[#E7EFEE]"
            >
              <Info className="h-3 w-3" aria-hidden="true" />
              <span>Beda Mode</span>
            </button>
          </div>
        </div>

        {/* Konteks aktif yang di-grounding */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#0F2E35]/10 bg-[#E7EFEE] px-3 py-1.5 text-[10px] font-bold text-[#0F2E35]">
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 ring-1 ring-[#0F2E35]/12">
            <Database className="h-3 w-3 text-[#0F5257]" aria-hidden="true" />
            {REGION_SCOPE_META[regionScope].shortLabel} · {FLOOD_CATEGORY_META[floodCategory].shortLabel}
          </span>
          {selectedCell ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF0E6] px-2 py-0.5 text-[#7A2A0C] ring-1 ring-[#F26B1D]/60">
              Sel: {selectedCell.kel} ({selectedCell.finalScore100.toFixed(1)})
            </span>
          ) : null}
          {whatIfActive && whatIfResult ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E4F1EE] px-2 py-0.5 text-[#0F5257] ring-1 ring-[#0F5257]/25">
              What-If: {whatIfResult.params.rainMmHour}mm/j · {whatIfResult.impactedCells} sel
            </span>
          ) : null}
        </div>

        {/* Area percakapan & 4 tombol 1-tap juri */}
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3">
          {turns.length === 0 ? (
            <div className="rounded-xl bg-white p-3 text-xs leading-relaxed text-slate-700 ring-1 ring-[#0F2E35]/10">
              <p className="font-bold text-[#0F2E35]">
                Pilih 1 pertanyaan cepat atau ketik pertanyaan analisis banjir Sumut &amp; Medan:
              </p>
              <p className="mt-1 text-[11px] text-slate-600">
                Jawaban dikunci pada 296 kejadian banjir terverifikasi lintas 33/33 Kab/Kota Sumut (termasuk Depan Unimed / Deli Serdang), 582 poligon kelurahan resmi BNPB, 24 koridor jalan OSM, grid H3 Copernicus DEM 30 m, 3 model ML, dan BMKG Live.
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
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-left text-xs font-bold text-[#0F2E35] ring-1 ring-[#0F2E35]/15 transition hover:bg-[#E7EFEE] disabled:opacity-60"
              >
                <span>{prompt}</span>
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#B8460E]" aria-hidden="true" />
              </button>
            ))}
          </div>

          {/* Riwayat jawaban dengan visual berbeda jelas antara Gemini Live vs Mode Lokal */}
          {turns.map((turn) => {
            const isGeminiAnswer = turn.mode === "gemini";
            return (
              <div key={turn.id} className="space-y-2">
                <div className="ml-6 rounded-2xl rounded-tr-sm bg-[#0F2E35] px-3 py-2 text-xs font-semibold text-white">
                  {turn.question}
                </div>
                <div
                  className={`rounded-2xl rounded-tl-sm p-3 text-xs leading-relaxed text-slate-800 shadow-xs ring-1 ${
                    isGeminiAnswer
                      ? "bg-[#F4FBF6] ring-emerald-400/60"
                      : "bg-white ring-[#0F2E35]/15"
                  }`}
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                        isGeminiAnswer
                          ? "bg-[#0F5257] text-white"
                          : turn.mode === "refused-offtopic"
                            ? "bg-red-100 text-red-900"
                            : "bg-[#FFF0E6] text-[#7A2A0C] ring-1 ring-[#F26B1D]/50"
                      }`}
                    >
                      {isGeminiAnswer ? (
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Bot className="h-3 w-3" aria-hidden="true" />
                      )}
                      {isGeminiAnswer
                        ? `Gemini AI Live (${turn.model})`
                        : turn.mode === "refused-offtopic"
                          ? "Guardrail Topik Banjir"
                          : turn.mode === "error"
                            ? "Pemberitahuan"
                            : geminiConfigured
                              ? forceLocalMode
                                ? "Mode Lokal · Perbandingan"
                                : "Fallback Lokal · Gangguan API"
                              : "Mode Lokal · Tanpa Gemini Key"}
                    </span>
                    {turn.fallbackReason && !isGeminiAnswer ? (
                      <span className="text-[9.5px] font-semibold text-slate-500">
                        {turn.fallbackReason}
                      </span>
                    ) : null}
                  </div>
                  <div className="whitespace-pre-line text-xs leading-relaxed text-slate-800">
                    {turn.answer}
                  </div>
                  {turn.citations.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-200/70 pt-2">
                      {turn.citations.map((cit) => (
                        <span
                          key={cit}
                          className="rounded-full bg-[#E7EFEE] px-2 py-0.5 text-[9.5px] font-semibold text-[#0F2E35]"
                        >
                          {cit}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}

          {loading ? (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl bg-white px-3 py-2.5 text-xs font-semibold text-[#0F2E35] ring-1 ring-[#0F2E35]/12"
            >
              {isLiveGeminiSelected
                ? "Menghubungi Gemini AI Live dengan data banjir Sumut terverifikasi..."
                : "Menyusun analisis lokal deterministik dari data banjir & metrik ML..."}
            </div>
          ) : null}
        </div>

        {/* Form Input + Label Disclaimer Wajib */}
        <div className="border-t border-[#0F2E35]/12 bg-white p-2.5">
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
              placeholder="Tanya soal Unimed, Deli Serdang, Medan, ML, rob..."
              aria-label="Pertanyaan untuk AI Analis Banjir Sumatera Utara"
              className="min-h-11 flex-1 rounded-xl border border-[#0F2E35]/20 bg-[#F3F6F5] px-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-[#0F2E35] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || input.trim().length < 3}
              aria-label="Kirim pertanyaan ke AI Analis"
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white transition disabled:opacity-50 ${
                isLiveGeminiSelected
                  ? "bg-[#0F5257] hover:bg-[#08393D]"
                  : "bg-[#0F2E35] hover:bg-[#0B2328]"
              }`}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <p className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-[#7A2A0C]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B8460E]" aria-hidden="true" />
            <span>{MANDATORY_LABEL}</span>
          </p>
        </div>
      </aside>

      {/* Pop-up Pembeda Status API Key Gemini (Otomatis muncul bila belum ada API Key, atau saat klik Beda Mode) */}
      {showKeyPopup ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="gemini-key-popup-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2328]/55 p-3 sm:p-4"
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-[#F3F6F5] p-4 shadow-2xl ring-1 ring-[#0F2E35]/20 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    geminiConfigured
                      ? "bg-[#0F5257] text-emerald-200"
                      : "bg-[#FFF0E6] text-[#B8460E] ring-1 ring-[#F26B1D]/60"
                  }`}
                >
                  {geminiConfigured ? (
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <KeyRound className="h-5 w-5" aria-hidden="true" />
                  )}
                </span>
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                    Status Integrasi Gemini AI
                  </p>
                  <h3
                    id="gemini-key-popup-title"
                    className="font-editorial text-lg font-bold text-[#0F2E35]"
                  >
                    {geminiConfigured
                      ? "API Key Gemini Sudah Terpasang"
                      : "API Key Gemini Belum Terpasang"}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowKeyPopup(false);
                  setDismissedMissingPopup(true);
                }}
                aria-label="Tutup pop-up status API Key Gemini"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-700">
              {geminiConfigured
                ? `Server mendeteksi API Key Gemini aktif (model ${aiStatus?.configuredModel ?? "gemini-4-hydrogen"}). Panel Tanya AI kini menjalankan penalaran generatif real-time yang tetap dikunci 100% pada data terbuka Sumut.`
                : "Saat ini variabel API Key Gemini di server belum terdeteksi. Fitur Tanya AI tetap dapat dipakai menggunakan Mode Analitik Lokal Deterministik berbasis data terverifikasi tanpa biaya."}
            </p>

            {/* Kartu Perbandingan Sebelum vs Sesudah Pasang API Key */}
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div
                className={`rounded-xl p-3 text-[11px] ring-1 ${
                  !geminiConfigured
                    ? "bg-[#FFF0E6] ring-[#F26B1D]"
                    : "bg-white ring-slate-200"
                }`}
              >
                <p className="font-extrabold text-[#7A2A0C]">
                  Sebelum Pasang Key {!geminiConfigured ? "(Aktif)" : ""}
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-700">
                  <li>Badge amber: Mode Lokal</li>
                  <li>Ringkasan deterministik terstruktur</li>
                  <li>Gratis &amp; berjalan offline tanpa kuota AI</li>
                </ul>
              </div>

              <div
                className={`rounded-xl p-3 text-[11px] ring-1 ${
                  geminiConfigured
                    ? "bg-[#E4F1EE] ring-[#0F5257]"
                    : "bg-white ring-slate-200"
                }`}
              >
                <p className="font-extrabold text-[#0F5257]">
                  Setelah Pasang Key {geminiConfigured ? "(Aktif)" : ""}
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-700">
                  <li>Badge hijau: Gemini AI Live</li>
                  <li>Penalaran bebas multi-konteks H3 + What-If</li>
                  <li>Rekomendasi adaptif berbasis JSON riil</li>
                </ul>
              </div>
            </div>

            {!geminiConfigured ? (
              <div className="mt-3 rounded-xl bg-white p-2.5 text-[11px] text-slate-700 ring-1 ring-[#0F2E35]/12">
                <span className="font-bold text-[#0F2E35]">Cara mengaktifkan:</span>{" "}
                {aiStatus?.envHint ??
                  "Tambahkan API Key Gemini di Vercel Environment Variables atau .env.local lalu muat ulang server."}
              </div>
            ) : null}

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowKeyPopup(false);
                  setDismissedMissingPopup(true);
                }}
                className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-xs font-extrabold text-white ${
                  geminiConfigured
                    ? "bg-[#0F5257] hover:bg-[#08393D]"
                    : "bg-[#0F2E35] hover:bg-[#0B2328]"
                }`}
              >
                {geminiConfigured ? "Siap, Lanjut dengan Gemini Live" : "Mengerti, Lanjut Mode Lokal"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
