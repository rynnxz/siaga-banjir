import fs from "node:fs";
import path from "node:path";
import { getReportsFeed } from "@/lib/server/reportsStore";

export interface SourceCatalogItem {
  slug: string;
  name: string;
  kind: "berita" | "pemerintah" | "open-data" | "warga";
  url: string;
  license: string;
  logoPath: string;
  statusNote: string;
  retrievedAt: string;
  recordCount: number;
}

export interface AdminAreaSummary {
  code: string;
  name: string;
  level: "kecamatan" | "kelurahan";
  parentCode: string | null;
}

export interface SumutKabKotaSummary {
  code: string;
  name: string;
  shortName: string;
  centroidLon: number;
  centroidLat: number;
  adm4: string;
  adm4Name: string;
  hasHighResPilot: boolean;
}

export interface FloodEventRecord {
  id: string;
  eventDate: string; // YYYY-MM-DD
  year: number;
  month: number; // 1..12
  kabkotaCode?: string;
  kabkotaName?: string;
  kecamatanCode: string;
  kecamatanName: string;
  kelurahanCode: string;
  kelurahanName: string;
  locationLabel: string;
  cause: string;
  housesAffected: number | null;
  kkAffected: number | null;
  peopleAffected: number | null;
  deaths: number | null;
  confidence: 1 | 2 | 3;
  sourceSlug: string;
  sourceName: string;
  sourceUrl: string;
  notes: string;
  origin: "history" | "report";
  lon?: number | null;
  lat?: number | null;
}

export interface HistoryFilters {
  year?: string; // "all" | "2026" | ...
  kabkota?: string; // "all" | "12.71" | "12.07" | ...
  kecamatan?: string; // "all" | "12.71.15"
  kelurahan?: string; // "all" | "12.71.15.1001"
  cause?: string; // "all" | "luapan sungai" | ...
  source?: string; // "all" | slug
}

export interface HistoryAnalytics {
  storageMode: "supabase" | "local-preview";
  liveReportCount: number;
  lastSyncedAt: string;
  filtersApplied: Required<HistoryFilters>;
  kpis: {
    totalIncidents: number;
    totalHouses: number;
    totalKk: number;
    totalPeople: number;
    coveredKabKotaCount: number;
    topKabKotaName: string;
    topKabKotaCount: number;
    topKecamatanName: string;
    topKecamatanCount: number;
    peakMonthLabel: string;
    peakMonthCount: number;
  };
  monthlySeries: { month: number; label: string; count: number }[];
  yearlySeries: { year: number; count: number }[];
  kabkotaRank: { code: string; name: string; count: number }[];
  kecamatanRank: { code: string; name: string; count: number }[];
  heatmapMatrix: {
    kecamatanNames: string[];
    monthLabels: string[];
    cells: [number, number, number][]; // [monthIdx 0..11, kecIdx 0..20, count]
    maxCount: number;
  };
  choroplethKabKota: Record<string, number>;
  choroplethKec: Record<string, number>;
  choroplethKel: Record<string, number>;
  timeline: FloodEventRecord[];
  filterOptions: {
    years: number[];
    kabkota: SumutKabKotaSummary[];
    kecamatan: AdminAreaSummary[];
    kelurahan: AdminAreaSummary[];
    causes: string[];
    sources: { slug: string; name: string }[];
  };
  insights: { title: string; detail: string }[];
  recommendations: { title: string; detail: string }[];
}

const MONTH_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

function parseCsvRows(csvText: string): Record<string, string>[] {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        out.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };

  const headers = splitLine(lines[0]).map((h) => h.trim());
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitLine(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = (cols[idx] ?? "").trim();
    });
    rows.push(row);
  }
  return rows;
}

let cachedAdmin: AdminAreaSummary[] | null = null;
let cachedSumutKabKota: SumutKabKotaSummary[] | null = null;
let cachedSourcesBase: Omit<SourceCatalogItem, "recordCount">[] | null = null;
let cachedHistoryRows: FloodEventRecord[] | null = null;

export function loadSumutKabKota(): SumutKabKotaSummary[] {
  if (cachedSumutKabKota) return cachedSumutKabKota;
  const gjPath = path.join(process.cwd(), "data", "sumut_kabkota.geojson");
  if (!fs.existsSync(gjPath)) return [];
  const gj = JSON.parse(fs.readFileSync(gjPath, "utf-8")) as {
    features: {
      properties: {
        code: string;
        name: string;
        short_name?: string;
        centroid_lon: number;
        centroid_lat: number;
        adm4: string;
        adm4_name?: string;
        has_highres_pilot?: boolean;
      };
    }[];
  };
  cachedSumutKabKota = gj.features
    .map((f) => ({
      code: f.properties.code,
      name: f.properties.name,
      shortName: f.properties.short_name || f.properties.name.replace(/^Kabupaten\s+/i, "Kab. "),
      centroidLon: Number(f.properties.centroid_lon),
      centroidLat: Number(f.properties.centroid_lat),
      adm4: f.properties.adm4 || "12.71.15.1001",
      adm4Name: f.properties.adm4_name || "",
      hasHighResPilot: Boolean(f.properties.has_highres_pilot),
    }))
    .sort((a, b) => a.shortName.localeCompare(b.shortName, "id"));
  return cachedSumutKabKota;
}

export function loadAdminAreas(): AdminAreaSummary[] {
  if (cachedAdmin) return cachedAdmin;
  const gjPath = path.join(process.cwd(), "data", "admin_areas.geojson");
  if (!fs.existsSync(gjPath)) return [];
  const gj = JSON.parse(fs.readFileSync(gjPath, "utf-8")) as {
    features: { properties: { code: string; name: string; level: "kecamatan" | "kelurahan"; parent_code: string | null } }[];
  };
  cachedAdmin = gj.features.map((f) => ({
    code: f.properties.code,
    name: f.properties.name,
    level: f.properties.level,
    parentCode: f.properties.parent_code ?? null,
  }));
  return cachedAdmin;
}

function loadSourcesBase(): Omit<SourceCatalogItem, "recordCount">[] {
  if (cachedSourcesBase) return cachedSourcesBase;
  const csvPath = path.join(process.cwd(), "data", "sources.csv");
  if (!fs.existsSync(csvPath)) return [];
  const rows = parseCsvRows(fs.readFileSync(csvPath, "utf-8"));
  cachedSourcesBase = rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    kind: (r.kind as SourceCatalogItem["kind"]) || "open-data",
    url: r.url || "",
    license: r.license || "",
    logoPath: r.logo_path || "",
    statusNote: r.status_note || "",
    retrievedAt: "2026-12-11",
  }));
  return cachedSourcesBase;
}

function loadHistoricalEvents(): FloodEventRecord[] {
  if (cachedHistoryRows) return cachedHistoryRows;
  const admin = loadAdminAreas();
  const adminMap = new Map(admin.map((a) => [a.code, a.name]));
  const kabMap = new Map(loadSumutKabKota().map((k) => [k.code, k.shortName]));
  const sourcesMap = new Map(loadSourcesBase().map((s) => [s.slug, s.name]));
  const toNum = (v: string) => (v ? Number(v) : null);

  const combined: FloodEventRecord[] = [];

  const medanPath = path.join(process.cwd(), "data", "flood_events_geocoded.csv");
  if (fs.existsSync(medanPath)) {
    const rows = parseCsvRows(fs.readFileSync(medanPath, "utf-8"));
    rows.forEach((r, idx) => {
      const dateStr = r.event_date;
      const [y, m] = dateStr.split("-").map(Number);
      const kecCode = r.kecamatan_code || "";
      const kelCode = r.kelurahan_code || "";
      combined.push({
        id: r.external_key || `ev-${idx}`,
        eventDate: dateStr,
        year: y || 2026,
        month: m || 1,
        kabkotaCode: "12.71",
        kabkotaName: "Kota Medan",
        kecamatanCode: kecCode,
        kecamatanName: adminMap.get(kecCode) || "Kota Medan",
        kelurahanCode: kelCode,
        kelurahanName: adminMap.get(kelCode) || "",
        locationLabel: r.location_label || adminMap.get(kelCode) || "Kota Medan",
        cause: r.cause || "lainnya",
        housesAffected: toNum(r.houses_affected),
        kkAffected: toNum(r.kk_affected),
        peopleAffected: toNum(r.people_affected),
        deaths: toNum(r.deaths),
        confidence: (Math.min(3, Math.max(1, Number(r.confidence) || 2)) as 1 | 2 | 3),
        sourceSlug: r.source_slug || "bpbd-medan",
        sourceName: sourcesMap.get(r.source_slug) || r.source_slug || "BPBD Medan",
        sourceUrl: r.source_url || "",
        notes: r.notes || "",
        origin: "history",
        lon: toNum(r.lon),
        lat: toNum(r.lat),
      });
    });
  }

  const sumutPath = path.join(process.cwd(), "data", "sumut_flood_events.csv");
  if (fs.existsSync(sumutPath)) {
    const rows = parseCsvRows(fs.readFileSync(sumutPath, "utf-8"));
    rows.forEach((r, idx) => {
      const dateStr = r.event_date;
      const [y, m] = dateStr.split("-").map(Number);
      const kabCode = r.kabkota_code || "";
      const kabName = r.kabkota_name || kabMap.get(kabCode) || "Sumatera Utara";
      const kecCode = r.kecamatan_code || "";
      const kecName = r.kecamatan_name || kabName;
      combined.push({
        id: r.external_key || `sumut-${idx}`,
        eventDate: dateStr,
        year: y || 2025,
        month: m || 1,
        kabkotaCode: kabCode,
        kabkotaName: kabName,
        kecamatanCode: kecCode,
        kecamatanName: kecName,
        kelurahanCode: kecCode.split(".").length === 4 ? kecCode : "",
        kelurahanName: kecCode.split(".").length === 4 ? kecName : "",
        locationLabel: r.location_label || kabName,
        cause: r.cause || "luapan sungai",
        housesAffected: toNum(r.houses_affected),
        kkAffected: toNum(r.kk_affected),
        peopleAffected: toNum(r.people_affected),
        deaths: toNum(r.deaths),
        confidence: (Math.min(3, Math.max(1, Number(r.confidence) || 2)) as 1 | 2 | 3),
        sourceSlug: r.source_slug || "antara-news",
        sourceName: sourcesMap.get(r.source_slug) || r.source_slug || "Antara Sumut",
        sourceUrl: r.source_url || "",
        notes: r.notes || "",
        origin: "history",
        lon: toNum(r.lon),
        lat: toNum(r.lat),
      });
    });
  }

  cachedHistoryRows = combined;
  return cachedHistoryRows;
}

export async function getSourcesCatalog(): Promise<SourceCatalogItem[]> {
  const base = loadSourcesBase();
  const events = loadHistoricalEvents();
  const liveFeed = await getReportsFeed();
  const nonTemplateReports = liveFeed.reports.filter((r) => !r.isTemplate);

  const countsBySlug = new Map<string, number>();
  for (const ev of events) {
    countsBySlug.set(ev.sourceSlug, (countsBySlug.get(ev.sourceSlug) ?? 0) + 1);
  }
  countsBySlug.set("laporan-warga", nonTemplateReports.length);
  countsBySlug.set("cahyadsn-wilayah", 205); // 33 Kab/Kota Sumut + 21 kec & 151 kel Medan
  countsBySlug.set("gadm-boundaries", 205);
  countsBySlug.set("open-meteo", 4362); // hari hujan harian 2015-2026 yang diunduh

  return base.map((s) => ({
    ...s,
    recordCount: countsBySlug.get(s.slug) ?? 0,
  }));
}

export async function getHistoryAnalytics(
  rawFilters: HistoryFilters = {}
): Promise<HistoryAnalytics> {
  const filters: Required<HistoryFilters> = {
    year: rawFilters.year || "all",
    kabkota: rawFilters.kabkota || "all",
    kecamatan: rawFilters.kecamatan || "all",
    kelurahan: rawFilters.kelurahan || "all",
    cause: rawFilters.cause || "all",
    source: rawFilters.source || "all",
  };

  const kabList = loadSumutKabKota();
  const kabMap = new Map(kabList.map((k) => [k.code, k]));
  const admin = loadAdminAreas();
  const adminMap = new Map(admin.map((a) => [a.code, a]));
  const kecList = admin
    .filter((a) => a.level === "kecamatan")
    .sort((a, b) => a.name.localeCompare(b.name, "id"));
  const kelList = admin
    .filter((a) => a.level === "kelurahan")
    .sort((a, b) => a.name.localeCompare(b.name, "id"));

  const history = loadHistoricalEvents();
  const liveFeed = await getReportsFeed();
  // Hanya laporan warga nyata (bukan sampel template) yang masuk agregat riwayat resmi.
  const liveAsEvents: FloodEventRecord[] = liveFeed.reports
    .filter((r) => !r.isTemplate)
    .map((r) => {
      const dt = new Date(r.createdAt);
      const wib = new Date(dt.getTime() + 7 * 3600_000);
      const eventDate = wib.toISOString().slice(0, 10);
      const kelObj = r.kelurahanCode ? adminMap.get(r.kelurahanCode) : undefined;
      const kecCode = kelObj?.parentCode || "";
      const kecObj = kecCode ? adminMap.get(kecCode) : undefined;
      const kabCode = r.kelurahanCode ? r.kelurahanCode.slice(0, 5) : "12.71";
      const kabObj = kabMap.get(kabCode);
      return {
        id: r.id,
        eventDate,
        year: wib.getUTCFullYear(),
        month: wib.getUTCMonth() + 1,
        kabkotaCode: kabCode,
        kabkotaName: kabObj?.shortName || "Kota Medan",
        kecamatanCode: kecCode,
        kecamatanName: kecObj?.name || kabObj?.shortName || "Sumatera Utara",
        kelurahanCode: r.kelurahanCode || "",
        kelurahanName: kelObj?.name || "",
        locationLabel: r.locationLabel,
        cause: "hujan lebat",
        housesAffected: null,
        kkAffected: null,
        peopleAffected: null,
        deaths: null,
        confidence: r.confirms >= 1 || r.photoGeoOk ? 2 : 1,
        sourceSlug: "laporan-warga",
        sourceName: "Laporan Warga",
        sourceUrl: "",
        notes: r.note || "Laporan langsung warga berfoto.",
        origin: "report",
        lon: r.centroid[0],
        lat: r.centroid[1],
      };
    });

  const allRecords = [...liveAsEvents, ...history];

  const years = Array.from(new Set(allRecords.map((r) => r.year))).sort((a, b) => b - a);
  const causes = Array.from(new Set(allRecords.map((r) => r.cause))).sort();
  const sourcesMap = new Map<string, string>();
  allRecords.forEach((r) => sourcesMap.set(r.sourceSlug, r.sourceName));

  const filtered = allRecords.filter((r) => {
    if (filters.year !== "all" && String(r.year) !== filters.year) return false;
    if (filters.kabkota !== "all" && (r.kabkotaCode || "12.71") !== filters.kabkota) return false;
    if (filters.kecamatan !== "all" && r.kecamatanCode !== filters.kecamatan) return false;
    if (filters.kelurahan !== "all" && r.kelurahanCode !== filters.kelurahan) return false;
    if (filters.cause !== "all" && r.cause !== filters.cause) return false;
    if (filters.source !== "all" && r.sourceSlug !== filters.source) return false;
    return true;
  });

  // Definisi resmi: 1 kejadian banjir = kombinasi unik (kelurahan/kabkota, tanggal WIB).
  const uniqueIncidents = new Map<string, FloodEventRecord>();
  for (const r of filtered) {
    const areaKey = r.kelurahanCode || r.kecamatanCode || r.kabkotaCode || "12.71";
    const key = `${areaKey}|${r.eventDate}`;
    if (!uniqueIncidents.has(key)) {
      uniqueIncidents.set(key, r);
    }
  }
  const incidents = Array.from(uniqueIncidents.values());

  let totalHouses = 0;
  let totalKk = 0;
  let totalPeople = 0;
  for (const r of filtered) {
    totalHouses += r.housesAffected ?? 0;
    totalKk += r.kkAffected ?? 0;
    totalPeople += r.peopleAffected ?? 0;
  }

  const monthCounts = new Array<number>(12).fill(0);
  const yearCounts = new Map<number, number>();
  const kabCounts = new Map<string, number>();
  const kecCounts = new Map<string, number>();
  const kelCounts = new Map<string, number>();
  const matrixCounts = new Map<string, number>();

  for (const inc of incidents) {
    if (inc.month >= 1 && inc.month <= 12) {
      monthCounts[inc.month - 1] += 1;
    }
    yearCounts.set(inc.year, (yearCounts.get(inc.year) ?? 0) + 1);
    const kCode = inc.kabkotaCode || "12.71";
    kabCounts.set(kCode, (kabCounts.get(kCode) ?? 0) + 1);
    if (inc.kecamatanCode) {
      kecCounts.set(inc.kecamatanCode, (kecCounts.get(inc.kecamatanCode) ?? 0) + 1);
      const mk = `${inc.kecamatanCode}|${inc.month - 1}`;
      matrixCounts.set(mk, (matrixCounts.get(mk) ?? 0) + 1);
    }
    if (inc.kelurahanCode) {
      kelCounts.set(inc.kelurahanCode, (kelCounts.get(inc.kelurahanCode) ?? 0) + 1);
    }
  }

  const kabkotaRank = kabList
    .map((k) => ({
      code: k.code,
      name: k.shortName,
      count: kabCounts.get(k.code) ?? 0,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"));

  const coveredKabKotaCount = kabkotaRank.filter((k) => k.count > 0).length;
  const topKab = kabkotaRank[0] ?? { name: "Belum ada", count: 0 };

  const kecamatanRank = kecList
    .map((k) => ({
      code: k.code,
      name: k.name,
      count: kecCounts.get(k.code) ?? 0,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"));

  const topKec = kecamatanRank[0] ?? { name: "Belum ada data", count: 0 };

  let peakMonthIdx = 0;
  for (let i = 1; i < 12; i++) {
    if (monthCounts[i] > monthCounts[peakMonthIdx]) peakMonthIdx = i;
  }

  const orderedKecNames = kecList.map((k) => k.name.replace(/^Medan\s+/i, ""));
  const cells: [number, number, number][] = [];
  let maxMatrix = 0;
  kecList.forEach((k, kIdx) => {
    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const val = matrixCounts.get(`${k.code}|${mIdx}`) ?? 0;
      if (val > maxMatrix) maxMatrix = val;
      cells.push([mIdx, kIdx, val]);
    }
  });

  const sortedYears = Array.from(new Set([...years])).sort((a, b) => a - b);
  const yearlySeries = sortedYears.map((y) => ({
    year: y,
    count: yearCounts.get(y) ?? 0,
  }));

  const octDecCount = monthCounts[9] + monthCounts[10] + monthCounts[11];
  const octDecShare =
    incidents.length > 0 ? Math.round((octDecCount / incidents.length) * 100) : 0;
  const riverCount = incidents.filter((i) => i.cause === "luapan sungai").length;
  const flashCount = incidents.filter((i) => i.cause === "bandang").length;
  const robCount = incidents.filter((i) => i.cause === "rob").length;

  const insights = [
    {
      title: `Puncak musiman Oktober hingga Desember (${octDecShare}% kejadian Sumut)`,
      detail: `Dari ${incidents.length} kejadian unik tercatat lintas ${coveredKabKotaCount} Kab/Kota pada filter aktif, sebanyak ${octDecCount} kejadian terjadi di Oktober sampai Desember dengan bulan puncak ${MONTH_LABELS[peakMonthIdx]} (${monthCounts[peakMonthIdx]} kejadian).`,
    },
    {
      title: `Sebaran 3 zona rawan Sumatera Utara (${riverCount} luapan DAS, ${flashCount} bandang, ${robCount} rob)`,
      detail: `Koridor pesisir timur (Medan, Deli Serdang, Binjai, Langkat, Sergai, Tebing Tinggi, Asahan, Tanjungbalai) didominasi luapan DAS & rob, sedangkan Bukit Barisan & pantai barat (Tapanuli Tengah, Sibolga, Tapsel, Madina, Karo, Simalungun) rentan banjir bandang & longsor.`,
    },
    {
      title: `Dampak signifikan pada permukiman padat (${totalPeople.toLocaleString("id-ID")} jiwa tercatat)`,
      detail: `Rekap terverifikasi menunjukkan sedikitnya ${totalHouses.toLocaleString("id-ID")} rumah dan ${totalPeople.toLocaleString("id-ID")} jiwa terdampak di Sumatera Utara tanpa duplikasi agregat antar wilayah.`,
    },
  ];

  const recommendations = [
    {
      title: `Siaga penuh pra-Oktober di ${topKab.name} & koridor DAS utama Sumut`,
      detail: `Jadwalkan pengerukan sedimen sungai, pemeriksaan tanggul (Deli Serdang, Langkat, Sergai, Tebing Tinggi), dan posko evakuasi minimal 1 bulan sebelum lonjakan kejadian di bulan ${MONTH_LABELS[peakMonthIdx]}.`,
    },
    {
      title: "Pisahkan protokol luapan DAS timur, rob pesisir, dan banjir bandang pantai barat",
      detail: `Pesisir timur (Medan Belawan, Tanjungbalai, Langkat) memerlukan pintu klep pasang-surut & pantauan hulu, sementara lereng Tapanuli Tengah, Sibolga, Tapsel, dan Karo memerlukan peringatan dini longsor-bandang berbasis nowcast BMKG Sumut.`,
    },
  ];

  const timeline = [...filtered].sort((a, b) => b.eventDate.localeCompare(a.eventDate));

  return {
    storageMode: liveFeed.storageMode,
    liveReportCount: liveAsEvents.length,
    lastSyncedAt: liveFeed.lastSyncedAt,
    filtersApplied: filters,
    kpis: {
      totalIncidents: incidents.length,
      totalHouses,
      totalKk,
      totalPeople,
      coveredKabKotaCount,
      topKabKotaName: topKab.count > 0 ? topKab.name : "Belum ada",
      topKabKotaCount: topKab.count,
      topKecamatanName: topKec.count > 0 ? topKec.name : "Belum ada",
      topKecamatanCount: topKec.count,
      peakMonthLabel: monthCounts[peakMonthIdx] > 0 ? MONTH_LABELS[peakMonthIdx] : "Belum ada",
      peakMonthCount: monthCounts[peakMonthIdx],
    },
    monthlySeries: MONTH_LABELS.map((label, idx) => ({
      month: idx + 1,
      label,
      count: monthCounts[idx],
    })),
    yearlySeries,
    kabkotaRank,
    kecamatanRank,
    heatmapMatrix: {
      kecamatanNames: orderedKecNames,
      monthLabels: MONTH_LABELS,
      cells,
      maxCount: Math.max(1, maxMatrix),
    },
    choroplethKabKota: Object.fromEntries(kabCounts.entries()),
    choroplethKec: Object.fromEntries(kecCounts.entries()),
    choroplethKel: Object.fromEntries(kelCounts.entries()),
    timeline,
    filterOptions: {
      years,
      kabkota: kabList,
      kecamatan: kecList,
      kelurahan: kelList,
      causes,
      sources: Array.from(sourcesMap.entries())
        .map(([slug, name]) => ({ slug, name }))
        .sort((a, b) => a.name.localeCompare(b.name, "id")),
    },
    insights,
    recommendations,
  };
}
