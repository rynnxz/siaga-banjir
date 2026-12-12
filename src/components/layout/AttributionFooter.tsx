import Link from "next/link";

interface AttributionFooterProps {
  compact?: boolean;
}

export function AttributionFooter({ compact = false }: AttributionFooterProps) {
  return (
    <Link
      href="/referensi"
      title="Lihat daftar sumber data, lisensi, dan metodologi"
      className={`inline-flex items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-medium text-slate-700 backdrop-blur-sm transition hover:bg-white hover:text-[#16326E] focus-visible:outline-2 focus-visible:outline-[#16326E] ${
        compact ? "shadow-xs" : "shadow-sm ring-1 ring-slate-900/10"
      }`}
    >
      <span>© OpenStreetMap (ODbL)</span>
      <span aria-hidden="true">·</span>
      <span>OpenFreeMap</span>
      <span aria-hidden="true">·</span>
      <span>BMKG</span>
      <span aria-hidden="true">·</span>
      <span>Open-Meteo</span>
    </Link>
  );
}
