"use client";

interface PassportCardProps {
  earnedCount?: number;
  totalCount?: number;
  onOpenPassport: () => void;
}

/**
 * Polaroid miring mini bergaya ePaspor delidesigndistrict.com (K-3).
 * Menekan kartu membuka modal Paspor Pelapor langsung di atas peta.
 */
export function PassportCard({
  earnedCount = 0,
  totalCount = 6,
  onOpenPassport,
}: PassportCardProps) {
  return (
    <button
      type="button"
      onClick={onOpenPassport}
      aria-label={`Buka Paspor Pelapor, progres ${earnedCount} dari ${totalCount} stempel`}
      className="pointer-events-auto group relative block -rotate-2 text-left transition-transform duration-200 hover:rotate-0 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0A818]"
    >
      <div className="relative w-[68px] rounded-[6px] bg-[#FFFDF8] p-1 pb-2 shadow-[0_8px_18px_rgba(14,34,80,0.28)] ring-1 ring-[#16326E]/15 sm:w-[76px]">
        <span className="absolute -right-1.5 -top-1.5 z-10 rounded-md bg-[#F0A818] px-1.5 py-0.5 text-[10px] font-black leading-none text-[#0E2250] shadow-xs tabular-nums">
          {earnedCount}/{totalCount}
        </span>

        <div className="relative aspect-square w-full overflow-hidden rounded-[3px] bg-[#E9DFC9]">
          <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
            <rect width="100" height="100" fill="#E9DFC9" />
            <g stroke="#B8A37E" strokeWidth="1.5" fill="#FAF4E6">
              <rect x="8" y="36" width="22" height="42" />
              <path d="M8 36L19 24L30 36Z" />
              <rect x="34" y="24" width="32" height="54" />
              <path d="M38 24V15H62V24" />
              <rect x="70" y="38" width="22" height="40" />
              <path d="M70 38L81 28L92 38Z" />
            </g>
            <g fill="#D5C6A8">
              <rect x="13" y="44" width="5" height="8" rx="1" />
              <rect x="21" y="44" width="5" height="8" rx="1" />
              <rect x="41" y="35" width="6" height="9" rx="1" />
              <rect x="53" y="35" width="6" height="9" rx="1" />
              <rect x="41" y="50" width="6" height="9" rx="1" />
              <rect x="53" y="50" width="6" height="9" rx="1" />
              <rect x="76" y="46" width="5" height="8" rx="1" />
            </g>
            <path
              d="M0 80Q25 74 50 80T100 80V100H0Z"
              fill="#49ACEF"
              opacity="0.65"
            />
            <text
              x="50"
              y="94"
              textAnchor="middle"
              fill="#16326E"
              fontSize="8"
              fontWeight="800"
              letterSpacing="1.2"
            >
              MEDAN
            </text>
          </svg>
        </div>
      </div>

      <div className="relative z-10 mx-auto -mt-1.5 w-[60px] rounded-full bg-[#0E4A2E] py-1 text-center text-[10px] font-bold leading-none text-[#FAF8F3] shadow-sm sm:w-[66px]">
        Paspor
      </div>
    </button>
  );
}
