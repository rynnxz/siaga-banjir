import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DEPTH_CLASSES } from "@/lib/map/style";
import {
  PHASE1_PREVIEW_FLOOD_BLOCKS,
  PHASE1_PREVIEW_MARKERS,
} from "@/lib/mockReports";
import {
  bufferLineToCorridorPolygon,
  buildHexBinGeoJson,
  computeGeometryMetrics,
  type ReportGeometry,
  type ReportKind,
} from "@/lib/map/geometryPreview";
import { hasExifMetadataBytes, isLikelyDuplicateHash } from "@/lib/photo";
import type { SubmitReportPayload, VoteReportPayload } from "@/lib/validators/report";

export const RECEDED_VOTES_REQUIRED = 2;

export interface PublicFloodReport {
  id: string;
  createdAt: string;
  expiresAt: string;
  kind: ReportKind;
  geometry: ReportGeometry;
  floodPolygon: GeoJSON.Polygon | GeoJSON.MultiPolygon | null;
  centroid: [number, number];
  lengthM: number | null;
  areaM2: number | null;
  affectedBuildingsEst: number | null;
  depthClass: 1 | 2 | 3 | 4;
  depthM: number;
  kelurahanCode: string | null;
  locationLabel: string;
  note: string | null;
  status: "pending" | "active" | "receded" | "expired" | "rejected";
  confirms: number;
  denies: number;
  abuseFlags: number;
  recededVotes?: number;
  photoGeoOk: boolean | null;
  thumbUrls: string[];
  isLocalPreview: boolean;
  isTemplate?: boolean;
  subtitleItalic?: string;
  kecamatanName?: string;
  kelurahanName?: string;
  sourceName?: string;
  sourceDate?: string;
  sourceUrl?: string;
  confidence?: 1 | 2 | 3;
}

export interface ReportsFeedResponse {
  storageMode: "supabase" | "local-preview";
  realtimeAvailable: boolean;
  lastSyncedAt: string;
  reports: PublicFloodReport[];
  unionedFloods: GeoJSON.FeatureCollection;
  heatmapPoints: GeoJSON.FeatureCollection;
  hexGrid: GeoJSON.FeatureCollection;
}

interface StoredLocalReport extends PublicFloodReport {
  deviceHash: string;
  phashes: string[];
  votes: Set<string>;
}

// Penyimpanan sementara di memori Node saat tabel Supabase belum dimigrasi (PGRST205).
const globalForStore = globalThis as unknown as {
  __medanLocalReports?: StoredLocalReport[];
  __medanRateLimit?: Map<string, number[]>;
  __medanTemplateSeeded?: boolean;
  __medanDisableTemplateSeed?: boolean;
};

const localReports: StoredLocalReport[] = (globalForStore.__medanLocalReports ??= []);
const localRateLimit: Map<string, number[]> = (globalForStore.__medanRateLimit ??= new Map());

function buildTemplateReports(): StoredLocalReport[] {
  const now = Date.now();
  const blockById = new Map(
    PHASE1_PREVIEW_FLOOD_BLOCKS.features.map((f) => [
      String(f.properties?.id ?? ""),
      f.geometry as GeoJSON.Polygon,
    ])
  );
  const kelCodeByName: Record<string, string> = {
    Aur: "12.71.15.1001",
    "Sei Mati": "12.71.15.1005",
    Kesawan: "12.71.06.1003",
    Hamdan: "12.71.15.1002",
    "Gedung Johor": "12.71.11.1001",
  };

  return PHASE1_PREVIEW_MARKERS.map((m, idx) => {
    const createdMs = now - (idx + 1) * 18 * 60_000;
    const poly = blockById.get(m.id) ?? null;
    const geometry: ReportGeometry =
      m.kind === "polygon" && poly
        ? poly
        : m.kind === "line" && poly
          ? {
              type: "LineString",
              coordinates: [poly.coordinates[0][0], poly.coordinates[0][2]],
            }
          : { type: "Point", coordinates: m.coordinates };

    return {
      id: `template-${m.id.replace(/^preview-/, "")}`,
      createdAt: new Date(createdMs).toISOString(),
      expiresAt: new Date(now + 24 * 3600_000).toISOString(),
      kind: m.kind,
      geometry,
      floodPolygon: poly,
      centroid: m.coordinates,
      lengthM: m.lengthM ?? null,
      areaM2: m.areaM2 ?? null,
      affectedBuildingsEst: m.affectedBuildingsEst ?? null,
      depthClass: m.depthClass,
      depthM: DEPTH_CLASSES[m.depthClass].meters,
      kelurahanCode: kelCodeByName[m.kelurahan] ?? null,
      locationLabel: m.title,
      note: m.note,
      status: m.status,
      confirms: m.status === "active" ? Math.max(1, 3 - Math.floor(idx / 2)) : 2,
      denies: 0,
      abuseFlags: 0,
      recededVotes: m.status === "receded" ? RECEDED_VOTES_REQUIRED : 0,
      photoGeoOk: true,
      thumbUrls: [m.photoDataUri],
      isLocalPreview: true,
      isTemplate: true,
      subtitleItalic: m.subtitleItalic,
      kecamatanName: m.kecamatan,
      kelurahanName: m.kelurahan,
      sourceName: m.sourceName,
      sourceDate: m.sourceDate,
      sourceUrl: m.sourceUrl,
      confidence: m.confidence,
      deviceHash: `template-seed-${idx}`,
      phashes: [],
      votes: new Set<string>(),
    };
  });
}

function ensureTemplateReportsSeeded(force = false): void {
  if (!force && (process.env.NODE_ENV === "test" || globalForStore.__medanDisableTemplateSeed)) {
    return;
  }
  if (!globalForStore.__medanTemplateSeeded && localReports.length === 0) {
    localReports.push(...buildTemplateReports());
    globalForStore.__medanTemplateSeeded = true;
  }
}

function hashDevice(clientDeviceId: string): string {
  const salt =
    process.env.DEVICE_HASH_SALT ||
    process.env.SUPABASE_SECRET_KEY?.slice(0, 24) ||
    "medan-banjir-anon-salt";
  return crypto.createHmac("sha256", salt).update(clientDeviceId).digest("hex");
}

function decodeBase64DataUrl(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
  const match = dataUrl.match(/^data:(image\/(?:webp|jpeg|png));base64,(.+)$/);
  if (!match) return null;
  const buf = Buffer.from(match[2], "base64");
  return { mime: match[1], bytes: new Uint8Array(buf) };
}

function geometryToEwkt(geom: ReportGeometry): string {
  if (geom.type === "Point") {
    return `SRID=4326;POINT(${geom.coordinates[0]} ${geom.coordinates[1]})`;
  }
  if (geom.type === "LineString") {
    const pts = geom.coordinates.map((c) => `${c[0]} ${c[1]}`).join(", ");
    return `SRID=4326;LINESTRING(${pts})`;
  }
  const rings = geom.coordinates
    .map((ring) => "(" + ring.map((c) => `${c[0]} ${c[1]}`).join(", ") + ")")
    .join(", ");
  return `SRID=4326;POLYGON(${rings})`;
}

function getSupabasePublicBaseUrl(): string {
  return (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
}

function isValidReportGeometry(raw: unknown): raw is ReportGeometry {
  if (!raw || typeof raw !== "object") return false;
  const g = raw as { type?: unknown; coordinates?: unknown };
  if (g.type === "Point") {
    return (
      Array.isArray(g.coordinates) &&
      g.coordinates.length >= 2 &&
      typeof g.coordinates[0] === "number" &&
      typeof g.coordinates[1] === "number"
    );
  }
  if (g.type === "LineString") {
    return Array.isArray(g.coordinates) && g.coordinates.length >= 2;
  }
  if (g.type === "Polygon") {
    return Array.isArray(g.coordinates) && g.coordinates.length >= 1;
  }
  return false;
}

function isValidFloodPolygon(raw: unknown): raw is GeoJSON.Polygon | GeoJSON.MultiPolygon {
  if (!raw || typeof raw !== "object") return false;
  const g = raw as { type?: unknown; coordinates?: unknown };
  return (g.type === "Polygon" || g.type === "MultiPolygon") && Array.isArray(g.coordinates);
}

function buildPublicThumbUrls(supabaseUrl: string, thumbPaths: string[]): string[] {
  if (!supabaseUrl) return [];
  return thumbPaths
    .filter(Boolean)
    .map((tp) => `${supabaseUrl}/storage/v1/object/public/report-photos-public/${tp}`);
}

interface SupabaseFloodRow {
  id: unknown;
  created_at: unknown;
  expires_at: unknown;
  kind: unknown;
  geom?: unknown;
  flood_geom?: unknown;
  length_m?: unknown;
  area_m2?: unknown;
  depth_class: unknown;
  depth_m?: unknown;
  kelurahan_code?: unknown;
  location_label?: unknown;
  note?: unknown;
  status: unknown;
  confirms?: unknown;
  denies?: unknown;
  abuse_flags?: unknown;
  photo_geo_ok?: boolean | null;
  report_photos?: { thumb_path?: string }[] | null;
}

function mapSupabaseRowToPublicReport(
  row: SupabaseFloodRow,
  opts: {
    supabaseUrl: string;
    fallbackGeometry?: ReportGeometry;
    thumbPaths?: string[];
    fallbackThumbUrls?: string[];
  }
): PublicFloodReport {
  const kind: ReportKind =
    row.kind === "line" || row.kind === "polygon" || row.kind === "point"
      ? row.kind
      : "point";
  const geometry: ReportGeometry = isValidReportGeometry(row.geom)
    ? row.geom
    : opts.fallbackGeometry ?? { type: "Point", coordinates: [98.6722, 3.5952] };

  const metrics = computeGeometryMetrics(geometry);
  const fallbackFloodPolygon: GeoJSON.Polygon | null =
    kind === "line" && geometry.type === "LineString"
      ? bufferLineToCorridorPolygon(geometry.coordinates, 4)
      : kind === "polygon" && geometry.type === "Polygon"
        ? geometry
        : null;

  const floodPolygon = isValidFloodPolygon(row.flood_geom)
    ? row.flood_geom
    : fallbackFloodPolygon;

  const rawDepth = Number(row.depth_class);
  const depthClass: 1 | 2 | 3 | 4 =
    rawDepth === 1 || rawDepth === 2 || rawDepth === 3 || rawDepth === 4 ? rawDepth : 2;

  const rawPaths =
    opts.thumbPaths ??
    (Array.isArray(row.report_photos)
      ? row.report_photos.map((p) => String(p.thumb_path ?? "")).filter(Boolean)
      : []);
  const publicUrls = buildPublicThumbUrls(opts.supabaseUrl, rawPaths);
  const thumbUrls =
    publicUrls.length > 0 ? publicUrls : (opts.fallbackThumbUrls ?? []);

  return {
    id: String(row.id),
    createdAt: String(row.created_at),
    expiresAt: String(row.expires_at),
    kind,
    geometry,
    floodPolygon,
    centroid: metrics.centroid,
    lengthM: row.length_m != null ? Number(row.length_m) : metrics.lengthM,
    areaM2: row.area_m2 != null ? Number(row.area_m2) : metrics.areaM2,
    affectedBuildingsEst: metrics.affectedBuildingsEst,
    depthClass,
    depthM: row.depth_m != null ? Number(row.depth_m) : DEPTH_CLASSES[depthClass].meters,
    kelurahanCode: row.kelurahan_code ? String(row.kelurahan_code) : null,
    locationLabel: String(row.location_label || "Laporan Warga Medan"),
    note: row.note ? String(row.note) : null,
    status: (row.status as PublicFloodReport["status"]) || "active",
    confirms: Number(row.confirms ?? 0),
    denies: Number(row.denies ?? 0),
    abuseFlags: Number(row.abuse_flags ?? 0),
    recededVotes: row.status === "receded" ? RECEDED_VOTES_REQUIRED : 0,
    photoGeoOk: row.photo_geo_ok ?? null,
    thumbUrls,
    isLocalPreview: false,
    isTemplate: false,
  };
}

function getSupabaseServerClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

interface HistoricalPoint {
  lon: number;
  lat: number;
  weight: number;
  label: string;
}

let cachedHistoricalPoints: HistoricalPoint[] | null = null;

/**
 * Memuat titik kejadian banjir historis terverifikasi se-Sumatera Utara
 * (67 kejadian detail Kota Medan + 32 kejadian lintas 19 Kab/Kota Sumut = 99 titik)
 * untuk layer heatmap & hex grid.
 */
export function loadHistoricalFloodPoints(): HistoricalPoint[] {
  if (cachedHistoricalPoints) return cachedHistoricalPoints;

  const parsePointCsv = (csvPath: string): HistoricalPoint[] => {
    if (!fs.existsSync(csvPath)) return [];
    const lines = fs.readFileSync(csvPath, "utf-8").split(/\r?\n/).filter(Boolean);
    if (lines.length <= 1) return [];
    const header = lines[0].split(",");
    const lonIdx = header.indexOf("lon");
    const latIdx = header.indexOf("lat");
    const confIdx = header.indexOf("confidence");
    const labelIdx = header.indexOf("location_label");

    const out: HistoricalPoint[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols: string[] = [];
      let cur = "";
      let inQuotes = false;
      for (const ch of lines[i]) {
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === "," && !inQuotes) {
          cols.push(cur);
          cur = "";
        } else {
          cur += ch;
        }
      }
      cols.push(cur);

      const lon = Number(cols[lonIdx]);
      const lat = Number(cols[latIdx]);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
      const conf = Number(cols[confIdx]) || 2;
      out.push({
        lon,
        lat,
        weight: conf / 3,
        label: cols[labelIdx] || "Kejadian historis Sumatera Utara",
      });
    }
    return out;
  };

  const pts: HistoricalPoint[] = [
    ...parsePointCsv(path.join(process.cwd(), "data", "flood_events_geocoded.csv")),
    ...parsePointCsv(path.join(process.cwd(), "data", "sumut_flood_events.csv")),
  ];

  cachedHistoricalPoints = pts;
  return pts;
}

export function isTurnstileRequiredEnvironment(): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production"
  );
}

export async function verifyTurnstileToken(token: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    // Fail-closed di produksi: Turnstile tidak boleh diam-diam nonaktif saat env kosong.
    return !isTurnstileRequiredEnvironment();
  }
  if (!token) return false;
  try {
    const resp = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }),
    });
    const data = (await resp.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

export function expireLocalReports(nowMs = Date.now()): number {
  let expired = 0;
  for (const r of localReports) {
    if ((r.status === "active" || r.status === "pending") && Date.parse(r.expiresAt) <= nowMs) {
      r.status = "expired";
      expired += 1;
    }
  }
  return expired;
}

function buildHeatmapAndHex(reports: PublicFloodReport[]): {
  heatmapPoints: GeoJSON.FeatureCollection;
  hexGrid: GeoJSON.FeatureCollection;
} {
  const hist = loadHistoricalFloodPoints();
  const combined: { lon: number; lat: number; weight: number }[] = hist.map((h) => ({
    lon: h.lon,
    lat: h.lat,
    weight: h.weight,
  }));

  for (const r of reports) {
    if (!r.isTemplate && (r.status === "active" || r.status === "receded")) {
      combined.push({
        lon: r.centroid[0],
        lat: r.centroid[1],
        weight: r.status === "active" ? 1.2 : 0.7,
      });
    }
  }

  const heatmapPoints: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: combined.map((p, idx) => ({
      type: "Feature",
      properties: { id: idx, weight: p.weight },
      geometry: { type: "Point", coordinates: [p.lon, p.lat] },
    })),
  };

  const hexGrid = buildHexBinGeoJson(combined, 340);
  return { heatmapPoints, hexGrid };
}

function buildLocalUnionedFloods(reports: PublicFloodReport[]): GeoJSON.FeatureCollection {
  const active = reports.filter(
    (r) => (r.status === "active" || r.status === "receded") && r.floodPolygon
  );

  // Kelompokkan per kelas kedalaman dan susun MultiPolygon agar lapisan 3D rapi tanpa tumpang tindih warna.
  const byDepth = new Map<number, { depthM: number; count: number; totalArea: number; polys: GeoJSON.Position[][][] }>();
  for (const r of active) {
    if (!r.floodPolygon) continue;
    const entry = byDepth.get(r.depthClass) ?? {
      depthM: r.depthM,
      count: 0,
      totalArea: 0,
      polys: [],
    };
    entry.count += 1;
    entry.totalArea += r.areaM2 ?? 0;
    if (r.floodPolygon.type === "Polygon") {
      entry.polys.push(r.floodPolygon.coordinates);
    } else {
      entry.polys.push(...r.floodPolygon.coordinates);
    }
    byDepth.set(r.depthClass, entry);
  }

  const features: GeoJSON.Feature[] = [];
  for (const [depthClass, val] of byDepth.entries()) {
    features.push({
      type: "Feature",
      properties: {
        depth_class: depthClass,
        depth_m: val.depthM,
        report_count: val.count,
        total_area_m2: Math.round(val.totalArea),
        label:
          val.count > 1
            ? `Gabungan ${val.count} laporan (±${Math.round(val.totalArea).toLocaleString("id-ID")} m²)`
            : undefined,
      },
      geometry: {
        type: "MultiPolygon",
        coordinates: val.polys,
      },
    });
  }

  return { type: "FeatureCollection", features };
}

export async function getReportsFeed(): Promise<ReportsFeedResponse> {
  ensureTemplateReportsSeeded();
  expireLocalReports();
  const supabase = getSupabaseServerClient();
  const lastSyncedAt = new Date().toISOString();

  if (supabase) {
    const { data, error } = await supabase
      .from("flood_reports")
      .select(
        "id, created_at, expires_at, kind, geom, flood_geom, length_m, area_m2, depth_class, depth_m, kelurahan_code, location_label, note, status, confirms, denies, photo_geo_ok, report_photos(thumb_path)"
      )
      .in("status", ["active", "receded"])
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(200);

    if (!error && Array.isArray(data)) {
      const supabaseUrl = getSupabasePublicBaseUrl();
      const reports: PublicFloodReport[] = data.map((row) =>
        mapSupabaseRowToPublicReport(row as SupabaseFloodRow, { supabaseUrl })
      );

      if (reports.length > 0) {
        const ids = reports.map((r) => r.id);
        const { data: recRows } = await supabase
          .from("report_votes")
          .select("report_id")
          .in("report_id", ids)
          .eq("vote_type", "receded");

        if (Array.isArray(recRows)) {
          const recCounts = new Map<string, number>();
          for (const vr of recRows as { report_id?: string }[]) {
            if (!vr.report_id) continue;
            recCounts.set(vr.report_id, (recCounts.get(vr.report_id) ?? 0) + 1);
          }
          for (const rep of reports) {
            const count = recCounts.get(rep.id) ?? 0;
            rep.recededVotes =
              rep.status === "receded" ? Math.max(count, RECEDED_VOTES_REQUIRED) : count;
          }
        }
      }

      const { data: unionRows } = await supabase.rpc("get_unioned_active_floods");
      const unionedFloods: GeoJSON.FeatureCollection = Array.isArray(unionRows)
        ? {
            type: "FeatureCollection",
            features: unionRows
              .filter((u: { geojson?: GeoJSON.Geometry }) => Boolean(u.geojson))
              .map((u: { depth_class: number; depth_m: number; report_count: number; total_area_m2: number; geojson: GeoJSON.Geometry }) => ({
                type: "Feature",
                properties: {
                  depth_class: u.depth_class,
                  depth_m: Number(u.depth_m),
                  report_count: u.report_count,
                  total_area_m2: Number(u.total_area_m2),
                },
                geometry: u.geojson,
              })),
          }
        : buildLocalUnionedFloods(reports);

      const { heatmapPoints, hexGrid } = buildHeatmapAndHex(reports);
      return {
        storageMode: "supabase",
        realtimeAvailable: true,
        lastSyncedAt,
        reports,
        unionedFloods,
        heatmapPoints,
        hexGrid,
      };
    }
  }

  const allActiveLocal = localReports.filter(
    (r) => r.status === "active" || r.status === "receded"
  );
  // A-10: Begitu ada >=1 laporan warga riil, sembunyikan marker template contoh agar peta hanya menampilkan laporan nyata.
  const hasRealReports = allActiveLocal.some((r) => !r.isTemplate);
  const activeLocal = hasRealReports
    ? allActiveLocal.filter((r) => !r.isTemplate)
    : allActiveLocal;
  const { heatmapPoints, hexGrid } = buildHeatmapAndHex(activeLocal);
  return {
    storageMode: "local-preview",
    realtimeAvailable: false,
    lastSyncedAt,
    reports: activeLocal.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      expiresAt: r.expiresAt,
      kind: r.kind,
      geometry: r.geometry,
      floodPolygon: r.floodPolygon,
      centroid: r.centroid,
      lengthM: r.lengthM,
      areaM2: r.areaM2,
      affectedBuildingsEst: r.affectedBuildingsEst,
      depthClass: r.depthClass,
      depthM: r.depthM,
      kelurahanCode: r.kelurahanCode,
      locationLabel: r.locationLabel,
      note: r.note,
      status: r.status,
      confirms: r.confirms,
      denies: r.denies,
      abuseFlags: r.abuseFlags,
      recededVotes: r.recededVotes ?? 0,
      photoGeoOk: r.photoGeoOk,
      thumbUrls: r.thumbUrls,
      isLocalPreview: true,
      isTemplate: r.isTemplate,
      subtitleItalic: r.subtitleItalic,
      kecamatanName: r.kecamatanName,
      kelurahanName: r.kelurahanName,
      sourceName: r.sourceName,
      sourceDate: r.sourceDate,
      sourceUrl: r.sourceUrl,
      confidence: r.confidence,
    })),
    unionedFloods: buildLocalUnionedFloods(activeLocal),
    heatmapPoints,
    hexGrid,
  };
}

export async function createFloodReport(
  payload: SubmitReportPayload
): Promise<{ status: number; body: Record<string, unknown> }> {
  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!turnstileSecret && isTurnstileRequiredEnvironment()) {
    return {
      status: 503,
      body: {
        error: "Verifikasi anti-bot Turnstile belum dikonfigurasi di server produksi.",
      },
    };
  }
  if (!(await verifyTurnstileToken(payload.turnstileToken))) {
    return { status: 403, body: { error: "Verifikasi anti-bot Turnstile gagal." } };
  }

  const deviceHash = hashDevice(payload.clientDeviceId);
  const decodedPhotos: { orig: Uint8Array; thumb: Uint8Array; mime: string; phash: string; photoGeoOk: boolean | null; thumbDataUrl: string }[] = [];

  for (const ph of payload.photos) {
    const orig = decodeBase64DataUrl(ph.originalDataUrl);
    const thumb = decodeBase64DataUrl(ph.thumbDataUrl);
    if (!orig || !thumb) {
      return { status: 400, body: { error: "Format biner foto tidak valid." } };
    }
    if (orig.bytes.byteLength > 524_288) {
      return { status: 400, body: { error: "Ukuran foto melebihi batas 500 KB." } };
    }
    if (hasExifMetadataBytes(orig.bytes) || hasExifMetadataBytes(thumb.bytes)) {
      return {
        status: 400,
        body: { error: "Foto ditolak karena masih mengandung metadata EXIF." },
      };
    }
    decodedPhotos.push({
      orig: orig.bytes,
      thumb: thumb.bytes,
      mime: orig.mime,
      phash: ph.phash,
      photoGeoOk: ph.photoGeoOk ?? null,
      thumbDataUrl: ph.thumbDataUrl,
    });
  }

  const anyGeoOk = decodedPhotos.some((p) => p.photoGeoOk === true)
    ? true
    : decodedPhotos.every((p) => p.photoGeoOk === false)
      ? false
      : null;

  const supabase = getSupabaseServerClient();
  if (supabase) {
    // Jangan gunakan head: true agar PGRST205 (tabel belum dimigrasi) selalu mengembalikan probeErr.
    const { error: schemaErr } = await supabase
      .from("flood_reports")
      .select("id")
      .limit(1);

    if (!schemaErr) {
      const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();
      const { count: recentCount } = await supabase
        .from("flood_reports")
        .select("id", { count: "exact", head: true })
        .eq("device_hash", deviceHash)
        .gte("created_at", oneHourAgo);

      if ((recentCount ?? 0) >= 5) {
        return {
          status: 429,
          body: {
            error: "Batas pengiriman tercapai (maksimal 5 laporan per jam).",
            quotaLimit: 5,
            quotaRemaining: 0,
          },
        };
      }

      const sixHoursAgo = new Date(Date.now() - 6 * 3600_000).toISOString();
      const { data: recentPhotos } = await supabase
        .from("report_photos")
        .select("phash")
        .gte("created_at", sixHoursAgo)
        .not("phash", "is", null)
        .limit(300);

      const hashes = (recentPhotos ?? []).map((p) => String(p.phash));
      for (const dp of decodedPhotos) {
        if (hashes.some((h) => isLikelyDuplicateHash(h, dp.phash))) {
          return {
            status: 409,
            body: { error: "Foto terdeteksi duplikat dengan laporan terbaru." },
          };
        }
      }

      const initialStatus = anyGeoOk === false ? "pending" : "active";
      const { data: inserted, error: insErr } = await supabase
        .from("flood_reports")
        .insert({
          kind: payload.kind,
          geom: geometryToEwkt(payload.geometry),
          depth_class: payload.depthClass,
          location_label: payload.locationLabel,
          note: payload.note || null,
          status: initialStatus,
          photo_geo_ok: anyGeoOk,
          device_hash: deviceHash,
        })
        .select(
          "id, created_at, expires_at, kind, geom, flood_geom, length_m, area_m2, depth_class, depth_m, kelurahan_code, location_label, note, status, confirms, denies, abuse_flags, photo_geo_ok"
        )
        .single();

      if (insErr || !inserted) {
        return { status: 500, body: { error: insErr?.message ?? "Gagal menyimpan ke Supabase." } };
      }

      const photoRows: { report_id: unknown; storage_path: string; thumb_path: string; phash: string }[] = [];
      for (let i = 0; i < decodedPhotos.length; i++) {
        const dp = decodedPhotos[i];
        const ext = dp.mime === "image/webp" ? "webp" : dp.mime === "image/png" ? "png" : "jpg";
        const origPath = `originals/${inserted.id}/${i}.${ext}`;
        const thumbPath = `thumbs/${inserted.id}/${i}.${ext}`;

        const [u1, u2] = await Promise.all([
          supabase.storage.from("report-photos").upload(origPath, dp.orig, { contentType: dp.mime }),
          supabase.storage.from("report-photos-public").upload(thumbPath, dp.thumb, { contentType: dp.mime }),
        ]);
        if (u1.error || u2.error) {
          await supabase.from("flood_reports").delete().eq("id", inserted.id);
          return { status: 500, body: { error: "Gagal mengunggah foto ke Supabase Storage." } };
        }
        photoRows.push({
          report_id: inserted.id,
          storage_path: origPath,
          thumb_path: thumbPath,
          phash: dp.phash,
        });
      }

      await supabase.from("report_photos").insert(photoRows);
      await supabase.rpc("refresh_flood_incidents");

      const mappedReport = mapSupabaseRowToPublicReport(inserted as SupabaseFloodRow, {
        supabaseUrl: getSupabasePublicBaseUrl(),
        fallbackGeometry: payload.geometry,
        thumbPaths: photoRows.map((p) => p.thumb_path),
        fallbackThumbUrls: decodedPhotos.map((p) => p.thumbDataUrl),
      });

      return {
        status: 201,
        body: {
          storageMode: "supabase",
          report: mappedReport,
          quotaLimit: 5,
          quotaRemaining: Math.max(0, 5 - ((recentCount ?? 0) + 1)),
        },
      };
    }
  }

  // Fallback lokal sementara saat tabel Supabase belum dimigrasi (PGRST205).
  const now = Date.now();
  const timestamps = (localRateLimit.get(deviceHash) ?? []).filter((ts) => now - ts < 3600_000);
  if (timestamps.length >= 5) {
    return {
      status: 429,
      body: {
        error: "Batas pengiriman tercapai (maksimal 5 laporan per jam).",
        quotaLimit: 5,
        quotaRemaining: 0,
      },
    };
  }

  const sixHoursAgoMs = now - 6 * 3600_000;
  for (const existing of localReports) {
    if (Date.parse(existing.createdAt) < sixHoursAgoMs) continue;
    for (const dp of decodedPhotos) {
      if (existing.phashes.some((h) => isLikelyDuplicateHash(h, dp.phash))) {
        return {
          status: 409,
          body: { error: "Foto terdeteksi duplikat dengan laporan terbaru." },
        };
      }
    }
  }

  const metrics = computeGeometryMetrics(payload.geometry);
  const floodPolygon: GeoJSON.Polygon | null =
    payload.kind === "line" && payload.geometry.type === "LineString"
      ? bufferLineToCorridorPolygon(payload.geometry.coordinates, 4)
      : payload.kind === "polygon" && payload.geometry.type === "Polygon"
        ? payload.geometry
        : null;

  const createdAt = new Date(now).toISOString();
  const expiresAt = new Date(now + 24 * 3600_000).toISOString();
  const record: StoredLocalReport = {
    id: crypto.randomUUID(),
    createdAt,
    expiresAt,
    kind: payload.kind,
    geometry: payload.geometry,
    floodPolygon,
    centroid: metrics.centroid,
    lengthM: metrics.lengthM,
    areaM2: metrics.areaM2,
    affectedBuildingsEst: metrics.affectedBuildingsEst,
    depthClass: payload.depthClass,
    depthM: DEPTH_CLASSES[payload.depthClass].meters,
    kelurahanCode: null,
    locationLabel: payload.locationLabel,
    note: payload.note || null,
    status: anyGeoOk === false ? "pending" : "active",
    confirms: 0,
    denies: 0,
    abuseFlags: 0,
    recededVotes: 0,
    photoGeoOk: anyGeoOk,
    thumbUrls: decodedPhotos.map((p) => p.thumbDataUrl),
    isLocalPreview: true,
    isTemplate: false,
    deviceHash,
    phashes: decodedPhotos.map((p) => p.phash),
    votes: new Set(),
  };

  timestamps.push(now);
  localRateLimit.set(deviceHash, timestamps);
  localReports.unshift(record);

  return {
    status: 201,
    body: {
      storageMode: "local-preview",
      quotaLimit: 5,
      quotaRemaining: Math.max(0, 5 - timestamps.length),
      report: {
        id: record.id,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        kind: record.kind,
        geometry: record.geometry,
        floodPolygon: record.floodPolygon,
        centroid: record.centroid,
        lengthM: record.lengthM,
        areaM2: record.areaM2,
        affectedBuildingsEst: record.affectedBuildingsEst,
        depthClass: record.depthClass,
        depthM: record.depthM,
        kelurahanCode: record.kelurahanCode,
        locationLabel: record.locationLabel,
        note: record.note,
        status: record.status,
        confirms: record.confirms,
        denies: record.denies,
        abuseFlags: record.abuseFlags,
        recededVotes: record.recededVotes ?? 0,
        photoGeoOk: record.photoGeoOk,
        thumbUrls: record.thumbUrls,
        isLocalPreview: true,
      },
    },
  };
}

export async function voteOnFloodReport(
  reportId: string,
  payload: VoteReportPayload
): Promise<{ status: number; body: Record<string, unknown> }> {
  let decodedEvidence: {
    orig: Uint8Array;
    thumb: Uint8Array;
    mime: string;
    phash: string;
    thumbDataUrl: string;
  } | null = null;

  if (payload.voteType === "receded" && payload.evidencePhoto) {
    const orig = decodeBase64DataUrl(payload.evidencePhoto.originalDataUrl);
    const thumb = decodeBase64DataUrl(payload.evidencePhoto.thumbDataUrl);
    if (!orig || !thumb) {
      return { status: 400, body: { error: "Format biner foto bukti surut tidak valid." } };
    }
    if (orig.bytes.byteLength > 524_288) {
      return { status: 400, body: { error: "Ukuran foto bukti surut melebihi batas 500 KB." } };
    }
    if (hasExifMetadataBytes(orig.bytes) || hasExifMetadataBytes(thumb.bytes)) {
      return {
        status: 400,
        body: { error: "Foto bukti surut ditolak karena masih mengandung metadata EXIF." },
      };
    }
    decodedEvidence = {
      orig: orig.bytes,
      thumb: thumb.bytes,
      mime: orig.mime,
      phash: payload.evidencePhoto.phash ?? "0000000000000000",
      thumbDataUrl: payload.evidencePhoto.thumbDataUrl,
    };
  }

  const hasValidEvidencePhoto = Boolean(decodedEvidence);
  const deviceHash = hashDevice(payload.clientDeviceId);
  const supabase = getSupabaseServerClient();

  if (supabase) {
    const { error: voteErr } = await supabase.from("report_votes").insert({
      report_id: reportId,
      device_hash: deviceHash,
      vote_type: payload.voteType,
    });

    if (!voteErr) {
      const { data: report } = await supabase
        .from("flood_reports")
        .select("id, status, confirms, denies, abuse_flags")
        .eq("id", reportId)
        .single();

      if (!report) {
        return { status: 404, body: { error: "Laporan tidak ditemukan." } };
      }

      const patch: Record<string, unknown> = {};
      let recededVotesCount: number | undefined;

      if (payload.voteType === "confirm") {
        patch.confirms = (report.confirms ?? 0) + 1;
        if (report.status === "pending") patch.status = "active";
      } else if (payload.voteType === "receded") {
        if (decodedEvidence) {
          const ext =
            decodedEvidence.mime === "image/webp"
              ? "webp"
              : decodedEvidence.mime === "image/png"
                ? "png"
                : "jpg";
          const stamp = Date.now();
          const origPath = `originals/${reportId}/receded-${stamp}.${ext}`;
          const thumbPath = `thumbs/${reportId}/receded-${stamp}.${ext}`;
          const [u1, u2] = await Promise.all([
            supabase.storage
              .from("report-photos")
              .upload(origPath, decodedEvidence.orig, { contentType: decodedEvidence.mime }),
            supabase.storage
              .from("report-photos-public")
              .upload(thumbPath, decodedEvidence.thumb, { contentType: decodedEvidence.mime }),
          ]);
          if (u1.error || u2.error) {
            return {
              status: 500,
              body: { error: "Gagal mengunggah foto bukti surut ke Supabase Storage." },
            };
          }
          await supabase.from("report_photos").insert({
            report_id: reportId,
            storage_path: origPath,
            thumb_path: thumbPath,
            phash: decodedEvidence.phash,
          });
        }

        const { count: recCount } = await supabase
          .from("report_votes")
          .select("id", { count: "exact", head: true })
          .eq("report_id", reportId)
          .eq("vote_type", "receded");

        recededVotesCount = Math.max(1, recCount ?? 1);
        // K-6: status Surut butuh >=2 suara warga atau 1 suara + foto bukti.
        if (recededVotesCount >= RECEDED_VOTES_REQUIRED || hasValidEvidencePhoto) {
          patch.status = "receded";
        }
      } else if (payload.voteType === "deny") {
        patch.denies = (report.denies ?? 0) + 1;
      } else if (payload.voteType === "abuse") {
        const nextAbuse = (report.abuse_flags ?? 0) + 1;
        patch.abuse_flags = nextAbuse;
        if (nextAbuse >= 3) patch.status = "rejected";
      }

      let finalReport = {
        id: report.id,
        status: report.status,
        confirms: report.confirms ?? 0,
        denies: report.denies ?? 0,
      };

      if (Object.keys(patch).length > 0) {
        const { data: updated } = await supabase
          .from("flood_reports")
          .update(patch)
          .eq("id", reportId)
          .select("id, status, confirms, denies")
          .single();
        if (updated) {
          finalReport = updated;
        }
      }

      return {
        status: 200,
        body: {
          storageMode: "supabase",
          report: {
            ...finalReport,
            recededVotes: recededVotesCount,
            recededRequired: RECEDED_VOTES_REQUIRED,
          },
        },
      };
    }

    if (voteErr.code === "23505") {
      return {
        status: 409,
        body: { error: "Kamu sudah memberikan suara ini untuk laporan tersebut." },
      };
    }
  }

  // Fallback lokal
  ensureTemplateReportsSeeded();
  const target = localReports.find((r) => r.id === reportId);
  if (!target) {
    return { status: 404, body: { error: "Laporan tidak ditemukan." } };
  }
  const voteKey = `${deviceHash}:${payload.voteType}`;
  if (target.votes.has(voteKey)) {
    return {
      status: 409,
      body: { error: "Kamu sudah memberikan suara ini untuk laporan tersebut." },
    };
  }
  target.votes.add(voteKey);

  if (payload.voteType === "confirm") {
    target.confirms += 1;
    if (target.status === "pending") target.status = "active";
  } else if (payload.voteType === "receded") {
    target.recededVotes = (target.recededVotes ?? 0) + 1;
    if (decodedEvidence) {
      target.thumbUrls = [...target.thumbUrls, decodedEvidence.thumbDataUrl];
    }
    // K-6: status Surut butuh >=2 suara warga atau 1 suara + foto bukti.
    if (target.recededVotes >= RECEDED_VOTES_REQUIRED || hasValidEvidencePhoto) {
      target.status = "receded";
    }
  } else if (payload.voteType === "deny") {
    target.denies += 1;
  } else if (payload.voteType === "abuse") {
    target.abuseFlags += 1;
    if (target.abuseFlags >= 3) target.status = "rejected";
  }

  return {
    status: 200,
    body: {
      storageMode: "local-preview",
      report: {
        id: target.id,
        status: target.status,
        confirms: target.confirms,
        denies: target.denies,
        recededVotes: target.recededVotes ?? 0,
        recededRequired: RECEDED_VOTES_REQUIRED,
      },
    },
  };
}

export function __resetLocalReportsForTests(): void {
  localReports.length = 0;
  localRateLimit.clear();
  globalForStore.__medanTemplateSeeded = false;
  globalForStore.__medanDisableTemplateSeed = true;
}

export function __seedTemplateReportsForPreview(): number {
  globalForStore.__medanDisableTemplateSeed = false;
  globalForStore.__medanTemplateSeeded = false;
  localReports.length = 0;
  ensureTemplateReportsSeeded(true);
  return localReports.length;
}
