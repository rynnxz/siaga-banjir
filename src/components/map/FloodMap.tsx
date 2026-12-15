"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
} from "maplibre-gl";
import { ExternalLink, MapPin, X } from "lucide-react";
import {
  CAMERA_2D,
  CAMERA_3D,
  createMedanPastelStyle,
  DEFAULT_VERTICAL_EXAGGERATION,
  DEPTH_CLASSES,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  SUMUT_FIT_BOUNDS,
  SUMUT_MAX_BOUNDS,
} from "@/lib/map/style";
import {
  buildCorridorLabelPointsGeoJson,
  buildKelurahanHeatGeoJson,
  createCorridorHeatFillPaint,
  createGeographicHeatmapPaint,
  createKelurahanHeatFillPaint,
  type SelectedCorridorHotspot,
} from "@/lib/map/heatmapLayers";
import { ensurePmtilesProtocol } from "@/lib/map/pmtilesProtocol";
import {
  DEFAULT_WHATIF_PARAMS,
  FLOOD_CATEGORY_META,
  REGION_SCOPE_META,
  filterH3ByCategory,
  resolveScopeGeojsonUrl,
  runWhatIfSimulation,
  type Block3dMetric,
  type FloodRiskCategory,
  type RiskRegionScope,
  type SpatialUnitMode,
  type WhatIfParams,
} from "@/lib/map/whatIfSimulator";
import { MapControls } from "@/components/map/MapControls";
import type { KelurahanJumpTarget } from "@/components/map/KelurahanQuickJump";
import { traceSurfaceFlow } from "@/lib/map/surfaceFlow";
import { BottomCtaBar } from "@/components/map/BottomCtaBar";
import { InsightsModal } from "@/components/map/InsightsModal";
import {
  LayerToggle,
  type MapLayerVisibility,
} from "@/components/map/LayerToggle";
import { WeatherTimelineBar } from "@/components/map/WeatherTimelineBar";
import {
  ScoreExplanationSheet,
  type SelectedH3CellScore,
} from "@/components/map/ScoreExplanationSheet";
import { WhatIfSimulatorDrawer } from "@/components/map/WhatIfSimulatorDrawer";
import { AiAnalystPanel, type AiKeyStatusPayload } from "@/components/map/AiAnalystPanel";
import type { LiveScoreContext } from "@/lib/server/scoresData";
import {
  MapOverlayModals,
  type MapOverlayPanel,
} from "@/components/map/MapOverlayModals";

function calcLiveWeatherScoreClient(
  rain3hMm: number,
  forecast6hMm: number,
  soilSaturation01 = 0
): number {
  const r3 = Math.max(0, Math.min(1, rain3hMm / 30));
  const f6 = Math.max(0, Math.min(1, forecast6hMm / 40));
  const soil = Math.max(0, Math.min(1, soilSaturation01));
  return Math.round((0.45 * r3 + 0.35 * f6 + 0.2 * soil) * 1000) / 1000;
}

const EMPTY_FC: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

const ADM4_CODE_RE = /^12\.\d{2}\.\d{2}\.\d{4}$/;

function parseCorridorSourceUrls(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((v): v is string => typeof v === "string" && v.startsWith("http"));
  }
  if (typeof raw === "string" && raw.trim().startsWith("[")) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.filter((v): v is string => typeof v === "string" && v.startsWith("http"));
      }
    } catch {
      return [];
    }
  }
  return [];
}

export function FloodMap() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const userMarkerRef = useRef<Marker | null>(null);

  const [mode, setMode] = useState<"3d" | "2d">("3d");
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [activeOverlay, setActiveOverlay] = useState<MapOverlayPanel>(null);
  const [locating, setLocating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [mapStatus, setMapStatus] = useState<"loading" | "ready" | "error">("loading");
  const [mapErrorMsg, setMapErrorMsg] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [nowcastBanner, setNowcastBanner] = useState<{
    isAlert: boolean;
    headline: string;
    subline: string;
    href: string;
  }>({
    isAlert: false,
    headline: "PETA BANJIR MEDAN",
    subline: "BMKG · BNPB · OSM",
    href: "/?panel=cuaca",
  });

  // Cakupan Wilayah (bebas region-lock Medan), Unit Poligon (default Kelurahan) & Kategori Risiko Banjir
  const [regionScope, setRegionScope] = useState<RiskRegionScope>("medan");
  const [unitMode, setUnitMode] = useState<SpatialUnitMode>("kelurahan");
  const [block3dMetric, setBlock3dMetric] = useState<Block3dMetric>("rain_risk");
  const [floodCategory, setFloodCategory] = useState<FloodRiskCategory>("all");
  const [loadingScope, setLoadingScope] = useState(false);
  const h3CacheRef = useRef<Partial<Record<string, GeoJSON.FeatureCollection>>>({});

  // Layer Skor Kerawanan & Blok 3D Kelurahan + Penanda Sering Banjir aktif default
  const [layers, setLayers] = useState<MapLayerVisibility>({
    hexGrid: true,
    kelurahan3d: true,
    hotspotBadges: true,
    whatIf3d: false,
    heatmap: false,
  });

  const [scoreContext, setScoreContext] = useState<LiveScoreContext | null>(null);
  const [h3ScoresGeoJson, setH3ScoresGeoJson] = useState<GeoJSON.FeatureCollection | null>(null);
  const [heatmapPoints, setHeatmapPoints] = useState<GeoJSON.FeatureCollection>(EMPTY_FC);
  const [corridorHotspots, setCorridorHotspots] = useState<GeoJSON.FeatureCollection>(EMPTY_FC);
  const [selectedH3Cell, setSelectedH3Cell] = useState<SelectedH3CellScore | null>(null);
  const [selectedCorridor, setSelectedCorridor] = useState<SelectedCorridorHotspot | null>(null);

  // Simulator What-If (Curah Hujan mm/jam + Pasang Rob + Intervensi Drainase)
  const [whatIfOpen, setWhatIfOpen] = useState(false);
  const [whatIfParams, setWhatIfParams] = useState<WhatIfParams>(DEFAULT_WHATIF_PARAMS);

  // AI Analis Grounded + Status API Key Gemini
  const [aiOpen, setAiOpen] = useState(false);
  const [aiStatus, setAiStatus] = useState<AiKeyStatusPayload | null>(null);
  const [pendingAiQuestion, setPendingAiQuestion] = useState<string | null>(null);

  const [flow,setFlow] = useState<ReturnType<typeof traceSurfaceFlow>>(null);
  const timelineOpen = !!flow;
  const [selectedAdm4, setSelectedAdm4] = useState("12.71.15.1001");

  const scoreContextRef = useRef<LiveScoreContext | null>(null);
  const layersRef = useRef<MapLayerVisibility>(layers);
  const modeRef = useRef<"3d" | "2d">(mode);
  useEffect(() => {
    scoreContextRef.current = scoreContext;
  }, [scoreContext]);
  useEffect(() => {
    layersRef.current = layers;
  }, [layers]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const filteredH3GeoJson = useMemo(() => {
    if (!h3ScoresGeoJson) return null;
    return filterH3ByCategory(h3ScoresGeoJson, floodCategory);
  }, [h3ScoresGeoJson, floodCategory]);

  const whatIfActive = whatIfOpen || layers.whatIf3d;
  const whatIfResult = useMemo(() => {
    if (!h3ScoresGeoJson || !whatIfActive) return null;
    return runWhatIfSimulation(h3ScoresGeoJson, whatIfParams, {
      scope: regionScope,
      category: floodCategory,
      unitMode,
    });
  }, [h3ScoresGeoJson, whatIfActive, whatIfParams, regionScope, floodCategory, unitMode]);

  const hotspotPointsGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (!filteredH3GeoJson || unitMode !== "kelurahan") return EMPTY_FC;
    const feats: GeoJSON.Feature[] = [];
    for (const f of filteredH3GeoJson.features) {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      const ev = Number(p.ev_cnt ?? 0);
      const isHot = p.is_hotspot === true || ev >= 3;
      const lon = Number(p.centroid_lon);
      const lat = Number(p.centroid_lat);
      if (!isHot || !Number.isFinite(lon) || !Number.isFinite(lat)) continue;
      feats.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [lon, lat] },
        properties: {
          label: `${String(p.kel ?? "Wilayah")} · ${ev}× banjir`,
          ev_cnt: ev,
          score: Number(p.score ?? 0),
        },
      });
    }
    return { type: "FeatureCollection", features: feats };
  }, [filteredH3GeoJson, unitMode]);

  const kelurahanNamePointsGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (!filteredH3GeoJson || unitMode !== "kelurahan") return EMPTY_FC;
    const feats: GeoJSON.Feature[] = [];
    for (const f of filteredH3GeoJson.features) {
      const p = (f.properties ?? {}) as Record<string, unknown>;
      const lon = Number(p.centroid_lon);
      const lat = Number(p.centroid_lat);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
      feats.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [lon, lat] },
        properties: {
          kel: String(p.kel ?? ""),
        },
      });
    }
    return { type: "FeatureCollection", features: feats };
  }, [filteredH3GeoJson, unitMode]);

  const kelurahanHeatGeoJson = useMemo(
    () => buildKelurahanHeatGeoJson(filteredH3GeoJson),
    [filteredH3GeoJson]
  );

  const corridorLabelPointsGeoJson = useMemo(
    () => buildCorridorLabelPointsGeoJson(corridorHotspots),
    [corridorHotspots]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  // Tangani deep-link ?panel=cuaca|alat|whatif|ai
  useEffect(() => {
    if (typeof window === "undefined") return;
    const panel = new URLSearchParams(window.location.search).get("panel");
    queueMicrotask(() => {
      if (panel === "cuaca") {
        setActiveOverlay("cuaca");
      } else if (panel === "whatif") {
        setWhatIfOpen(true);
        setLayers((prev) => ({ ...prev, whatIf3d: true }));
      } else if (panel === "ai") {
        setAiOpen(true);
      }
    });
  }, []);

  // Tangani deep-link dari halaman /riwayat (?lat=...&lon=...&label=...) begitu peta siap
  const deepLinkAppliedRef = useRef(false);
  useEffect(() => {
    if (mapStatus !== "ready" || deepLinkAppliedRef.current) return;
    const map = mapRef.current;
    if (!map || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const lat = Number(params.get("lat"));
    const lon = Number(params.get("lon"));
    const label = params.get("label");
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      lat >= -0.75 &&
      lat <= 4.8 &&
      lon >= 96.9 &&
      lon <= 100.8
    ) {
      deepLinkAppliedRef.current = true;
      map.flyTo({
        center: [lon, lat],
        zoom: 15.2,
        pitch: modeRef.current === "3d" ? CAMERA_3D.pitch : 0,
        bearing: modeRef.current === "3d" ? CAMERA_3D.bearing : 0,
        duration: 850,
      });
      queueMicrotask(() => {
        showToast(
          label
            ? `Menampilkan lokasi riwayat: ${label}.`
            : "Menampilkan lokasi riwayat banjir di Peta 3D."
        );
      });
    }
  }, [mapStatus, showToast]);

  // Muat ringkasan nowcast BMKG & konteks skor ML
  useEffect(() => {
    let cancelled = false;
    fetch("/api/weather?summary=1")
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((w: { hasActiveAlert?: boolean; alertHeadline?: string } | null) => {
        if (!cancelled && w?.hasActiveAlert) {
          setNowcastBanner({
            isAlert: true,
            headline: w.alertHeadline || "SIAGA HUJAN LEBAT",
            subline: "NOWCAST BMKG SUMUT",
            href: "/?panel=cuaca",
          });
        }
      })
      .catch(() => {
        // Abaikan jika layanan nowcast sedang tidak terjangkau
      });

    fetch("/api/scores")
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((sc: LiveScoreContext | null) => {
        if (!cancelled && sc) setScoreContext(sc);
      })
      .catch(() => {
        // Abaikan jika konteks skor gagal dimuat
      });

    fetch("/api/ai-analyst")
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((st: AiKeyStatusPayload | null) => {
        if (!cancelled && st) setAiStatus(st);
      })
      .catch(() => {
        // Abaikan jika pengecekan status AI gagal
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Muat poligon kelurahan resmi (atau grid H3) sesuai cakupan wilayah & unit aktif dengan cache memori
  useEffect(() => {
    const cacheKey = `${unitMode}:${regionScope}`;
    const cached = h3CacheRef.current[cacheKey];
    if (cached) {
      queueMicrotask(() => {
        setH3ScoresGeoJson(cached);
        setLoadingScope(false);
      });
      return;
    }
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setLoadingScope(true);
    });
    const url = resolveScopeGeojsonUrl(regionScope, unitMode);
    const timer = window.setTimeout(() => {
      fetch(url)
        .then((resp) => (resp.ok ? resp.json() : null))
        .then((gj: GeoJSON.FeatureCollection | null) => {
          if (!cancelled && gj?.features?.length) {
            h3CacheRef.current[cacheKey] = gj;
            setH3ScoresGeoJson(gj);
          }
        })
        .catch(() => {
          // Abaikan jika berkas wilayah/H3 gagal dimuat
        })
        .finally(() => {
          if (!cancelled) setLoadingScope(false);
        });
    }, 50);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [regionScope, unitMode]);

  // Lazy-fetch titik heatmap historis + 24 koridor banjir geografis hanya saat toggle Heatmap aktif
  useEffect(() => {
    if (!layers.heatmap) return;
    let cancelled = false;
    if (heatmapPoints.features.length === 0) {
      fetch("/api/history?kabkota=all")
        .then((resp) => (resp.ok ? resp.json() : null))
        .then(
          (
            payload: {
              timeline?: { lon?: number | null; lat?: number | null; confidence?: number }[];
            } | null
          ) => {
            if (cancelled || !payload?.timeline) return;
            const feats: GeoJSON.Feature[] = payload.timeline
              .filter(
                (e): e is { lon: number; lat: number; confidence?: number } =>
                  typeof e.lon === "number" &&
                  typeof e.lat === "number" &&
                  Number.isFinite(e.lon) &&
                  Number.isFinite(e.lat)
              )
              .map((e) => ({
                type: "Feature",
                properties: { weight: (e.confidence ?? 2) >= 3 ? 1.3 : 1.0 },
                geometry: { type: "Point", coordinates: [e.lon, e.lat] },
              }));
            setHeatmapPoints({ type: "FeatureCollection", features: feats });
          }
        )
        .catch(() => {
          // Abaikan jika endpoint riwayat gagal dimuat
        });
    }
    if (corridorHotspots.features.length === 0) {
      fetch("/data/flood_hotspots_geo.geojson")
        .then((resp) => (resp.ok ? resp.json() : null))
        .then((gj: GeoJSON.FeatureCollection | null) => {
          if (!cancelled && gj?.features?.length) {
            setCorridorHotspots(gj);
          }
        })
        .catch(() => {
          // Abaikan jika berkas koridor geografis gagal dimuat
        });
    }
    return () => {
      cancelled = true;
    };
  }, [layers.heatmap, heatmapPoints.features.length, corridorHotspots.features.length]);

  const syncLayerVisibility = useCallback(
    (map: MapLibreMap, targetMode: "3d" | "2d", vis: MapLayerVisibility) => {
      const setVis = (id: string, show: boolean) => {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, "visibility", show ? "visible" : "none");
        }
      };

      setVis("buildings-3d", targetMode === "3d");
      setVis("buildings-2d", targetMode === "2d");
      setVis("flood-heatmap", vis.heatmap);
      setVis("flood-heat-kelurahan-fill", vis.heatmap);
      setVis("flood-heat-kelurahan-outline", vis.heatmap);
      setVis("flood-heat-corridor-fill", vis.heatmap);
      setVis("flood-heat-corridor-outline", vis.heatmap);
      setVis("flood-heat-corridor-label", vis.heatmap);
      setVis("flood-hex-fill", vis.hexGrid && !vis.heatmap);
      setVis("flood-hex-outline", vis.hexGrid || vis.heatmap);
      setVis("flood-hex-selected", vis.hexGrid || vis.kelurahan3d);
      setVis("kelurahan-hotspot-border", vis.hotspotBadges);
      setVis("kelurahan-hotspot-labels", vis.hotspotBadges && !vis.heatmap);
      setVis("kelurahan-name-labels", vis.hexGrid || vis.heatmap);
      setVis(
        "kelurahan-risk-3d",
        targetMode === "3d" && vis.kelurahan3d && !vis.whatIf3d && !vis.heatmap
      );
      setVis("whatif-blocks-3d", vis.whatIf3d && targetMode === "3d");
      setVis("whatif-blocks-2d-fill", vis.whatIf3d && targetMode === "2d");
      setVis("whatif-blocks-2d-outline", vis.whatIf3d && targetMode === "2d");
      map.triggerRepaint();
    },
    []
  );

  const fitMedanOverview = useCallback((map: MapLibreMap, targetPitch = 0) => {
    const bounds = new LngLatBounds(SUMUT_FIT_BOUNDS[0], SUMUT_FIT_BOUNDS[1]);
    map.fitBounds(bounds, {
      padding: { top: 84, bottom: 130, left: 32, right: 56 },
      pitch: targetPitch,
      bearing: targetPitch === 0 ? 0 : CAMERA_3D.bearing,
      duration: 650,
      maxZoom: 12.2,
    });
  }, []);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    ensurePmtilesProtocol();

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const lowEndCpu =
      typeof navigator !== "undefined" &&
      typeof navigator.hardwareConcurrency === "number" &&
      navigator.hardwareConcurrency <= 2;
    const initialRenderMode: "3d" | "2d" =
      prefersReducedMotion || lowEndCpu ? "2d" : "3d";

    if (initialRenderMode === "2d") {
      queueMicrotask(() => {
        setMode("2d");
        showToast("Mode 2D aktif untuk perangkat ringan/hemat gerak (bisa ubah ke 3D).");
      });
    }

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: containerRef.current,
        style: createMedanPastelStyle(initialRenderMode),
        center: [98.702, 3.598],
        zoom: initialRenderMode === "2d" ? CAMERA_2D.zoom : 12.1,
        minZoom: MAP_MIN_ZOOM,
        maxZoom: MAP_MAX_ZOOM,
        maxBounds: SUMUT_MAX_BOUNDS,
        pitch: initialRenderMode === "2d" ? CAMERA_2D.pitch : CAMERA_3D.pitch,
        bearing: initialRenderMode === "2d" ? CAMERA_2D.bearing : CAMERA_3D.bearing,
        maxPitch: 68,
        attributionControl: false,
      });
    } catch {
      queueMicrotask(() => {
        setMapStatus("error");
        setMapErrorMsg("Browser tidak mendukung WebGL untuk merender peta 3D.");
      });
      return;
    }

    mapRef.current = map;

    map.on("error", (ev) => {
      if (!map.loaded() && ev.error) {
        setMapStatus("error");
        setMapErrorMsg("Gagal memuat tile vektor OpenFreeMap. Periksa koneksi internet lalu coba lagi.");
      }
    });

    let perfRafId: number | null = null;
    map.on("load", () => {
      setMapStatus("ready");
      setMapErrorMsg(null);

      map.addSource("sumut-kabkota", {
        type: "geojson",
        data: "/data/sumut_kabkota.geojson",
      });
      map.addLayer(
        {
          id: "sumut-kabkota-line",
          type: "line",
          source: "sumut-kabkota",
          paint: {
            "line-color": "#0F5257",
            "line-width": ["interpolate", ["linear"], ["zoom"], 5.8, 1.2, 11, 2.0, 14, 1.0],
            "line-opacity": ["interpolate", ["linear"], ["zoom"], 5.8, 0.5, 12.5, 0.35, 14.5, 0.16],
          },
        },
        "buildings-2d"
      );

      map.addSource("sumut-mask", {
        type: "geojson",
        data: "/data/sumut_mask.geojson",
      });
      map.addLayer({
        id: "sumut-outside-mask",
        type: "fill",
        source: "sumut-mask",
        filter: ["==", ["get", "role"], "outside-mask"],
        paint: {
          "fill-color": "#E8F0FA",
          "fill-opacity": 0.72,
        },
      });
      map.addLayer({
        id: "sumut-province-outline",
        type: "line",
        source: "sumut-mask",
        filter: ["==", ["get", "role"], "province-outline"],
        paint: {
          "line-color": "#0F2E35",
          "line-width": ["interpolate", ["linear"], ["zoom"], 5.8, 2.2, 11, 1.5],
          "line-opacity": 0.62,
        },
      });

      map.addSource("medan-admin", {
        type: "geojson",
        data: "/data/admin_areas.geojson",
      });
      map.addLayer(
        {
          id: "medan-kecamatan-line",
          type: "line",
          source: "medan-admin",
          filter: ["==", ["get", "level"], "kecamatan"],
          paint: {
            "line-color": "#0F2E35",
            "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.2, 14, 1.8],
            "line-dasharray": [4, 3],
            "line-opacity": 0.38,
          },
        },
        "buildings-2d"
      );

      // Layer Risiko Kelurahan / Grid H3 (0-100, AKTIF DEFAULT, klik untuk "Kenapa Skor Ini?")
      map.addSource("flood-hex-src", {
        type: "geojson",
        data: EMPTY_FC,
      });
      map.addLayer(
        {
          id: "flood-hex-fill",
          type: "fill",
          source: "flood-hex-src",
          layout: { visibility: "visible" },
          paint: {
            "fill-color": [
              "interpolate",
              ["linear"],
              ["coalesce", ["get", "score"], 20],
              0,
              "#E7EFEE",
              30,
              "#A6E3FA",
              50,
              "#49ACEF",
              70,
              "#1B67D1",
              88,
              "#0D2C87",
            ],
            "fill-opacity": 0.56,
          },
        },
        "buildings-2d"
      );
      map.addLayer(
        {
          id: "flood-hex-outline",
          type: "line",
          source: "flood-hex-src",
          layout: { visibility: "visible" },
          paint: {
            "line-color": "#0F2E35",
            "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.7, 12, 1.15, 15, 1.8],
            "line-opacity": 0.56,
          },
        },
        "buildings-2d"
      );

      // Heatmap Geografis 3 Lapisan:
      // 1) Poligon zona panas terikat batas kelurahan/kecamatan
      // 2) Kernel density eksponensial basis-2 (zoom-out mulus, memudar saat zoom-in)
      // 3) 24 poligon koridor ruas jalan & patokan geografis nyata (mis. Depan UNIMED)
      map.addSource("flood-heat-kelurahan-src", {
        type: "geojson",
        data: EMPTY_FC,
      });
      map.addLayer(
        {
          id: "flood-heat-kelurahan-fill",
          type: "fill",
          source: "flood-heat-kelurahan-src",
          layout: { visibility: "none" },
          paint: createKelurahanHeatFillPaint(),
        },
        "buildings-2d"
      );
      map.addLayer(
        {
          id: "flood-heat-kelurahan-outline",
          type: "line",
          source: "flood-heat-kelurahan-src",
          layout: { visibility: "none" },
          paint: {
            "line-color": "#B45309",
            "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.9, 12, 1.4, 15, 2.0],
            "line-opacity": 0.78,
          },
        },
        "buildings-2d"
      );

      map.addSource("flood-heatmap-src", {
        type: "geojson",
        data: EMPTY_FC,
      });
      map.addLayer(
        {
          id: "flood-heatmap",
          type: "heatmap",
          source: "flood-heatmap-src",
          layout: { visibility: "none" },
          paint: createGeographicHeatmapPaint(),
        },
        "buildings-2d"
      );

      map.addSource("flood-heat-corridor-src", {
        type: "geojson",
        data: EMPTY_FC,
      });
      map.addLayer(
        {
          id: "flood-heat-corridor-fill",
          type: "fill",
          source: "flood-heat-corridor-src",
          layout: { visibility: "none" },
          paint: createCorridorHeatFillPaint(),
        },
        "buildings-2d"
      );
      map.addLayer(
        {
          id: "flood-heat-corridor-outline",
          type: "line",
          source: "flood-heat-corridor-src",
          layout: { visibility: "none" },
          paint: {
            "line-color": "#7F1D1D",
            "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.5, 13, 2.4, 16, 3.2],
            "line-opacity": 0.94,
          },
        },
        "buildings-2d"
      );
      map.addLayer(
        {
          id: "kelurahan-hotspot-border",
          type: "line",
          source: "flood-hex-src",
          layout: { visibility: "visible" },
          filter: ["==", ["get", "is_hotspot"], true],
          paint: {
            "line-color": "#D9480F",
            "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1.6, 12, 2.6, 15, 3.2],
            "line-opacity": 0.92,
          },
        },
        "buildings-2d"
      );
      map.addLayer(
        {
          id: "flood-hex-selected",
          type: "line",
          source: "flood-hex-src",
          layout: { visibility: "visible" },
          filter: ["==", ["get", "h3"], ""],
          paint: {
            "line-color": "#F26B1D",
            "line-width": 3.4,
            "line-opacity": 0.96,
          },
        },
        "buildings-2d"
      );

      // Layer Blok Biru 3D per Kelurahan proporsional Curah Hujan / Skor atau Frekuensi Banjir (skala vertikal dilebihkan)
      map.addLayer({
        id: "kelurahan-risk-3d",
        type: "fill-extrusion",
        source: "flood-hex-src",
        layout: { visibility: initialRenderMode === "3d" ? "visible" : "none" },
        paint: {
          "fill-extrusion-color": [
            "interpolate",
            ["linear"],
            ["coalesce", ["get", "score"], 20],
            0,
            "#D9EEF9",
            30,
            "#9ADCF8",
            50,
            "#49ACEF",
            70,
            "#1B67D1",
            88,
            "#0D2C87",
          ],
          "fill-extrusion-height": [
            "*",
            ["coalesce", ["get", "rain_block_m"], 0.25],
            20,
          ],
          "fill-extrusion-base": 0,
          "fill-extrusion-opacity": 0.72,
        },
      });

      // Layer Label Nama Kelurahan & Badge Penanda "Sering Banjir"
      map.addSource("kelurahan-all-pts", {
        type: "geojson",
        data: EMPTY_FC,
      });
      map.addLayer({
        id: "kelurahan-name-labels",
        type: "symbol",
        source: "kelurahan-all-pts",
        minzoom: 12.8,
        layout: {
          "text-field": ["get", "kel"],
          "text-font": ["Noto Sans Bold"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 12.8, 9.5, 15, 11.5],
          "text-max-width": 8,
          "text-allow-overlap": false,
        },
        paint: {
          "text-color": "#0F2E35",
          "text-halo-color": "#F3F6F5",
          "text-halo-width": 1.8,
        },
      });

      map.addSource("kelurahan-hotspot-pts", {
        type: "geojson",
        data: EMPTY_FC,
      });
      map.addLayer({
        id: "kelurahan-hotspot-labels",
        type: "symbol",
        source: "kelurahan-hotspot-pts",
        minzoom: 9.8,
        layout: {
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Bold"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 9.8, 10, 13.5, 12],
          "text-offset": [0, -0.4],
          "text-allow-overlap": false,
        },
        paint: {
          "text-color": "#FFFFFF",
          "text-halo-color": "#B8460E",
          "text-halo-width": 2.4,
        },
      });

      map.addSource("flood-heat-corridor-pts", {
        type: "geojson",
        data: EMPTY_FC,
      });
      map.addLayer({
        id: "flood-heat-corridor-label",
        type: "symbol",
        source: "flood-heat-corridor-pts",
        minzoom: 12.0,
        layout: {
          visibility: "none",
          "text-field": ["get", "short_label"],
          "text-font": ["Noto Sans Bold"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 12.0, 10, 14.5, 12],
          "text-max-width": 12,
          "text-offset": [0, -0.5],
          "text-allow-overlap": false,
        },
        paint: {
          "text-color": "#FFFFFF",
          "text-halo-color": "#991B1B",
          "text-halo-width": 2.4,
        },
      });

      // Layer Blok Biru 3D & 2D Simulator What-If (skala vertikal dilebihkan x8)
      map.addSource("whatif-blocks-src", {
        type: "geojson",
        data: EMPTY_FC,
      });
      const depthColorExpr: unknown = [
        "match",
        ["get", "depth_class"],
        1,
        DEPTH_CLASSES[1].color,
        2,
        DEPTH_CLASSES[2].color,
        3,
        DEPTH_CLASSES[3].color,
        DEPTH_CLASSES[4].color,
      ];

      map.addLayer({
        id: "whatif-blocks-3d",
        type: "fill-extrusion",
        source: "whatif-blocks-src",
        layout: { visibility: "none" },
        paint: {
          "fill-extrusion-color": depthColorExpr as string,
          "fill-extrusion-height": [
            "*",
            ["coalesce", ["get", "sim_depth_m"], 0.3],
            DEFAULT_VERTICAL_EXAGGERATION,
          ],
          "fill-extrusion-base": 0,
          "fill-extrusion-opacity": 0.78,
        },
      });
      map.addLayer({
        id: "whatif-blocks-2d-fill",
        type: "fill",
        source: "whatif-blocks-src",
        layout: { visibility: "none" },
        paint: {
          "fill-color": depthColorExpr as string,
          "fill-opacity": 0.62,
        },
      });
      map.addLayer({
        id: "whatif-blocks-2d-outline",
        type: "line",
        source: "whatif-blocks-src",
        layout: { visibility: "none" },
        paint: {
          "line-color": "#0D2C87",
          "line-width": 1.2,
          "line-opacity": 0.75,
        },
      });

      const selectRiskFeature = (props: Record<string, unknown> | undefined) => {
        if (!props || typeof props.h3 !== "string") return;

        const ctx = scoreContextRef.current;
        const liveScore01 = calcLiveWeatherScoreClient(
          ctx?.liveRain3hMm ?? 0,
          ctx?.liveForecast6hMm ?? 0,
          (ctx?.liveSoilSaturationPct ?? 0) / 100
        );
        const baseScore100 = Number(props.score ?? 0);
        const finalScore100 =
          Math.round(Math.min(100, Math.max(0, baseScore100 * (1 + 0.8 * liveScore01))) * 10) / 10;

        if (map.getLayer("flood-hex-selected")) {
          map.setFilter("flood-hex-selected", ["==", ["get", "h3"], props.h3]);
        }

        setLayerMenuOpen(false);
        setMobileFilterOpen(false);
        setFlow(null);
        setWhatIfOpen(false);
        setAiOpen(false);
        setSelectedCorridor(null);
        const rawUnitLevel = props.unit_level;
        const unitLevel =
          rawUnitLevel === "kelurahan" || rawUnitLevel === "kecamatan" ? rawUnitLevel : "h3";
        const rawFreq = props.freq_tier;
        const freqTier =
          rawFreq === "sering" || rawFreq === "berulang" || rawFreq === "pernah" || rawFreq === "nihil"
            ? rawFreq
            : undefined;
        setSelectedH3Cell({
          h3: props.h3,
          unitLevel,
          areaKm2: Number.isFinite(Number(props.area_km2)) ? Number(props.area_km2) : undefined,
          freqTier,
          rainAnnualMm: Number.isFinite(Number(props.rain_annual_mm)) ? Number(props.rain_annual_mm) : undefined,
          rainP95Mm: Number.isFinite(Number(props.rain_p95_mm)) ? Number(props.rain_p95_mm) : undefined,
          heavyRainDaysYr: Number.isFinite(Number(props.heavy_rain_days_yr))
            ? Number(props.heavy_rain_days_yr)
            : undefined,
          res: Number.isFinite(Number(props.res)) ? Number(props.res) : undefined,
          kab: typeof props.kab === "string" ? props.kab : undefined,
          cat:
            props.cat === "rob" || props.cat === "sungai" || props.cat === "urban"
              ? props.cat
              : undefined,
          kelCode: String(props.kel_code ?? ""),
          kel: String(props.kel ?? "Wilayah"),
          kec: String(props.kec ?? "Sumatera Utara"),
          baseScore100,
          finalScore100,
          staticScore01: Number(props.static ?? 0),
          historyScore01: Number(props.history ?? 0),
          liveScore01,
          mlLrScore: Number.isFinite(Number(props.s_lr)) ? Number(props.s_lr) : undefined,
          mlRfScore: Number.isFinite(Number(props.s_rf)) ? Number(props.s_rf) : undefined,
          factors: {
            rendahRelatif: Number(props.f_low ?? 0),
            dekatSungai: Number(props.f_riv ?? 0),
            cekunganTwi: Number(props.f_twi ?? 0),
            kedapAir10m: Number(props.f_imp ?? 0),
            padatBangunan: Number(props.f_urb ?? 0),
            datar: Number(props.f_flt ?? 0),
            kerapatanHistoris: Number(props.f_hst ?? 0),
          },
          contributions: {
            rendahRelatif: Number(props.c_low ?? 0),
            dekatSungai: Number(props.c_riv ?? 0),
            cekunganTwi: Number(props.c_twi ?? 0),
            kedapAir10m: Number(props.c_imp ?? 0),
            padatBangunan: Number(props.c_urb ?? 0),
            datar: Number(props.c_flt ?? 0),
            kerapatanHistoris: Number(props.c_hst ?? 0),
          },
          phys: {
            elevationM: Number(props.elev_m ?? 0),
            handM: Number(props.hand_m ?? 0),
            distRiverM: Number(props.dist_m ?? 0),
            slopePct: Number(props.slope ?? 0),
            twiVal: Number(props.twi ?? 7.5),
            sinkDepthM: Number(props.sink_m ?? 0),
            builtupPct: Number(props.built_pct ?? 0),
            greenPct: Number(props.green_pct ?? 0),
            kelEventsTotal: Number(props.ev_cnt ?? 0),
          },
        });
      };

      const selectCorridorFeature = (props: Record<string, unknown> | undefined) => {
        if (!props || typeof props.id !== "string") return;
        setLayerMenuOpen(false);
        setMobileFilterOpen(false);
        setFlow(null);
        setWhatIfOpen(false);
        setAiOpen(false);
        setSelectedH3Cell(null);
        if (map.getLayer("flood-hex-selected")) {
          map.setFilter("flood-hex-selected", ["==", ["get", "h3"], ""]);
        }
        setSelectedCorridor({
          id: props.id,
          label: String(props.label ?? "Koridor Banjir"),
          kelCode: String(props.kel_code ?? ""),
          kel: String(props.kel ?? ""),
          kec: String(props.kec ?? ""),
          kab: String(props.kab ?? "Sumatera Utara"),
          cause: String(props.cause ?? "Genangan drainase / luapan sungai"),
          eventCount: Number(props.event_count ?? 1),
          latestDate: String(props.latest_date ?? ""),
          areaHa: Number(props.area_ha ?? 0),
          precision: String(props.precision ?? "landmark"),
          osmRef: String(props.osm_ref ?? "OpenStreetMap"),
          centroid: [
            Number(props.centroid_lon ?? 98.67),
            Number(props.centroid_lat ?? 3.59),
          ],
          sourceUrls: parseCorridorSourceUrls(props.source_urls),
        });
      };

      map.on("mouseenter", "flood-heat-corridor-fill", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "flood-heat-corridor-fill", () => {
        map.getCanvas().style.cursor = "";
      });
      map.on("click", "flood-heat-corridor-fill", (e) => {
        selectCorridorFeature(e.features?.[0]?.properties as Record<string, unknown> | undefined);
      });

      for (const interactiveLayer of [
        "flood-hex-fill",
        "flood-heat-kelurahan-fill",
        "kelurahan-risk-3d",
        "whatif-blocks-3d",
      ]) {
        map.on("mouseenter", interactiveLayer, () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", interactiveLayer, () => {
          map.getCanvas().style.cursor = "";
        });
        map.on("click", interactiveLayer, (e) => {
          if (
            map.getLayer("flood-heat-corridor-fill") &&
            map.getLayoutProperty("flood-heat-corridor-fill", "visibility") === "visible" &&
            map.queryRenderedFeatures(e.point, { layers: ["flood-heat-corridor-fill"] }).length > 0
          ) {
            return;
          }
          selectRiskFeature(e.features?.[0]?.properties as Record<string, unknown> | undefined);
        });
      }

      syncLayerVisibility(map, modeRef.current, layersRef.current);

      // Monitor frame rate awal WebGL bila mode 3D aktif; fallback otomatis ke 2D bila <8 FPS
      if (initialRenderMode === "3d" && typeof window !== "undefined") {
        let frames = 0;
        let slowFrames = 0;
        let lastTs = performance.now();
        const sampleFrames = (ts: number) => {
          const dt = ts - lastTs;
          lastTs = ts;
          frames += 1;
          if (dt > 125) slowFrames += 1;
          if (frames < 14) {
            perfRafId = window.requestAnimationFrame(sampleFrames);
          } else if (slowFrames >= 10 && modeRef.current === "3d") {
            setMode("2d");
            syncLayerVisibility(map, "2d", layersRef.current);
            map.easeTo({ pitch: 0, bearing: 0, duration: 350 });
            showToast("Peta beralih otomatis ke mode 2D agar lebih lancar.");
          }
        };
        perfRafId = window.requestAnimationFrame(sampleFrames);
      }
    });

    map.on("click", (e) => {
      const candidateLayers = [
        "flood-heat-corridor-fill",
        "flood-heat-kelurahan-fill",
        "flood-hex-fill",
        "kelurahan-risk-3d",
        "whatif-blocks-3d",
      ].filter(
        (lid) => map.getLayer(lid) && map.getLayoutProperty(lid, "visibility") === "visible"
      );
      const hexHits =
        candidateLayers.length > 0
          ? map.queryRenderedFeatures(e.point, { layers: candidateLayers })
          : [];
      if (hexHits.length === 0) {
        setSelectedH3Cell(null);
        setSelectedCorridor(null);
        if (map.getLayer("flood-hex-selected")) {
          map.setFilter("flood-hex-selected", ["==", ["get", "h3"], ""]);
        }
      }
    });

    return () => {
      if (perfRafId !== null) window.cancelAnimationFrame(perfRafId);
      userMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, [reloadNonce, showToast, syncLayerVisibility]);

  // Sinkronkan sumber GeoJSON & visibilitas layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mapStatus !== "ready") return;

    const heatSource = map.getSource("flood-heatmap-src") as GeoJSONSource | undefined;
    if (heatSource) heatSource.setData(heatmapPoints);

    const kelHeatSource = map.getSource("flood-heat-kelurahan-src") as GeoJSONSource | undefined;
    if (kelHeatSource) kelHeatSource.setData(kelurahanHeatGeoJson);

    const corridorSource = map.getSource("flood-heat-corridor-src") as GeoJSONSource | undefined;
    if (corridorSource) corridorSource.setData(corridorHotspots);

    const corridorPtsSource = map.getSource("flood-heat-corridor-pts") as GeoJSONSource | undefined;
    if (corridorPtsSource) corridorPtsSource.setData(corridorLabelPointsGeoJson);

    const hexSource = map.getSource("flood-hex-src") as GeoJSONSource | undefined;
    if (hexSource) {
      hexSource.setData(filteredH3GeoJson ?? EMPTY_FC);
    }

    const hotspotPtsSrc = map.getSource("kelurahan-hotspot-pts") as GeoJSONSource | undefined;
    if (hotspotPtsSrc) {
      hotspotPtsSrc.setData(hotspotPointsGeoJson);
    }

    const allPtsSrc = map.getSource("kelurahan-all-pts") as GeoJSONSource | undefined;
    if (allPtsSrc) {
      allPtsSrc.setData(kelurahanNamePointsGeoJson);
    }

    const whatIfSource = map.getSource("whatif-blocks-src") as GeoJSONSource | undefined;
    if (whatIfSource) {
      whatIfSource.setData(whatIfResult ? whatIfResult.geojson : EMPTY_FC);
    }

    if (map.getLayer("kelurahan-risk-3d")) {
      const metricProp = block3dMetric === "frequency" ? "freq_block_m" : "rain_block_m";
      const baseScale =
        regionScope === "sumut" ? 1800 : regionScope === "mebidang" ? 65 : 20;
      map.setPaintProperty("kelurahan-risk-3d", "fill-extrusion-height", [
        "*",
        ["coalesce", ["get", metricProp], ["/", ["coalesce", ["get", "score"], 20], 100]],
        baseScale,
      ]);
      map.setPaintProperty(
        "kelurahan-risk-3d",
        "fill-extrusion-color",
        block3dMetric === "frequency"
          ? [
              "interpolate",
              ["linear"],
              ["coalesce", ["get", "ev_cnt"], 0],
              0,
              "#D9EEF9",
              1,
              "#7CCDF7",
              2,
              "#2B85E4",
              4,
              "#164EB8",
              7,
              "#0D2C87",
            ]
          : [
              "interpolate",
              ["linear"],
              ["coalesce", ["get", "score"], 20],
              0,
              "#D9EEF9",
              30,
              "#9ADCF8",
              50,
              "#49ACEF",
              70,
              "#1B67D1",
              88,
              "#0D2C87",
            ]
      );
    }

    if (map.getLayer("whatif-blocks-3d")) {
      const scale = REGION_SCOPE_META[regionScope].extrusionScale;
      map.setPaintProperty("whatif-blocks-3d", "fill-extrusion-height", [
        "*",
        ["coalesce", ["get", "sim_depth_m"], 0.3],
        scale,
      ]);
    }

    syncLayerVisibility(map, mode, layers);
  }, [
    block3dMetric,
    corridorHotspots,
    corridorLabelPointsGeoJson,
    filteredH3GeoJson,
    heatmapPoints,
    hotspotPointsGeoJson,
    kelurahanHeatGeoJson,
    kelurahanNamePointsGeoJson,
    layers,
    mapStatus,
    mode,
    regionScope,
    syncLayerVisibility,
    whatIfResult,
  ]);

  const handleToggleMode = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const nextMode: "3d" | "2d" = mode === "3d" ? "2d" : "3d";
    setMode(nextMode);
    syncLayerVisibility(map, nextMode, layers);

    const curCenter = map.getCenter();
    const curZoom = map.getZoom();
    if (nextMode === "2d") {
      map.easeTo({
        center: [curCenter.lng, curCenter.lat],
        zoom: curZoom,
        pitch: CAMERA_2D.pitch,
        bearing: CAMERA_2D.bearing,
        duration: 600,
      });
    } else {
      map.easeTo({
        center: [curCenter.lng, curCenter.lat],
        zoom: Math.max(curZoom, regionScope === "sumut" ? 7.2 : 11.4),
        pitch: regionScope === "sumut" ? 45 : CAMERA_3D.pitch,
        bearing: CAMERA_3D.bearing,
        duration: 600,
      });
    }
  }, [layers, mode, regionScope, syncLayerVisibility]);

  const handleFitAll = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    setRegionScope("sumut");
    fitMedanOverview(map, mode === "3d" ? 42 : 0);
  }, [fitMedanOverview, mode]);

  const handleLocateUser = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      showToast("Perangkat tidak mendukung geolokasi.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const coords: [number, number] = [pos.coords.longitude, pos.coords.latitude];
        userMarkerRef.current?.remove();
        const dot = document.createElement("div");
        dot.className = "h-4 w-4 rounded-full bg-[#1E6FE0] ring-4 ring-white shadow-md";
        userMarkerRef.current = new Marker({ element: dot }).setLngLat(coords).addTo(map);
        map.flyTo({ center: coords, zoom: 15, duration: 750 });
        showToast("Peta dipusatkan ke lokasimu.");
      },
      () => {
        setLocating(false);
        showToast("Lokasi belum diizinkan. Peta kami arahkan ke pusat Medan ya.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [showToast]);

  const handleLayersChange = useCallback(
    (rawNext: MapLayerVisibility) => {
      const prev = layersRef.current;
      const next: MapLayerVisibility = { ...rawNext };
      if (!prev.kelurahan3d && next.kelurahan3d && next.whatIf3d) {
        next.whatIf3d = false;
      } else if (!prev.whatIf3d && next.whatIf3d && next.kelurahan3d) {
        next.kelurahan3d = false;
      }
      if (!prev.heatmap && next.heatmap) {
        next.kelurahan3d = false;
        next.whatIf3d = false;
      } else if ((!prev.kelurahan3d && next.kelurahan3d) || (!prev.whatIf3d && next.whatIf3d)) {
        next.heatmap = false;
      }
      setLayers(next);
      const map = mapRef.current;
      if (map) {
        syncLayerVisibility(map, modeRef.current, next);
      }
      if (!next.hexGrid && !next.kelurahan3d && !next.heatmap) {
        setSelectedH3Cell(null);
      }
      if (!next.heatmap) {
        setSelectedCorridor(null);
      }
      if (!prev.hexGrid && next.hexGrid) {
        showToast(
          `Skor & batas ${unitMode === "kelurahan" ? REGION_SCOPE_META[regionScope].unitLabel : "H3"} (${REGION_SCOPE_META[regionScope].shortLabel}) aktif.`
        );
      } else if (!prev.kelurahan3d && next.kelurahan3d) {
        showToast("Blok 3D curah hujan & risiko aktif (skala vertikal dilebihkan).");
      } else if (!prev.whatIf3d && next.whatIf3d) {
        showToast(`Blok 3D Simulator What-If aktif (skala vertikal dilebihkan ×${REGION_SCOPE_META[regionScope].extrusionScale}).`);
      } else if (!prev.hotspotBadges && next.hotspotBadges) {
        showToast("Penanda batas & label wilayah sering banjir aktif.");
      } else if (!prev.heatmap && next.heatmap) {
        showToast("Heatmap geografis (batas kelurahan + 24 koridor jalan) aktif.");
      }
    },
    [regionScope, showToast, syncLayerVisibility, unitMode]
  );

  const handleChangeRegionScope = useCallback(
    (nextScope: RiskRegionScope, skipCameraMove = false) => {
      setRegionScope(nextScope);
      setSelectedH3Cell(null);
      const map = mapRef.current;
      if (map && map.getLayer("flood-hex-selected")) {
        map.setFilter("flood-hex-selected", ["==", ["get", "h3"], ""]);
      }
      if (map && !skipCameraMove) {
        if (nextScope === "sumut") {
          fitMedanOverview(map, modeRef.current === "3d" ? 42 : 0);
        } else {
          const meta = REGION_SCOPE_META[nextScope];
          map.easeTo({
            center: meta.center,
            zoom: meta.zoom,
            pitch: modeRef.current === "3d" ? CAMERA_3D.pitch : 0,
            bearing: modeRef.current === "3d" ? CAMERA_3D.bearing : 0,
            duration: 700,
          });
        }
      }
      showToast(`Cakupan peta & simulasi: ${REGION_SCOPE_META[nextScope].label}.`);
    },
    [fitMedanOverview, showToast]
  );

  const handleChangeFloodCategory = useCallback(
    (nextCat: FloodRiskCategory) => {
      setFloodCategory(nextCat);
      setSelectedH3Cell(null);
      showToast(`Kategori risiko: ${FLOOD_CATEGORY_META[nextCat].label}.`);
    },
    [showToast]
  );

  const handleJumpKelurahan = useCallback(
    (target: KelurahanJumpTarget) => {
      const map = mapRef.current;
      if (!map) return;
      if (target.preferredScope && target.preferredScope !== regionScope) {
        setRegionScope(target.preferredScope);
        setSelectedH3Cell(null);
      }
      const targetZoom = target.zoom ?? 14.5;
      map.flyTo({
        center: target.coordinates,
        zoom: targetZoom,
        pitch: modeRef.current === "3d" && targetZoom >= 12.0 ? CAMERA_3D.pitch : modeRef.current === "3d" ? 40 : 0,
        duration: 750,
      });
      if (target.adm4 && ADM4_CODE_RE.test(target.adm4)) {
        setSelectedAdm4(target.adm4);
      }
      const isCorridorJump =
        target.code.startsWith("corridor:") || target.level === "hotspot";
      if (isCorridorJump && !layersRef.current.heatmap) {
        setLayers((cur) => ({
          ...cur,
          heatmap: true,
          kelurahan3d: false,
          whatIf3d: false,
        }));
        showToast(`Koridor banjir ${target.name} · Heatmap geografis aktif.`);
      } else {
        showToast(`Fokus ke ${target.name} (${target.kecamatan}).`);
      }
    },
    [regionScope, showToast]
  );

  function openFlow() {
    const map = mapRef.current;
    const cacheKey = `${unitMode}:${regionScope}`;
    if (!map || mapStatus !== "ready" || !h3ScoresGeoJson || h3CacheRef.current[cacheKey] !== h3ScoresGeoJson || loadingScope) {
      showToast("Tunggu hingga data ketinggian siap.");
      return;
    }
    const route = traceSurfaceFlow(h3ScoresGeoJson,map.getCenter().toArray(),selectedH3Cell?.h3);
    if(!route) {
      showToast("Data ketinggian belum tersedia di wilayah ini.");
      return;
    }
    if(ADM4_CODE_RE.test(route.focus.code)) setSelectedAdm4(route.focus.code);
    setSelectedH3Cell(null);
    setSelectedCorridor(null);
    setLayerMenuOpen(false);
    setMobileFilterOpen(false);
    setWhatIfOpen(false);
    setAiOpen(false);
    setLayers(previous=>({...previous,hexGrid:true,whatIf3d:false}));
    setFlow(route);
  }

  const hasRightPanel = Boolean(selectedH3Cell) || Boolean(selectedCorridor) || whatIfOpen || aiOpen;
  const hasMobileSheetOpen = hasRightPanel || layerMenuOpen;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#BBD6F0]">
      <div
        ref={containerRef}
        className="isolate relative z-0 h-full w-full"
        aria-label="Peta interaktif 3D/2D risiko banjir Kota Medan"
      />

      {mapStatus === "loading" ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-[156px] z-30 flex justify-center px-4 sm:top-[160px] md:left-[84px] md:top-4 lg:left-[216px]"
        >
          <div className="rounded-full bg-white/95 px-4 py-1.5 text-xs font-semibold text-[#123F47] shadow-md ring-1 ring-[#123F47]/15">
            Memuat peta risiko 3D &amp; grid H3 Sumatera Utara...
          </div>
        </div>
      ) : null}

      {mapStatus === "error" ? (
        <div
          role="alert"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#BBD6F0]/90 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-center shadow-xl ring-1 ring-[#123F47]/15">
            <h2 className="font-editorial text-lg font-bold text-[#123F47]">
              Peta belum dapat dimuat
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {mapErrorMsg ?? "Terjadi gangguan saat memuat layer peta Kota Medan."}
            </p>
            <button
              type="button"
              onClick={() => {
                setMapStatus("loading");
                setMapErrorMsg(null);
                setReloadNonce((n) => n + 1);
              }}
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#123F47] px-4 py-2 text-xs font-bold text-white hover:bg-[#152c6c]"
            >
              Muat ulang peta
            </button>
          </div>
        </div>
      ) : null}

      {/* Kontrol atas: Pencarian wilayah + Switcher Wilayah/Kategori + Nowcast (kiri) & Kapsul 2D/3D/Layer (kanan) */}
      <div className={timelineOpen ? "hidden" : "pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:gap-3 sm:px-4 md:left-[84px] lg:left-[216px]"}>
        <MapControls
          regionScope={regionScope}
          floodCategory={floodCategory}
          loadingScope={loadingScope}
          mobileFilterOpen={mobileFilterOpen}
          hideAlertOnMobile={hasMobileSheetOpen || timelineOpen}
          onMobileFilterOpenChange={(nextOpen) => {
            setMobileFilterOpen(nextOpen);
            if (nextOpen) {
              setLayerMenuOpen(false);
              setFlow(null);
              setSelectedH3Cell(null);
              setSelectedCorridor(null);
              setWhatIfOpen(false);
              setAiOpen(false);
            }
          }}
          onChangeRegionScope={(sc) => handleChangeRegionScope(sc)}
          onChangeFloodCategory={handleChangeFloodCategory}
          onJumpKelurahan={handleJumpKelurahan}
          onOpenWeather={() => {
            setLayerMenuOpen(false);
            setMobileFilterOpen(false);
            setActiveOverlay("cuaca");
          }}
          alertBanner={nowcastBanner}
        />

        <LayerToggle
          mode={mode}
          unitMode={unitMode}
          block3dMetric={block3dMetric}
          layers={layers}
          onChange={handleLayersChange}
          onChangeUnitMode={(nextUnit) => {
            setUnitMode(nextUnit);
            setSelectedH3Cell(null);
            setSelectedCorridor(null);
            showToast(
              nextUnit === "kelurahan"
                ? `Mode poligon ${REGION_SCOPE_META[regionScope].unitLabel} (batas resmi) aktif.`
                : `Mode grid H3 res-${REGION_SCOPE_META[regionScope].h3Res} (detail ML) aktif.`
            );
          }}
          onChangeBlock3dMetric={(nextMetric) => {
            setBlock3dMetric(nextMetric);
            if (!layers.kelurahan3d) {
              setLayers((cur) => ({ ...cur, kelurahan3d: true, whatIf3d: false, heatmap: false }));
            }
            showToast(
              nextMetric === "frequency"
                ? "Tinggi blok 3D mengikuti frekuensi kejadian banjir (skala vertikal dilebihkan)."
                : "Tinggi blok 3D mengikuti intensitas curah hujan & skor risiko (skala vertikal dilebihkan)."
            );
          }}
          onToggleMode={handleToggleMode}
          onLocateUser={handleLocateUser}
          onFitAll={handleFitAll}
          onOpenInsights={() => setInsightsOpen(true)}
          locating={locating}
          historicalCount={heatmapPoints.features.length || 296}
          h3CellCount={filteredH3GeoJson?.features.length ?? h3ScoresGeoJson?.features.length ?? 151}
          unitLabel={REGION_SCOPE_META[regionScope].unitLabel}
          scopeLabel={REGION_SCOPE_META[regionScope].shortLabel}
          open={layerMenuOpen}
          onOpenChange={(nextOpen) => {
            setLayerMenuOpen(nextOpen);
            if (nextOpen) {
              setMobileFilterOpen(false);
              setFlow(null);
              setSelectedH3Cell(null);
              setSelectedCorridor(null);
              setWhatIfOpen(false);
              setAiOpen(false);
            }
          }}
        />
      </div>

      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 top-[156px] z-50 flex justify-center px-4 sm:top-[160px] md:left-[84px] md:top-4 lg:left-[216px]">
          <div className="max-w-[90vw] rounded-full bg-[#0F2E35] px-4 py-1.5 text-center text-xs font-semibold text-white shadow-lg">
            {toast}
          </div>
        </div>
      ) : null}

      {/* Dock bawah: Onboarding 1x · Timeline Cuaca · Dock 3 Aksi (Cuaca 3 Hari · Simulator What-If · Tanya AI) */}
      <div
        className={`pointer-events-none fixed inset-x-0 bottom-[calc(82px+env(safe-area-inset-bottom))] z-20 flex flex-col items-center gap-2 px-3 md:bottom-4 md:left-[84px] lg:left-[216px] ${
          hasMobileSheetOpen ? "hidden md:flex md:pr-[436px]" : "flex"
        }`}
      >
        {/* Legenda permanen: menyesuaikan mode Heatmap Geografis atau Skor Kerawanan */}
        {!timelineOpen && !mobileFilterOpen && !hasMobileSheetOpen ? (
          <div
            role="note"
            aria-label="Arti warna peta"
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-2xl bg-[#FFFFFF] px-3 py-1.5 text-[11px] font-bold text-[#0F2E35] shadow-[0_8px_20px_rgba(11,35,40,0.22)] ring-1 ring-[#0F2E35]/15"
          >
            {layers.heatmap ? (
              <>
                <span>Heatmap geografis:</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-slate-600">1×</span>
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-24 rounded-full"
                    style={{ background: "linear-gradient(90deg,#FEF08A,#FDBA74,#FB923C,#EA580C,#9A1B1B)" }}
                  />
                  <span>sering</span>
                </span>
                <span className="font-semibold text-slate-600">
                  Batas kelurahan + 24 koridor jalan (ketuk koridor merah)
                </span>
              </>
            ) : (
              <>
                <span>Rawan banjir:</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-slate-600">rendah</span>
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-24 rounded-full"
                    style={{ background: "linear-gradient(90deg,#E7EFEE,#A6E3FA,#49ACEF,#1B67D1,#0D2C87)" }}
                  />
                  <span>tinggi</span>
                </span>
                <span className="font-semibold text-slate-600">Ketuk area atau putar aliran air di tengah peta</span>
              </>
            )}
          </div>
        ) : null}

        {flow ? <WeatherTimelineBar
          route={flow}
          mapRef={mapRef}
          onClose={()=>setFlow(null)}
          onOpenFullWeather={()=>{setFlow(null);setActiveOverlay("cuaca")}}
        /> :
        <BottomCtaBar
          mode={mode}
          hexGridActive={layers.hexGrid || layers.kelurahan3d || layers.whatIf3d}
          extrusionScaleLabel={
            whatIfActive
              ? `3D ×${REGION_SCOPE_META[regionScope].extrusionScale} skala vertikal dilebihkan`
              : `Blok 3D ${block3dMetric === "frequency" ? "frekuensi" : "hujan & risiko"} · skala vertikal dilebihkan`
          }
          timelineOpen={timelineOpen}
          whatIfOpen={whatIfOpen}
          whatIfImpactedCount={whatIfResult?.impactedCells ?? null}
          aiOpen={aiOpen}
          geminiConfigured={aiStatus?.geminiConfigured ?? null}
          onToggleTimeline={openFlow}
          onToggleWhatIf={() => {
            setWhatIfOpen((prev) => {
              const next = !prev;
              if (next) {
                setMobileFilterOpen(false);
                setFlow(null);
                setSelectedH3Cell(null);
                setSelectedCorridor(null);
                setAiOpen(false);
                setLayerMenuOpen(false);
                setLayers((cur) => ({ ...cur, whatIf3d: true, heatmap: false }));
              }
              return next;
            });
          }}
          onToggleAi={() => {
            setAiOpen((prev) => {
              const next = !prev;
              if (next) {
                setMobileFilterOpen(false);
                setFlow(null);
                setSelectedCorridor(null);
                setWhatIfOpen(false);
                setLayerMenuOpen(false);
              }
              return next;
            });
          }}
        />}
      </div>

      {/* Kartu Detail Koridor / Patokan Banjir Geografis (OSM + BNPB) */}
      {selectedCorridor && !aiOpen && !whatIfOpen ? (
        <aside
          aria-label="Detail koridor banjir geografis"
          className="fixed inset-x-3 bottom-[calc(86px+env(safe-area-inset-bottom))] z-30 max-h-[68dvh] overflow-y-auto rounded-2xl bg-[#F3F6F5] p-4 shadow-[0_14px_34px_rgba(11,35,40,0.32)] ring-1 ring-[#991B1B]/25 md:inset-x-auto md:bottom-auto md:right-4 md:top-[84px] md:max-h-[calc(100dvh-110px)] md:w-[370px]"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#991B1B] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                <MapPin className="h-3 w-3" aria-hidden="true" />
                Koridor Geografis · {selectedCorridor.eventCount}× banjir
              </span>
              <h3 className="mt-1.5 font-editorial text-base font-extrabold leading-snug text-[#0F2E35]">
                {selectedCorridor.label}
              </h3>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-600">
                {selectedCorridor.kel ? `Kel/Desa ${selectedCorridor.kel}, ` : ""}
                {selectedCorridor.kec ? `${selectedCorridor.kec}, ` : ""}
                {selectedCorridor.kab}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCorridor(null)}
              aria-label="Tutup detail koridor banjir"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white p-2 ring-1 ring-[#0F2E35]/10">
              <span className="block text-[10px] font-bold text-slate-500">Riwayat</span>
              <span className="text-sm font-black text-[#991B1B]">{selectedCorridor.eventCount}×</span>
            </div>
            <div className="rounded-xl bg-white p-2 ring-1 ring-[#0F2E35]/10">
              <span className="block text-[10px] font-bold text-slate-500">Tapak Poligon</span>
              <span className="text-sm font-black text-[#0F2E35]">
                {selectedCorridor.areaHa.toFixed(1)} ha
              </span>
            </div>
            <div className="rounded-xl bg-white p-2 ring-1 ring-[#0F2E35]/10">
              <span className="block text-[10px] font-bold text-slate-500">Terbaru</span>
              <span className="text-xs font-extrabold text-[#0F2E35]">
                {selectedCorridor.latestDate || "2025"}
              </span>
            </div>
          </div>

          <div className="mt-3 rounded-xl bg-white p-3 text-xs text-slate-700 ring-1 ring-[#0F2E35]/10">
            <p className="font-bold text-[#0F2E35]">Karakteristik Genangan &amp; Patokan</p>
            <p className="mt-1 leading-relaxed">{selectedCorridor.cause}</p>
            <p className="mt-1.5 text-[10.5px] font-semibold text-slate-500">
              Geometri: {selectedCorridor.osmRef} (presisi: {selectedCorridor.precision}) · Atribusi OSM (ODbL)
            </p>
          </div>

          {selectedCorridor.sourceUrls.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {selectedCorridor.sourceUrls.slice(0, 3).map((url, idx) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#1B67D1] ring-1 ring-[#1B67D1]/25 hover:bg-[#E7EFEE]"
                >
                  <span>Sumber #{idx + 1}</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              ))}
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => {
              const c = selectedCorridor;
              setSelectedCorridor(null);
              setAiOpen(true);
              setWhatIfOpen(false);
              setPendingAiQuestion(
                `Analisis koridor banjir "${c.label}" di ${c.kel || c.kec} (${c.kab}) dengan ${c.eventCount} kali kejadian dan penyebab utama: ${c.cause}.`
              );
            }}
            className="mt-3 flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0F2E35] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#174650]"
          >
            Tanya AI Analis tentang Koridor Ini
          </button>
        </aside>
      ) : null}

      {/* Panel Kenapa Skor Ini? (7 Faktor + Perbandingan 3 Model ML) */}
      {selectedH3Cell && !aiOpen && !whatIfOpen ? (
        <ScoreExplanationSheet
          onFlow={openFlow}
          cell={selectedH3Cell}
          metrics={scoreContext?.metrics ?? null}
          liveRain3hMm={scoreContext?.liveRain3hMm ?? 0}
          liveForecast6hMm={scoreContext?.liveForecast6hMm ?? 0}
          liveSoilSaturationPct={scoreContext?.liveSoilSaturationPct ?? 0}
          liveSoilStatusLabel={scoreContext?.liveSoilStatusLabel ?? "Normal"}
          onAskAiAboutCell={(cell) => {
            setSelectedH3Cell(cell);
            setAiOpen(true);
            setWhatIfOpen(false);
            setPendingAiQuestion(
              `Jelaskan skor risiko H3 dan perbandingan 3 model ML untuk sel ini di Kel. ${cell.kel}, ${cell.kec}.`
            );
          }}
          onClose={() => {
            setSelectedH3Cell(null);
            const map = mapRef.current;
            if (map && map.getLayer("flood-hex-selected")) {
              map.setFilter("flood-hex-selected", ["==", ["get", "h3"], ""]);
            }
          }}
        />
      ) : null}

      {/* Drawer Simulator What-If (Hujan mm/jam + Rob + Intervensi Drainase %) */}
      <WhatIfSimulatorDrawer
        open={whatIfOpen}
        regionScope={regionScope}
        unitMode={unitMode}
        floodCategory={floodCategory}
        params={whatIfParams}
        result={whatIfResult}
        loadingData={loadingScope || !h3ScoresGeoJson}
        mode={mode}
        onChangeRegionScope={(sc) => handleChangeRegionScope(sc)}
        onChangeUnitMode={(nextUnit) => {
          setUnitMode(nextUnit);
          setSelectedH3Cell(null);
        }}
        onChangeFloodCategory={handleChangeFloodCategory}
        onChangeParams={(next) => {
          setWhatIfParams(next);
          if (!layers.whatIf3d) {
            setLayers((cur) => ({ ...cur, whatIf3d: true }));
          }
        }}
        onJumpToLocation={(coords, label) => {
          const map = mapRef.current;
          if (!map) return;
          const jumpZoom = regionScope === "sumut" ? 10.2 : regionScope === "mebidang" ? 13.0 : 14.4;
          map.flyTo({
            center: coords,
            zoom: jumpZoom,
            pitch: modeRef.current === "3d" ? CAMERA_3D.pitch : 0,
            duration: 750,
          });
          showToast(`Fokus simulasi ke ${label}.`);
        }}
        onAskAiAboutScenario={() => {
          setWhatIfOpen(false);
          setAiOpen(true);
          setPendingAiQuestion(
            `Evaluasi skenario simulasi What-If ${REGION_SCOPE_META[regionScope].shortLabel} (hujan ${whatIfParams.rainMmHour} mm/jam, rob +${whatIfParams.tideSurgeM} m, intervensi drainase ${whatIfParams.drainageReductionPct}%).`
          );
        }}
        onClose={() => setWhatIfOpen(false)}
      />

      {/* Panel Tanya AI Analis Grounded + Pembeda Status API Key Gemini */}
      <AiAnalystPanel
        open={aiOpen}
        adm4Code={selectedAdm4}
        regionScope={regionScope}
        floodCategory={floodCategory}
        aiStatus={aiStatus}
        selectedCell={selectedH3Cell}
        whatIfActive={whatIfActive}
        whatIfResult={whatIfResult}
        pendingQuestion={pendingAiQuestion}
        onConsumePendingQuestion={() => setPendingAiQuestion(null)}
        onClose={() => setAiOpen(false)}
      />

      <InsightsModal
        open={insightsOpen}
        onClose={() => setInsightsOpen(false)}
      />

      <MapOverlayModals
        activePanel={activeOverlay}
        adm4Code={selectedAdm4}
        onClose={() => setActiveOverlay(null)}
      />
    </div>
  );
}
