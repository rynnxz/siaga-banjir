"use client";

interface TornBannerProps {
  headline: string;
  subline?: string;
  onClick: () => void;
}

/**
 * Sobekan kertas tipis miring (K-3) khusus ditampilkan HANYA saat ada peringatan nowcast BMKG aktif.
 */
export function TornBanner({
  headline,
  subline = "NOWCAST BMKG",
  onClick,
}: TornBannerProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Peringatan dini BMKG: ${headline}`}
      className="pointer-events-auto group relative block max-w-[260px] rotate-[1deg] text-left transition-transform duration-200 hover:rotate-0 hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0A818] sm:max-w-[300px]"
    >
      <div className="relative overflow-hidden drop-shadow-[0_6px_14px_rgba(14,34,80,0.26)]">
        <svg
          viewBox="0 0 280 46"
          preserveAspectRatio="none"
          className="h-[46px] w-full"
          aria-hidden="true"
        >
          <path
            d="M3 5 L24 2 L48 5 L76 2 L104 5 L134 2 L166 5 L198 2 L232 5 L260 2 L277 4 L275 23 L278 41 L252 44 L224 41 L194 44 L164 41 L132 44 L98 41 L66 44 L34 41 L4 43 L6 24 Z"
            fill="#FFFDF8"
            stroke="#F0A818"
            strokeWidth="1.5"
          />
        </svg>

        <div className="absolute inset-0 flex items-center gap-2 px-3.5 py-1.5">
          <span
            className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#C81E1E]"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[8px] font-extrabold uppercase tracking-wider text-[#7C2D12]">
              {subline}
            </span>
            <span className="font-banner block truncate text-[13px] tracking-wide text-[#C81E1E]">
              {headline}
            </span>
          </div>
        </div>
      </div>
    </button>
  );
}
