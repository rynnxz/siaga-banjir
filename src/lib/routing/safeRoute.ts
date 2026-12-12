export interface MedanLandmark {
  id: string;
  name: string;
  area: string;
  coordinates: [number, number]; // [lon, lat]
}

export const MEDAN_LANDMARKS: MedanLandmark[] = [
  { id: "merdeka", name: "Lapangan Merdeka / Balai Kota", area: "Medan Barat", coordinates: [98.6776, 3.5914] },
  { id: "unimed", name: "Kampus UNIMED (Jl. Willem Iskandar)", area: "Percut Sei Tuan, Deli Serdang", coordinates: [98.7171, 3.6091] },
  { id: "katamso", name: "Simpang Katamso / Kampung Baru", area: "Medan Maimun", coordinates: [98.6865, 3.5715] },
  { id: "usu", name: "Kampus USU Padang Bulan", area: "Medan Baru", coordinates: [98.6563, 3.5625] },
  { id: "stasiun", name: "Stasiun Kereta Api Medan", area: "Medan Kota", coordinates: [98.6805, 3.5912] },
  { id: "johor", name: "Simpang Gedung Johor", area: "Medan Johor", coordinates: [98.6744, 3.5326] },
  { id: "sunggal", name: "Terminal Pinang Baris / Sunggal", area: "Medan Sunggal", coordinates: [98.6132, 3.5824] },
  { id: "belawan", name: "Pelabuhan Belawan", area: "Medan Belawan", coordinates: [98.6868, 3.7752] },
  { id: "amplas", name: "Terminal Amplas", area: "Medan Amplas", coordinates: [98.7186, 3.5416] },
  { id: "tamora", name: "Tanjung Morawa / Sei Belumai", area: "Kab. Deli Serdang", coordinates: [98.7941, 3.5195] },
  { id: "pakam", name: "Lubuk Pakam (Pusat Deli Serdang)", area: "Kab. Deli Serdang", coordinates: [98.8784, 3.5645] },
  { id: "binjai", name: "Kota Binjai (Lapangan Merdeka)", area: "Kota Binjai", coordinates: [98.4854, 3.6001] },
];

export interface SafeRouteLeg {
  distanceKm: number;
  durationMin: number;
  geometry: GeoJSON.LineString;
  maneuvers: { instruction: string; lengthKm: number }[];
}

export interface SafeRouteResponse {
  avoidedPolygonsCount: number;
  safeRoute: SafeRouteLeg;
  normalRoute: SafeRouteLeg | null;
  detourKm: number;
  detourMin: number;
  provider: string;
  warning?: string;
}

/**
 * Mendekode polyline terkompresi presisi-6 (1e6) dari mesin routing Valhalla
 * menjadi koordinat GeoJSON [lon, lat].
 */
export function decodeValhallaPolyline6(encoded: string): [number, number][] {
  const coords: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lon = 0;

  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let b: number;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    result = 0;
    shift = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlon = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lon += dlon;

    coords.push([lon / 1e6, lat / 1e6]);
  }

  return coords;
}

/**
 * Mengekstrak cincin luar poligon banjir menjadi format exclude_polygons Valhalla ([lon, lat][][]).
 */
export function extractExcludePolygons(
  fc: GeoJSON.FeatureCollection,
  maxPolygons = 15,
): number[][][] {
  const rings: number[][][] = [];

  for (const feat of fc.features) {
    if (rings.length >= maxPolygons) break;
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === "Polygon" && geom.coordinates[0]?.length >= 4) {
      rings.push(geom.coordinates[0].slice(0, 40).map(([lon, lat]) => [lon, lat]));
    } else if (geom.type === "MultiPolygon") {
      for (const poly of geom.coordinates) {
        if (rings.length >= maxPolygons) break;
        if (poly[0]?.length >= 4) {
          rings.push(poly[0].slice(0, 40).map(([lon, lat]) => [lon, lat]));
        }
      }
    }
  }

  return rings;
}

export interface H3SimInputProps {
  h3: string;
  kel: string;
  kec: string;
  elev_m: number;
  hand_m: number;
  dist_m: number;
  f_hst: number;
}

export interface DemSimulationSummary {
  impactedCells: number;
  totalCells: number;
  estimatedAreaKm2: number;
  riverStageRiseM: number;
  topKelurahan: { kel: string; kec: string; cells: number; maxDepthM: number }[];
  geojson: GeoJSON.FeatureCollection;
}

const H3_RES9_AVG_AREA_KM2 = 0.1053;

/**
 * Simulasi indikatif kenaikan genangan berbasis Copernicus DEM GLO-30 (30 m) pada 2.269 sel H3:
 * - Hujan harian (0..200 mm/hari) memicu kenaikan muka sungai (HAND threshold) pada sel dekat sungai OSM
 *   serta genangan drainase lokal pada cekungan datar dengan riwayat banjir.
 * - Pasang rob (0..2,5 m dpl) menggenangi sel pesisir rendah (elev_m <= tideSurgeM).
 */
export function simulateDemFloodCells(
  baseGeoJson: GeoJSON.FeatureCollection,
  rainMmDay: number,
  tideSurgeM: number,
): DemSimulationSummary {
  const clampedRain = Math.max(0, Math.min(200, rainMmDay));
  const clampedTide = Math.max(0, Math.min(2.5, tideSurgeM));

  // Estimasi kenaikan muka sungai di atas dasar saluran: 100 mm/hari -> ~1.6 m, 200 mm -> ~3.6 m
  const riverStageRiseM = Math.round((Math.pow(clampedRain / 68, 1.32)) * 100) / 100;
  const impactedFeatures: GeoJSON.Feature[] = [];
  const kelStats = new Map<string, { kel: string; kec: string; cells: number; maxDepthM: number }>();

  for (const feat of baseGeoJson.features) {
    const p = (feat.properties ?? {}) as Partial<H3SimInputProps>;
    const elev = Number(p.elev_m ?? 25);
    const hand = Number(p.hand_m ?? 15);
    const distRiver = Number(p.dist_m ?? 2000);
    const hist = Number(p.f_hst ?? 0);

    // 1. Luapan sungai (HAND lebih rendah dari estimasi kenaikan sungai & dekat jaringan sungai)
    const riverProximityWeight = Math.exp(-distRiver / 950);
    const effectiveRise = riverStageRiseM * (0.45 + 0.75 * riverProximityWeight);
    const riverDepth = clampedRain >= 25 && hand <= effectiveRise ? effectiveRise - hand : 0;

    // 2. Genangan drainase lokal saat hujan lebat >= 80 mm/hari di cekungan bersejarah
    const drainageDepth =
      clampedRain >= 80 && hand <= 3.5 && hist >= 0.35
        ? ((clampedRain - 75) / 125) * 0.75 * hist
        : 0;

    // 3. Banjir rob pasang pesisir (Medan Utara elevasi rendah)
    const tidalDepth = clampedTide > 0 && elev <= clampedTide + 0.5 ? clampedTide + 0.5 - elev : 0;

    const simDepthM = Math.round(Math.min(2.5, Math.max(riverDepth, drainageDepth, tidalDepth)) * 100) / 100;

    if (simDepthM >= 0.1) {
      const kel = String(p.kel ?? "Medan");
      const kec = String(p.kec ?? "Kota Medan");
      const kKey = `${kel}|${kec}`;
      const cur = kelStats.get(kKey) ?? { kel, kec, cells: 0, maxDepthM: 0 };
      cur.cells += 1;
      cur.maxDepthM = Math.max(cur.maxDepthM, simDepthM);
      kelStats.set(kKey, cur);

      impactedFeatures.push({
        type: "Feature",
        geometry: feat.geometry,
        properties: {
          h3: String(p.h3 ?? ""),
          kel,
          kec,
          elev_m: elev,
          hand_m: hand,
          sim_depth_m: simDepthM,
          sim_mode: tidalDepth >= Math.max(riverDepth, drainageDepth) ? "rob" : "sungai/drainase",
        },
      });
    }
  }

  const topKelurahan = Array.from(kelStats.values())
    .sort((a, b) => b.cells - a.cells || b.maxDepthM - a.maxDepthM)
    .slice(0, 6);

  return {
    impactedCells: impactedFeatures.length,
    totalCells: baseGeoJson.features.length,
    estimatedAreaKm2: Math.round(impactedFeatures.length * H3_RES9_AVG_AREA_KM2 * 10) / 10,
    riverStageRiseM,
    topKelurahan,
    geojson: {
      type: "FeatureCollection",
      features: impactedFeatures,
    },
  };
}

const COMPASS_ID: Record<string, string> = {
  northeast: "timur laut",
  northwest: "barat laut",
  southeast: "tenggara",
  southwest: "barat daya",
  north: "utara",
  south: "selatan",
  east: "timur",
  west: "barat",
};

/**
 * Melokalkan instruksi belokan standar Valhalla (bahasa Inggris) ke bahasa Indonesia natural
 * bila server publik Valhalla tidak mengembalikan lokalisasi id-ID.
 */
export function localizeManeuverToIndonesian(instruction: string): string {
  let s = instruction.trim();
  if (!s) return s;

  if (/^You have arrived at your destination/i.test(s)) {
    return "Anda telah tiba di titik tujuan.";
  }

  s = s.replace(
    /^(Drive|Walk|Bike|Head)\s+(northeast|northwest|southeast|southwest|north|south|east|west)\s+on\s+/i,
    (_, verb: string, dir: string) => {
      const action = /^walk/i.test(verb) ? "Berjalan" : "Melaju";
      return `${action} ke arah ${COMPASS_ID[dir.toLowerCase()] ?? dir} di `;
    },
  );
  s = s.replace(
    /^(Drive|Walk|Bike|Head)\s+(northeast|northwest|southeast|southwest|north|south|east|west)\b/i,
    (_, verb: string, dir: string) => {
      const action = /^walk/i.test(verb) ? "Berjalan" : "Melaju";
      return `${action} ke arah ${COMPASS_ID[dir.toLowerCase()] ?? dir}`;
    },
  );
  s = s
    .replace(/^Turn sharp left onto /i, "Belok tajam ke kiri menuju ")
    .replace(/^Turn sharp right onto /i, "Belok tajam ke kanan menuju ")
    .replace(/^Turn left onto /i, "Belok kiri ke ")
    .replace(/^Turn right onto /i, "Belok kanan ke ")
    .replace(/^Bear left onto /i, "Serong kiri ke ")
    .replace(/^Bear right onto /i, "Serong kanan ke ")
    .replace(/^Keep left to stay on /i, "Tetap di jalur kiri di ")
    .replace(/^Keep right to stay on /i, "Tetap di jalur kanan di ")
    .replace(/^Keep left to take /i, "Tetap di kiri mengambil ")
    .replace(/^Keep right to take /i, "Tetap di kanan mengambil ")
    .replace(/^Keep left onto /i, "Tetap di kiri menuju ")
    .replace(/^Keep right onto /i, "Tetap di kanan menuju ")
    .replace(/^Continue on /i, "Lurus terus di ")
    .replace(/^Make a left U-turn onto /i, "Putar balik ke kiri menuju ")
    .replace(/^Make a right U-turn onto /i, "Putar balik ke kanan menuju ")
    .replace(/^Make a U-turn onto /i, "Putar balik menuju ")
    .replace(/^Enter the roundabout and take the (\d+)(?:st|nd|rd|th) exit onto /i, "Masuk bundaran lalu ambil keluaran ke-$1 menuju ")
    .replace(/\bYour destination is on the left\.?/i, "Tujuan berada di sisi kiri.")
    .replace(/\bYour destination is on the right\.?/i, "Tujuan berada di sisi kanan.")
    .replace(/\btoward\b/gi, "arah");

  return s;
}
