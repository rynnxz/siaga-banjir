export type RiskRegionScope = "sumut" | "mebidang" | "medan";
export type FloodRiskCategory = "all" | "sungai" | "rob" | "urban";
export type SpatialUnitMode = "kelurahan" | "h3";
export type Block3dMetric = "rain_risk" | "frequency";

export interface RegionScopeMeta {
  id: RiskRegionScope;
  label: string;
  shortLabel: string;
  geojsonUrl: string;
  kelurahanGeojsonUrl: string;
  unitLabel: string;
  h3Res: 6 | 8 | 9;
  avgCellAreaKm2: number;
  extrusionScale: number;
  center: [number, number];
  zoom: number;
  description: string;
}

export const REGION_SCOPE_META: Record<RiskRegionScope, RegionScopeMeta> = {
  sumut: {
    id: "sumut",
    label: "Seluruh Sumatera Utara (33 Kab/Kota)",
    shortLabel: "Sumatera Utara",
    geojsonUrl: "/data/h3_scores_sumut.geojson",
    kelurahanGeojsonUrl: "/data/kecamatan_risk_sumut.geojson",
    unitLabel: "kecamatan",
    h3Res: 6,
    avgCellAreaKm2: 36.129,
    extrusionScale: 1600,
    center: [98.95, 2.35],
    zoom: 7.1,
    description: "Cakupan 100% daratan 33 Kab/Kota Sumut (418 kecamatan & grid H3 res-6 termasuk Kepulauan Nias).",
  },
  mebidang: {
    id: "mebidang",
    label: "Mebidang (Medan · Deli Serdang · Binjai)",
    shortLabel: "Medan & sekitarnya",
    geojsonUrl: "/data/h3_scores_mebidang.geojson",
    kelurahanGeojsonUrl: "/data/kelurahan_risk_mebidang.geojson",
    unitLabel: "kel/desa",
    h3Res: 8,
    avgCellAreaKm2: 0.7373,
    extrusionScale: 42,
    center: [98.7171, 3.6005],
    zoom: 11.4,
    description: "582 batas resmi kelurahan/desa Kemendagri/BNPB di Medan, Deli Serdang (incl. Medan Estate / Depan Unimed), dan Binjai.",
  },
  medan: {
    id: "medan",
    label: "Detail Kota Medan (151 Kelurahan)",
    shortLabel: "Detail Kota Medan",
    geojsonUrl: "/data/h3_scores_medan.geojson",
    kelurahanGeojsonUrl: "/data/kelurahan_risk_medan.geojson",
    unitLabel: "kelurahan",
    h3Res: 9,
    avgCellAreaKm2: 0.1053,
    extrusionScale: 8,
    center: [98.6785, 3.5896],
    zoom: 13.4,
    description: "151 batas resmi kelurahan Kota Medan (BNPB/Kemendagri) terintegrasi DEM 30 m, curah hujan Open-Meteo & 3 model ML.",
  },
};

export function resolveScopeGeojsonUrl(
  scope: RiskRegionScope,
  unitMode: SpatialUnitMode = "kelurahan",
): string {
  const meta = REGION_SCOPE_META[scope];
  return unitMode === "kelurahan" ? meta.kelurahanGeojsonUrl : meta.geojsonUrl;
}

export interface FloodCategoryMeta {
  id: FloodRiskCategory;
  label: string;
  shortLabel: string;
  desc: string;
}

export const FLOOD_CATEGORY_META: Record<FloodRiskCategory, FloodCategoryMeta> = {
  all: {
    id: "all",
    label: "Semua Kategori",
    shortLabel: "Semua",
    desc: "Gabungan luapan sungai/DAS, banjir rob pesisir, dan genangan drainase urban.",
  },
  sungai: {
    id: "sungai",
    label: "Luapan Sungai / DAS",
    shortLabel: "Sungai / DAS",
    desc: "Koridor bantaran sungai utama (Deli, Babura, Belumai, Percut, Bingai, Padang, Asahan, Batang Gadis).",
  },
  rob: {
    id: "rob",
    label: "Banjir Rob Pesisir",
    shortLabel: "Rob Pesisir",
    desc: "Dataran rendah pesisir <= 5,5 m dpl (Belawan, Marelan, Hamparan Perak, Tanjungbalai, pesisir Langkat & Nias).",
  },
  urban: {
    id: "urban",
    label: "Genangan Urban & Drainase",
    shortLabel: "Urban / Drainase",
    desc: "Cekungan jalan dan permukiman padat terbangun (termasuk koridor Depan Unimed / Jl. Willem Iskandar).",
  },
};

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
    label: "Badai Ekstrem Sumut",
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
  kab?: string;
  cells: number;
  maxDepthM: number;
  centroid: [number, number];
}

export interface WhatIfSimulationResult {
  scope: RiskRegionScope;
  category: FloodRiskCategory;
  unitMode: SpatialUnitMode;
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
  unit_id?: string;
  unit_level?: string;
  res?: number;
  kab?: string;
  kel?: string;
  kec?: string;
  cat?: string;
  area_km2?: number;
  centroid_lon?: number;
  centroid_lat?: number;
  elev_m?: number;
  hand_m?: number;
  dist_m?: number;
  f_hst?: number;
  f_urb?: number;
  f_twi?: number;
  f_imp?: number;
  sink_m?: number;
  built_pct?: number;
  ev_cnt?: number;
  freq_tier?: string;
  rain_annual_mm?: number;
  heavy_rain_days_yr?: number;
}

function cellAreaForScope(scope: RiskRegionScope, res?: number): number {
  if (res === 6) return REGION_SCOPE_META.sumut.avgCellAreaKm2;
  if (res === 8) return REGION_SCOPE_META.mebidang.avgCellAreaKm2;
  if (res === 9) return REGION_SCOPE_META.medan.avgCellAreaKm2;
  return REGION_SCOPE_META[scope].avgCellAreaKm2;
}

export function filterH3ByCategory(
  baseGeoJson: GeoJSON.FeatureCollection,
  category: FloodRiskCategory,
): GeoJSON.FeatureCollection {
  if (category === "all") return baseGeoJson;
  return {
    type: "FeatureCollection",
    features: baseGeoJson.features.filter((f) => {
      const p = (f.properties ?? {}) as H3FeatureProps;
      return (p.cat ?? "sungai") === category;
    }),
  };
}

function polygonCentroid(geom: GeoJSON.Geometry, props?: H3FeatureProps): [number, number] {
  if (
    typeof props?.centroid_lon === "number" &&
    typeof props?.centroid_lat === "number" &&
    Number.isFinite(props.centroid_lon) &&
    Number.isFinite(props.centroid_lat)
  ) {
    return [props.centroid_lon, props.centroid_lat];
  }
  let ring: number[][] | undefined;
  if (geom.type === "Polygon" && geom.coordinates[0]?.length) {
    ring = geom.coordinates[0];
  } else if (geom.type === "MultiPolygon" && geom.coordinates[0]?.[0]?.length) {
    ring = geom.coordinates[0][0];
  }
  if (ring && ring.length > 1) {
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
  scope: RiskRegionScope,
  category: FloodRiskCategory,
) {
  const clampedRain = Math.max(0, Math.min(100, rainMmHour));
  const clampedTide = Math.max(0, Math.min(2.5, tideSurgeM));
  const clampedRed = Math.max(0, Math.min(50, drainageReductionPct));

  const runoffRetentionFactor = 1 - clampedRed / 100;
  const coastalBarrierFactor = 1 - (clampedRed / 100) * 0.6;

  const effectiveRainEventMm = clampedRain * 2.6 * runoffRetentionFactor;
  const riverStageRiseM =
    effectiveRainEventMm > 0
      ? Math.round(Math.pow(effectiveRainEventMm / 68, 1.32) * 100) / 100
      : 0;
  const effectiveTideM = clampedTide * coastalBarrierFactor;
  const riverDecayScaleM = scope === "sumut" ? 6500 : scope === "mebidang" ? 1300 : 950;
  const handThresholdScale = scope === "sumut" ? 2.2 : scope === "mebidang" ? 1.25 : 1.0;

  const features: GeoJSON.Feature[] = [];
  const kelMap = new Map<
    string,
    { kel: string; kec: string; kab: string; cells: number; maxDepthM: number; sumLon: number; sumLat: number }
  >();
  let coastalCells = 0;
  let fluvialCells = 0;
  let impactedAreaKm2 = 0;

  for (const feat of baseGeoJson.features) {
    const p = (feat.properties ?? {}) as H3FeatureProps;
    const cellCat = (p.cat ?? "sungai") as "sungai" | "rob" | "urban";
    if (category !== "all" && cellCat !== category) continue;

    const elev = Number(p.elev_m ?? 25);
    const hand = Number(p.hand_m ?? 15);
    const distRiver = Number(p.dist_m ?? 2000);
    const hist = Number(p.f_hst ?? 0);
    const urban = Number(p.f_urb ?? 0.5);
    const twi = Number(p.f_twi ?? 0.35);
    const imp = Number(p.f_imp ?? urban);
    const sinkM = Number(p.sink_m ?? 0);

    // 1. Luapan sungai berdasarkan jarak sungai/lembah & HAND Copernicus DEM 30 m
    const riverProx = Math.exp(-distRiver / riverDecayScaleM);
    const effectiveRise = riverStageRiseM * handThresholdScale * (0.45 + 0.75 * riverProx);
    const riverDepth =
      effectiveRainEventMm >= 25 && hand <= effectiveRise
        ? (effectiveRise - hand) / handThresholdScale
        : 0;

    // 2. Genangan drainase urban berbasis cekungan DEM (TWI/sink) & permukaan kedap air ESA WorldCover 10 m
    const runoffPotential = 0.45 * imp + 0.35 * twi + 0.2 * hist;
    const drainageDepth =
      effectiveRainEventMm >= 45 && (runoffPotential >= 0.48 || (sinkM >= 0.5 && imp >= 0.35))
        ? ((effectiveRainEventMm - 40) / 115) * runoffPotential + Math.min(0.35, sinkM * 0.14) * imp
        : 0;

    // 3. Banjir rob pasang pesisir (elevasi rendah pesisir Selat Malaka / Nias)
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

      const featAreaKm2 =
        typeof p.area_km2 === "number" && Number.isFinite(p.area_km2) && p.area_km2 > 0
          ? p.area_km2
          : cellAreaForScope(scope, typeof p.res === "number" ? p.res : undefined);
      impactedAreaKm2 += featAreaKm2;

      const kel = String(p.kel ?? "Wilayah Sumut");
      const kec = String(p.kec ?? "Sumatera Utara");
      const kab = String(p.kab ?? "Kota Medan");
      const [lon, lat] = polygonCentroid(feat.geometry, p);
      const key = `${kel}|${kec}`;
      const cur = kelMap.get(key) ?? {
        kel,
        kec,
        kab,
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
          ...(feat.properties ?? {}),
          h3: String(p.h3 ?? p.unit_id ?? ""),
          unit_id: String(p.unit_id ?? p.h3 ?? ""),
          unit_level: String(p.unit_level ?? "h3"),
          kel,
          kec,
          kab,
          cat: cellCat,
          elev_m: elev,
          hand_m: hand,
          sim_depth_m: simDepthM,
          depth_class: depthClassFromMeters(simDepthM),
          sim_mode: isCoastal ? "rob" : cellCat === "urban" ? "drainase urban" : "sungai/DAS",
        },
      });
    }
  }

  const topKelurahan: WhatIfKelurahanImpact[] = Array.from(kelMap.values())
    .sort((a, b) => b.maxDepthM - a.maxDepthM || b.cells - a.cells)
    .slice(0, 5)
    .map((k) => ({
      kel: k.kel,
      kec: k.kec,
      kab: k.kab,
      cells: k.cells,
      maxDepthM: k.maxDepthM,
      centroid: [
        Math.round((k.sumLon / k.cells) * 10000) / 10000,
        Math.round((k.sumLat / k.cells) * 10000) / 10000,
      ],
    }));

  return {
    impactedCells: features.length,
    impactedAreaKm2,
    riverStageRiseM,
    coastalCells,
    fluvialCells,
    topKelurahan,
    features,
  };
}

/**
 * Simulator What-If risiko banjir berbasis Copernicus DEM GLO-30 (30 m)
 * untuk poligon resmi Kelurahan/Desa & Kecamatan maupun Grid H3 di
 * Sumatera Utara, Mebidang (Medan-Deli Serdang-Binjai), dan Kota Medan.
 */
export function runWhatIfSimulation(
  baseGeoJson: GeoJSON.FeatureCollection,
  rawParams: WhatIfParams,
  options?: { scope?: RiskRegionScope; category?: FloodRiskCategory; unitMode?: SpatialUnitMode },
): WhatIfSimulationResult {
  const scope: RiskRegionScope = options?.scope ?? "medan";
  const category: FloodRiskCategory = options?.category ?? "all";
  const firstProps = baseGeoJson.features[0]?.properties as H3FeatureProps | undefined;
  const inferredUnit: SpatialUnitMode =
    firstProps?.unit_level === "kelurahan" || firstProps?.unit_level === "kecamatan"
      ? "kelurahan"
      : "h3";
  const unitMode: SpatialUnitMode = options?.unitMode ?? inferredUnit;
  const params: WhatIfParams = {
    rainMmHour: Math.max(0, Math.min(100, Math.round(rawParams.rainMmHour))),
    tideSurgeM: Math.max(0, Math.min(2.5, Math.round(rawParams.tideSurgeM * 10) / 10)),
    drainageReductionPct: Math.max(0, Math.min(50, Math.round(rawParams.drainageReductionPct))),
  };

  const scopedInput = filterH3ByCategory(baseGeoJson, category);

  const current = evaluateSinglePass(
    scopedInput,
    params.rainMmHour,
    params.tideSurgeM,
    params.drainageReductionPct,
    scope,
    category,
  );
  const baseline =
    params.drainageReductionPct > 0
      ? evaluateSinglePass(scopedInput, params.rainMmHour, params.tideSurgeM, 0, scope, category)
      : current;

  const cellsAvoided = Math.max(0, baseline.impactedCells - current.impactedCells);
  const reductionPct =
    baseline.impactedCells > 0
      ? Math.round((cellsAvoided / baseline.impactedCells) * 1000) / 10
      : 0;
  const baselineAreaKm2 = Math.round(baseline.impactedAreaKm2 * 10) / 10;
  const estimatedAreaKm2 = Math.round(current.impactedAreaKm2 * 10) / 10;
  const areaSavedKm2 = Math.max(0, Math.round((baselineAreaKm2 - estimatedAreaKm2) * 10) / 10);

  return {
    scope,
    category,
    unitMode,
    params,
    totalCells: scopedInput.features.length,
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
