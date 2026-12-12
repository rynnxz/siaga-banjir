import turfArea from "@turf/area";
import turfLength from "@turf/length";

export type ReportKind = "point" | "line" | "polygon";

export type ReportGeometry =
  | GeoJSON.Point
  | GeoJSON.LineString
  | GeoJSON.Polygon;

export interface GeometryMetrics {
  kind: ReportKind;
  lengthM: number | null;
  areaM2: number | null;
  centroid: [number, number];
  affectedBuildingsEst: number | null;
}

const EARTH_M_PER_DEG_LAT = 111320;

export function getGeometryCentroid(geom: ReportGeometry): [number, number] {
  if (geom.type === "Point") {
    return [geom.coordinates[0], geom.coordinates[1]];
  }
  if (geom.type === "LineString") {
    const mid = Math.floor(geom.coordinates.length / 2);
    const p = geom.coordinates[mid] ?? geom.coordinates[0];
    return [p[0], p[1]];
  }
  const ring = geom.coordinates[0] ?? [];
  if (ring.length === 0) return [98.6795, 3.5858];
  const n = ring.length > 1 ? ring.length - 1 : ring.length;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += ring[i][0];
    sy += ring[i][1];
  }
  return [sx / n, sy / n];
}

/**
 * Membuat poligon koridor dengan buffer metrik ±halfWidthMeters (default ±4 m)
 * untuk pratinjau blok 3D di browser/fallback lokal (menyamai ST_Buffer geography di PostGIS).
 */
export function bufferLineToCorridorPolygon(
  coordinates: number[][],
  halfWidthMeters = 4
): GeoJSON.Polygon {
  const pts = coordinates.filter((c) => c.length >= 2);
  if (pts.length < 2) {
    const [lon, lat] = pts[0] ?? [98.6795, 3.5858];
    const dLat = halfWidthMeters / EARTH_M_PER_DEG_LAT;
    const dLon = halfWidthMeters / (EARTH_M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180));
    return {
      type: "Polygon",
      coordinates: [
        [
          [lon - dLon, lat - dLat],
          [lon + dLon, lat - dLat],
          [lon + dLon, lat + dLat],
          [lon - dLon, lat + dLat],
          [lon - dLon, lat - dLat],
        ],
      ],
    };
  }

  const refLat = pts[0][1];
  const mPerDegLon = EARTH_M_PER_DEG_LAT * Math.cos((refLat * Math.PI) / 180);
  const leftSide: [number, number][] = [];
  const rightSide: [number, number][] = [];

  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const dx = (next[0] - prev[0]) * mPerDegLon;
    const dy = (next[1] - prev[1]) * EARTH_M_PER_DEG_LAT;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    const offLon = (nx * halfWidthMeters) / mPerDegLon;
    const offLat = (ny * halfWidthMeters) / EARTH_M_PER_DEG_LAT;
    leftSide.push([pts[i][0] + offLon, pts[i][1] + offLat]);
    rightSide.push([pts[i][0] - offLon, pts[i][1] - offLat]);
  }

  const ring: [number, number][] = [
    ...leftSide,
    ...rightSide.reverse(),
    leftSide[0],
  ];

  return {
    type: "Polygon",
    coordinates: [ring],
  };
}

export function computeGeometryMetrics(geom: ReportGeometry): GeometryMetrics {
  const centroid = getGeometryCentroid(geom);

  if (geom.type === "Point") {
    return {
      kind: "point",
      lengthM: null,
      areaM2: null,
      centroid,
      affectedBuildingsEst: null,
    };
  }

  if (geom.type === "LineString") {
    const lengthM = Math.round(
      turfLength({ type: "Feature", properties: {}, geometry: geom }, { units: "meters" })
    );
    const corridor = bufferLineToCorridorPolygon(geom.coordinates, 4);
    const areaM2 = Math.round(
      turfArea({ type: "Feature", properties: {}, geometry: corridor })
    );
    return {
      kind: "line",
      lengthM,
      areaM2,
      centroid,
      affectedBuildingsEst: null,
    };
  }

  const areaM2 = Math.round(
    turfArea({ type: "Feature", properties: {}, geometry: geom })
  );
  // Estimasi kasar kepadatan bangunan permukiman perkotaan Medan (~1 bangunan / 280 m² area genangan).
  const affectedBuildingsEst = areaM2 >= 150 ? Math.max(1, Math.round(areaM2 / 280)) : 1;

  return {
    kind: "polygon",
    lengthM: null,
    areaM2,
    centroid,
    affectedBuildingsEst,
  };
}

/**
 * Membangun grid heksagonal ringan di atas bbox Kota Medan untuk visualisasi kepadatan banjir
 * (sebelum pipeline Python H3 res-9 + DEMNAS penuh pada Fase 4).
 */
export function buildHexBinGeoJson(
  points: { lon: number; lat: number; weight?: number }[],
  radiusMeters = 320
): GeoJSON.FeatureCollection {
  if (points.length === 0) {
    return { type: "FeatureCollection", features: [] };
  }

  const refLat = 3.59;
  const mPerDegLon = EARTH_M_PER_DEG_LAT * Math.cos((refLat * Math.PI) / 180);
  const hexW = Math.sqrt(3) * radiusMeters;
  const hexH = 1.5 * radiusMeters;

  const bins = new Map<string, { col: number; row: number; count: number; weight: number }>();

  for (const pt of points) {
    const xm = (pt.lon - 98.56) * mPerDegLon;
    const ym = (pt.lat - 3.45) * EARTH_M_PER_DEG_LAT;
    const row = Math.round(ym / hexH);
    const offset = row % 2 !== 0 ? hexW / 2 : 0;
    const col = Math.round((xm - offset) / hexW);
    const key = `${col}:${row}`;
    const existing = bins.get(key);
    const w = pt.weight ?? 1;
    if (existing) {
      existing.count += 1;
      existing.weight += w;
    } else {
      bins.set(key, { col, row, count: 1, weight: w });
    }
  }

  const features: GeoJSON.Feature[] = [];
  for (const [id, bin] of bins.entries()) {
    const offset = bin.row % 2 !== 0 ? hexW / 2 : 0;
    const cxM = bin.col * hexW + offset;
    const cyM = bin.row * hexH;
    const ring: [number, number][] = [];
    for (let k = 0; k < 6; k++) {
      const angle = ((60 * k - 30) * Math.PI) / 180;
      const vx = 98.56 + (cxM + radiusMeters * Math.cos(angle)) / mPerDegLon;
      const vy = 3.45 + (cyM + radiusMeters * Math.sin(angle)) / EARTH_M_PER_DEG_LAT;
      ring.push([Number(vx.toFixed(5)), Number(vy.toFixed(5))]);
    }
    ring.push(ring[0]);

    features.push({
      type: "Feature",
      properties: {
        id,
        count: bin.count,
        intensity: Number(Math.min(1, bin.weight / 6).toFixed(2)),
      },
      geometry: {
        type: "Polygon",
        coordinates: [ring],
      },
    });
  }

  return { type: "FeatureCollection", features };
}
