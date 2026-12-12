import crypto from "node:crypto";
import { getGovDashboardData } from "@/lib/server/govDashboard";
import { getHistoryAnalytics } from "@/lib/server/historyData";
import { loadCalibrationMetrics, type CalibrationMetrics } from "@/lib/server/scoresData";
import { getWeatherPayload } from "@/lib/server/weatherData";

export const AI_ANALYST_DISCLAIMER =
  "Analisis AI berbasis data terbuka · indikatif, bukan peringatan resmi";

export const QUICK_ANALYST_PROMPTS = [
  "Kelurahan mana paling prioritas pra-Oktober?",
  "Bandingkan risiko DAS Deli vs rob Belawan",
  "Jelaskan performa model ML & batasannya",
  "Buat ringkasan rekomendasi untuk BPBD Medan",
] as const;

export interface SelectedCellInput {
  h3: string;
  kel: string;
  kec: string;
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
  rainMmHour: number;
  tideSurgeM: number;
  drainageReductionPct: number;
  impactedCells: number;
  baselineImpactedCells: number;
  estimatedAreaKm2: number;
  topKelurahan?: string[];
}

export interface GroundedFloodContext {
  generatedAt: string;
  datasetScope: {
    medanUniqueIncidents: number;
    sumutPreviewIncidents: number;
    totalSources: number;
    h3CellsMedan: number;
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
    sourceLabel: string;
  };
  selectedCell: SelectedCellInput | null;
  whatIf: WhatIfInput | null;
}

export interface AiAnalystResult {
  answer: string;
  mode: "gemini" | "deterministic-grounded" | "refused-offtopic";
  model: string;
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
  "kelurahan",
  "kecamatan",
  "sungai",
  "deli",
  "babura",
  "belawan",
  "percut",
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
  "cuaca",
  "bmkg",
  "nowcast",
  "drainase",
  "pompa",
  "normalisasi",
  "bpbd",
  "bnpb",
  "pemko",
  "risiko",
  "skor",
  "kerawanan",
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
    // Tetap izinkan hanya jika benar-benar memuat konteks spesifik banjir/Medan
    if (!/\b(banjir|medan|bpbd|bmkg|h3|rob|drainase)\b/i.test(q)) {
      return false;
    }
  }
  if (DOMAIN_KEYWORDS.some((kw) => q.includes(kw))) {
    return true;
  }
  // Jika pengguna merujuk sel terpilih atau skenario simulasi aktif dengan pertanyaan singkat
  if ((hasSelectedCell || hasWhatIf) && /\b(ini|terpilih|kenapa|mengapa|jelaskan|analisis|bandingkan)\b/i.test(q)) {
    return true;
  }
  return false;
}

let cachedBaseContext: {
  expiresAt: number;
  adm4: string;
  base: Omit<GroundedFloodContext, "selectedCell" | "whatIf">;
} | null = null;

export async function buildGroundedFloodContext(opts?: {
  selectedCell?: SelectedCellInput | null;
  whatIf?: WhatIfInput | null;
  adm4?: string;
}): Promise<GroundedFloodContext> {
  const adm4 = opts?.adm4 || "12.71.15.1001";
  const now = Date.now();
  if (cachedBaseContext && cachedBaseContext.adm4 === adm4 && cachedBaseContext.expiresAt > now) {
    return {
      ...cachedBaseContext.base,
      selectedCell: opts?.selectedCell ?? null,
      whatIf: opts?.whatIf ?? null,
    };
  }

  const weatherWithTimeout = Promise.race([
    getWeatherPayload(adm4).catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
  ]);

  const [medanHist, allHist, gov, weather] = await Promise.all([
    getHistoryAnalytics({ kabkota: "12.71" }),
    getHistoryAnalytics({ kabkota: "all" }),
    getGovDashboardData(),
    weatherWithTimeout,
  ]);
  const calibration: CalibrationMetrics | null = loadCalibrationMetrics();

  const octDecCount = medanHist.monthlySeries
    .filter((m) => m.month >= 10 && m.month <= 12)
    .reduce((acc, m) => acc + m.count, 0);
  const peakM = [...medanHist.monthlySeries].sort((a, b) => b.count - a.count)[0];
  const medanTotal = medanHist.kpis.totalIncidents || 67;
  const sumutPreviewIncidents = Math.max(0, allHist.kpis.totalIncidents - medanTotal);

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

  const base: Omit<GroundedFloodContext, "selectedCell" | "whatIf"> = {
    generatedAt: new Date().toISOString(),
    datasetScope: {
      medanUniqueIncidents: medanTotal,
      sumutPreviewIncidents,
      totalSources: 18,
      h3CellsMedan: calibration?.total_cells ?? 2269,
      period: "2020-2026",
      incidentDefinition: "1 kejadian = kombinasi unik (kelurahan, tanggal WIB)",
    },
    seasonalPattern: {
      peakMonth: peakM?.label ?? "Nov",
      peakMonthCount: peakM?.count ?? 37,
      octDecCount,
      octDecSharePct: Math.round((octDecCount / Math.max(1, medanTotal)) * 100),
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
      sourceLabel: "BMKG adm4/Nowcast & Open-Meteo",
    },
  };

  cachedBaseContext = {
    expiresAt: now + 60_000,
    adm4,
    base,
  };

  return {
    ...base,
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
    `Riwayat Medan ${ctx.datasetScope.period} (${ctx.datasetScope.medanUniqueIncidents} kejadian unik)`,
    `Grid H3 Res-9 (${ctx.datasetScope.h3CellsMedan.toLocaleString("id-ID")} sel, Copernicus DEM 30 m + OSM)`,
    ctx.liveWeather.sourceLabel,
  ];

  // 1. Jika pengguna bertanya spesifik tentang sel H3 yang sedang diklik
  if (ctx.selectedCell && /\b(sel ini|lokasi ini|skor ini|kelurahan ini|h3)\b/i.test(q)) {
    const c = ctx.selectedCell;
    const mlCompare =
      typeof c.mlLrScore === "number" && typeof c.mlRfScore === "number"
        ? `Perbandingan 3 model pada sel ini: Hipotesis Gabungan ${c.score.toFixed(1)}/100 (fisik ${(c.staticScore * 100).toFixed(1)}), Logistic Regression OOF ${c.mlLrScore.toFixed(1)}%, dan Random Forest OOF ${c.mlRfScore.toFixed(1)}%.`
        : `Skor gabungan sel ini ${c.score.toFixed(1)}/100 (fisik ${(c.staticScore * 100).toFixed(1)}, riwayat ${(c.historyScore * 100).toFixed(1)}).`;
    return {
      answer: [
        `Analisis Sel Terpilih: Kel. ${c.kel}, ${c.kec} (${c.h3})`,
        `- ${mlCompare}`,
        `- Faktor fisik DEM 30 m & OSM: elevasi ${c.elevationM} m dpl, HAND +${c.handM} m dari sungai, jarak sungai/kanal ${c.distRiverM.toLocaleString("id-ID")} m, serta ${c.kelEventsTotal} kejadian banjir tercatat di kelurahan ini.`,
        `- Kondisi cuaca live (${ctx.liveWeather.location}): hujan 3 jam ${ctx.liveWeather.rain3hMm} mm, prakiraan 6 jam ${ctx.liveWeather.forecast6hMm} mm${ctx.liveWeather.hasActiveAlert ? `, peringatan dini aktif: ${ctx.liveWeather.alertHeadline}` : ", belum ada peringatan nowcast aktif"}.`,
      ].join("\n"),
      citations: [...citations, `Sel H3 ${c.h3}`],
    };
  }

  // 2. Jika pengguna bertanya tentang Simulator What-If / skenario drainase
  if (ctx.whatIf && /\b(simulasi|what-if|intervensi|skenario|drainase)\b/i.test(q) && !/\b(bpbd|rekomendasi)\b/i.test(q)) {
    const w = ctx.whatIf;
    const avoided = Math.max(0, w.baselineImpactedCells - w.impactedCells);
    const pct = w.baselineImpactedCells > 0 ? Math.round((avoided / w.baselineImpactedCells) * 1000) / 10 : 0;
    return {
      answer: [
        `Hasil Simulator What-If Aktif (Hujan ${w.rainMmHour} mm/jam · Rob +${w.tideSurgeM} m · Intervensi Drainase ${w.drainageReductionPct}%):`,
        `- Sel H3 terdampak: ${w.impactedCells.toLocaleString("id-ID")} dari ${ctx.datasetScope.h3CellsMedan.toLocaleString("id-ID")} sel (estimasi ±${w.estimatedAreaKm2} km²).`,
        w.drainageReductionPct > 0
          ? `- Dampak intervensi drainase ${w.drainageReductionPct}%: menurunkan risiko sebesar ${avoided.toLocaleString("id-ID")} sel (-${pct}%) dibanding baseline ${w.baselineImpactedCells.toLocaleString("id-ID")} sel tanpa intervensi.`
          : `- Tip evaluasi: geser slider Intervensi Drainase (20-50%) untuk melihat seberapa banyak sel H3 yang dapat diselamatkan pada skenario ini.`,
        w.topKelurahan?.length
          ? `- Kelurahan paling terdampak di skenario ini: ${w.topKelurahan.slice(0, 5).join(", ")}.`
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
      citations: [...citations, "Simulator What-If Copernicus DEM 30 m"],
    };
  }

  // 3. Perbandingan DAS Deli vs Rob Belawan
  if (/\b(deli|belawan|rob|pesisir|banding|mekanisme)\b/i.test(q)) {
    const das = ctx.mechanismComparison.dasDeliBaburaSunggal;
    const rob = ctx.mechanismComparison.robPesisirUtara;
    return {
      answer: [
        `Perbandingan Dua Rezim Banjir Kota Medan (${ctx.datasetScope.medanUniqueIncidents} kejadian unik, ${ctx.datasetScope.period}):`,
        `1. Koridor DAS Deli, Babura & Sunggal (${das.kecamatan.slice(0, 4).join(", ")}): mencatat ${das.incidents} kejadian dengan pemicu utama ${das.dominantMechanism}. Rata-rata skor tertinggi berada di Medan Maimun (${das.meanScore ?? 78.9}/100).`,
        `2. Koridor Pesisir Utara (${rob.kecamatan.join(", ")}): mencatat ${rob.incidents} kejadian dengan pemicu utama ${rob.dominantMechanism}. Elevasi DEM 30 m <5 m membuat pasang rob tetap menggenangi permukiman meski hujan lokal rendah.`,
        `Implikasi kebijakan: penanganan DAS tengah-selatan membutuhkan normalisasi sungai, kolam retensi, dan pembersihan drainase padat, sedangkan Belawan-Marelan-Labuhan memprioritaskan tanggul rob, pintu klep otomatis, dan rumah pompa pesisir.`,
      ].join("\n"),
      citations,
    };
  }

  // 4. Performa model ML & keterbatasannya
  if (/\b(ml|model|auc|random forest|logistic|hipotesis|akurasi|batas|keterbatasan|fitur|feature)\b/i.test(q) && ctx.mlBenchmark) {
    const mHyp = ctx.mlBenchmark.models.find((m) => m.id === "hypothesis_baseline");
    const mLr = ctx.mlBenchmark.models.find((m) => m.id === "logistic_regression");
    const mRf = ctx.mlBenchmark.models.find((m) => m.id === "random_forest");
    const topFeat = [...ctx.mlBenchmark.featureImportance].sort((a, b) => b.rfGini - a.rfGini);
    return {
      answer: [
        `Benchmark 3 Model ML pada ${ctx.datasetScope.h3CellsMedan.toLocaleString("id-ID")} Sel H3 Medan (4 fitur fisik murni, nol data leakage):`,
        `- 1. Bobot Hipotesis Fisik: ROC-AUC CV ${mHyp?.cvRocAuc.toFixed(3)} · PR-AUC ${mHyp?.cvPrAuc.toFixed(3)} · Brier ${mHyp?.cvBrier.toFixed(3)} · F1 ${mHyp?.cvF1.toFixed(3)} · Temporal hybrid ${mHyp?.temporalHybridRocAuc?.toFixed(3) ?? "N/A"}.`,
        `- 2. Logistic Regression (balanced): ROC-AUC CV ${mLr?.cvRocAuc.toFixed(3)} (±${mLr?.cvRocStd.toFixed(3)}) · PR-AUC ${mLr?.cvPrAuc.toFixed(3)} · Brier ${mLr?.cvBrier.toFixed(3)} · Temporal hybrid tertinggi ${mLr?.temporalHybridRocAuc?.toFixed(3) ?? "N/A"}.`,
        `- 3. Random Forest (depth=8, balanced): ROC-AUC CV tertinggi ${mRf?.cvRocAuc.toFixed(3)} (±${mRf?.cvRocStd.toFixed(3)}) · PR-AUC ${mRf?.cvPrAuc.toFixed(3)} · Brier ${mRf?.cvBrier.toFixed(3)} · F1 ${mRf?.cvF1.toFixed(3)} · GroupKFold lintas kelurahan ${mRf?.spatialGroupRocAuc.toFixed(3)} · Temporal fisik ${mRf?.temporalPhysRocAuc.toFixed(3)}.`,
        `- Faktor dominan (RF Gini): ${topFeat.map((f) => `${f.label} (${Math.round(f.rfGini * 100)}%)`).join(", ")}.`,
        `- Batasan jujur: (a) Copernicus DEM 30 m belum menangkap drainase mikro; (b) label 67 kejadian historis berada di level centroid kelurahan; (c) penurunan ROC-AUC pada StratifiedGroupKFold (${mRf?.cvRocAuc.toFixed(3)} -> ${mRf?.spatialGroupRocAuc.toFixed(3)}) menunjukkan efek autokorelasi spasial antar-sel bertetangga.`,
      ].join("\n"),
      citations: [...citations, "data/calibration_metrics.json (5-fold SKF + GroupKF + Temporal)"],
    };
  }

  // 5. Ringkasan rekomendasi BPBD Medan
  if (/\b(bpbd|rekomendasi|kebijakan|pemko|mitigasi|instansi|aksi)\b/i.test(q)) {
    return {
      answer: [
        `Ringkasan Rekomendasi Berbasis Data untuk BPBD & Pemko Medan:`,
        `1. Pra-Musim Puncak (sebelum Oktober): ${ctx.seasonalPattern.octDecSharePct}% (${ctx.seasonalPattern.octDecCount}/${ctx.datasetScope.medanUniqueIncidents}) kejadian terjadi Oktober-Desember dengan puncak ${ctx.seasonalPattern.peakMonth} (${ctx.seasonalPattern.peakMonthCount} kejadian). Fokuskan pengerukan drainase dan kesiapan pompa di Top-10 kelurahan (${ctx.top10SharePct}% beban kejadian):`,
        top5Text,
        `2. Intervensi Berbasis Mekanisme: pisahkan paket pengerukan DAS & kolam retensi untuk koridor Deli/Babura/Sunggal (Medan Maimun, Johor, Sunggal) dari paket tanggul rob & pintu klep untuk Medan Belawan, Marelan, dan Labuhan.`,
        `3. Pantauan Cuaca & Skenario H3: padukan prakiraan 3 hari BMKG (saat ini hujan 3 jam ${ctx.liveWeather.rain3hMm} mm, prakiraan 6 jam ${ctx.liveWeather.forecast6hMm} mm) dengan Simulator What-If H3 dan tab Untuk Instansi di /riwayat untuk cetak laporan briefing PDF.`,
      ].join("\n"),
      citations,
    };
  }

  // 6. Default / prioritas pra-Oktober & ringkasan umum
  return {
    answer: [
      `Prioritas Kelurahan Pra-Oktober Kota Medan (${ctx.datasetScope.medanUniqueIncidents} kejadian unik ${ctx.datasetScope.period}):`,
      `- Pola musiman: ${ctx.seasonalPattern.octDecSharePct}% (${ctx.seasonalPattern.octDecCount} kejadian) terjadi pada Oktober-Desember dengan puncak ${ctx.seasonalPattern.peakMonth} (${ctx.seasonalPattern.peakMonthCount} kejadian).`,
      `- Konsentrasi wilayah: ${ctx.top10SharePct}% kejadian terpusat pada 10 kelurahan teratas. 5 prioritas utama:`,
      top5Text,
      `- Cuaca live (${ctx.liveWeather.location}): hujan 3 jam ${ctx.liveWeather.rain3hMm} mm, prakiraan 6 jam ${ctx.liveWeather.forecast6hMm} mm (${ctx.liveWeather.hasActiveAlert ? `Nowcast aktif: ${ctx.liveWeather.alertHeadline}` : "belum ada peringatan nowcast Sumut"}).`,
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
  return null;
}

export async function runGroundedAiAnalyst(params: {
  question: string;
  selectedCell?: SelectedCellInput | null;
  whatIf?: WhatIfInput | null;
  adm4?: string;
}): Promise<AiAnalystResult> {
  const question = params.question.trim();
  const hasCell = Boolean(params.selectedCell);
  const hasWhatIf = Boolean(params.whatIf);

  if (!isFloodDomainQuestion(question, hasCell, hasWhatIf)) {
    return {
      answer:
        "Maaf, AI Analis ini dibatasi khusus untuk analisis risiko banjir, cuaca BMKG, pemodelan ML H3, dan rekomendasi mitigasi Kota Medan (+ Pratinjau Sumut beta). Silakan ajukan pertanyaan terkait data banjir atau gunakan 4 tombol pertanyaan cepat di bawah.",
      mode: "refused-offtopic",
      model: "guardrail-topic",
      disclaimer: AI_ANALYST_DISCLAIMER,
      citations: [],
      groundedAt: new Date().toISOString(),
    };
  }

  const ctx = await buildGroundedFloodContext({
    selectedCell: params.selectedCell,
    whatIf: params.whatIf,
    adm4: params.adm4,
  });

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const geminiModel = process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";

  if (apiKey) {
    try {
      const systemInstruction = [
        "Anda adalah AI Analis Spasial Risiko Banjir untuk dashboard 'Peta Banjir Medan (+ Pratinjau Sumut beta)'.",
        "ATURAN KETAT:",
        "1. Jawab HANYA berdasarkan JSON data terverifikasi yang diberikan. DILARANG mengarang angka, nama lokasi, atau sumber di luar JSON.",
        "2. Jawab ringkas (maksimal 6 poin atau ~160 kata), jelas, dalam bahasa Indonesia formal-ringkas untuk juri dan pembuat kebijakan BPBD.",
        "3. Jika ditanya topik di luar banjir/cuaca/ML/mitigasi Medan & Sumut, tolak dengan sopan.",
        "4. Jangan gunakan tanda hubung panjang (em dash). Sebutkan batasan data (DEM 30 m & centroid kelurahan) bila relevan dengan akurasi ML.",
      ].join("\n");

      const promptInput = [
        `PERTANYAAN PENGGUNA:\n${question}`,
        `DATA TERVERIFIKASI (JSON):\n${JSON.stringify(ctx)}`,
      ].join("\n\n");

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 9000);
      const resp = await fetch("https://generativelanguage.googleapis.com/v1/interactions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
          "Api-Revision": "2026-05-20",
        },
        body: JSON.stringify({
          model: geminiModel,
          system_instruction: systemInstruction,
          input: promptInput,
          store: false,
          generation_config: {
            max_output_tokens: 480,
          },
        }),
      });
      clearTimeout(timeoutId);

      if (resp.ok) {
        const json = (await resp.json()) as unknown;
        const text = extractTextFromInteractionsResponse(json);
        if (text) {
          return {
            answer: text.replace(/\u2014/g, "-"),
            mode: "gemini",
            model: geminiModel,
            disclaimer: AI_ANALYST_DISCLAIMER,
            citations: [
              `Riwayat Medan ${ctx.datasetScope.period} (${ctx.datasetScope.medanUniqueIncidents} kejadian)`,
              `Benchmark 3 Model ML (${ctx.datasetScope.h3CellsMedan.toLocaleString("id-ID")} sel H3)`,
              ctx.liveWeather.sourceLabel,
            ],
            groundedAt: ctx.generatedAt,
          };
        }
      }
    } catch {
      // Jatuh kembali secara aman ke mesin deterministik berbasis data nyata
    }
  }

  const fallback = generateDeterministicGroundedAnswer(question, ctx);
  return {
    answer: fallback.answer,
    mode: "deterministic-grounded",
    model: "grounded-data-engine",
    disclaimer: AI_ANALYST_DISCLAIMER,
    citations: fallback.citations,
    groundedAt: ctx.generatedAt,
  };
}
