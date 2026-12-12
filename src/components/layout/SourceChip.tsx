import { ExternalLink } from "lucide-react";

interface SourceChipProps {
  sourceName: string;
  dateLabel?: string;
  confidence?: 1 | 2 | 3;
  sourceUrl?: string;
}

export function SourceChip({
  sourceName,
  dateLabel,
  confidence = 2,
  sourceUrl,
}: SourceChipProps) {
  const dots = "●".repeat(confidence) + "○".repeat(3 - confidence);
  const confidenceText =
    confidence === 3
      ? "Resmi BPBD/BNPB"
      : confidence === 2
        ? "Multi-sumber / media kredibel"
        : "Laporan tunggal / awal";

  const content = (
    <span className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#16326E]/20 bg-[#F6EFE0] px-2.5 py-1 text-[11px] font-medium text-slate-800">
      <span>
        Sumber: <strong className="font-semibold text-[#16326E]">{sourceName}</strong>
      </span>
      {sourceUrl ? <ExternalLink className="h-3 w-3 text-[#16326E]" aria-hidden="true" /> : null}
      {dateLabel ? (
        <>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span>{dateLabel}</span>
        </>
      ) : null}
      <span aria-hidden="true" className="text-slate-400">·</span>
      <span title={confidenceText} className="tracking-tight text-[#0E4A2E]">
        kepercayaan {dots}
      </span>
    </span>
  );

  if (sourceUrl && sourceUrl.startsWith("http")) {
    return (
      <a
        href={sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block transition hover:opacity-90"
      >
        {content}
      </a>
    );
  }

  return content;
}
