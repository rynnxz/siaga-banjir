"use client";

import Link from "next/link";
import { Camera } from "lucide-react";
import { AttributionFooter } from "@/components/layout/AttributionFooter";

interface BottomCtaBarProps {
  mode: "3d" | "2d";
  onOpenReport: () => void;
  statusText?: string;
}

export function BottomCtaBar({
  mode,
  onOpenReport,
  statusText,
}: BottomCtaBarProps) {
  const defaultStatus =
    mode === "3d"
      ? "Skor indikatif · blok 3D skala vertikal ×8 dilebihkan · Contoh uji Fase 1"
      : "Skor indikatif · mode 2D ringkas seluruh titik pantau Medan · Contoh uji Fase 1";

  return (
    <div className="pointer-events-none flex w-full flex-col items-center gap-2">
      <div className="pointer-events-auto flex w-full max-w-[520px] flex-col gap-2">
        {/* Strip status hijau tua tipis di atas dua tombol CTA (sesuai screenshot docs/ref/) */}
        <div
          role="status"
          className="rounded-xl bg-[#0E4A2E]/95 px-3.5 py-2 text-[11px] font-medium leading-snug text-[#F6EFE0] shadow-[0_6px_16px_rgba(10,35,24,0.32)] backdrop-blur-xs sm:text-xs"
        >
          {statusText ?? defaultStatus}
        </div>

        {/* Dua tombol CTA lebar sejajar: Kiri hijau tua · Kanan amber "Lapor Banjir" + ikon kamera */}
        <div className="grid grid-cols-2 gap-2">
          <Link
            href="/lencana"
            className="flex min-h-[52px] items-center justify-center rounded-2xl bg-[#0E4A2E] px-3 py-2.5 text-center text-[13px] font-bold leading-tight text-white shadow-[0_8px_18px_rgba(14,74,46,0.35)] transition hover:bg-[#0b3c25] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0A818] sm:text-sm"
          >
            Ayo laporkan banjir di sekitarmu
          </Link>

          <button
            type="button"
            onClick={onOpenReport}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#F0A818] px-3 py-2.5 text-center text-[14px] font-extrabold text-slate-950 shadow-[0_8px_18px_rgba(180,115,10,0.35)] transition hover:bg-[#e59b0c] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] sm:text-[15px]"
          >
            <span>Lapor Banjir</span>
            <Camera className="h-5 w-5 shrink-0" strokeWidth={2.3} aria-hidden="true" />
          </button>
        </div>

        {/* Atribusi pojok kanan tepat di atas bottom-nav pil biru */}
        <div className="flex justify-end">
          <AttributionFooter compact />
        </div>
      </div>
    </div>
  );
}
