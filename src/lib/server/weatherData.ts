import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  loadAdminAreas,
  loadSumutKabKota,
  type AdminAreaSummary,
  type SumutKabKotaSummary,
} from "@/lib/server/historyData";

function createWeatherSupabaseClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export interface ForecastSlot {
  datetimeUtc: string;
  localDatetime: string;
  timeLabel: string;
  tempC: number;
  humidityPct: number;
  rainMm3h: number;
  rainAvailable?: boolean;
  windKmh: number;
  windDir: string;
  cloudPct: number;
  weatherCode: number;
  weatherDesc: string;
  iconUrl: string;
}

export interface ForecastDay {
  date: string;
  dateLabel: string;
  minTempC: number;
  maxTempC: number;
  totalRainMm: number;
  dominantDesc: string;
  slots: ForecastSlot[];
}

export interface BmkgLocationInfo {
  adm4: string;
  provinsi: string;
  kotkab: string;
  kecamatan: string;
  kelurahan: string;
  lat: number;
  lon: number;
}

export interface ParsedBmkgForecast {
  location: BmkgLocationInfo;
  days: ForecastDay[];
}

export interface NowcastAlert {
  guid: string;
  title: string;
  description: string;
  link: string;
  pubDate: string;
  isSumut: boolean;
}

export interface NowcastSummary {
  hasActiveAlert: boolean;
  alertHeadline: string | null;
  sumutAlerts: NowcastAlert[];
  nationalCount: number;
  fetchedAt: string;
  isFallbackCache: boolean;
}

export interface HourlyRainPoint {
  time: string;
  label: string;
  precipitationMm: number;
  soilMoistureM3?: number | null;
}

export interface WeatherPayload {
  forecastIsSample: boolean;
  adm4: string;
  location: BmkgLocationInfo;
  days: ForecastDay[];
  nowcast: NowcastSummary;
  hourlyRain: HourlyRainPoint[];
  rainSummary: {
    total24hMm: number;
    total72hMm: number;
    maxHourlyMm: number;
    peakTimeLabel: string;
    soilMoistureM3?: number | null;
    soilSaturationPct?: number | null;
    soilStatusLabel?: string;
  };
  fetchedAt: string;
  cacheTtlHours: number;
  isFallbackCache: boolean;
  kabkotaOptions: SumutKabKotaSummary[];
  kecamatanOptions: AdminAreaSummary[];
  kelurahanOptions: AdminAreaSummary[];
}

const DEFAULT_ADM4 = "12.71.15.1001"; // Kelurahan Aur, Medan Maimun
const ADM4_RE = /^12\.\d{2}\.\d{2}\.\d{4}$/;

const FORECAST_TTL_MS = 3 * 60 * 60 * 1000;
const NOWCAST_TTL_MS = 15 * 60 * 1000;
const OPENMETEO_TTL_MS = 60 * 60 * 1000;

const SUMUT_KEYWORDS = [
  "sumatera utara",
  "sumatra utara",
  "sumut",
  "kota medan",
  "medan ",
  "deli serdang",
  "binjai",
  "langkat",
  "serdang bedagai",
  "tebing tinggi",
  "karo",
  "simalungun",
  "pematangsiantar",
  "asahan",
  "batu bara",
  "labuhanbatu",
  "tapanuli",
  "toba",
  "samosir",
  "dairi",
  "mandailing natal",
  "nias",
  "sibolga",
  "tanjungbalai",
  "padangsidimpuan",
  "gunungsitoli",
];

const ID_DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const ID_MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

interface MemCacheEntry<T> {
  value: T;
  fetchedAt: string;
  expiresAt: number;
  isFallback: boolean;
}

const memForecastCache = new Map<string, MemCacheEntry<ParsedBmkgForecast>>();
let memNowcastCache: MemCacheEntry<NowcastSummary> | null = null;
const memOpenMeteoCache = new Map<string, MemCacheEntry<HourlyRainPoint[]>>();

export function isValidAdm4Code(code: string): boolean {
  return ADM4_RE.test(code.trim());
}

function formatDateId(dateIso: string): string {
  const parts = dateIso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateIso;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const dayName = ID_DAY_NAMES[d.getUTCDay()] ?? "";
  const monthName = ID_MONTH_NAMES[parts[1] - 1] ?? "";
  return `${dayName}, ${parts[2]} ${monthName} ${parts[0]}`;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]) : "";
}

const NON_SUMUT_PROVINCE_IN_TITLE_RE =
  /\bdi\s+(aceh|sumatera barat|sumatra barat|riau|kepulauan riau|jambi|bengkulu|sumatera selatan|sumatra selatan|kepulauan bangka belitung|lampung|banten|dki jakarta|jawa barat|jawa tengah|di yogyakarta|jawa timur|bali|nusa tenggara|kalimantan|sulawesi|gorontalo|maluku|papua)\b/i;

const SUMUT_TITLE_RE = /\b(sumatera utara|sumatra utara|sumut|kota medan)\b/i;

const SUMUT_WORD_PATTERNS = SUMUT_KEYWORDS.map(
  (kw) => new RegExp(`\\b${kw.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i")
);

export function parseBmkgNowcastRss(xml: string): NowcastAlert[] {
  const alerts: NowcastAlert[] = [];
  const itemRe = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null = itemRe.exec(xml);
  while (match !== null) {
    const block = match[1];
    const title = extractXmlTag(block, "title");
    const description = extractXmlTag(block, "description");
    const link = extractXmlTag(block, "link");
    const pubDate = extractXmlTag(block, "pubDate");
    const guid = extractXmlTag(block, "guid") || link || title;
    const titleMentionsOtherProvince = NON_SUMUT_PROVINCE_IN_TITLE_RE.test(title);
    const isSumut =
      SUMUT_TITLE_RE.test(title) ||
      (!titleMentionsOtherProvince &&
        SUMUT_WORD_PATTERNS.some((re) => re.test(`${title} ${description}`)));

    if (title) {
      alerts.push({ guid, title, description, link, pubDate, isSumut });
    }
    match = itemRe.exec(xml);
  }
  return alerts;
}

export function parseBmkgForecast(raw: unknown): ParsedBmkgForecast {
  const root = (raw ?? {}) as Record<string, unknown>;
  const dataArr = Array.isArray(root.data) ? (root.data as Record<string, unknown>[]) : [];
  const firstEntry = dataArr[0] ?? {};
  const locRaw = (root.lokasi ?? firstEntry.lokasi ?? {}) as Record<string, unknown>;

  const location: BmkgLocationInfo = {
    adm4: String(locRaw.adm4 ?? DEFAULT_ADM4),
    provinsi: String(locRaw.provinsi ?? "Sumatera Utara"),
    kotkab: String(locRaw.kotkab ?? "Kota Medan"),
    kecamatan: String(locRaw.kecamatan ?? "Medan Maimun"),
    kelurahan: String(locRaw.desa ?? "Aur"),
    lat: Number.isFinite(Number(locRaw.lat)) ? Number(locRaw.lat) : 3.5839,
    lon: Number.isFinite(Number(locRaw.lon)) ? Number(locRaw.lon) : 98.6847,
  };

  const cuacaRaw = Array.isArray(firstEntry.cuaca) ? firstEntry.cuaca : [];
  const flatSlots: ForecastSlot[] = [];

  const pushSlot = (item: Record<string, unknown>) => {
    const localDt = String(item.local_datetime ?? "");
    const timePart = localDt.includes(" ") ? localDt.split(" ")[1]?.slice(0, 5) ?? "" : "";
    flatSlots.push({
      datetimeUtc: String(item.datetime ?? item.utc_datetime ?? ""),
      localDatetime: localDt,
      timeLabel: timePart ? `${timePart} WIB` : "00:00 WIB",
      tempC: Number.isFinite(Number(item.t)) ? Number(item.t) : 27,
      humidityPct: Number.isFinite(Number(item.hu)) ? Number(item.hu) : 85,
      rainAvailable: item.tp != null && item.tp !== "" && Number.isFinite(Number(item.tp)),
      rainMm3h: Number.isFinite(Number(item.tp)) ? Number(item.tp) : 0,
      windKmh: Number.isFinite(Number(item.ws)) ? Number(item.ws) : 0,
      windDir: String(item.wd ?? ""),
      cloudPct: Number.isFinite(Number(item.tcc)) ? Number(item.tcc) : 0,
      weatherCode: Number.isFinite(Number(item.weather)) ? Number(item.weather) : 3,
      weatherDesc: String(item.weather_desc ?? "Berawan"),
      iconUrl: typeof item.image === "string" ? item.image : "",
    });
  };

  for (const group of cuacaRaw) {
    if (Array.isArray(group)) {
      for (const item of group) {
        if (item && typeof item === "object") pushSlot(item as Record<string, unknown>);
      }
    } else if (group && typeof group === "object") {
      pushSlot(group as Record<string, unknown>);
    }
  }

  const byDate = new Map<string, ForecastSlot[]>();
  for (const slot of flatSlots) {
    const dateKey = slot.localDatetime.slice(0, 10) || "2026-12-12";
    const list = byDate.get(dateKey) ?? [];
    list.push(slot);
    byDate.set(dateKey, list);
  }

  const days: ForecastDay[] = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 3)
    .map(([date, slots]) => {
      const temps = slots.map((s) => s.tempC);
      const totalRain = slots.reduce((sum, s) => sum + s.rainMm3h, 0);
      const descFreq = new Map<string, number>();
      for (const s of slots) {
        descFreq.set(s.weatherDesc, (descFreq.get(s.weatherDesc) ?? 0) + 1);
      }
      const dominantDesc =
        Array.from(descFreq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Berawan";

      return {
        date,
        dateLabel: formatDateId(date),
        minTempC: Math.min(...temps),
        maxTempC: Math.max(...temps),
        totalRainMm: Math.round(totalRain * 10) / 10,
        dominantDesc,
        slots,
      };
    });

  return { location, days };
}

export function parseOpenMeteoForecast(raw: unknown): HourlyRainPoint[] {
  const root = (raw ?? {}) as Record<string, unknown>;
  const hourly = (root.hourly ?? {}) as Record<string, unknown>;
  const times = Array.isArray(hourly.time) ? (hourly.time as string[]) : [];
  const precip = Array.isArray(hourly.precipitation) ? (hourly.precipitation as number[]) : [];
  const smTop = Array.isArray(hourly.soil_moisture_0_to_1cm)
    ? (hourly.soil_moisture_0_to_1cm as number[])
    : [];
  const smSub = Array.isArray(hourly.soil_moisture_3_to_9cm)
    ? (hourly.soil_moisture_3_to_9cm as number[])
    : [];

  const points: HourlyRainPoint[] = [];
  const len = Math.min(times.length, precip.length, 72);
  for (let i = 0; i < len; i++) {
    const t = String(times[i] ?? "");
    const val = Number.isFinite(Number(precip[i])) ? Number(precip[i]) : 0;
    const s1 = Number.isFinite(Number(smTop[i])) ? Number(smTop[i]) : null;
    const s2 = Number.isFinite(Number(smSub[i])) ? Number(smSub[i]) : null;
    const soilM3 =
      s1 !== null && s2 !== null
        ? Math.round(((s1 + s2) / 2) * 1000) / 1000
        : s2 ?? s1;
    // Format "2026-12-12T15:00" -> "12/12 15:00"
    const mmdd = t.length >= 10 ? `${t.slice(8, 10)}/${t.slice(5, 7)}` : "";
    const hhmm = t.length >= 16 ? t.slice(11, 16) : "";
    points.push({
      time: t,
      label: mmdd && hhmm ? `${mmdd} ${hhmm}` : t,
      precipitationMm: Math.round(val * 10) / 10,
      soilMoistureM3: soilM3,
    });
  }
  return points;
}

async function readSupabaseWeatherCache(cacheKey: string): Promise<{ payload: unknown; fetchedAt: string } | null> {
  const supabase = createWeatherSupabaseClient();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from("weather_cache")
      .select("payload, fetched_at, expires_at")
      .eq("cache_key", cacheKey)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (error || !data?.payload) return null;
    return { payload: data.payload, fetchedAt: String(data.fetched_at) };
  } catch {
    return null;
  }
}

async function writeSupabaseWeatherCache(
  cacheKey: string,
  source: string,
  payload: unknown,
  ttlMs: number,
): Promise<void> {
  const supabase = createWeatherSupabaseClient();
  if (!supabase) return;
  try {
    await supabase.from("weather_cache").upsert({
      cache_key: cacheKey,
      source,
      payload,
      fetched_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + ttlMs).toISOString(),
    });
  } catch {
    // Abaikan diam-diam bila tabel Supabase belum diinisialisasi.
  }
}

async function fetchBmkgForecastCached(adm4: string): Promise<MemCacheEntry<ParsedBmkgForecast>> {
  const now = Date.now();
  const cachedMem = memForecastCache.get(adm4);
  if (cachedMem && cachedMem.expiresAt > now) {
    return cachedMem;
  }

  const cacheKey = `bmkg:forecast:${adm4}`;
  const dbHit = await readSupabaseWeatherCache(cacheKey);
  if (dbHit) {
    const parsed = parseBmkgForecast(dbHit.payload);
    const entry: MemCacheEntry<ParsedBmkgForecast> = {
      value: parsed,
      fetchedAt: dbHit.fetchedAt,
      expiresAt: now + FORECAST_TTL_MS,
      isFallback: false,
    };
    memForecastCache.set(adm4, entry);
    return entry;
  }

  try {
    const res = await fetch(
      `https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=${encodeURIComponent(adm4)}`,
      {
        headers: { "User-Agent": "PetaBanjirMedan/1.0 (non-komersial edukasi)" },
        signal: AbortSignal.timeout(7000),
        next: { revalidate: 10800 },
      },
    );
    if (res.ok) {
      const json = await res.json();
      const parsed = parseBmkgForecast(json);
      if (parsed.days.length > 0) {
        const fetchedAt = new Date().toISOString();
        const entry: MemCacheEntry<ParsedBmkgForecast> = {
          value: parsed,
          fetchedAt,
          expiresAt: now + FORECAST_TTL_MS,
          isFallback: false,
        };
        memForecastCache.set(adm4, entry);
        await writeSupabaseWeatherCache(cacheKey, "bmkg-forecast", json, FORECAST_TTL_MS);
        return entry;
      }
    }
  } catch {
    // Jatuh ke cache sampel lokal terverifikasi di data/fixtures/bmkg_forecast_sample.json
  }

  const samplePath = path.join(process.cwd(), "data", "fixtures", "bmkg_forecast_sample.json");
  const rawFallback = fs.existsSync(samplePath)
    ? JSON.parse(fs.readFileSync(samplePath, "utf8"))
    : {};
  const parsed = parseBmkgForecast(rawFallback);

  // Cocokkan nama kelurahan terpilih bila fallback memakai sampel Pasar Baru
  const areas = loadAdminAreas();
  const kel = areas.find((a) => a.level === "kelurahan" && a.code === adm4);
  const kec = kel ? areas.find((a) => a.level === "kecamatan" && a.code === kel.parentCode) : null;
  if (kel) {
    parsed.location = {
      ...parsed.location,
      adm4: kel.code,
      kelurahan: kel.name,
      kecamatan: kec?.name ?? parsed.location.kecamatan,
    };
  }

  return {
    value: parsed,
    fetchedAt: new Date().toISOString(),
    expiresAt: now + 5 * 60 * 1000,
    isFallback: true,
  };
}

export async function getNowcastSummary(): Promise<NowcastSummary> {
  const now = Date.now();
  if (memNowcastCache && memNowcastCache.expiresAt > now) {
    return memNowcastCache.value;
  }

  const cacheKey = "bmkg:nowcast:id";
  const dbHit = await readSupabaseWeatherCache(cacheKey);
  if (dbHit && typeof (dbHit.payload as { xml?: unknown })?.xml === "string") {
    const allAlerts = parseBmkgNowcastRss((dbHit.payload as { xml: string }).xml);
    const sumutAlerts = allAlerts.filter((a) => a.isSumut);
    const summary: NowcastSummary = {
      hasActiveAlert: sumutAlerts.length > 0,
      alertHeadline: sumutAlerts[0]?.title ?? null,
      sumutAlerts,
      nationalCount: allAlerts.length,
      fetchedAt: dbHit.fetchedAt,
      isFallbackCache: false,
    };
    memNowcastCache = {
      value: summary,
      fetchedAt: dbHit.fetchedAt,
      expiresAt: now + NOWCAST_TTL_MS,
      isFallback: false,
    };
    return summary;
  }

  try {
    const res = await fetch("https://www.bmkg.go.id/alerts/nowcast/id/rss.xml", {
      headers: { "User-Agent": "PetaBanjirMedan/1.0 (non-komersial edukasi)" },
      signal: AbortSignal.timeout(7000),
      next: { revalidate: 900 },
    });
    if (res.ok) {
      const xml = await res.text();
      const allAlerts = parseBmkgNowcastRss(xml);
      const sumutAlerts = allAlerts.filter((a) => a.isSumut);
      const fetchedAt = new Date().toISOString();
      const summary: NowcastSummary = {
        hasActiveAlert: sumutAlerts.length > 0,
        alertHeadline: sumutAlerts[0]?.title ?? null,
        sumutAlerts,
        nationalCount: allAlerts.length,
        fetchedAt,
        isFallbackCache: false,
      };
      memNowcastCache = {
        value: summary,
        fetchedAt,
        expiresAt: now + NOWCAST_TTL_MS,
        isFallback: false,
      };
      await writeSupabaseWeatherCache(cacheKey, "bmkg-nowcast", { xml }, NOWCAST_TTL_MS);
      return summary;
    }
  } catch {
    // Jatuh ke cache XML terverifikasi di data/fixtures/bmkg_nowcast_rss.xml
  }

  const samplePath = path.join(process.cwd(), "data", "fixtures", "bmkg_nowcast_rss.xml");
  const xmlFallback = fs.existsSync(samplePath) ? fs.readFileSync(samplePath, "utf8") : "";
  const allAlerts = parseBmkgNowcastRss(xmlFallback);
  const sumutAlerts = allAlerts.filter((a) => a.isSumut);

  return {
    hasActiveAlert: sumutAlerts.length > 0,
    alertHeadline: sumutAlerts[0]?.title ?? null,
    sumutAlerts,
    nationalCount: allAlerts.length,
    fetchedAt: new Date().toISOString(),
    isFallbackCache: true,
  };
}

async function fetchOpenMeteoHourlyCached(lat: number, lon: number): Promise<HourlyRainPoint[]> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const now = Date.now();
  const cached = memOpenMeteoCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&hourly=precipitation,soil_moisture_0_to_1cm,soil_moisture_3_to_9cm&forecast_days=3&timezone=Asia%2FBangkok`;
    const res = await fetch(url, {
      headers: { "User-Agent": "PetaBanjirMedan/1.0" },
      signal: AbortSignal.timeout(7000),
      next: { revalidate: 3600 },
    });
    if (res.ok) {
      const json = await res.json();
      const parsed = parseOpenMeteoForecast(json);
      if (parsed.length > 0) {
        memOpenMeteoCache.set(key, {
          value: parsed,
          fetchedAt: new Date().toISOString(),
          expiresAt: now + OPENMETEO_TTL_MS,
          isFallback: false,
        });
        return parsed;
      }
    }
  } catch {
    // Kosongkan secara jujur bila Open-Meteo tidak dapat dijangkau
  }

  return [];
}

export async function getWeatherPayload(rawAdm4?: string): Promise<WeatherPayload> {
  const adm4 = rawAdm4 && isValidAdm4Code(rawAdm4) ? rawAdm4.trim() : DEFAULT_ADM4;
  const areas = loadAdminAreas();

  const [forecastEntry, nowcast] = await Promise.all([
    fetchBmkgForecastCached(adm4),
    getNowcastSummary(),
  ]);

  const { location, days } = forecastEntry.value;
  const hourlyRain = await fetchOpenMeteoHourlyCached(location.lat, location.lon);

  const first24 = hourlyRain.slice(0, 24);
  const total24hMm =
    Math.round(first24.reduce((sum, p) => sum + p.precipitationMm, 0) * 10) / 10;
  const total72hMm =
    Math.round(hourlyRain.reduce((sum, p) => sum + p.precipitationMm, 0) * 10) / 10;

  let peakPoint: HourlyRainPoint | null = null;
  for (const p of hourlyRain) {
    if (!peakPoint || p.precipitationMm > peakPoint.precipitationMm) {
      peakPoint = p;
    }
  }

  const firstSoil = hourlyRain.find((p) => typeof p.soilMoistureM3 === "number" && Number.isFinite(p.soilMoistureM3))?.soilMoistureM3 ?? null;
  // Normalisasi kejenuhan tanah tropis (0.45 m3/m3 ~ kapasitas jenuh tanah liat/aluvial)
  const soilSaturationPct =
    firstSoil !== null ? Math.min(100, Math.max(0, Math.round((firstSoil / 0.45) * 100))) : null;
  const soilStatusLabel =
    soilSaturationPct === null
      ? "Tidak tersedia"
      : soilSaturationPct >= 80
        ? "Jenuh Air (Runoff Tinggi)"
        : soilSaturationPct >= 60
          ? "Basah / Lembap Tinggi"
          : soilSaturationPct >= 35
            ? "Lembap Normal"
            : "Relatif Kering";

  return {
    adm4,
    location,
    days,
    nowcast,
    hourlyRain,
    rainSummary: {
      total24hMm,
      total72hMm,
      maxHourlyMm: peakPoint?.precipitationMm ?? 0,
      peakTimeLabel: peakPoint && peakPoint.precipitationMm > 0 ? peakPoint.label : "Nihil",
      soilMoistureM3: firstSoil,
      soilSaturationPct,
      soilStatusLabel,
    },
    fetchedAt: forecastEntry.fetchedAt,
    cacheTtlHours: 3,
    forecastIsSample: forecastEntry.isFallback,
    isFallbackCache: forecastEntry.isFallback || nowcast.isFallbackCache,
    kabkotaOptions: loadSumutKabKota(),
    kecamatanOptions: areas
      .filter((a) => a.level === "kecamatan")
      .sort((a, b) => a.name.localeCompare(b.name, "id")),
    kelurahanOptions: areas
      .filter((a) => a.level === "kelurahan")
      .sort((a, b) => a.name.localeCompare(b.name, "id")),
  };
}
