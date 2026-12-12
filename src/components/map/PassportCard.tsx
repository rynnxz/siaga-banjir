"use client";

import Link from "next/link";

interface PassportCardProps {
  earnedCount?: number;
  totalCount?: number;
  onOpenInsights: () => void;
}

export function PassportCard({
  earnedCount = 0,
  totalCount = 6,
  onOpenInsights,
}: PassportCardProps) {
  return (
    <div className="flex flex-col items-start gap-2.5">
      <Link
        href="/lencana"
        aria-label={`Paspor Pelapor, progres ${earnedCount} dari ${totalCount} lencana`}
        className="group relative block -rotate-2 transition-transform duration-200 hover:rotate-0 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0A818]"
      >
        <div className="relative w-[84px] rounded-[6px] bg-white p-1.5 pb-2.5 shadow-[0_8px_20px_rgba(15,40,90,0.28)] sm:w-[96px]">
          <span className="absolute -right-1.5 -top-1.5 z-10 rounded-md bg-[#F0A818] px-1.5 py-0.5 text-[11px] font-extrabold leading-none text-slate-950 shadow-sm">
            {earnedCount}/{totalCount}
          </span>

          <div className="relative aspect-square w-full overflow-hidden rounded-[3px] bg-[#E8DEC7]">
            <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
              <rect width="100" height="100" fill="#E9DFC9" />
              <g stroke="#C6B594" strokeWidth="1.4" fill="#F4ECDA">
                <rect x="8" y="34" width="22" height="44" />
                <path d="M8 34L19 22L30 34Z" />
                <rect x="34" y="24" width="32" height="54" />
                <path d="M38 24V16H62V24" />
                <rect x="70" y="36" width="22" height="42" />
                <path d="M70 36L81 26L92 36Z" />
              </g>
              <g fill="#D5C6A8">
                <rect x="13" y="42" width="5" height="8" rx="1" />
                <rect x="21" y="42" width="5" height="8" rx="1" />
                <rect x="41" y="34" width="6" height="10" rx="1" />
                <rect x="53" y="34" width="6" height="10" rx="1" />
                <rect x="41" y="50" width="6" height="10" rx="1" />
                <rect x="53" y="50" width="6" height="10" rx="1" />
                <rect x="76" y="44" width="5" height="8" rx="1" />
                <rect x="83" y="44" width="5" height="8" rx="1" />
              </g>
              <path
                d="M0 80Q25 73 50 80T100 80V100H0Z"
                fill="#8FB7DE"
                opacity="0.55"
              />
              <text
                x="50"
                y="93"
                textAnchor="middle"
                fill="#7D6B4B"
                fontSize="7.5"
                fontWeight="700"
                letterSpacing="1"
              >
                MEDAN
              </text>
            </svg>
          </div>
        </div>

        <div className="relative z-10 mx-auto -mt-1.5 w-[74px] rounded-full bg-[#0E4A2E] py-1 text-center text-[11px] font-bold leading-none text-[#F6EFE0] shadow-md sm:w-[82px]">
          Paspor
        </div>
      </Link>

      <button
        type="button"
        onClick={onOpenInsights}
        className="group relative ml-0.5 flex min-h-11 w-[76px] flex-col items-center justify-center rounded-b-xl rounded-t-md bg-[#16326E] px-2 pb-2 pt-3 text-center text-[#FCD34D] shadow-[0_6px_16px_rgba(14,34,80,0.3)] ring-1 ring-white/20 transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-[#F0A818] sm:w-[84px]"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-2.5 left-2 right-2 flex h-3.5 -rotate-2 items-center justify-center rounded-t bg-[#F6EFE0] shadow-xs ring-1 ring-slate-900/10"
        >
          <span className="h-1 w-8 rounded-full bg-[#4FB3F5]" />
        </span>
        <span className="text-[10px] font-extrabold leading-tight tracking-wide uppercase">
          INSIGHT
        </span>
        <span className="text-[9px] font-semibold text-blue-100">
          3 Temuan
        </span>
      </button>
    </div>
  );
}
