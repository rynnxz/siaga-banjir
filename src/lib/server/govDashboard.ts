import fs from "node:fs";
import path from "node:path";
import { getHistoryAnalytics } from "@/lib/server/historyData";
import { getReportsFeed } from "@/lib/server/reportsStore";
import { loadCalibrationMetrics } from "@/lib/server/scoresData";

export interface TopRecurringKelurahan {
  rank: number;
  kelurahanCode: string;
  kelurahanName: string;
  kecamatanName: string;
  incidentCount: number;
  yearsAffected: number[];
  latestDate: string;
  dominantCause: string;
  meanFloodScore: number | null;
}

export interface LiveReportByKelurahan {
  locationLabel: string;
  activeCount: number;
  recededCount: number;
  totalConfirms: number;
}

export interface VerifiedOfficialChannel {
  name: string;
  scope: string;
  url: string;
  note: string;
}

export interface GovDashboardData {
  generatedAt: string;
  totalUniqueIncidents: number;
  top10SharePct: number;
  activeLiveReports: number;
  recededLiveReports: number;
  avgRecedeHours: number | null;
  avgRecedeNote: string;
  calibrationAucTemporal: number | null;
  calibrationAucPhysicalCv: number | null;
  top10Kelurahan: TopRecurringKelurahan[];
  liveByLocation: LiveReportByKelurahan[];
  officialChannels: VerifiedOfficialChannel[];
}

export const VERIFIED_OFFICIAL_CHANNELS: VerifiedOfficialChannel[] = [
  {
    name: "BPBD Kota Medan",
    scope: "Penanganan darurat & banjir tingkat Kota Medan",
    url: "https://bpbd.medan.go.id/",
    note: "Portal resmi Badan Penanggulangan Bencana Daerah Kota Medan.",
  },
  {
    name: "SP4N-LAPOR! Nasional",
    scope: "Pengaduan layanan publik & infrastruktur drainase terintegrasi Pemko/Pemprovsu",
    url: "https://www.lapor.go.id/",
    note: "Kanal pengaduan resmi pemerintah RI yang diteruskan ke instansi daerah terkait.",
  },
  {
    name: "BNPB / DIBI",
    scope: "Basis data & rekap kejadian bencana nasional",
    url: "https://dibi.bnpb.go.id/",
    note: "Rujukan validasi kejadian bencana Badan Nasional Penanggulangan Bencana.",
  },
  {
    name: "BMKG Peringatan Dini Cuaca",
    scope: "Prakiraan cuaca & nowcast hujan lebat Sumatera Utara",
    url: "https://www.bmkg.go.id/",
    note: "Sumber tunggal peringatan dini cuaca ekstrem resmi.",
  },
];

function loadMeanScoreByKelurahan(): Record<string, number> {
  const geoPath = path.join(process.cwd(), "public", "data", "h3_scores_medan.geojson");
  if (!fs.existsSync(geoPath)) return {};
  try {
    const gj = JSON.parse(fs.readFileSync(geoPath, "utf8")) as GeoJSON.FeatureCollection;
    const sums = new Map<string, { sum: number; count: number }>();
    for (const f of gj.features) {
      const p = f.properties as Record<string, unknown> | null;
      const code = String(p?.kel_code ?? "");
      const score = Number(p?.score);
      if (!code || !Number.isFinite(score)) continue;
      const cur = sums.get(code) ?? { sum: 0, count: 0 };
      cur.sum += score;
      cur.count += 1;
      sums.set(code, cur);
    }
    const out: Record<string, number> = {};
    for (const [k, v] of sums.entries()) {
      out[k] = Math.round((v.sum / v.count) * 10) / 10;
    }
    return out;
  } catch {
    return {};
  }
}

export async function getGovDashboardData(): Promise<GovDashboardData> {
  const [history, feed] = await Promise.all([getHistoryAnalytics({}), getReportsFeed()]);
  const metrics = loadCalibrationMetrics();
  const meanScoreByKel = loadMeanScoreByKelurahan();

  // Agregasi kejadian unik (kelurahan, tanggal) per kelurahan
  const byKel = new Map<
    string,
    {
      kelurahanCode: string;
      kelurahanName: string;
      kecamatanName: string;
      uniqueDates: Set<string>;
      years: Set<number>;
      latestDate: string;
      causes: Map<string, number>;
    }
  >();

  // Agregasi kejadian unik (kelurahan, tanggal) khusus level kelurahan Medan yang teridentifikasi
  for (const ev of history.timeline) {
    const cleanKelCode = (ev.kelurahanCode ?? "").trim();
    const cleanKelName = (ev.kelurahanName ?? "").trim();
    if (!cleanKelCode && !cleanKelName) continue;
    const key = cleanKelCode || cleanKelName;
    const cur = byKel.get(key) ?? {
      kelurahanCode: cleanKelCode,
      kelurahanName: cleanKelName || cleanKelCode,
      kecamatanName: ev.kecamatanName || "Kota Medan",
      uniqueDates: new Set<string>(),
      years: new Set<number>(),
      latestDate: ev.eventDate,
      causes: new Map<string, number>(),
    };
    cur.uniqueDates.add(ev.eventDate);
    cur.years.add(ev.year);
    if (ev.eventDate > cur.latestDate) cur.latestDate = ev.eventDate;
    cur.causes.set(ev.cause, (cur.causes.get(ev.cause) ?? 0) + 1);
    byKel.set(key, cur);
  }

  const top10Kelurahan: TopRecurringKelurahan[] = Array.from(byKel.values())
    .sort((a, b) => b.uniqueDates.size - a.uniqueDates.size || b.latestDate.localeCompare(a.latestDate))
    .slice(0, 10)
    .map((entry, idx) => {
      const dominantCause =
        Array.from(entry.causes.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "luapan sungai";
      return {
        rank: idx + 1,
        kelurahanCode: entry.kelurahanCode,
        kelurahanName: entry.kelurahanName,
        kecamatanName: entry.kecamatanName,
        incidentCount: entry.uniqueDates.size,
        yearsAffected: Array.from(entry.years).sort((a, b) => a - b),
        latestDate: entry.latestDate,
        dominantCause,
        meanFloodScore: meanScoreByKel[entry.kelurahanCode] ?? null,
      };
    });

  const top10Total = top10Kelurahan.reduce((s, x) => s + x.incidentCount, 0);
  const totalUnique = Math.max(1, history.kpis.totalIncidents);
  const top10SharePct = Math.round((top10Total / totalUnique) * 100);

  // Agregasi laporan warga live (aktif & surut)
  const activeReports = feed.reports.filter((r) => r.status === "active");
  const recededReports = feed.reports.filter((r) => r.status === "receded");

  const locMap = new Map<string, LiveReportByKelurahan>();
  for (const r of feed.reports) {
    const label = r.locationLabel || "Lokasi warga Medan";
    const cur = locMap.get(label) ?? {
      locationLabel: label,
      activeCount: 0,
      recededCount: 0,
      totalConfirms: 0,
    };
    if (r.status === "active") cur.activeCount += 1;
    if (r.status === "receded") cur.recededCount += 1;
    cur.totalConfirms += r.confirms;
    locMap.set(label, cur);
  }

  // Hitung estimasi waktu surut secara jujur hanya jika ada sampel laporan surut yang cukup
  let avgRecedeHours: number | null = null;
  let avgRecedeNote =
    "Menunggu minimal 3 laporan warga berstatus 'surut' untuk rata-rata waktu surut aktual.";
  if (recededReports.length >= 3) {
    const nowMs = Date.now();
    const durationsH = recededReports
      .map((r) => Math.max(0.5, (nowMs - Date.parse(r.createdAt)) / 3_600_000))
      .filter((h) => Number.isFinite(h) && h <= 24);
    if (durationsH.length >= 3) {
      avgRecedeHours =
        Math.round((durationsH.reduce((s, h) => s + h, 0) / durationsH.length) * 10) / 10;
      avgRecedeNote = `Dihitung dari ${durationsH.length} laporan warga berstatus surut (jendela 24 jam).`;
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    totalUniqueIncidents: history.kpis.totalIncidents,
    top10SharePct,
    activeLiveReports: activeReports.length,
    recededLiveReports: recededReports.length,
    avgRecedeHours,
    avgRecedeNote,
    calibrationAucTemporal: metrics?.roc_auc_temporal_2025_2026 ?? null,
    calibrationAucPhysicalCv: metrics?.roc_auc_static_cv_mean ?? null,
    top10Kelurahan,
    liveByLocation: Array.from(locMap.values()).sort(
      (a, b) => b.activeCount + b.recededCount - (a.activeCount + a.recededCount),
    ),
    officialChannels: VERIFIED_OFFICIAL_CHANNELS,
  };
}
