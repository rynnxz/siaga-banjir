export interface WhatIfParams {
  rainMmHour: number; // 0..100 mm/jam
  tideSurgeM: number; // 0..2.5 m dpl
  drainageReductionPct: number; // 0..50 %
}

export interface WhatIfPreset {
  id: string;
  label: string;
  shortDesc: string;
  params: WhatIfParams;
}

export const DEFAULT_WHATIF_PARAMS: WhatIfParams = {
  rainMmHour: 45,
  tideSurgeM: 0.6,
  drainageReductionPct: 0,
};

export const WHATIF_PRESETS: WhatIfPreset[] = [
  {
    id: "hujan-lebat",
    label: "Hujan Lebat DAS",
    shortDesc: "45 mm/jam · Rob 0,4 m",
    params: { rainMmHour: 45, tideSurgeM: 0.4, drainageReductionPct: 0 },
  },
  {
    id: "badai-nov24",
    label: "Badai Nov 2024",
    shortDesc: "75 mm/jam · Rob 0,9 m",
    params: { rainMmHour: 75, tideSurgeM: 0.9, drainageReductionPct: 0 },
  },
  {
    id: "rob-belawan",
    label: "Rob Pesisir",
    shortDesc: "20 mm/jam · Rob 1,8 m",
    params: { rainMmHour: 20, tideSurgeM: 1.8, drainageReductionPct: 0 },
  },
  {
    id: "mitigasi-35",
    label: "Badai + Mitigasi 35%",
    shortDesc: "75 mm/jam · Drainase -35%",
    params: { rainMmHour: 75, tideSurgeM: 0.9, drainageReductionPct: 35 },
  },
];

export interface WhatIfKelurahanImpact {
  kel: string;
  kec: string;
  cells: number;
  maxDepthM: number;
  centroid: [number, number];
}

export interface WhatIfSimulationResult {
  params: WhatIfParams;
  totalCells: number;
  baselineImpactedCells: number;
  impactedCells: number;
  cellsAvoided: number;
  reductionPct: number;
  baselineAreaKm2: number;
  estimatedAreaKm2: number;
  areaSavedKm2: number;
  riverStageRiseM: number;
  coastalCells: number;
  fluvialCells: number;
  topKelurahan: WhatIfKelurahanImpact[];
  geojson: GeoJSON.FeatureCollection;
}

interface H3FeatureProps {
  h3?: string;
  kel?: string;
  kec?: string;
  elev_m?: number;
  hand_m?: number;
  dist_m?: number;
  f_hst?: number;
  f_urb?: number;
}

const H3_RES9_AVG_AREA_KM2 = 0.1053;

function polygonCentroid(geom: GeoJSON.Geometry): [number, number] {
  if (geom.type === "Polygon" && geom.coordinates[0]?.length) {
    const ring = geom.coordinates[0];
    const n = Math.max(1, ring.length - 1);
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < n; i++) {
      sx += ring[i][0];
      sy += ring[i][1];
    }
    return [sx / n, sy / n];
  }
  return [98.6785, 3.5896];
}

function depthClassFromMeters(depthM: number): 1 | 2 | 3 | 4 {
  if (depthM >= 1.0) return 4;
  if (depthM >= 0.6) return 3;
  if (depthM >= 0.3) return 2;
  return 1;
}

function evaluateSinglePass(
  baseGeoJson: GeoJSON.FeatureCollection,
  rainMmHour: number,
  tideSurgeM: number,
  drainageReductionPct: number,
) {
  const clampedRain = Math.max(0, Math.min(100, rainMmHour));
  const clampedTide = Math.max(0, Math.min(2.5, tideSurgeM));
  const clampedRed = Math.max(0, Math.min(50, drainageReductionPct));

  // Intervensi drainase mengurangi limpasan efektif DAS/drainase sebesar persentase penuh
  // dan menurunkan penetrasi rob pesisir hingga 60% dari persentase intervensi (efek pintu klep/pompa).
  const runoffRetentionFactor = 1 - clampedRed / 100;
  const coastalBarrierFactor = 1 - (clampedRed / 100) * 0.6;

  // Konversi hujan mm/jam ke ekivalen badai 2,6 jam (mis. 50 mm/jam -> 130 mm puncak badai)
  const effectiveRainEventMm = clampedRain * 2.6 * runoffRetentionFactor;
  const riverStageRiseM =
    effectiveRainEventMm > 0
      ? Math.round(Math.pow(effectiveRainEventMm / 68, 1.32) * 100) / 100
      : 0;
  const effectiveTideM = clampedTide * coastalBarrierFactor;

  const features: GeoJSON.Feature[] = [];
  const kelMap = new Map<
    string,
    { kel: string; kec: string; cells: number; maxDepthM: number; sumLon: number; sumLat: number }
  >();
  let coastalCells = 0;
  let fluvialCells = 0;

  for (const feat of baseGeoJson.features) {
    const p = (feat.properties ?? {}) as H3FeatureProps;
    const elev = Number(p.elev_m ?? 25);
    const hand = Number(p.hand_m ?? 15);
    const distRiver = Number(p.dist_m ?? 2000);
    const hist = Number(p.f_hst ?? 0);
    const urban = Number(p.f_urb ?? 0.5);

    // 1. Luapan sungai berdasarkan jarak sungai OSM & HAND Copernicus DEM 30 m
    const riverProx = Math.exp(-distRiver / 950);
    const effectiveRise = riverStageRiseM * (0.45 + 0.75 * riverProx);
    const riverDepth = effectiveRainEventMm >= 25 && hand <= effectiveRise ? effectiveRise - hand : 0;

    // 2. Genangan drainase lokal perkotaan pada cekungan datar padat terbangun
    const drainageDepth =
      effectiveRainEventMm >= 65 && hand <= 3.5 && (hist >= 0.3 || urban >= 0.65)
        ? ((effectiveRainEventMm - 60) / 135) * (0.55 * hist + 0.35 * urban)
        : 0;

    // 3. Banjir rob pasang pesisir (Medan Belawan, Marelan, Labuhan elevasi rendah)
    const tidalDepth =
      effectiveTideM > 0 && elev <= effectiveTideM + 0.45
        ? effectiveTideM + 0.45 - elev
        : 0;

    const simDepthM =
      Math.round(Math.min(2.4, Math.max(riverDepth, drainageDepth, tidalDepth)) * 100) / 100;

    if (simDepthM >= 0.1) {
      const isCoastal = tidalDepth >= Math.max(riverDepth, drainageDepth);
      if (isCoastal) coastalCells += 1;
      else fluvialCells += 1;

      const kel = String(p.kel ?? "Medan");
      const kec = String(p.kec ?? "Kota Medan");
      const [lon, lat] = polygonCentroid(feat.geometry);
      const key = `${kel}|${kec}`;
      const cur = kelMap.get(key) ?? {
        kel,
        kec,
        cells: 0,
        maxDepthM: 0,
        sumLon: 0,
        sumLat: 0,
      };
      cur.cells += 1;
      cur.maxDepthM = Math.max(cur.maxDepthM, simDepthM);
      cur.sumLon += lon;
      cur.sumLat += lat;
      kelMap.set(key, cur);

      features.push({
        type: "Feature",
        geometry: feat.geometry,
        properties: {
          h3: String(p.h3 ?? ""),
          kel,
          kec,
          elev_m: elev,
          hand_m: hand,
          sim_depth_m: simDepthM,
          depth_class: depthClassFromMeters(simDepthM),
          sim_mode: isCoastal ? "rob" : "sungai/drainase",
        },
      });
    }
  }

  const topKelurahan: WhatIfKelurahanImpact[] = Array.from(kelMap.values())
    .sort((a, b) => b.cells - a.cells || b.maxDepthM - a.maxDepthM)
    .slice(0, 5)
    .map((k) => ({
      kel: k.kel,
      kec: k.kec,
      cells: k.cells,
      maxDepthM: k.maxDepthM,
      centroid: [
        Math.round((k.sumLon / k.cells) * 10000) / 10000,
        Math.round((k.sumLat / k.cells) * 10000) / 10000,
      ],
    }));

  return {
    impactedCells: features.length,
    riverStageRiseM,
    coastalCells,
    fluvialCells,
    topKelurahan,
    features,
  };
}

/**
 * Simulator What-If risiko banjir berbasis Copernicus DEM GLO-30 (30 m) pada 2.269 sel H3 Medan.
 * Membandingkan skenario tanpa intervensi (0%) terhadap skenario intervensi drainase (0-50%)
 * untuk menghitung penurunan sel & luas terdampak secara transparan.
 */
export function runWhatIfSimulation(
  baseGeoJson: GeoJSON.FeatureCollection,
  rawParams: WhatIfParams,
): WhatIfSimulationResult {
  const params: WhatIfParams = {
    rainMmHour: Math.max(0, Math.min(100, Math.round(rawParams.rainMmHour))),
    tideSurgeM: Math.max(0, Math.min(2.5, Math.round(rawParams.tideSurgeM * 10) / 10)),
    drainageReductionPct: Math.max(0, Math.min(50, Math.round(rawParams.drainageReductionPct))),
  };

  const current = evaluateSinglePass(
    baseGeoJson,
    params.rainMmHour,
    params.tideSurgeM,
    params.drainageReductionPct,
  );
  const baseline =
    params.drainageReductionPct > 0
      ? evaluateSinglePass(baseGeoJson, params.rainMmHour, params.tideSurgeM, 0)
      : current;

  const cellsAvoided = Math.max(0, baseline.impactedCells - current.impactedCells);
  const reductionPct =
    baseline.impactedCells > 0
      ? Math.round((cellsAvoided / baseline.impactedCells) * 1000) / 10
      : 0;
  const baselineAreaKm2 = Math.round(baseline.impactedCells * H3_RES9_AVG_AREA_KM2 * 10) / 10;
  const estimatedAreaKm2 = Math.round(current.impactedCells * H3_RES9_AVG_AREA_KM2 * 10) / 10;
  const areaSavedKm2 = Math.max(0, Math.round((baselineAreaKm2 - estimatedAreaKm2) * 10) / 10);

  return {
    params,
    totalCells: baseGeoJson.features.length,
    baselineImpactedCells: baseline.impactedCells,
    impactedCells: current.impactedCells,
    cellsAvoided,
    reductionPct,
    baselineAreaKm2,
    estimatedAreaKm2,
    areaSavedKm2,
    riverStageRiseM: current.riverStageRiseM,
    coastalCells: current.coastalCells,
    fluvialCells: current.fluvialCells,
    topKelurahan: current.topKelurahan,
    geojson: {
      type: "FeatureCollection",
      features: current.features,
    },
  };
}
