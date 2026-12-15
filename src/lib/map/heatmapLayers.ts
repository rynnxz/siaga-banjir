import type { FillLayerSpecification, HeatmapLayerSpecification } from "maplibre-gl";

export interface SelectedCorridorHotspot {
  id: string;
  label: string;
  kelCode: string;
  kel: string;
  kec: string;
  kab: string;
  cause: string;
  eventCount: number;
  latestDate: string;
  areaHa: number;
  precision: string;
  osmRef: string;
  centroid: [number, number];
  sourceUrls: string[];
}

/**
 * Lapisan 3 (Makro Zoom-Out): Heatmap kernel dengan kurva radius eksponensial basis-2
 * agar tapak geografisnya konsisten dalam meter (tidak menyusut jadi titik saat zoom-in)
 * lalu memudar halus di zoom >= 12.5 saat batas kelurahan & poligon koridor mengambil alih.
 */
export function createGeographicHeatmapPaint(): NonNullable<HeatmapLayerSpecification["paint"]> {
  return {
    "heatmap-weight": ["coalesce", ["get", "weight"], 1],
    "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 6, 0.75, 11, 1.15, 14, 1.4],
    "heatmap-radius": [
      "interpolate",
      ["exponential", 2],
      ["zoom"],
      6,
      8,
      10,
      26,
      13,
      110,
      15,
      220,
    ],
    "heatmap-opacity": [
      "interpolate",
      ["linear"],
      ["zoom"],
      6,
      0.74,
      11.5,
      0.66,
      13.5,
      0.34,
      15.5,
      0.14,
    ],
    "heatmap-color": [
      "interpolate",
      ["linear"],
      ["heatmap-density"],
      0,
      "rgba(254, 240, 138, 0)",
      0.2,
      "rgba(253, 186, 116, 0.72)",
      0.45,
      "rgba(251, 146, 60, 0.85)",
      0.72,
      "rgba(234, 88, 12, 0.92)",
      1,
      "rgba(154, 27, 27, 0.96)",
    ],
  };
}

/**
 * Lapisan 1 (Batas Wilayah): Zona panas terikat poligon resmi kelurahan/kecamatan
 * sehingga luas heatmap selalu konsisten mengikuti garis batas wilayah di semua level zoom.
 */
export function createKelurahanHeatFillPaint(): NonNullable<FillLayerSpecification["paint"]> {
  return {
    "fill-color": [
      "interpolate",
      ["linear"],
      ["coalesce", ["get", "ev_cnt"], 1],
      1,
      "#FEF08A",
      2,
      "#FDBA74",
      3,
      "#FB923C",
      5,
      "#EA580C",
      8,
      "#9A1B1B",
    ],
    "fill-opacity": [
      "interpolate",
      ["linear"],
      ["zoom"],
      6,
      0.36,
      11,
      0.48,
      13.5,
      0.54,
      16,
      0.44,
    ],
  };
}

/**
 * Lapisan 2 (Zoom-In Patokan): Poligon koridor ruas jalan / landmark banjir nyata
 * (mis. Depan Kampus UNIMED - Jl. Willem Iskandar) berukuran geografis riil dalam meter.
 */
export function createCorridorHeatFillPaint(): NonNullable<FillLayerSpecification["paint"]> {
  return {
    "fill-color": [
      "interpolate",
      ["linear"],
      ["coalesce", ["get", "event_count"], 1],
      1,
      "#FB923C",
      3,
      "#EA580C",
      6,
      "#DC2626",
      10,
      "#7F1D1D",
    ],
    "fill-opacity": [
      "interpolate",
      ["linear"],
      ["zoom"],
      10,
      0.25,
      12,
      0.52,
      14.5,
      0.64,
    ],
  };
}

/**
 * Menyaring poligon kelurahan/kecamatan yang memiliki catatan kejadian banjir historis (>=1)
 * dan menghitung indeks normalisasi logaritmik [0..1] untuk pewarnaan zona panas geografis.
 */
export function buildKelurahanHeatGeoJson(
  riskFc: GeoJSON.FeatureCollection | null,
): GeoJSON.FeatureCollection {
  if (!riskFc?.features?.length) {
    return { type: "FeatureCollection", features: [] };
  }
  const features: GeoJSON.Feature[] = [];
  for (const feat of riskFc.features) {
    const p = (feat.properties ?? {}) as Record<string, unknown>;
    const ev = Number(p.ev_cnt ?? 0);
    if (!Number.isFinite(ev) || ev < 1) continue;
    const heatNorm = Math.min(1, Math.round((Math.log1p(ev) / Math.log1p(12)) * 1000) / 1000);
    features.push({
      type: "Feature",
      geometry: feat.geometry,
      properties: {
        ...p,
        ev_cnt: ev,
        heat_norm: heatNorm,
      },
    });
  }
  return { type: "FeatureCollection", features };
}

/**
 * Membangun titik label patokan geografis dari poligon koridor banjir
 * agar nama jalan/landmark dan jumlah kejadian tampil rapi saat zoom-in.
 */
export function buildCorridorLabelPointsGeoJson(
  hotspotsFc: GeoJSON.FeatureCollection | null,
): GeoJSON.FeatureCollection {
  if (!hotspotsFc?.features?.length) {
    return { type: "FeatureCollection", features: [] };
  }
  const features: GeoJSON.Feature[] = [];
  for (const feat of hotspotsFc.features) {
    const p = (feat.properties ?? {}) as Record<string, unknown>;
    const lon = Number(p.centroid_lon);
    const lat = Number(p.centroid_lat);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    const label = String(p.label ?? "Koridor Rawan");
    const ev = Number(p.event_count ?? 1);
    const shortPart = label.split(" - ")[0]?.trim() || label;
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [lon, lat] },
      properties: {
        id: String(p.id ?? ""),
        label,
        short_label: `${shortPart} (${ev}×)`,
        event_count: ev,
      },
    });
  }
  return { type: "FeatureCollection", features };
}
