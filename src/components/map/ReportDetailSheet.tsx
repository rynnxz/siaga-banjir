"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Compass,
  Droplets,
  Flag,
  Layers,
  MapPin,
  Ruler,
  Share2,
  ThumbsUp,
  X,
} from "lucide-react";
import { DEPTH_CLASSES } from "@/lib/map/style";
import { sanitizeImageUrl } from "@/lib/map/markerDom";
import type { FloodMarkerItem } from "@/lib/mockReports";
import { SourceChip } from "@/components/layout/SourceChip";
import { AttributionFooter } from "@/components/layout/AttributionFooter";
import { getOrCreateAnonDeviceId } from "@/lib/deviceId";
import { processReportPhoto } from "@/lib/photo";

export interface DetailMarkerItem extends FloodMarkerItem {
  confirms?: number;
  recededVotes?: number;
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
    patch: { status?: "active" | "receded"; confirms?: number; recededVotes?: number }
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
  const recededPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const depthInfo = DEPTH_CLASSES[item.depthClass];
  const isUnverified =
    !item.isPreviewSample && item.photoGeoOk !== true && (item.confirms ?? 0) === 0;
  const recededVotes = item.recededVotes ?? 0;
  const kindLabel =
    item.kind === "polygon"
      ? "Area genangan"
      : item.kind === "line"
        ? "Koridor jalan"
        : "Titik genangan";

  async function handleShareWhatsApp() {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://peta-banjir-medan.vercel.app";
    const deepLink = `${origin}/?lat=${item.coordinates[1].toFixed(5)}&lon=${item.coordinates[0].toFixed(5)}&label=${encodeURIComponent(item.title)}`;
    const statusLabel = item.status === "active" ? "Aktif" : "Surut";
    const shareText = `Info Peta Banjir Medan: ${item.title} (${depthInfo.label}, status ${statusLabel}). Cek lokasi 3D & foto: ${deepLink} (Indikatif, bukan peringatan resmi).`;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Peta Banjir Medan: ${item.title}`,
          text: shareText,
          url: deepLink,
        });
        return;
      } catch {
        // Fallback ke wa.me bila pengguna membatalkan atau browser menolak Web Share
      }
    }

    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  }

  async function handleVote(
    voteType: "confirm" | "receded" | "abuse",
    evidencePhoto?: { originalDataUrl: string; thumbDataUrl: string; phash: string }
  ) {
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
          ...(evidencePhoto ? { evidencePhoto } : {}),
        }),
      });
      const data = (await resp.json()) as {
        error?: string;
        report?: {
          status: "active" | "receded";
          confirms: number;
          recededVotes?: number;
          recededRequired?: number;
        };
      };
      if (!resp.ok) {
        setVoteFeedback(data.error ?? "Gagal mengirim suara.");
        return;
      }
      if (data.report && onVoteUpdated) {
        onVoteUpdated(item.id, data.report);
      }
      if (voteType === "confirm") {
        setVoteFeedback("Mantap, makasih ya! Laporan makin akurat.");
      } else if (voteType === "receded") {
        if (data.report?.status === "receded") {
          setVoteFeedback("Status diperbarui menjadi sudah surut.");
        } else {
          const count = data.report?.recededVotes ?? 1;
          const req = data.report?.recededRequired ?? 2;
          setVoteFeedback(
            `Suara surut tercatat (${count}/${req}). Butuh ${Math.max(1, req - count)} warga lagi atau foto bukti surut.`
          );
        }
      } else {
        setVoteFeedback("Laporan penyalahgunaan dikirim untuk ditinjau.");
      }
    } catch {
      setVoteFeedback("Koneksi gagal saat mengirim verifikasi.");
    } finally {
      setVoting(null);
    }
  }

  async function handleRecededEvidenceFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !item.isLiveReport) return;
    setVoting("receded-photo");
    setVoteFeedback(null);
    try {
      const processed = await processReportPhoto(file, item.coordinates);
      await handleVote("receded", {
        originalDataUrl: processed.originalDataUrl,
        thumbDataUrl: processed.thumbDataUrl,
        phash: processed.phash,
      });
    } catch (err) {
      setVoteFeedback(
        err instanceof Error ? err.message : "Gagal memproses foto bukti surut."
      );
      setVoting(null);
    }
  }

  return (
    <aside
      aria-label={`Detail titik banjir ${item.title}`}
      className="pointer-events-auto flex w-full max-w-[520px] flex-col gap-1.5 md:w-[376px] md:max-w-[376px]"
    >
      <div className="overflow-hidden rounded-2xl bg-[#FAF8F3] shadow-[0_14px_34px_rgba(15,40,90,0.34)] ring-1 ring-[#1E3A8A]/18">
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
                      <span className="rounded-full bg-[#FFF8E6] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-[#7C2D12] ring-1 ring-[#F0A818]/70">
                        CONTOH DATA RIWAYAT
                      </span>
                    ) : null}
                    {item.photoGeoOk && !item.isPreviewSample ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#0E4A2E] px-2 py-0.5 text-[10px] font-bold text-white">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>Lokasi cocok</span>
                      </span>
                    ) : null}
                    {isUnverified ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-950 ring-1 ring-amber-400/70">
                        <AlertCircle className="h-3 w-3" aria-hidden="true" />
                        <span>Belum terverifikasi</span>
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
            <details className="mt-1.5 text-[11px] text-[#1E3A8A]">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-full bg-[#EEF4FB] px-3 py-1 font-bold">
                Skala 3D ×8 ⓘ
              </summary>
              <p className="mt-1 rounded-lg bg-[#EEF4FB]/70 px-2.5 py-1.5 text-[10.5px] leading-snug text-slate-700">
                Tinggi blok biru = kedalaman × 8 (skala vertikal dilebihkan agar terbaca di antara bangunan).
              </p>
            </details>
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
                  <span>
                    {item.status === "receded"
                      ? "Sudah surut"
                      : recededVotes > 0
                        ? `Tandai surut (${recededVotes}/2)`
                        : "Tandai surut"}
                  </span>
                </button>
              </div>
              {item.status !== "receded" ? (
                <div className="flex items-center justify-between gap-2">
                  <input
                    ref={recededPhotoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleRecededEvidenceFile}
                    className="sr-only"
                    aria-label="Unggah foto bukti genangan sudah surut"
                  />
                  <button
                    type="button"
                    disabled={voting !== null}
                    onClick={() => recededPhotoInputRef.current?.click()}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-[#1E3A8A]/20 bg-[#FAF8F3] px-3 text-[11px] font-bold text-[#16326E] hover:bg-[#EEF4FB] disabled:opacity-60"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {voting === "receded-photo"
                        ? "Memproses foto bukti surut..."
                        : "Surut langsung dengan foto bukti (tanpa EXIF)"}
                    </span>
                  </button>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2">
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
                  className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-red-700 underline-offset-2 hover:bg-red-50 hover:underline"
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Laporkan</span>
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

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleShareWhatsApp()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0E4A2E] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#093621] focus-visible:outline-2 focus-visible:outline-[#F0A818]"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Bagikan WA</span>
              </button>

              {mode === "2d" ? (
                <button
                  type="button"
                  onClick={() => onFocus3D(item)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#1E3A8A] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#152b69] focus-visible:outline-2 focus-visible:outline-[#F0A818]"
                >
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Lihat 3D</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end md:hidden">
        <AttributionFooter compact />
      </div>
    </aside>
  );
}
