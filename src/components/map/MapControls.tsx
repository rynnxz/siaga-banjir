"use client";

import { LocateFixed, Scan } from "lucide-react";
import { MascotLogo } from "@/components/brand/MascotLogo";
import {
  KelurahanQuickJump,
  type KelurahanJumpTarget,
} from "@/components/map/KelurahanQuickJump";

interface MapControlsProps {
  mode: "3d" | "2d";
  onToggleMode: () => void;
  onFitAll: () => void;
  onLocateUser: () => void;
  onJumpKelurahan: (target: KelurahanJumpTarget) => void;
  locating: boolean;
}

export function MapControls({
  mode,
  onToggleMode,
  onFitAll,
  onLocateUser,
  onJumpKelurahan,
  locating,
}: MapControlsProps) {
  // Teks tombol menunjukkan mode tujuan ("2D" saat di 3D, "3D" saat di 2D).
  const targetModeLabel = mode === "3d" ? "2D" : "3D";

  return (
    <div className="pointer-events-none flex w-full items-start justify-between gap-2">
      {/* Kartu logo maskot Si Deli (tampil di mobile & tablet; di desktop lg sudah tampil penuh di sidebar) */}
      <div className="pointer-events-auto flex h-12 items-center gap-2 rounded-2xl bg-white/95 px-2.5 shadow-[0_6px_18px_rgba(15,40,90,0.2)] ring-1 ring-[#16326E]/10 sm:h-14 sm:px-3 lg:sr-only">
        <MascotLogo size="sm" />
        <h1 className="flex flex-col leading-[1.04]">
          <span className="text-[10px] font-extrabold tracking-[0.12em] text-[#16326E] uppercase sm:text-[11px]">
            PETA BANJIR
          </span>
          <span className="text-[11px] font-black tracking-[0.06em] text-[#0E4A2E] uppercase sm:text-[12px]">
            MEDAN · SUMUT
          </span>
        </h1>
      </div>

      <div className="pointer-events-auto ml-auto flex items-center gap-1.5 sm:gap-2">
        <KelurahanQuickJump onSelect={onJumpKelurahan} />

        <button
          type="button"
          onClick={onFitAll}
          title="Fokuskan peta ke seluruh titik pantau Sumatera Utara"
          aria-label="Fokuskan ke semua titik banjir"
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/95 text-slate-900 shadow-[0_6px_18px_rgba(15,40,90,0.2)] ring-1 ring-[#16326E]/10 transition hover:bg-[#EEF4FB] active:scale-95 focus-visible:outline-2 focus-visible:outline-[#F0A818] sm:h-12 sm:w-12"
        >
          <Scan className="h-5 w-5 text-[#16326E]" strokeWidth={2.2} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleMode}
          title={`Beralih ke tampilan peta ${targetModeLabel}`}
          aria-label={`Ubah tampilan peta ke mode ${targetModeLabel}`}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/95 text-[15px] font-black tracking-tight text-[#16326E] shadow-[0_6px_18px_rgba(15,40,90,0.2)] ring-1 ring-[#16326E]/10 transition hover:bg-[#EEF4FB] active:scale-95 focus-visible:outline-2 focus-visible:outline-[#F0A818] sm:h-12 sm:w-12 sm:text-base"
        >
          {targetModeLabel}
        </button>

        <button
          type="button"
          onClick={onLocateUser}
          disabled={locating}
          title="Pusatkan peta ke lokasiku"
          aria-label="Pusatkan peta ke lokasiku"
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/95 text-slate-900 shadow-[0_6px_18px_rgba(15,40,90,0.2)] ring-1 ring-[#16326E]/10 transition hover:bg-[#EEF4FB] active:scale-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#F0A818] sm:h-12 sm:w-12"
        >
          <LocateFixed
            className={`h-5 w-5 ${locating ? "animate-spin text-[#1B67D1]" : "text-[#16326E]"}`}
            strokeWidth={2.2}
            aria-hidden="true"
          />
        </button>
      </div>
    </div>
  );
}
