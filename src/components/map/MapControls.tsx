"use client";

import {
  KelurahanQuickJump,
  type KelurahanJumpTarget,
} from "@/components/map/KelurahanQuickJump";
import { PassportCard } from "@/components/map/PassportCard";
import { TornBanner } from "@/components/map/TornBanner";

interface MapControlsProps {
  onJumpKelurahan: (target: KelurahanJumpTarget) => void;
  passportEarnedCount: number;
  onOpenPassport: () => void;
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
  passportEarnedCount,
  onOpenPassport,
  onOpenWeather,
  alertBanner,
}: MapControlsProps) {
  return (
    <div className="pointer-events-none flex flex-col items-start gap-2.5">
      <KelurahanQuickJump onSelect={onJumpKelurahan} />

      {/* K-3: Sobekan kertas tipis tampil HANYA saat ada nowcast/peringatan dini aktif */}
      {alertBanner?.isAlert ? (
        <TornBanner
          headline={alertBanner.headline}
          subline={alertBanner.subline || "NOWCAST BMKG"}
          onClick={onOpenWeather}
        />
      ) : null}

      {/* K-3: Polaroid mini miring Paspor 0/6 khas delidesigndistrict.com */}
      <PassportCard
        earnedCount={passportEarnedCount}
        totalCount={6}
        onOpenPassport={onOpenPassport}
      />
    </div>
  );
}
