"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, Check, Copy, ExternalLink, FileText, Printer, ShieldAlert } from "lucide-react";
import { AttributionFooter } from "@/components/layout/AttributionFooter";
import type { GovDashboardData } from "@/lib/server/govDashboard";

interface GovDashboardProps {
  data: GovDashboardData;
  embedded?: boolean;
}

export function GovDashboard({ data, embedded = false }: GovDashboardProps) {
  const [selectedKelCode, setSelectedKelCode] = useState<string>(
    data.top10Kelurahan[0]?.kelurahanCode ?? "",
  );
  const [priority, setPriority] = useState<"siaga" | "darurat" | "infrastruktur">("siaga");
  const [fieldNote, setFieldNote] = useState<string>(
    "Mohon pemantauan debit sungai, kesiapan pompa air bergerak, dan normalisasi drainase menjelang puncak curah hujan.",
  );
  const [copied, setCopied] = useState(false);

  const selectedArea = useMemo(
    () =>
      data.top10Kelurahan.find((k) => k.kelurahanCode === selectedKelCode) ??
      data.top10Kelurahan[0] ??
      null,
    [data.top10Kelurahan, selectedKelCode],
  );

  const draftText = useMemo(() => {
    const areaName = selectedArea
      ? `Kelurahan ${selectedArea.kelurahanName}, Kecamatan ${selectedArea.kecamatanName} (Kode ${selectedArea.kelurahanCode})`
      : "Wilayah Kota Medan";
    const priorityLabel =
      priority === "darurat"
        ? "DARURAT GENANGAN AKTIF"
        : priority === "infrastruktur"
          ? "USULAN MITIGASI & DRAINASE"
          : "SIAGA BANTARAN & PRAKIRAAN HUJAN";

    const lines = [
      `[DRAFT LAPORAN RINGKAS - ${priorityLabel}]`,
      `Kepada Yth. BPBD Kota Medan / Pemko Medan / Pemprov Sumatera Utara`,
      ``,
      `Lokasi fokus: ${areaName}`,
      selectedArea
        ? `Riwayat tercatat (2020-2026): ${selectedArea.incidentCount} kejadian unik pada tahun ${selectedArea.yearsAffected.join(", ")} (kejadian terakhir: ${selectedArea.latestDate}, penyebab dominan: ${selectedArea.dominantCause}).`
        : `Total riwayat tercatat: ${data.totalUniqueIncidents} kejadian unik.`,
      selectedArea?.meanFloodScore !== null && selectedArea?.meanFloodScore !== undefined
        ? `Rata-rata Flood Score H3 indikatif: ${selectedArea.meanFloodScore}/100 (bukan peringatan resmi).`
        : "",
      `Cakupan basis data terbuka: ${data.totalUniqueIncidents} kejadian terverifikasi lintas ${data.coveredKabKotaCount} Kab/Kota Sumatera Utara (2020-2026).`,
      ``,
      `Catatan teknis / usulan tindak lanjut:`,
      fieldNote.trim() || "(Tambahkan keterangan prioritas mitigasi atau pengerukan drainase.)",
      ``,
      `Sumber terbuka: Peta Banjir Sumatera Utara & Medan (OSM ODbL, BMKG, Open-Meteo, Copernicus DEM GLO-30, ESA WorldCover 10 m, rekap BPBD/BNPB).`,
    ];

    return lines.filter((l, idx) => l !== "" || (idx > 0 && lines[idx - 1] !== "")).join("\n");
  }, [data.coveredKabKotaCount, data.totalUniqueIncidents, fieldNote, priority, selectedArea]);

  const handleCopyDraft = async () => {
    try {
      await navigator.clipboard.writeText(draftText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const Wrapper = embedded ? "div" : "main";

  return (
    <Wrapper
      className={
        embedded
          ? "mt-4"
          : "mx-auto min-h-dvh max-w-6xl px-3.5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pt-5 md:pb-12"
      }
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#16326E]/12 pb-3.5">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0E4A2E]">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            Untuk Instansi · BPBD &amp; Pemko Medan
          </p>
          <h2 className="font-editorial mt-0.5 text-xl font-bold text-[#16326E] sm:text-2xl">
            Prioritas Kelurahan &amp; Draft Laporan Resmi
          </h2>
          <p className="mt-1 max-w-xl text-xs text-slate-600">
            Top-10 kelurahan berulang Medan + pembuat draft siap salin ke kanal resmi BPBD &amp; SP4N-LAPOR!.
          </p>
        </div>

        <div className="no-print flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0E4A2E] px-3.5 text-xs font-bold text-white transition hover:bg-[#093621] active:scale-[0.98]"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Cetak / PDF</span>
          </button>
          {!embedded ? (
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-xl bg-[#16326E] px-4 text-xs font-bold text-white hover:bg-[#0E2250]"
            >
              Kembali ke Peta
            </Link>
          ) : null}
        </div>
      </header>

      {/* 4 KPI Eksekutif Ringkas */}
      <section aria-label="KPI ringkasan instansi" className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4">
        <div className="rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-[#16326E]/10">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
            Kejadian Unik
          </p>
          <p className="mt-1 text-2xl font-black text-[#16326E] tabular-nums">
            {data.totalUniqueIncidents}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            2020-2026 ({data.coveredKabKotaCount} Kab/Kota Sumut)
          </p>
        </div>

        <div className="rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-[#16326E]/10">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
            Top-10 Kelurahan Medan
          </p>
          <p className="mt-1 text-2xl font-black text-[#0E4A2E] tabular-nums">
            {data.top10SharePct}%
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Porsi kejadian Medan terkonsentrasi di 10 kelurahan teratas.
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-[#16326E]/10">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Random Forest CV AUC
          </p>
          <p className="mt-1 text-2xl font-black text-[#1B67D1] tabular-nums">
            {data.calibrationAucRfCv !== null ? data.calibrationAucRfCv.toFixed(3) : "N/A"}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Validasi 5-fold fisik (DEM 30 m + TWI + ESA WorldCover 10 m).
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-[#16326E]/10">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Validasi Temporal 2025-26
          </p>
          <p className="mt-1 text-2xl font-black text-[#16326E] tabular-nums">
            {data.calibrationAucTemporal !== null ? data.calibrationAucTemporal.toFixed(3) : "N/A"}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Uji out-of-fold 2020-2024 memprediksi banjir 2025-2026.
          </p>
        </div>
      </section>

      {/* Tabel Top-10 Kelurahan Berulang */}
      <section
        aria-label="Top-10 kelurahan berulang banjir"
        className="mt-5 rounded-2xl bg-white p-4 shadow-xs ring-1 ring-[#16326E]/10 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <h2 className="font-editorial text-lg font-bold text-[#16326E]">
              Top-10 Kelurahan Paling Berulang (Prioritas Mitigasi)
            </h2>
            <p className="text-xs text-slate-600">
              Dihitung langsung dari riwayat banjir terverifikasi dan disandingkan dengan rata-rata Flood Score H3 res-9.
            </p>
          </div>
          {data.calibrationAucTemporal !== null ? (
            <span className="rounded-full bg-[#EEF6F0] px-3 py-1 text-[11px] font-bold text-[#0E4A2E] tabular-nums">
              Validasi Temporal AUC: {data.calibrationAucTemporal.toFixed(3)}
            </span>
          ) : null}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-[#FAF8F3] text-[11px] font-extrabold uppercase text-[#16326E]">
                <th className="px-3 py-2.5">#</th>
                <th className="px-3 py-2.5">Kelurahan</th>
                <th className="px-3 py-2.5">Kecamatan</th>
                <th className="px-3 py-2.5 text-right">Kejadian</th>
                <th className="px-3 py-2.5">Tahun Tercatat</th>
                <th className="px-3 py-2.5">Penyebab Dominan</th>
                <th className="px-3 py-2.5 text-right">Skor H3</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.top10Kelurahan.map((row) => (
                <tr key={row.kelurahanCode} className="hover:bg-[#FAF8F3]/70">
                  <td className="px-3 py-2.5 font-extrabold text-[#16326E] tabular-nums">
                    {row.rank}
                  </td>
                  <td className="px-3 py-2.5 font-bold text-slate-900">
                    {row.kelurahanName}
                    <span className="ml-1.5 font-mono text-[10px] font-normal text-slate-500">
                      {row.kelurahanCode}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-slate-700">{row.kecamatanName}</td>
                  <td className="px-3 py-2.5 text-right font-extrabold text-[#16326E] tabular-nums">
                    {row.incidentCount}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700 tabular-nums">
                    {row.yearsAffected.join(", ")}
                  </td>
                  <td className="px-3 py-2.5 capitalize text-slate-700">{row.dominantCause}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-[#1B67D1] tabular-nums">
                    {row.meanFloodScore !== null ? `${row.meanFloodScore}/100` : "N/A"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Kartu mobile */}
        <div className="space-y-2.5 md:hidden">
          {data.top10Kelurahan.map((row) => (
            <article
              key={row.kelurahanCode}
              className="rounded-xl bg-[#FAF8F3] p-3 ring-1 ring-[#16326E]/10"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#16326E]">
                  #{row.rank} {row.kelurahanName}
                </p>
                <span className="rounded-full bg-[#16326E] px-2.5 py-0.5 text-[11px] font-extrabold text-white tabular-nums">
                  {row.incidentCount} kejadian
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-700">
                {row.kecamatanName} · {row.dominantCause}
              </p>
              <p className="mt-1 text-[11px] text-slate-600 tabular-nums">
                Tahun: {row.yearsAffected.join(", ")} · Skor H3:{" "}
                {row.meanFloodScore !== null ? `${row.meanFloodScore}/100` : "N/A"}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Pembuat Draft Laporan Resmi & Kanal Terverifikasi */}
      <div className="mt-5 grid gap-4 lg:grid-cols-12">
        <section
          aria-label="Pembuat draft laporan ke instansi resmi"
          className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-[#16326E]/10 sm:p-5 lg:col-span-7"
        >
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#16326E]" aria-hidden="true" />
            <h2 className="font-editorial text-lg font-bold text-[#16326E]">
              Pembuat Draft Laporan ke Kanal Resmi
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Susun ringkasan berbasis data untuk disalin dan dikirim langsung melalui portal resmi Pemko Medan, BPBD, atau SP4N-LAPOR!.
          </p>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="gov-kel" className="block text-xs font-bold text-[#16326E]">
                Kelurahan Fokus
              </label>
              <select
                id="gov-kel"
                value={selectedKelCode}
                onChange={(e) => setSelectedKelCode(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-xs font-medium text-slate-900"
              >
                {data.top10Kelurahan.map((k) => (
                  <option key={k.kelurahanCode} value={k.kelurahanCode}>
                    #{k.rank} {k.kelurahanName} ({k.kecamatanName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="gov-priority" className="block text-xs font-bold text-[#16326E]">
                Jenis Laporan
              </label>
              <select
                id="gov-priority"
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as "siaga" | "darurat" | "infrastruktur")
                }
                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-xs font-medium text-slate-900"
              >
                <option value="siaga">Siaga Bantaran &amp; Prakiraan Hujan</option>
                <option value="darurat">Darurat Genangan Aktif</option>
                <option value="infrastruktur">Usulan Mitigasi &amp; Drainase</option>
              </select>
            </div>
          </div>

          <div className="mt-3">
            <label htmlFor="gov-note" className="block text-xs font-bold text-[#16326E]">
              Catatan Tambahan Lapangan
            </label>
            <textarea
              id="gov-note"
              rows={2}
              value={fieldNote}
              onChange={(e) => setFieldNote(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] p-2.5 text-xs text-slate-900"
            />
          </div>

          <div className="mt-3">
            <label htmlFor="gov-draft-preview" className="block text-xs font-bold text-[#16326E]">
              Pratinjau Draft Siap Salin
            </label>
            <textarea
              id="gov-draft-preview"
              readOnly
              rows={8}
              value={draftText}
              className="mt-1 w-full rounded-xl border border-[#16326E]/15 bg-[#EEF4FB]/60 p-3 font-mono text-[11px] leading-relaxed text-slate-900"
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopyDraft()}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0E4A2E] px-4 text-xs font-bold text-white hover:bg-[#093621]"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Draft Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Salin Draft Laporan</span>
                </>
              )}
            </button>
            <span className="text-[11px] text-slate-600">
              Aplikasi tidak mengirim otomatis tanpa persetujuan pengguna.
            </span>
          </div>
        </section>

        {/* Kanal Resmi Terverifikasi dalam accordion ringkas */}
        <section
          aria-label="Kanal resmi terverifikasi"
          className="flex flex-col justify-between rounded-2xl bg-white p-4 shadow-xs ring-1 ring-[#16326E]/10 sm:p-5 lg:col-span-5"
        >
          <details open className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2">
              <div>
                <h2 className="font-editorial text-lg font-bold text-[#16326E]">
                  Kirim ke Portal Resmi (.go.id)
                </h2>
                <p className="text-[11px] text-slate-600">
                  {data.officialChannels.length} tautan portal resmi terverifikasi
                </p>
              </div>
              <span className="rounded-lg bg-[#EEF4FB] px-2.5 py-1 text-[11px] font-bold text-[#16326E]">
                Tampilkan
              </span>
            </summary>

            <div className="mt-3 space-y-2">
              {data.officialChannels.map((ch) => (
                <a
                  key={ch.url}
                  href={ch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-xl bg-[#FAF8F3] p-3 ring-1 ring-[#16326E]/10 transition hover:bg-[#EEF4FB]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#16326E]">{ch.name}</span>
                    <ExternalLink className="h-3.5 w-3.5 text-[#16326E]" aria-hidden="true" />
                  </div>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#0E4A2E]">{ch.scope}</p>
                </a>
              ))}
            </div>
          </details>

          <div className="mt-4 flex items-start gap-2 rounded-xl bg-[#FFF8E6] p-3 text-[11px] font-medium text-[#7C2D12] ring-1 ring-[#F0A818]/50">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
            <span>
              Skor dan ringkasan bersifat indikatif berbasis open data, bukan penetapan darurat resmi pemerintah.
            </span>
          </div>
        </section>
      </div>

      {!embedded ? (
        <footer className="mt-6 flex justify-end">
          <AttributionFooter />
        </footer>
      ) : null}
    </Wrapper>
  );
}
