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
        return NextResponse.json(fallbackResp);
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

    return NextResponse.json(response);
  } catch (err) {
    console.error("[POST /api/safe-route] gagal:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menghitung rute hindari banjir." },
      { status: 500 },
    );
  }
}
