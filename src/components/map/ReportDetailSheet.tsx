"use client";

import { useState } from "react";
import Image from "next/image";
import {
  CheckCircle2,
  Compass,
  Droplets,
  Flag,
  Layers,
  MapPin,
  Ruler,
  ThumbsUp,
  X,
} from "lucide-react";
import { DEPTH_CLASSES } from "@/lib/map/style";
import { sanitizeImageUrl } from "@/lib/map/markerDom";
import type { FloodMarkerItem } from "@/lib/mockReports";
import { SourceChip } from "@/components/layout/SourceChip";
import { AttributionFooter } from "@/components/layout/AttributionFooter";
import { getOrCreateAnonDeviceId } from "@/lib/deviceId";

export interface DetailMarkerItem extends FloodMarkerItem {
  confirms?: number;
  photoGeoOk?: boolean | null;
  isLiveReport?: boolean;
}

interface ReportDetailSheetProps {
  item: DetailMarkerItem;
  mode: "3d" | "2d";
  onClose: () => void;
  onFocus3D: (item: DetailMarkerItem) => void;
  onVoteUpdated?: (
    reportId: string,
    patch: { status?: "active" | "receded"; confirms?: number }
  ) => void;
}

export function ReportDetailSheet({
  item,
  mode,
  onClose,
  onFocus3D,
  onVoteUpdated,
}: ReportDetailSheetProps) {
  const [voting, setVoting] = useState<string | null>(null);
  const [voteFeedback, setVoteFeedback] = useState<string | null>(null);

  const depthInfo = DEPTH_CLASSES[item.depthClass];
  const kindLabel =
    item.kind === "polygon"
      ? "Area genangan"
      : item.kind === "line"
        ? "Koridor jalan"
        : "Titik genangan";

  async function handleVote(voteType: "confirm" | "receded" | "abuse") {
    if (!item.isLiveReport) return;
    setVoting(voteType);
    setVoteFeedback(null);
    try {
      const resp = await fetch(`/api/reports/${encodeURIComponent(item.id)}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voteType,
          clientDeviceId: getOrCreateAnonDeviceId(),
        }),
      });
      const data = (await resp.json()) as {
        error?: string;
        report?: { status: "active" | "receded"; confirms: number };
      };
      if (!resp.ok) {
        setVoteFeedback(data.error ?? "Gagal mengirim suara.");
        return;
      }
      if (data.report && onVoteUpdated) {
        onVoteUpdated(item.id, data.report);
      }
      setVoteFeedback(
        voteType === "confirm"
          ? "Terima kasih! Konfirmasimu tercatat."
          : voteType === "receded"
            ? "Status diperbarui menjadi sudah surut."
            : "Laporan penyalahgunaan dikirim untuk ditinjau."
      );
    } catch {
      setVoteFeedback("Koneksi gagal saat mengirim verifikasi.");
    } finally {
      setVoting(null);
    }
  }

  return (
    <aside
      aria-label={`Detail titik banjir ${item.title}`}
      className="pointer-events-auto flex w-full max-w-[520px] flex-col gap-1.5 md:w-[376px] md:max-w-[376px]"
    >
      <div className="overflow-hidden rounded-2xl bg-white/97 shadow-[0_14px_34px_rgba(15,40,90,0.34)] ring-1 ring-[#1E3A8A]/15 backdrop-blur-md">
        <div className="flex justify-center pt-2 md:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-slate-300" />
        </div>

        <div className="p-3.5 sm:p-4">
          <div className="flex items-start gap-3">
            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl ring-2 ring-[#1E3A8A]/15">
              <Image
                src={sanitizeImageUrl(item.photoDataUri)}
                alt={`Foto lokasi ${item.title}`}
                fill
                unoptimized
                className="object-cover"
              />
              <span className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#0E4A2E] text-[10px] font-bold text-white ring-1 ring-white">
                {item.order}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold"
                      style={{
                        backgroundColor: depthInfo.color,
                        color: item.depthClass >= 3 ? "#FFFFFF" : "#0F172A",
                      }}
                    >
                      {depthInfo.label} (~{Math.round(depthInfo.meters * 100)} cm)
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        item.status === "active"
                          ? "bg-red-100 text-red-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {item.status === "active" ? "Aktif" : "Surut"}
                    </span>
                    {item.isPreviewSample ? (
                      <span className="rounded-full bg-[#FFF8E6] px-2 py-0.5 text-[10px] font-bold text-[#7C2D12] ring-1 ring-[#F0A818]/50">
                        Template Siap DB
                      </span>
                    ) : null}
                    {item.photoGeoOk && !item.isPreviewSample ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#0E4A2E] px-2 py-0.5 text-[10px] font-bold text-white">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>Lokasi cocok</span>
                      </span>
                    ) : null}
                  </div>
                  <h2 className="mt-1 truncate text-base font-bold text-slate-900">
                    {item.title}{" "}
                    <span className="font-editorial font-medium italic text-[#1E3A8A]">
                      {item.subtitleItalic}
                    </span>
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup kartu detail"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-[#1E3A8A]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-600">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0E4A2E]" aria-hidden="true" />
                <span className="truncate">
                  {item.kelurahan
                    ? `Kel. ${item.kelurahan}, Kec. ${item.kecamatan}`
                    : item.kecamatan}
                </span>
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[#EAF3FB]/80 p-2.5 text-xs">
            <div className="flex items-center gap-1.5 text-slate-700">
              <Layers className="h-3.5 w-3.5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
              <span className="truncate font-medium">{kindLabel}</span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-700">
              <Ruler className="h-3.5 w-3.5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
              <span className="truncate font-semibold text-[#1E3A8A]">
                {item.lengthM
                  ? `± ${item.lengthM} m`
                  : item.areaM2
                    ? `± ${item.areaM2.toLocaleString("id-ID")} m²${
                        item.affectedBuildingsEst
                          ? ` (~${item.affectedBuildingsEst} bgn)`
                          : ""
                      }`
                    : "Titik lokal"}
              </span>
            </div>
          </div>

          <p className="mt-2.5 text-xs leading-relaxed text-slate-700">
            {item.note}
          </p>

          {item.kind !== "point" ? (
            <p className="mt-1.5 text-[11px] font-medium text-[#1E3A8A]">
              Catatan 3D: tinggi blok biru = kedalaman × 8 (skala vertikal dilebihkan agar terbaca di antara bangunan).
            </p>
          ) : null}

          {item.isLiveReport ? (
            <div className="mt-3 space-y-2 border-t border-slate-200 pt-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={voting !== null}
                  onClick={() => handleVote("confirm")}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#0E4A2E] px-2.5 text-xs font-bold text-white hover:bg-[#0b3c25] disabled:opacity-60"
                >
                  <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Saya juga lihat ({item.confirms ?? 0})</span>
                </button>
                <button
                  type="button"
                  disabled={voting !== null || item.status === "receded"}
                  onClick={() => handleVote("receded")}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#EAF3FB] px-2.5 text-xs font-bold text-[#1E3A8A] hover:bg-[#dcebfa] disabled:opacity-60"
                >
                  <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.status === "receded" ? "Sudah surut" : "Tandai surut"}</span>
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                {voteFeedback ? (
                  <span role="status" className="text-[11px] font-semibold text-[#0E4A2E]">
                    {voteFeedback}
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-600">
                    Aktif otomatis maks. 24 jam
                  </span>
                )}
                <button
                  type="button"
                  disabled={voting !== null}
                  onClick={() => handleVote("abuse")}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 underline-offset-2 hover:underline"
                >
                  <Flag className="h-3 w-3" aria-hidden="true" />
                  <span>Laporkan penyalahgunaan</span>
                </button>
              </div>
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <SourceChip
              sourceName={item.sourceName}
              dateLabel={item.sourceDate}
              confidence={item.confidence}
              sourceUrl={item.sourceUrl}
            />

            {mode === "2d" ? (
              <button
                type="button"
                onClick={() => onFocus3D(item)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#152b69] focus-visible:outline-2 focus-visible:outline-[#F0A818]"
              >
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lihat 3D</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex justify-end md:hidden">
        <AttributionFooter compact />
      </div>
    </aside>
  );
}
