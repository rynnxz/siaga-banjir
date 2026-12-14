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
    <span className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#0F2E35]/20 bg-[#EEF2F0] px-2.5 py-1 text-[11px] font-medium text-slate-800">
      <span>
        Sumber: <strong className="font-semibold text-[#0F2E35]">{sourceName}</strong>
      </span>
      {sourceUrl ? <ExternalLink className="h-3 w-3 text-[#0F2E35]" aria-hidden="true" /> : null}
      {dateLabel ? (
        <>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span>{dateLabel}</span>
        </>
      ) : null}
      <span aria-hidden="true" className="text-slate-400">·</span>
      <span title={confidenceText} className="tracking-tight text-[#0F5257]">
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
