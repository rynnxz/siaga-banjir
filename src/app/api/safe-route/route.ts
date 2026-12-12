import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getReportsFeed } from "@/lib/server/reportsStore";
import { PHASE1_PREVIEW_FLOOD_BLOCKS } from "@/lib/mockReports";
import {
  decodeValhallaPolyline6,
  extractExcludePolygons,
  localizeManeuverToIndonesian,
  type SafeRouteLeg,
  type SafeRouteResponse,
} from "@/lib/routing/safeRoute";

const SAFE_ROUTE_CACHE_TTL_MS = 10 * 60 * 1000; // K-7: cache 10 menit mencegah HTTP 429 Valhalla
const MAX_SAFE_ROUTE_CACHE_ENTRIES = 100;

interface SafeRouteCacheEntry {
  expiresAt: number;
  data: SafeRouteResponse;
}

const globalForRouteCache = globalThis as unknown as {
  __medanSafeRouteCache?: Map<string, SafeRouteCacheEntry>;
};
const safeRouteCache = (globalForRouteCache.__medanSafeRouteCache ??= new Map());

function buildRouteCacheKey(
  origin: [number, number],
  destination: [number, number],
  mode: string,
  includeSampleBlocks: boolean,
  polygonSignature: string,
): string {
  return [
    origin[0].toFixed(4),
    origin[1].toFixed(4),
    destination[0].toFixed(4),
    destination[1].toFixed(4),
    mode,
    includeSampleBlocks ? "1" : "0",
    polygonSignature,
  ].join("|");
}

function getCachedSafeRoute(key: string): SafeRouteResponse | null {
  const entry = safeRouteCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    safeRouteCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCachedSafeRoute(key: string, data: SafeRouteResponse): void {
  if (safeRouteCache.size >= MAX_SAFE_ROUTE_CACHE_ENTRIES) {
    const oldestKey = safeRouteCache.keys().next().value;
    if (oldestKey) safeRouteCache.delete(oldestKey);
  }
  safeRouteCache.set(key, {
    expiresAt: Date.now() + SAFE_ROUTE_CACHE_TTL_MS,
    data,
  });
}

const coordSchema = z.tuple([
  z.number().min(97.0).max(100.55),
  z.number().min(0.4).max(4.4),
]);

const requestSchema = z.object({
  origin: coordSchema,
  destination: coordSchema,
  mode: z.enum(["auto", "motorcycle", "pedestrian"]).default("auto"),
  includeSampleBlocks: z.boolean().default(true),
});

interface ValhallaLegRaw {
  shape?: string;
  maneuvers?: { instruction?: string; length?: number }[];
}

interface ValhallaRespRaw {
  trip?: {
    summary?: { length?: number; time?: number };
    legs?: ValhallaLegRaw[];
  };
}

async function queryValhalla(
  origin: [number, number],
  destination: [number, number],
  costing: "auto" | "motorcycle" | "pedestrian",
  excludePolygons?: number[][][],
): Promise<SafeRouteLeg> {
  const payload: Record<string, unknown> = {
    locations: [
      { lat: origin[1], lon: origin[0] },
      { lat: destination[1], lon: destination[0] },
    ],
    costing,
    directions_options: { language: "id-ID", units: "kilometers" },
  };
  if (excludePolygons && excludePolygons.length > 0) {
    payload.exclude_polygons = excludePolygons;
  }

  const res = await fetch("https://valhalla1.openstreetmap.de/route", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "PetaBanjirMedan/1.0 (non-komersial edukasi)",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });

  if (res.status === 429) {
    throw new Error("RATE_LIMIT");
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`VALHALLA_${res.status}:${errText.slice(0, 120)}`);
  }

  const json = (await res.json()) as ValhallaRespRaw;
  const trip = json.trip;
  const leg = trip?.legs?.[0];
  const shape = leg?.shape ?? "";
  const coords = decodeValhallaPolyline6(shape);

  if (coords.length < 2) {
    throw new Error("EMPTY_ROUTE");
  }

  const distanceKm = Math.round(Number(trip?.summary?.length ?? 0) * 100) / 100;
  const durationMin = Math.max(1, Math.round(Number(trip?.summary?.time ?? 0) / 60));
  const maneuvers = (leg?.maneuvers ?? [])
    .filter((m) => Boolean(m.instruction))
    .slice(0, 12)
    .map((m) => ({
      instruction: localizeManeuverToIndonesian(String(m.instruction)),
      lengthKm: Math.round(Number(m.length ?? 0) * 100) / 100,
    }));

  return {
    distanceKm,
    durationMin,
    geometry: {
      type: "LineString",
      coordinates: coords,
    },
    maneuvers,
  };
}

export async function POST(request: NextRequest) {
  try {
    const raw = await request.json();
    const parsed = requestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Koordinat asal/tujuan harus berada di wilayah Sumatera Utara." },
        { status: 400 },
      );
    }

    const { origin, destination, mode, includeSampleBlocks } = parsed.data;
    const feed = await getReportsFeed();

    const activeFloodFeatures: GeoJSON.Feature[] = [];
    for (const r of feed.reports) {
      if (r.status === "active" && r.floodPolygon) {
        activeFloodFeatures.push({
          type: "Feature",
          properties: { id: r.id },
          geometry: r.floodPolygon,
        });
      }
    }
    if (includeSampleBlocks && activeFloodFeatures.length === 0) {
      activeFloodFeatures.push(...PHASE1_PREVIEW_FLOOD_BLOCKS.features);
    }

    const excludePolygons = extractExcludePolygons({
      type: "FeatureCollection",
      features: activeFloodFeatures,
    });

    const polygonSignature = activeFloodFeatures
      .map((f) => String(f.properties?.id ?? ""))
      .sort()
      .join(",");
    const cacheKey = buildRouteCacheKey(
      origin,
      destination,
      mode,
      includeSampleBlocks,
      polygonSignature,
    );

    const cached = getCachedSafeRoute(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          "X-Route-Cache": "HIT",
          "Cache-Control": "private, max-age=60",
        },
      });
    }

    const [normalResult, safeResult] = await Promise.allSettled([
      queryValhalla(origin, destination, mode),
      queryValhalla(origin, destination, mode, excludePolygons),
    ]);

    if (safeResult.status === "rejected") {
      const msg = String(safeResult.reason?.message ?? "");
      if (msg === "RATE_LIMIT") {
        return NextResponse.json(
          {
            error:
              "Layanan routing publik Valhalla sedang dibatasi rate-limit. Tunggu beberapa saat lalu coba lagi.",
            rateLimited: true,
          },
          { status: 429 },
        );
      }
      // Jika exclude_polygons memblokir total akses jalan, kembalikan rute normal dengan peringatan jujur
      if (normalResult.status === "fulfilled") {
        const fallbackResp: SafeRouteResponse = {
          avoidedPolygonsCount: 0,
          safeRoute: normalResult.value,
          normalRoute: normalResult.value,
          detourKm: 0,
          detourMin: 0,
          provider: "Valhalla OSM (openstreetmap.de)",
          warning:
            "Sebagian titik asal/tujuan sangat dekat poligon genangan sehingga tidak ada jalur memutar penuh; menampilkan rute utama dengan peringatan kehati-hatian.",
        };
        setCachedSafeRoute(cacheKey, fallbackResp);
        return NextResponse.json(fallbackResp, {
          headers: {
            "X-Route-Cache": "MISS",
            "Cache-Control": "private, max-age=60",
          },
        });
      }

      return NextResponse.json(
        {
          error:
            "Layanan routing publik Valhalla tidak dapat dijangkau sementara. Periksa koneksi internet dan coba lagi.",
        },
        { status: 502 },
      );
    }

    const safeRoute = safeResult.value;
    const normalRoute = normalResult.status === "fulfilled" ? normalResult.value : null;
    const detourKm = normalRoute
      ? Math.round((safeRoute.distanceKm - normalRoute.distanceKm) * 100) / 100
      : 0;
    const detourMin = normalRoute ? safeRoute.durationMin - normalRoute.durationMin : 0;

    const response: SafeRouteResponse = {
      avoidedPolygonsCount: excludePolygons.length,
      safeRoute,
      normalRoute,
      detourKm,
      detourMin,
      provider: "Valhalla OSM (openstreetmap.de)",
    };

    setCachedSafeRoute(cacheKey, response);
    return NextResponse.json(response, {
      headers: {
        "X-Route-Cache": "MISS",
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch (err) {
    console.error("[POST /api/safe-route] gagal:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menghitung rute hindari banjir." },
      { status: 500 },
    );
  }
}
