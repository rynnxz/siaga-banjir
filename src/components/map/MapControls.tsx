"use client";

import Link from "next/link";
import { AlertTriangle, ChevronRight } from "lucide-react";
import {
  KelurahanQuickJump,
  type KelurahanJumpTarget,
} from "@/components/map/KelurahanQuickJump";

interface MapControlsProps {
  onJumpKelurahan: (target: KelurahanJumpTarget) => void;
  alertBanner?: {
    isAlert: boolean;
    headline: string;
    href: string;
  };
}

export function MapControls({ onJumpKelurahan, alertBanner }: MapControlsProps) {
  return (
    <div className="pointer-events-none flex flex-col items-start gap-2">
      <KelurahanQuickJump onSelect={onJumpKelurahan} />

      {/* Chip peringatan dini 1 baris yang tenang — hanya tampil saat BMKG mengeluarkan nowcast aktif */}
      {alertBanner?.isAlert ? (
        <Link
          href={alertBanner.href}
          className="pointer-events-auto inline-flex max-w-[290px] items-center gap-1.5 rounded-full bg-[#FFF8E6]/96 px-3 py-1.5 text-[11px] font-bold text-[#7C2D12] shadow-md ring-1 ring-[#F0A818] backdrop-blur-xs transition hover:bg-[#fef0c7] sm:max-w-[330px]"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
          <span className="truncate">{alertBanner.headline}</span>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}
