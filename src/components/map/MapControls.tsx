"use client";

import {
  KelurahanQuickJump,
  type KelurahanJumpTarget,
} from "@/components/map/KelurahanQuickJump";
import { TornBanner } from "@/components/map/TornBanner";

interface MapControlsProps {
  onJumpKelurahan: (target: KelurahanJumpTarget) => void;
  onOpenWeather: () => void;
  alertBanner?: {
    isAlert: boolean;
    headline: string;
    subline?: string;
    href?: string;
  };
}

export function MapControls({
  onJumpKelurahan,
  onOpenWeather,
  alertBanner,
}: MapControlsProps) {
  return (
    <div className="pointer-events-none flex flex-col items-start gap-2">
      <KelurahanQuickJump onSelect={onJumpKelurahan} />

      {/* Sobekan kertas tipis tampil kondisional HANYA saat ada nowcast/peringatan dini aktif */}
      {alertBanner?.isAlert ? (
        <TornBanner
          headline={alertBanner.headline}
          subline={alertBanner.subline || "NOWCAST BMKG"}
          onClick={onOpenWeather}
        />
      ) : null}
    </div>
  );
}
