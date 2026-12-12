import Link from "next/link";

interface AttributionFooterProps {
  compact?: boolean;
}

export function AttributionFooter({ compact = false }: AttributionFooterProps) {
  if (compact) {
    return (
      <Link
        href="/referensi"
        title="Atribusi wajib: OpenStreetMap (ODbL), OpenFreeMap, BMKG, Open-Meteo"
        className="inline-flex items-center gap-1 rounded-md bg-[#FAF8F3]/95 px-1.5 py-0.5 text-[9px] font-medium text-slate-700 ring-1 ring-[#16326E]/10 transition hover:bg-white hover:text-[#16326E] focus-visible:outline-2 focus-visible:outline-[#16326E]"
      >
        <span>© OSM (ODbL)</span>
        <span aria-hidden="true">·</span>
        <span>BMKG</span>
        <span aria-hidden="true">·</span>
        <span>Open-Meteo</span>
      </Link>
    );
  }

  return (
    <Link
      href="/referensi"
      title="Lihat daftar sumber data, lisensi, dan metodologi"
      className="inline-flex items-center gap-1 rounded-md bg-[#FAF8F3] px-2 py-0.5 text-[10px] font-medium text-slate-700 shadow-xs ring-1 ring-[#16326E]/12 transition hover:bg-white hover:text-[#16326E] focus-visible:outline-2 focus-visible:outline-[#16326E]"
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
