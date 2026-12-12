import Link from "next/link";

interface TornBannerProps {
  headline?: string;
  subline?: string;
  href?: string;
  isAlert?: boolean;
}

export function TornBanner({
  headline = "SIAGA BANJIR MEDAN",
  subline = "BMKG · BNPB · OSM",
  href = "/referensi",
  isAlert = false,
}: TornBannerProps) {
  return (
    <Link
      href={href}
      aria-label={`${headline}, ${subline}`}
      className="group relative block rotate-[2deg] transition-transform duration-200 hover:rotate-0 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0A818]"
    >
      <div className="relative w-[132px] drop-shadow-[0_6px_14px_rgba(15,40,90,0.28)] sm:w-[152px]">
        <svg
          viewBox="0 0 180 78"
          preserveAspectRatio="none"
          className="h-full w-full"
          aria-hidden="true"
        >
          <path
            d="M4 7 L19 4 L35 7 L54 3 L74 6 L96 3 L118 6 L142 3 L161 6 L176 4 L174 22 L177 39 L173 57 L176 72 L156 75 L136 71 L114 75 L92 71 L70 75 L46 71 L24 75 L5 71 L8 52 L4 33 L7 16 Z"
            fill="#FFFDF8"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center px-2.5 py-2 text-center">
          <div className="flex items-center gap-1 text-[8px] font-extrabold uppercase tracking-wider text-slate-700">
            {isAlert ? (
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-600" aria-hidden="true" />
            ) : null}
            <span>{isAlert ? "Peringatan Dini" : "Data Terbuka"}</span>
          </div>
          <span className="font-banner mt-0.5 text-[15px] leading-[1.05] text-[#C81E1E] sm:text-[17px]">
            {headline}
          </span>
          <span className="mt-0.5 text-[7.5px] font-bold tracking-[0.16em] text-slate-700 uppercase">
            {subline}
          </span>
        </div>
      </div>
    </Link>
  );
}
