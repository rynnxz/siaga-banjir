function haversineDistanceMeters(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const SUMUT_BOUNDS = {
  lonMin: 96.95,
  lonMax: 100.55,
  latMin: -0.75,
  latMax: 4.45,
} as const;

export interface KelurahanMatch {
  kelurahanCode: string;
  kelurahanName: string;
  kecamatanName: string;
  suggestedLabel: string;
  isExactPolygon: boolean;
}

export function isWithinSumutBounds(coords: [number, number]): boolean {
  const [lon, lat] = coords;
  return (
    Number.isFinite(lon) &&
    Number.isFinite(lat) &&
    lon >= SUMUT_BOUNDS.lonMin &&
    lon <= SUMUT_BOUNDS.lonMax &&
    lat >= SUMUT_BOUNDS.latMin &&
    lat <= SUMUT_BOUNDS.latMax
  );
}

export function isPointInRing(pt: [number, number], ring: number[][]): boolean {
  const [x, y] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function isPointInPolygonRings(pt: [number, number], rings: number[][][]): boolean {
  if (rings.length === 0) return false;
  if (!isPointInRing(pt, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) {
    if (isPointInRing(pt, rings[i])) return false;
  }
  return true;
}

export function isPointInGeoGeometry(
  pt: [number, number],
  geom: GeoJSON.Geometry | null | undefined
): boolean {
  if (!geom) return false;
  if (geom.type === "Polygon") {
    return isPointInPolygonRings(pt, geom.coordinates);
  }
  if (geom.type === "MultiPolygon") {
    return geom.coordinates.some((poly) => isPointInPolygonRings(pt, poly));
  }
  return false;
}

/**
 * Reverse-lookup kelurahan Kota Medan dari admin_areas.geojson:
 * 1) Cek point-in-polygon akurat pada 151 poligon kelurahan.
 * 2) Jika di tepi batas/sungai (<= 2.000 m dari centroid kelurahan Medan), pakai kelurahan terdekat.
 */
export function findKelurahanFromGeoJson(
  coords: [number, number],
  fc: GeoJSON.FeatureCollection | null | undefined
): KelurahanMatch | null {
  if (!fc?.features?.length) return null;
  const [lon, lat] = coords;
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;

  const kecamatanByCode = new Map<string, string>();
  const kelurahanFeatures: GeoJSON.Feature[] = [];

  for (const feat of fc.features) {
    const props = feat.properties as Record<string, unknown> | null;
    if (!props) continue;
    const level = String(props.level ?? "");
    const code = String(props.code ?? "");
    const name = String(props.name ?? "");
    if (!code || !name) continue;
    if (level === "kecamatan") {
      kecamatanByCode.set(code, name);
    } else if (level === "kelurahan") {
      kelurahanFeatures.push(feat);
    }
  }

  for (const feat of kelurahanFeatures) {
    if (isPointInGeoGeometry(coords, feat.geometry)) {
      const props = feat.properties as Record<string, unknown>;
      const kelurahanCode = String(props.code ?? "");
      const kelurahanName = String(props.name ?? "");
      const parentCode = String(props.parent_code ?? "");
      const kecamatanName = kecamatanByCode.get(parentCode) ?? "Kota Medan";
      return {
        kelurahanCode,
        kelurahanName,
        kecamatanName,
        suggestedLabel: `Kel. ${kelurahanName}, Kec. ${kecamatanName}`,
        isExactPolygon: true,
      };
    }
  }

  // Fallback halus untuk titik di tepi sungai / batas poligon Kota Medan
  let nearest: {
    distM: number;
    kelurahanCode: string;
    kelurahanName: string;
    kecamatanName: string;
  } | null = null;

  for (const feat of kelurahanFeatures) {
    const props = feat.properties as Record<string, unknown>;
    const centroid = props.centroid;
    if (
      !Array.isArray(centroid) ||
      centroid.length < 2 ||
      typeof centroid[0] !== "number" ||
      typeof centroid[1] !== "number"
    ) {
      continue;
    }
    const distM = haversineDistanceMeters(coords, [centroid[0], centroid[1]]);
    if (!nearest || distM < nearest.distM) {
      const parentCode = String(props.parent_code ?? "");
      nearest = {
        distM,
        kelurahanCode: String(props.code ?? ""),
        kelurahanName: String(props.name ?? ""),
        kecamatanName: kecamatanByCode.get(parentCode) ?? "Kota Medan",
      };
    }
  }

  if (nearest && nearest.distM <= 2000) {
    return {
      kelurahanCode: nearest.kelurahanCode,
      kelurahanName: nearest.kelurahanName,
      kecamatanName: nearest.kecamatanName,
      suggestedLabel: `Kel. ${nearest.kelurahanName}, Kec. ${nearest.kecamatanName}`,
      isExactPolygon: false,
    };
  }

  return null;
}

let cachedAdminAreasPromise: Promise<GeoJSON.FeatureCollection | null> | null = null;

export function loadAdminAreasGeoJson(): Promise<GeoJSON.FeatureCollection | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!cachedAdminAreasPromise) {
    cachedAdminAreasPromise = fetch("/data/admin_areas.geojson")
      .then((resp) => (resp.ok ? (resp.json() as Promise<GeoJSON.FeatureCollection>) : null))
      .catch(() => null);
  }
  return cachedAdminAreasPromise;
}

export function formatFallbackCoordsLabel(coords: [number, number]): string {
  return `Titik banjir (${coords[1].toFixed(4)}, ${coords[0].toFixed(4)})`;
}
