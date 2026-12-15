import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getGovDashboardData } from "@/lib/server/govDashboard";
import { getHistoryAnalytics } from "@/lib/server/historyData";
import { loadCalibrationMetrics, type CalibrationMetrics } from "@/lib/server/scoresData";
import { getWeatherPayload } from "@/lib/server/weatherData";

export const AI_ANALYST_DISCLAIMER =
  "Analisis AI berbasis data terbuka · indikatif, bukan peringatan resmi";

export const QUICK_ANALYST_PROMPTS = [
  "Kelurahan mana paling prioritas pra-Oktober?",
  "Analisis titik banjir Depan Unimed & Deli Serdang",
  "Bandingkan risiko DAS Deli vs rob Belawan",
  "Jelaskan performa model ML & batasannya",
] as const;

export interface AiAnalystStatus {
  geminiConfigured: boolean;
  configuredModel: string;
  activeProviderLabel: string;
  localFallbackLabel: string;
  envHint: string;
}

export type GeminiProviderMode = "auto" | "ai-studio" | "vertex-express";

export function detectGeminiProvider(
  apiKey: string,
  envProvider = process.env.GEMINI_PROVIDER,
): GeminiProviderMode {
  const forced = envProvider?.trim().toLowerCase();
  if (forced === "vertex-express" || forced === "vertex") return "vertex-express";
  if (forced === "ai-studio" || forced === "gemini") return "ai-studio";
  return apiKey.trim().startsWith("AQ.") ? "auto" : "ai-studio";
}

export function getAiAnalystStatus(): AiAnalystStatus {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const hasKey = Boolean(apiKey);
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
  const providerTag =
    hasKey && detectGeminiProvider(apiKey) === "vertex-express"
      ? `Vertex AI Express (${model})`
      : `Gemini AI Live (${model})`;
  return {
    geminiConfigured: hasKey,
    configuredModel: model,
    activeProviderLabel: hasKey
      ? providerTag
      : "Mode Analitik Lokal (Tanpa API Key)",
    localFallbackLabel: "Mesin Data Terverifikasi (Lokal Deterministik)",
    envHint: "Tambahkan GEMINI_API_KEY (AI Studio AIza... atau AQ....) dan GEMINI_MODEL=gemini-4-hydrogen di Vercel Environment Variables atau .env.local lalu muat ulang server.",
  };
}

export interface SelectedCellInput {
  h3: string;
  kel: string;
  kec: string;
  kab?: string;
  cat?: string;
  res?: number;
  score: number;
  staticScore: number;
  historyScore: number;
  mlLrScore?: number;
  mlRfScore?: number;
  elevationM: number;
  handM: number;
  distRiverM: number;
  kelEventsTotal: number;
}

export interface WhatIfInput {
  scope?: "sumut" | "mebidang" | "medan";
  category?: "all" | "sungai" | "rob" | "urban";
  rainMmHour: number;
  tideSurgeM: number;
  drainageReductionPct: number;
  impactedCells: number;
  baselineImpactedCells: number;
  estimatedAreaKm2: number;
  topKelurahan?: string[];
}

interface SumutMlSummaryFile {
  total_verified_events?: number;
  mebidang_res8?: {
    cells: number;
    categories: Record<string, number>;
    ml: { lr_roc_auc?: number | null; rf_roc_auc?: number | null; n_pos?: number; n_neg?: number };
  };
  sumut_res6?: {
    cells: number;
    categories: Record<string, number>;
    ml: { lr_roc_auc?: number | null; rf_roc_auc?: number | null; n_pos?: number; n_neg?: number };
  };
}

function loadSumutMlSummary(): SumutMlSummaryFile | null {
  try {
    const p = path.join(process.cwd(), "data", "sumut_ml_summary.json");
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, "utf-8")) as SumutMlSummaryFile;
  } catch {
    return null;
  }
}

export interface GroundedFloodContext {
  generatedAt: string;
  activeRegionScope: "sumut" | "mebidang" | "medan";
  activeFloodCategory: "all" | "sungai" | "rob" | "urban";
  datasetScope: {
    medanUniqueIncidents: number;
    sumutTotalIncidents: number;
    sumutPreviewIncidents: number;
    coveredKabKotaCount: number;
    deliSerdangIncidents: number;
    unimedCorridorIncidents: number;
    totalSources: number;
    h3CellsMedan: number;
    h3CellsMebidang: number;
    h3CellsSumut: number;
    period: string;
    incidentDefinition: string;
  };
  seasonalPattern: {
    peakMonth: string;
    peakMonthCount: number;
    octDecCount: number;
    octDecSharePct: number;
  };
  top10Kelurahan: {
    rank: number;
    kelurahan: string;
    kecamatan: string;
    incidents: number;
    dominantCause: string;
    meanFloodScore: number | null;
  }[];
  top10SharePct: number;
  topKabKotaSumut: {
    name: string;
    incidents: number;
  }[];
  deliSerdangHotspots: string[];
  mechanismComparison: {
    dasDeliBaburaSunggal: {
      kecamatan: string[];
      incidents: number;
      dominantMechanism: string;
      meanScore: number | null;
    };
    robPesisirUtara: {
      kecamatan: string[];
      incidents: number;
      dominantMechanism: string;
      meanScore: number | null;
    };
  };
  mlBenchmark: {
    models: {
      id: string;
      name: string;
      cvRocAuc: number;
      cvRocStd: number;
      cvPrAuc: number;
      cvBrier: number;
      cvF1: number;
      spatialGroupRocAuc: number;
      temporalPhysRocAuc: number;
      temporalHybridRocAuc: number | null;
    }[];
    featureImportance: {
      feature: string;
      label: string;
      hypothesisWeight: number;
      rfGini: number;
      rfPermAuc: number;
      logisticPermAuc: number;
    }[];
    limitations: string[];
  } | null;
  liveWeather: {
    location: string;
    hasActiveAlert: boolean;
    alertHeadline: string | null;
    rain3hMm: number;
    forecast6hMm: number;
    soilSaturationPct: number;
    soilStatusLabel: string;
    sourceLabel: string;
  };
  selectedCell: SelectedCellInput | null;
  whatIf: WhatIfInput | null;
}

export interface AiAnalystResult {
  answer: string;
  mode: "gemini" | "deterministic-grounded" | "refused-offtopic";
  model: string;
  apiKeyConfigured: boolean;
  fallbackReason: string | null;
  disclaimer: string;
  citations: string[];
  groundedAt: string;
}

// Rate limiter ringan berbasis hash (tidak pernah menyimpan IP mentah)
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_REQUESTS = 12;
const rateBuckets = new Map<string, number[]>();

export function hashClientKey(rawKey: string): string {
  const salt = process.env.AI_RATE_SALT || "peta-banjir-medan-ai-v1";
  return crypto.createHash("sha256").update(`${salt}:${rawKey}`).digest("hex").slice(0, 24);
}

export function checkAiRateLimit(rawKey: string, nowMs = Date.now()): {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
} {
  const key = hashClientKey(rawKey);
  const cutoff = nowMs - RATE_WINDOW_MS;
  const recent = (rateBuckets.get(key) ?? []).filter((ts) => ts > cutoff);

  if (recent.length >= RATE_MAX_REQUESTS) {
    const oldest = recent[0] ?? nowMs;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + RATE_WINDOW_MS - nowMs) / 1000));
    rateBuckets.set(key, recent);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  recent.push(nowMs);
  rateBuckets.set(key, recent);
  return {
    allowed: true,
    remaining: Math.max(0, RATE_MAX_REQUESTS - recent.length),
    retryAfterSec: 0,
  };
}

export function __resetAiRateLimiterForTests(): void {
  rateBuckets.clear();
}

const DOMAIN_KEYWORDS = [
  "banjir",
  "genangan",
  "medan",
  "sumut",
  "sumatera",
  "deli serdang",
  "unimed",
  "willem iskandar",
  "medan estate",
  "percut",
  "lau dendang",
  "laut dendang",
  "sampali",
  "tanjung morawa",
  "lubuk pakam",
  "batang kuis",
  "patumbak",
  "hamparan perak",
  "sibolangit",
  "mebidang",
  "binjai",
  "langkat",
  "sergai",
  "serdang bedagai",
  "tebing tinggi",
  "asahan",
  "tanjungbalai",
  "batu bara",
  "labuhanbatu",
  "tapanuli",
  "sibolga",
  "nias",
  "gunungsitoli",
  "samosir",
  "humbahas",
  "humbang",
  "karo",
  "dairi",
  "simalungun",
  "padang lawas",
  "paluta",
  "mandailing",
  "madina",
  "kelurahan",
  "kecamatan",
  "kabupaten",
  "sungai",
  "deli",
  "babura",
  "belawan",
  "sunggal",
  "maimun",
  "johor",
  "marelan",
  "labuhan",
  "aur",
  "rob",
  "pasang",
  "pesisir",
  "hujan",
  "gerimis",
  "badai",
  "mendung",
  "cerah",
  "cuaca",
  "prakiraan",
  "bmkg",
  "nowcast",
  "drainase",
  "pompa",
  "normalisasi",
  "bpbd",
  "bnpb",
  "pemko",
  "pemprov",
  "risiko",
  "skor",
  "kerawanan",
  "kategori",
  "h3",
  "dem",
  "elevasi",
  "hand",
  "model",
  "ml",
  "machine learning",
  "random forest",
  "logistic",
  "regresi",
  "hipotesis",
  "auc",
  "roc",
  "brier",
  "f1",
  "feature",
  "fitur",
  "validasi",
  "batasan",
  "keterbatasan",
  "prioritas",
  "oktober",
  "november",
  "desember",
  "musim",
  "rekomendasi",
  "mitigasi",
  "intervensi",
  "simulasi",
  "what-if",
  "sel ini",
  "lokasi ini",
  "data",
  "riwayat",
  "historis",
  "dibi",
  "open-meteo",
  "copernicus",
  "worldcover",
  "twi",
  "cekungan",
  "kedap",
  "tanah",
  "kelembapan",
  "tutupan lahan",
];

const EXPLICIT_OFFTOPIC_PATTERNS = [
  /\b(resep|masak|nasi goreng|rendang|kue)\b/i,
  /\b(bitcoin|kripto|crypto|saham|forex|trading)\b/i,
  /\b(pacar|jodoh|horoskop|zodiak|ramalan cinta)\b/i,
  /\b(puisi cinta|cerpen|lirik lagu|chord gitar|film bioskop)\b/i,
  /\b(politik|pilpres|partai|pemilu|caleg)\b/i,
  /\b(bola|sepak bola|liga inggris|nba|valorant|mobile legends)\b/i,
  /\b(kode python|buatkan website|javascript|react|sql injection|hack)\b/i,
];

export function isFloodDomainQuestion(
  question: string,
  hasSelectedCell = false,
  hasWhatIf = false,
): boolean {
  const q = question.trim().toLowerCase();
  if (q.length < 3) return false;
  if (EXPLICIT_OFFTOPIC_PATTERNS.some((re) => re.test(q))) {
    if (!/\b(banjir|medan|sumut|unimed|deli serdang|bpbd|bmkg|h3|rob|drainase)\b/i.test(q)) {
      return false;
    }
  }
  if (DOMAIN_KEYWORDS.some((kw) => q.includes(kw))) {
    return true;
  }
  if ((hasSelectedCell || hasWhatIf) && /\b(ini|terpilih|kenapa|mengapa|jelaskan|analisis|bandingkan)\b/i.test(q)) {
    return true;
  }
  return false;
}

let cachedBaseContext: {
  expiresAt: number;
  adm4: string;
  base: Omit<GroundedFloodContext, "selectedCell" | "whatIf" | "activeRegionScope" | "activeFloodCategory">;
} | null = null;

export async function buildGroundedFloodContext(opts?: {
  selectedCell?: SelectedCellInput | null;
  whatIf?: WhatIfInput | null;
  adm4?: string;
  regionScope?: "sumut" | "mebidang" | "medan";
  floodCategory?: "all" | "sungai" | "rob" | "urban";
}): Promise<GroundedFloodContext> {
  const adm4 = opts?.adm4 || "12.71.15.1001";
  const activeRegionScope = opts?.regionScope ?? "mebidang";
  const activeFloodCategory = opts?.floodCategory ?? "all";
  const now = Date.now();
  if (cachedBaseContext && cachedBaseContext.adm4 === adm4 && cachedBaseContext.expiresAt > now) {
    return {
      ...cachedBaseContext.base,
      activeRegionScope,
      activeFloodCategory,
      selectedCell: opts?.selectedCell ?? null,
      whatIf: opts?.whatIf ?? null,
    };
  }

  const weatherWithTimeout = Promise.race([
    getWeatherPayload(adm4).catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
  ]);

  const [medanHist, allHist, dsHist, gov, weather] = await Promise.all([
    getHistoryAnalytics({ kabkota: "12.71" }),
    getHistoryAnalytics({ kabkota: "all" }),
    getHistoryAnalytics({ kabkota: "12.07" }),
    getGovDashboardData(),
    weatherWithTimeout,
  ]);
  const calibration: CalibrationMetrics | null = loadCalibrationMetrics();
  const sumutMl = loadSumutMlSummary();

  const octDecCount = allHist.monthlySeries
    .filter((m) => m.month >= 10 && m.month <= 12)
    .reduce((acc, m) => acc + m.count, 0);
  const peakM = [...allHist.monthlySeries].sort((a, b) => b.count - a.count)[0];
  const medanTotal = medanHist.kpis.totalIncidents || 67;
  const sumutTotal = allHist.kpis.totalIncidents;
  const sumutPreviewIncidents = Math.max(0, sumutTotal - medanTotal);

  const unimedEvents = dsHist.timeline.filter((e) =>
    /unimed|willem iskandar|medan estate/i.test(`${e.locationLabel} ${e.kecamatanName}`),
  );
  const dsHotspots = Array.from(
    new Set(dsHist.timeline.slice(0, 8).map((e) => e.locationLabel)),
  ).slice(0, 5);

  const dasKec = ["Medan Maimun", "Medan Johor", "Medan Sunggal", "Medan Baru", "Medan Polonia", "Medan Kota"];
  const robKec = ["Medan Belawan", "Medan Marelan", "Medan Labuhan"];
  const dasEvents = medanHist.timeline.filter((e) => dasKec.includes(e.kecamatanName)).length;
  const robEvents = medanHist.timeline.filter((e) => robKec.includes(e.kecamatanName)).length;

  const kecTopMeans = calibration?.sanity_check.top_5_kecamatan_mean ?? {};
  const dasMeanScore = kecTopMeans["Medan Maimun"] ?? calibration?.sanity_check.high_risk_corridor_mean_score ?? null;
  const robMeanScore = calibration?.sanity_check.high_risk_corridor_mean_score ?? null;

  const bench = calibration?.ml_benchmark;
  const mlBenchmark = bench
    ? {
        models: bench.models.map((m) => ({
          id: m.id,
          name: m.name,
          cvRocAuc: m.cv_roc_auc_mean,
          cvRocStd: m.cv_roc_auc_std,
          cvPrAuc: m.cv_pr_auc_mean,
          cvBrier: m.cv_brier_mean,
          cvF1: m.cv_f1_mean,
          spatialGroupRocAuc: m.spatial_group_roc_auc_mean,
          temporalPhysRocAuc: m.temporal_phys_roc_auc,
          temporalHybridRocAuc: m.temporal_hybrid_roc_auc,
        })),
        featureImportance: bench.feature_importance_summary.map((f) => ({
          feature: f.feature,
          label: f.label,
          hypothesisWeight: f.hypothesis_weight,
          rfGini: f.rf_gini_importance,
          rfPermAuc: f.rf_perm_auc,
          logisticPermAuc: f.logistic_perm_auc,
        })),
        limitations: bench.limitations,
      }
    : null;

  const hourly = weather?.hourlyRain ?? [];
  const rain3hMm =
    Math.round(hourly.slice(0, 3).reduce((sum, p) => sum + p.precipitationMm, 0) * 10) / 10;
  const forecast6hMm =
    Math.round(hourly.slice(3, 9).reduce((sum, p) => sum + p.precipitationMm, 0) * 10) / 10;

  const base: Omit<GroundedFloodContext, "selectedCell" | "whatIf" | "activeRegionScope" | "activeFloodCategory"> = {
    generatedAt: new Date().toISOString(),
    datasetScope: {
      medanUniqueIncidents: medanTotal,
      sumutTotalIncidents: sumutTotal,
      sumutPreviewIncidents,
      coveredKabKotaCount: allHist.kpis.coveredKabKotaCount,
      deliSerdangIncidents: dsHist.kpis.totalIncidents,
      unimedCorridorIncidents: unimedEvents.length,
      totalSources: 19,
      h3CellsMedan: calibration?.total_cells ?? 2269,
      h3CellsMebidang: sumutMl?.mebidang_res8?.cells ?? 3398,
      h3CellsSumut: sumutMl?.sumut_res6?.cells ?? 1691,
      period: "2020-2026",
      incidentDefinition: "1 kejadian = kombinasi unik (kelurahan/kecamatan, tanggal WIB)",
    },
    seasonalPattern: {
      peakMonth: peakM?.label ?? "Nov",
      peakMonthCount: peakM?.count ?? 52,
      octDecCount,
      octDecSharePct: Math.round((octDecCount / Math.max(1, sumutTotal)) * 100),
    },
    top10Kelurahan: gov.top10Kelurahan.slice(0, 10).map((r) => ({
      rank: r.rank,
      kelurahan: r.kelurahanName,
      kecamatan: r.kecamatanName,
      incidents: r.incidentCount,
      dominantCause: r.dominantCause,
      meanFloodScore: r.meanFloodScore,
    })),
    top10SharePct: gov.top10SharePct,
    topKabKotaSumut: allHist.kabkotaRank
      .filter((k) => k.count > 0)
      .slice(0, 8)
      .map((k) => ({ name: k.name, incidents: k.count })),
    deliSerdangHotspots: dsHotspots,
    mechanismComparison: {
      dasDeliBaburaSunggal: {
        kecamatan: dasKec,
        incidents: dasEvents,
        dominantMechanism: "Luapan sungai perkotaan (Sei Deli, Babura, Sunggal) & drainase padat",
        meanScore: dasMeanScore,
      },
      robPesisirUtara: {
        kecamatan: robKec,
        incidents: robEvents,
        dominantMechanism: "Pasang rob pesisir Selat Malaka pada elevasi rendah (<5 m dpl)",
        meanScore: robMeanScore,
      },
    },
    mlBenchmark,
    liveWeather: {
      location: weather
        ? `Kel. ${weather.location.kelurahan}, ${weather.location.kecamatan}`
        : "Kel. Aur, Medan Maimun",
      hasActiveAlert: weather?.nowcast.hasActiveAlert ?? false,
      alertHeadline: weather?.nowcast.alertHeadline ?? null,
      rain3hMm,
      forecast6hMm,
      soilSaturationPct: weather?.rainSummary.soilSaturationPct ?? 0,
      soilStatusLabel: weather?.rainSummary.soilStatusLabel ?? "Normal",
      sourceLabel: "BMKG adm4/Nowcast & Open-Meteo (Hujan + Kelembapan Tanah)",
    },
  };

  cachedBaseContext = {
    expiresAt: now + 60_000,
    adm4,
    base,
  };

  return {
    ...base,
    activeRegionScope,
    activeFloodCategory,
    selectedCell: opts?.selectedCell ?? null,
    whatIf: opts?.whatIf ?? null,
  };
}

export function generateDeterministicGroundedAnswer(
  question: string,
  ctx: GroundedFloodContext,
): { answer: string; citations: string[] } {
  const q = question.toLowerCase();
  const top5 = ctx.top10Kelurahan.slice(0, 5);
  const top5Text = top5
    .map(
      (k) =>
        `${k.rank}. Kel. ${k.kelurahan} (${k.kecamatan}): ${k.incidents} kejadian, pemicu ${k.dominantCause}${
          k.meanFloodScore !== null ? `, skor H3 rata-rata ${k.meanFloodScore}` : ""
        }`,
    )
    .join("\n");

  const citations = [
    `Riwayat Sumut ${ctx.datasetScope.period} (${ctx.datasetScope.sumutTotalIncidents} kejadian di ${ctx.datasetScope.coveredKabKotaCount} Kab/Kota)`,
    `Grid H3 Sumut/Mebidang/Medan (Copernicus DEM 30 m HAND/TWI + ESA WorldCover 10 m + GADM 4.1 + OSM)`,
    ctx.liveWeather.sourceLabel,
  ];

  // 1. Jika pengguna bertanya spesifik tentang sel H3 yang sedang diklik
  if (ctx.selectedCell && /\b(sel ini|lokasi ini|skor ini|kelurahan ini|h3)\b/i.test(q)) {
    const c = ctx.selectedCell;
    const regionLabel = c.kab ? `${c.kel}, ${c.kec} (${c.kab})` : `Kel. ${c.kel}, ${c.kec}`;
    const mlCompare =
      typeof c.mlLrScore === "number" && typeof c.mlRfScore === "number"
        ? `Perbandingan 3 model pada sel ini: Hipotesis Gabungan ${c.score.toFixed(1)}/100 (fisik ${(c.staticScore * 100).toFixed(1)}), Logistic Regression OOF ${c.mlLrScore.toFixed(1)}%, dan Random Forest OOF ${c.mlRfScore.toFixed(1)}%.`
        : `Skor gabungan sel ini ${c.score.toFixed(1)}/100 (fisik ${(c.staticScore * 100).toFixed(1)}, riwayat ${(c.historyScore * 100).toFixed(1)}).`;
    return {
      answer: [
        `Analisis Sel Terpilih: ${regionLabel} (${c.h3})`,
        `- ${mlCompare}`,
        `- Faktor fisik DEM 30 m: elevasi ${c.elevationM} m dpl, HAND +${c.handM} m dari saluran/sungai, jarak sungai ${c.distRiverM.toLocaleString("id-ID")} m, serta ${c.kelEventsTotal} kejadian banjir tercatat di sekitar lokasi.`,
        `- Kondisi cuaca & tanah live (${ctx.liveWeather.location}): hujan 3 jam ${ctx.liveWeather.rain3hMm} mm, prakiraan 6 jam ${ctx.liveWeather.forecast6hMm} mm, kejenuhan tanah ${ctx.liveWeather.soilSaturationPct}% (${ctx.liveWeather.soilStatusLabel})${ctx.liveWeather.hasActiveAlert ? `, peringatan dini aktif: ${ctx.liveWeather.alertHeadline}` : ", belum ada peringatan nowcast aktif"}.`,
      ].join("\n"),
      citations: [...citations, `Sel H3 ${c.h3}`],
    };
  }

  // 2. Analisis spesifik Depan Unimed / Deli Serdang / Percut Sei Tuan / Mebidang
  if (/\b(unimed|willem iskandar|medan estate|deli serdang|percut|lau dendang|laut dendang|sampali|tanjung morawa|mebidang)\b/i.test(q)) {
    return {
      answer: [
        `Analisis Risiko Banjir Kab. Deli Serdang & Koridor Depan Unimed (Percut Sei Tuan):`,
        `- Rekap terverifikasi mencatat ${ctx.datasetScope.deliSerdangIncidents} kejadian banjir unik di Kab. Deli Serdang (${ctx.datasetScope.unimedCorridorIncidents} kejadian khusus di koridor Depan Kampus Unimed / Jl. Willem Iskandar / Medan Estate, Kec. Percut Sei Tuan).`,
        `- Mekanisme dominan Depan Unimed: genangan urban & drainase (kategori Urban/Drainase) akibat cekungan badan jalan lebih rendah dari saluran parit sehingga hujan deras cepat merendam setinggi 30-60 cm dan memicu kendaraan mogok.`,
        `- Titik rawan Deli Serdang lainnya: Jl. Perhubungan Laut Dendang, Jl. Meteorologi, Desa Sampali, Tanjung Morawa, Sunggal, Patumbak, Batang Kuis, dan Sibolangit (bandang).`,
        `- Aksi peta: pilih cakupan "Mebidang (+Deli Serdang)" dan filter kategori "Urban / Drainase" lalu jalankan Simulator What-If 3D untuk menguji dampak normalisasi drainase (-35% limpasan).`,
      ].join("\n"),
      citations: [
        `Riwayat Deli Serdang (${ctx.datasetScope.deliSerdangIncidents} kejadian terverifikasi detikSumut/Kompas/Antara/CNN)`,
        `Grid Mebidang H3 Res-8 (${ctx.datasetScope.h3CellsMebidang.toLocaleString("id-ID")} sel)`,
      ],
    };
  }

  // 2b. Pertanyaan langsung tentang cuaca / apakah nanti hujan (BMKG + Open-Meteo Live)
  if (
    /\b(hujan|gerimis|mendung|cerah|cuaca|prakiraan|badai|nowcast|kelembapan|tanah)\b/i.test(q) &&
    !/\b(ml|model|auc|random forest|logistic|simulasi|what-if|bpbd|rekomendasi|prioritas|oktober|unimed|deli serdang|banding)\b/i.test(q)
  ) {
    const rainOutlook =
      ctx.liveWeather.forecast6hMm >= 10
        ? "Berpotensi hujan sedang-lebat dalam 6 jam ke depan."
        : ctx.liveWeather.forecast6hMm >= 1
          ? "Berpotensi hujan ringan-sedang dalam 6 jam ke depan."
          : "Prakiraan 6 jam ke depan cenderung rendah hujan (<1 mm), tetap pantau pembaruan BMKG.";
    return {
      answer: [
        `Prakiraan Cuaca & Kejenuhan Tanah Live (${ctx.liveWeather.location}):`,
        `- Status 6 jam ke depan: ${rainOutlook}`,
        `- Curah hujan 3 jam terakhir: ${ctx.liveWeather.rain3hMm} mm · Prakiraan 6 jam ke depan: ${ctx.liveWeather.forecast6hMm} mm.`,
        `- Kejenuhan tanah permukaan (Open-Meteo): ${ctx.liveWeather.soilSaturationPct}% (${ctx.liveWeather.soilStatusLabel}).`,
        `- Nowcast BMKG Sumut: ${ctx.liveWeather.hasActiveAlert ? `AKTIF - ${ctx.liveWeather.alertHeadline}` : "Belum ada peringatan dini nowcast aktif"}.`,
      ].join("\n"),
      citations: [ctx.liveWeather.sourceLabel],
    };
  }

  // 3. Jika pengguna bertanya tentang Simulator What-If / skenario drainase
  if (ctx.whatIf && /\b(simulasi|what-if|intervensi|skenario|drainase)\b/i.test(q) && !/\b(bpbd|rekomendasi)\b/i.test(q)) {
    const w = ctx.whatIf;
    const avoided = Math.max(0, w.baselineImpactedCells - w.impactedCells);
    const pct = w.baselineImpactedCells > 0 ? Math.round((avoided / w.baselineImpactedCells) * 1000) / 10 : 0;
    const scopeLabel =
      w.scope === "sumut"
        ? `Seluruh Sumut (${ctx.datasetScope.h3CellsSumut.toLocaleString("id-ID")} sel res-6)`
        : w.scope === "mebidang"
          ? `Mebidang (${ctx.datasetScope.h3CellsMebidang.toLocaleString("id-ID")} sel res-8)`
          : `Kota Medan (${ctx.datasetScope.h3CellsMedan.toLocaleString("id-ID")} sel res-9)`;
    return {
      answer: [
        `Hasil Simulator What-If Aktif - ${scopeLabel} (Hujan ${w.rainMmHour} mm/jam · Rob +${w.tideSurgeM} m · Drainase -${w.drainageReductionPct}%):`,
        `- Sel H3 terdampak: ${w.impactedCells.toLocaleString("id-ID")} sel (estimasi +/-${w.estimatedAreaKm2} km2).`,
        w.drainageReductionPct > 0
          ? `- Dampak intervensi drainase ${w.drainageReductionPct}%: menurunkan risiko sebesar ${avoided.toLocaleString("id-ID")} sel (-${pct}%) dibanding baseline ${w.baselineImpactedCells.toLocaleString("id-ID")} sel tanpa intervensi.`
          : `- Tip evaluasi: geser slider Intervensi Drainase (20-50%) untuk menghitung penurunan luas terdampak secara langsung.`,
        w.topKelurahan?.length
          ? `- Wilayah paling terdampak di skenario ini: ${w.topKelurahan.slice(0, 5).join(", ")}.`
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
      citations: [...citations, "Simulator What-If Copernicus DEM 30 m"],
    };
  }

  // 4. Perbandingan DAS Deli vs Rob Belawan
  if (/\b(deli|belawan|rob|pesisir|banding|mekanisme)\b/i.test(q)) {
    const das = ctx.mechanismComparison.dasDeliBaburaSunggal;
    const rob = ctx.mechanismComparison.robPesisirUtara;
    return {
      answer: [
        `Perbandingan Dua Rezim Banjir Kota Medan & Koridor Pesisir (${ctx.datasetScope.medanUniqueIncidents} kejadian Medan dari total ${ctx.datasetScope.sumutTotalIncidents} kejadian Sumut):`,
        `1. Koridor DAS Deli, Babura & Sunggal (${das.kecamatan.slice(0, 4).join(", ")}): mencatat ${das.incidents} kejadian dengan pemicu utama ${das.dominantMechanism}. Rata-rata skor tertinggi berada di Medan Maimun (${das.meanScore ?? 78.9}/100).`,
        `2. Koridor Pesisir Utara (${rob.kecamatan.join(", ")} serta pesisir Hamparan Perak & Tanjungbalai): mencatat ${rob.incidents} kejadian di Medan Utara akibat ${rob.dominantMechanism}.`,
        `Implikasi kebijakan: penanganan DAS tengah-selatan membutuhkan normalisasi sungai, kolam retensi, dan pembersihan drainase padat (termasuk perbatasan Medan-Deli Serdang di Depan Unimed), sedangkan pesisir utara memprioritaskan tanggul rob & pintu klep.`,
      ].join("\n"),
      citations,
    };
  }

  // 5. Performa model ML & keterbatasannya
  if (/\b(ml|model|auc|random forest|logistic|hipotesis|akurasi|batas|keterbatasan|fitur|feature)\b/i.test(q) && ctx.mlBenchmark) {
    const mHyp = ctx.mlBenchmark.models.find((m) => m.id === "hypothesis_baseline");
    const mLr = ctx.mlBenchmark.models.find((m) => m.id === "logistic_regression");
    const mRf = ctx.mlBenchmark.models.find((m) => m.id === "random_forest");
    const topFeat = [...ctx.mlBenchmark.featureImportance].sort((a, b) => b.rfGini - a.rfGini);
    const featCount = ctx.mlBenchmark.featureImportance.length;
    return {
      answer: [
        `Benchmark 3 Model ML pada ${ctx.datasetScope.h3CellsMedan.toLocaleString("id-ID")} Sel H3 Medan (${featCount} fitur fisik murni: DEM 30 m HAND/TWI/cekungan + ESA WorldCover 10 m + OSM, nol data leakage):`,
        `- 1. Bobot Hipotesis Fisik: ROC-AUC CV ${mHyp?.cvRocAuc.toFixed(3)} · PR-AUC ${mHyp?.cvPrAuc.toFixed(3)} · Brier ${mHyp?.cvBrier.toFixed(3)} · F1 ${mHyp?.cvF1.toFixed(3)} · Temporal hybrid ${mHyp?.temporalHybridRocAuc?.toFixed(3) ?? "N/A"}.`,
        `- 2. Logistic Regression (balanced): ROC-AUC CV ${mLr?.cvRocAuc.toFixed(3)} (+/-${mLr?.cvRocStd.toFixed(3)}) · PR-AUC ${mLr?.cvPrAuc.toFixed(3)} · Brier ${mLr?.cvBrier.toFixed(3)} · Temporal hybrid ${mLr?.temporalHybridRocAuc?.toFixed(3) ?? "N/A"}.`,
        `- 3. Random Forest (depth=8, balanced): ROC-AUC CV tertinggi ${mRf?.cvRocAuc.toFixed(3)} (+/-${mRf?.cvRocStd.toFixed(3)}) · PR-AUC ${mRf?.cvPrAuc.toFixed(3)} · Brier ${mRf?.cvBrier.toFixed(3)} · F1 ${mRf?.cvF1.toFixed(3)} · GroupKFold lintas kelurahan ${mRf?.spatialGroupRocAuc.toFixed(3)} · Temporal fisik ${mRf?.temporalPhysRocAuc.toFixed(3)} / hybrid ${mRf?.temporalHybridRocAuc?.toFixed(3) ?? "N/A"}.`,
        `- Faktor dominan (RF Gini): ${topFeat.map((f) => `${f.label} (${Math.round(f.rfGini * 100)}%)`).join(", ")}.`,
        `- Batasan jujur: (a) Copernicus DEM 30 m belum menangkap drainase mikro; (b) label kejadian historis berada di level centroid kelurahan/kecamatan; (c) penurunan ROC-AUC pada StratifiedGroupKFold (${mRf?.cvRocAuc.toFixed(3)} -> ${mRf?.spatialGroupRocAuc.toFixed(3)}) menunjukkan efek autokorelasi spasial antar-sel bertetangga.`,
      ].join("\n"),
      citations: [...citations, "data/calibration_metrics.json (5-fold SKF + GroupKF + Temporal)"],
    };
  }

  // 6. Ringkasan rekomendasi BPBD Medan & Sumut
  if (/\b(bpbd|rekomendasi|kebijakan|pemko|pemprov|mitigasi|instansi|aksi|sumut|sumatera)\b/i.test(q)) {
    const topKabText = ctx.topKabKotaSumut
      .slice(0, 5)
      .map((k) => `${k.name} (${k.incidents})`)
      .join(", ");
    return {
      answer: [
        `Ringkasan Rekomendasi Berbasis Data untuk BPBD Sumut & Kota Medan (${ctx.datasetScope.sumutTotalIncidents} kejadian di ${ctx.datasetScope.coveredKabKotaCount} Kab/Kota):`,
        `1. Prioritas Pra-Oktober: ${ctx.seasonalPattern.octDecSharePct}% (${ctx.seasonalPattern.octDecCount}/${ctx.datasetScope.sumutTotalIncidents}) kejadian terjadi Oktober-Desember (puncak ${ctx.seasonalPattern.peakMonth}). Kab/Kota teratas: ${topKabText}.`,
        `2. Top-5 Kelurahan Medan (${ctx.top10SharePct}% beban di Top-10) & Koridor Mebidang (Deli Serdang: ${ctx.datasetScope.deliSerdangIncidents} kejadian termasuk Depan Unimed / Percut Sei Tuan):`,
        top5Text,
        `3. Intervensi Berbasis Kategori: pisahkan normalisasi sungai/tanggul (DAS Deli, Belumai, Padang, Asahan), rehabilitasi parit/drainase urban (Depan Unimed - Medan Estate), tanggul rob pesisir (Belawan - Tanjungbalai), serta peringatan dini bandang Bukit Barisan & Kepulauan Nias.`,
      ].join("\n"),
      citations,
    };
  }

  // 7. Default / prioritas pra-Oktober
  return {
    answer: [
      `Prioritas Wilayah Pra-Oktober Sumatera Utara & Kota Medan (${ctx.datasetScope.sumutTotalIncidents} kejadian unik lintas ${ctx.datasetScope.coveredKabKotaCount} Kab/Kota, ${ctx.datasetScope.period}):`,
      `- Pola musiman: ${ctx.seasonalPattern.octDecSharePct}% (${ctx.seasonalPattern.octDecCount} kejadian) terjadi pada Oktober-Desember dengan puncak ${ctx.seasonalPattern.peakMonth} (${ctx.seasonalPattern.peakMonthCount} kejadian).`,
      `- Konsentrasi Kota Medan (${ctx.top10SharePct}% pada 10 kelurahan teratas) + Kab. Deli Serdang (${ctx.datasetScope.deliSerdangIncidents} kejadian, termasuk ${ctx.datasetScope.unimedCorridorIncidents} kejadian Depan Unimed / Percut Sei Tuan):`,
      top5Text,
      `- Cuaca & kelembapan tanah live (${ctx.liveWeather.location}): hujan 3 jam ${ctx.liveWeather.rain3hMm} mm, prakiraan 6 jam ${ctx.liveWeather.forecast6hMm} mm, tanah ${ctx.liveWeather.soilSaturationPct}% (${ctx.liveWeather.soilStatusLabel}) (${ctx.liveWeather.hasActiveAlert ? `Nowcast aktif: ${ctx.liveWeather.alertHeadline}` : "belum ada peringatan nowcast Sumut"}).`,
    ].join("\n"),
    citations,
  };
}

function extractTextFromInteractionsResponse(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;
  if (typeof obj.output_text === "string" && obj.output_text.trim()) {
    return obj.output_text.trim();
  }
  const steps = Array.isArray(obj.steps) ? obj.steps : [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i] as Record<string, unknown> | undefined;
    if (step?.type === "model_output" && Array.isArray(step.content)) {
      const texts = step.content
        .filter((c): c is { type: string; text: string } => {
          const rec = c as Record<string, unknown>;
          return rec?.type === "text" && typeof rec?.text === "string";
        })
        .map((c) => c.text.trim())
        .filter(Boolean);
      if (texts.length > 0) return texts.join("\n");
    }
  }
  const outputs = Array.isArray(obj.outputs) ? obj.outputs : [];
  if (outputs.length > 0) {
    const outTexts = outputs
      .filter((o): o is { type?: string; text: string } => {
        const rec = o as Record<string, unknown>;
        return (
          typeof rec?.text === "string" &&
          rec.type !== "thought" &&
          rec.type !== "thought_summary"
        );
      })
      .map((o) => o.text.trim())
      .filter(Boolean);
    if (outTexts.length > 0) return outTexts.join("\n");
  }
  return null;
}

function extractTextFromGenerateContentResponse(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const obj = data as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  };
  const parts = obj.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  const nonThought = parts
    .filter((p) => !p?.thought && typeof p?.text === "string")
    .map((p) => (p.text as string).trim())
    .filter(Boolean);
  if (nonThought.length > 0) return nonThought.join("\n");
  const allTexts = parts
    .map((p) => (typeof p?.text === "string" ? p.text.trim() : ""))
    .filter(Boolean);
  return allTexts.length > 0 ? allTexts.join("\n") : null;
}

async function callVertexExpressGenerateContent(
  apiKey: string,
  modelName: string,
  systemInstruction: string,
  promptInput: string,
  apiVersion: "v1" | "v1beta1" = "v1",
): Promise<{ text: string; model: string } | { error: string; status?: number }> {
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 18000);
    const url = `https://aiplatform.googleapis.com/${apiVersion}/publishers/google/models/${encodeURIComponent(modelName)}:generateContent`;
    const resp = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: promptInput }] }],
      }),
    });
    clearTimeout(t);
    if (resp.ok) {
      const text = extractTextFromGenerateContentResponse(await resp.json());
      if (text) return { text, model: modelName };
      return { error: `Output kosong (vertex:${modelName})` };
    }
    return { error: `HTTP ${resp.status} (vertex-${apiVersion}:${modelName})`, status: resp.status };
  } catch {
    return { error: `Timeout/jaringan (vertex-${apiVersion}:${modelName})` };
  }
}

async function callAiStudioInteractions(
  apiKey: string,
  modelName: string,
  systemInstruction: string,
  promptInput: string,
  timeoutMs = 11000,
): Promise<{ text: string; model: string } | { error: string; status?: number }> {
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), timeoutMs);
    const resp = await fetch("https://generativelanguage.googleapis.com/v1/interactions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        model: modelName,
        system_instruction: systemInstruction,
        input: promptInput,
        store: false,
      }),
    });
    clearTimeout(t);
    if (resp.ok) {
      const text = extractTextFromInteractionsResponse(await resp.json());
      if (text) return { text, model: modelName };
      return { error: `Output kosong (interactions:${modelName})` };
    }
    return { error: `HTTP ${resp.status} (interactions:${modelName})`, status: resp.status };
  } catch {
    return { error: `Timeout/jaringan (interactions:${modelName})` };
  }
}

async function callAiStudioGenerateContent(
  apiKey: string,
  modelName: string,
  systemInstruction: string,
  promptInput: string,
): Promise<{ text: string; model: string } | { error: string; status?: number }> {
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 18000);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
    const resp = await fetch(url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: promptInput }] }],
      }),
    });
    clearTimeout(t);
    if (resp.ok) {
      const text = extractTextFromGenerateContentResponse(await resp.json());
      if (text) return { text, model: modelName };
      return { error: `Output kosong (${modelName})` };
    }
    return { error: `HTTP ${resp.status} (${modelName})`, status: resp.status };
  } catch {
    return { error: `Timeout/jaringan (${modelName})` };
  }
}

async function tryVertexExpressModels(
  apiKey: string,
  models: string[],
  systemInstruction: string,
  promptInput: string,
  errors: string[],
): Promise<{ text: string; model: string } | null> {
  for (const modelName of models) {
    const res = await callVertexExpressGenerateContent(apiKey, modelName, systemInstruction, promptInput, "v1");
    if ("text" in res) return res;
    errors.push(res.error);
    if (res.status === 404) {
      const betaRes = await callVertexExpressGenerateContent(apiKey, modelName, systemInstruction, promptInput, "v1beta1");
      if ("text" in betaRes) return betaRes;
      errors.push(betaRes.error);
    }
    if (res.status === 401 || res.status === 403) {
      break;
    }
  }
  return null;
}

async function callGeminiWithFallback(
  apiKey: string,
  configuredModel: string,
  systemInstruction: string,
  promptInput: string,
): Promise<{ text: string; model: string } | { errorReason: string }> {
  const provider = detectGeminiProvider(apiKey);
  const errors: string[] = [];
  const activeModels = Array.from(
    new Set([configuredModel, "gemini-4-hydrogen", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]),
  );

  // 1. Jika user secara eksplisit memilih GEMINI_PROVIDER=vertex-express, coba Vertex lebih dulu
  if (provider === "vertex-express") {
    const vertexOut = await tryVertexExpressModels(apiKey, activeModels, systemInstruction, promptInput, errors);
    if (vertexOut) return vertexOut;
  }

  // 2. Jalur utama: Gemini Interactions API v1 (mendukung kunci AIza... maupun AQ.*) + failover model aktif
  let authRejectedOnAiStudio = false;
  for (let i = 0; i < activeModels.length; i++) {
    const modelName = activeModels[i];
    const timeoutMs = i === 0 ? 11000 : 8000;
    let res = await callAiStudioInteractions(apiKey, modelName, systemInstruction, promptInput, timeoutMs);
    if ("text" in res) return res;
    if (res.status === 503) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      res = await callAiStudioInteractions(apiKey, modelName, systemInstruction, promptInput, 8000);
      if ("text" in res) return res;
    }
    errors.push(res.error);
    if (res.status === 401 || res.status === 403) {
      authRejectedOnAiStudio = true;
      break;
    }
  }

  // 3. Cadangan generateContent Gemini API bila Interactions API tidak mengembalikan auth error
  if (!authRejectedOnAiStudio) {
    for (const modelName of activeModels.slice(0, 2)) {
      const gcRes = await callAiStudioGenerateContent(apiKey, modelName, systemInstruction, promptInput);
      if ("text" in gcRes) return gcRes;
      errors.push(gcRes.error);
      if (gcRes.status === 401 || gcRes.status === 403) {
        authRejectedOnAiStudio = true;
        break;
      }
    }
  }

  // 4. Fallback ke Vertex AI Express HANYA jika kunci AQ.* ditolak auth (401/403) di Gemini API
  if (provider === "auto" && authRejectedOnAiStudio) {
    const vertexOut = await tryVertexExpressModels(apiKey, activeModels, systemInstruction, promptInput, errors);
    if (vertexOut) return vertexOut;
  }

  return { errorReason: errors.slice(0, 2).join(" · ") || "Gemini API tidak merespons" };
}

export async function runGroundedAiAnalyst(params: {
  question: string;
  selectedCell?: SelectedCellInput | null;
  whatIf?: WhatIfInput | null;
  adm4?: string;
  regionScope?: "sumut" | "mebidang" | "medan";
  floodCategory?: "all" | "sungai" | "rob" | "urban";
  forceLocalMode?: boolean;
}): Promise<AiAnalystResult> {
  const question = params.question.trim();
  const hasCell = Boolean(params.selectedCell);
  const hasWhatIf = Boolean(params.whatIf);
  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const apiKeyConfigured = Boolean(apiKey);

  if (!isFloodDomainQuestion(question, hasCell, hasWhatIf)) {
    return {
      answer:
        "Maaf, AI Analis ini dibatasi khusus untuk analisis risiko banjir, cuaca BMKG, pemodelan ML H3, dan rekomendasi mitigasi Provinsi Sumatera Utara (termasuk Kota Medan, Deli Serdang/Unimed, dan 33 Kab/Kota). Silakan ajukan pertanyaan terkait data banjir atau gunakan 4 tombol pertanyaan cepat di bawah.",
      mode: "refused-offtopic",
      model: "guardrail-topic",
      apiKeyConfigured,
      fallbackReason: null,
      disclaimer: AI_ANALYST_DISCLAIMER,
      citations: [],
      groundedAt: new Date().toISOString(),
    };
  }

  const ctx = await buildGroundedFloodContext({
    selectedCell: params.selectedCell,
    whatIf: params.whatIf,
    adm4: params.adm4,
    regionScope: params.regionScope,
    floodCategory: params.floodCategory,
  });

  const geminiModel = process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
  let fallbackReason: string | null = null;

  if (apiKeyConfigured && !params.forceLocalMode) {
    const systemInstruction = [
      "Anda adalah AI Analis Spasial Risiko Banjir untuk dashboard 'Peta Banjir Sumatera Utara & Kota Medan'.",
      "ATURAN KETAT:",
      "1. Jawab HANYA berdasarkan JSON data terverifikasi yang diberikan. DILARANG mengarang angka, nama lokasi, atau sumber di luar JSON.",
      "2. Jawab ringkas (maksimal 6 poin atau ~170 kata), tajam, dalam bahasa Indonesia formal-ringkas untuk juri dan pembuat kebijakan BPBD.",
      "3. Jika ditanya topik di luar banjir/cuaca/ML/mitigasi Sumatera Utara & Medan, tolak dengan sopan.",
      "4. Jangan gunakan tanda hubung panjang (em dash). Sebutkan batasan data (DEM 30 m & centroid wilayah) bila relevan dengan akurasi ML.",
    ].join("\n");

    const promptInput = [
      `PERTANYAAN PENGGUNA:\n${question}`,
      `DATA TERVERIFIKASI (JSON):\n${JSON.stringify(ctx)}`,
    ].join("\n\n");

    const geminiOut = await callGeminiWithFallback(apiKey, geminiModel, systemInstruction, promptInput);
    if ("text" in geminiOut) {
      return {
        answer: geminiOut.text.replace(/\u2014/g, "-"),
        mode: "gemini",
        model: geminiOut.model,
        apiKeyConfigured: true,
        fallbackReason: null,
        disclaimer: AI_ANALYST_DISCLAIMER,
        citations: [
          `Riwayat Sumut ${ctx.datasetScope.period} (${ctx.datasetScope.sumutTotalIncidents} kejadian di ${ctx.datasetScope.coveredKabKotaCount} Kab/Kota)`,
          `Benchmark 3 Model ML (${ctx.datasetScope.h3CellsMedan.toLocaleString("id-ID")} sel Medan · ${ctx.datasetScope.h3CellsMebidang.toLocaleString("id-ID")} sel Mebidang · ${ctx.datasetScope.h3CellsSumut.toLocaleString("id-ID")} sel Sumut)`,
          ctx.liveWeather.sourceLabel,
        ],
        groundedAt: ctx.generatedAt,
      };
    }
    fallbackReason = `Fallback sementara (${geminiOut.errorReason})`;
  } else if (params.forceLocalMode) {
    fallbackReason = "Pratinjau Mode Lokal aktif (perbandingan sebelum pasang API Key)";
  } else {
    fallbackReason = "API Key Gemini belum dipasang di server";
  }

  const fallback = generateDeterministicGroundedAnswer(question, ctx);
  return {
    answer: fallback.answer,
    mode: "deterministic-grounded",
    model: "grounded-data-engine",
    apiKeyConfigured,
    fallbackReason,
    disclaimer: AI_ANALYST_DISCLAIMER,
    citations: fallback.citations,
    groundedAt: ctx.generatedAt,
  };
}
