import type { FloodEventRecord } from "@/lib/server/historyData";

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildHistoryCsv(records: FloodEventRecord[]): string {
  const headers = [
    "tanggal",
    "kecamatan_kode",
    "kecamatan",
    "kelurahan_kode",
    "kelurahan",
    "lokasi",
    "penyebab",
    "rumah_terdampak",
    "kk_terdampak",
    "jiwa_terdampak",
    "kepercayaan",
    "sumber",
    "tautan_sumber",
    "catatan",
  ];

  const rows = records.map((r) =>
    [
      r.eventDate,
      r.kecamatanCode,
      r.kecamatanName,
      r.kelurahanCode,
      r.kelurahanName,
      r.locationLabel,
      r.cause,
      r.housesAffected,
      r.kkAffected,
      r.peopleAffected,
      r.confidence,
      r.sourceName,
      r.sourceUrl,
      r.notes,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  // Tambahkan BOM UTF-8 agar karakter Indonesia terbaca rapi saat dibuka di Microsoft Excel.
  return "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
}
