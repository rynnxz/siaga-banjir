"use client";

interface MascotLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Logo resmi & maskot datar Peta Banjir Medan & Sumut:
 * Maskot tetes air ramah berhelm keselamatan kuning amber di dalam pin peta
 * berombak biru dengan siluet tiga atap Istana Maimun di belakangnya.
 */
export function MascotLogo({ size = "md", className = "" }: MascotLogoProps) {
  const dims =
    size === "sm"
      ? "h-9 w-9"
      : size === "lg"
        ? "h-14 w-14"
        : "h-11 w-11";

  return (
    <span
      className={`inline-flex ${dims} shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 ring-2 ring-[#1E3A8A]/25 ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/logo-siaga-medan.png"
        alt="Maskot Siaga Banjir Medan"
        width={64}
        height={64}
        className="h-full w-full rounded-full object-contain"
      />
    </span>
  );
}
