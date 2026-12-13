"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Hexagon, SlidersHorizontal, Sparkles } from "lucide-react";
import {
  type GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
} from "maplibre-gl";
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
import { ensurePmtilesProtocol } from "@/lib/map/pmtilesProtocol";
import {
  DEFAULT_WHATIF_PARAMS,
  FLOOD_CATEGORY_META,
  REGION_SCOPE_META,
  filterH3ByCategory,
  runWhatIfSimulation,
  type FloodRiskCategory,
  type RiskRegionScope,
  type WhatIfParams,
} from "@/lib/map/whatIfSimulator";
import { MapControls } from "@/components/map/MapControls";
import type { KelurahanJumpTarget } from "@/components/map/KelurahanQuickJump";
import { BottomCtaBar } from "@/components/map/BottomCtaBar";
import { InsightsModal } from "@/components/map/InsightsModal";
import {
  LayerToggle,
  type MapLayerVisibility,
} from "@/components/map/LayerToggle";
import {
  WeatherTimelineBar,
  type TimelineForecastSlot,
} from "@/components/map/WeatherTimelineBar";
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

const ONBOARDING_STORAGE_KEY = "peta_banjir_medan_onboarding_v1";
const ADM4_CODE_RE = /^12\.\d{2}\.\d{2}\.\d{4}$/;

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

  // Cakupan Wilayah (bebas region-lock Medan) & Kategori Risiko Banjir
  const [regionScope, setRegionScope] = useState<RiskRegionScope>("mebidang");
  const [floodCategory, setFloodCategory] = useState<FloodRiskCategory>("all");
  const [loadingScope, setLoadingScope] = useState(false);
  const h3CacheRef = useRef<Partial<Record<RiskRegionScope, GeoJSON.FeatureCollection>>>({});

  // Layer Skor Kerawanan H3 aktif default; Simulator What-If 3D aktif saat drawer dibuka atau di-toggle
  const [layers, setLayers] = useState<MapLayerVisibility>({
    hexGrid: true,
    whatIf3d: false,
    heatmap: false,
  });

  const [scoreContext, setScoreContext] = useState<LiveScoreContext | null>(null);
  const [h3ScoresGeoJson, setH3ScoresGeoJson] = useState<GeoJSON.FeatureCollection | null>(null);
  const [heatmapPoints, setHeatmapPoints] = useState<GeoJSON.FeatureCollection>(EMPTY_FC);
  const [selectedH3Cell, setSelectedH3Cell] = useState<SelectedH3CellScore | null>(null);

  // Simulator What-If (Curah Hujan mm/jam + Pasang Rob + Intervensi Drainase)
  const [whatIfOpen, setWhatIfOpen] = useState(false);
  const [whatIfParams, setWhatIfParams] = useState<WhatIfParams>(DEFAULT_WHATIF_PARAMS);

  // AI Analis Grounded + Status API Key Gemini
  const [aiOpen, setAiOpen] = useState(false);
  const [aiStatus, setAiStatus] = useState<AiKeyStatusPayload | null>(null);
  const [pendingAiQuestion, setPendingAiQuestion] = useState<string | null>(null);

  // Timeline Cuaca 3 Hari BMKG
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineSlots, setTimelineSlots] = useState<TimelineForecastSlot[]>([]);
  const [selectedAdm4, setSelectedAdm4] = useState("12.71.15.1001");
  const [timelineLocation, setTimelineLocation] = useState("Kel. Aur, Medan Maimun");
  const [timelineIdx, setTimelineIdx] = useState(0);
  const [showOnboarding, setShowOnboarding] = useState(false);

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
    });
  }, [h3ScoresGeoJson, whatIfActive, whatIfParams, regionScope, floodCategory]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  // Tangani onboarding 1x dan deep-link ?panel=cuaca|alat|whatif|ai
  useEffect(() => {
    if (typeof window === "undefined") return;
    const panel = new URLSearchParams(window.location.search).get("panel");
    const dismissedOnboarding =
      window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === "1";
    queueMicrotask(() => {
      if (!dismissedOnboarding) setShowOnboarding(true);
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

  // Sinkronkan timeline cuaca BMKG secara dinamis mengikuti adm4 lokasi yang dicari pengguna
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setTimelineLoading(true);
    });
    fetch(`/api/weather?adm4=${encodeURIComponent(selectedAdm4)}`)
      .then((resp) => (resp.ok ? resp.json() : null))
      .then(
        (
          payload: {
            location?: { kelurahan?: string; kecamatan?: string };
            days?: {
              dateLabel?: string;
              slots?: {
                localDatetime: string;
                timeLabel: string;
                tempC: number;
                humidityPct: number;
                rainMm3h: number;
                windKmh: number;
                weatherDesc: string;
                iconUrl: string;
              }[];
            }[];
          } | null
        ) => {
          if (cancelled || !payload?.days) return;
          const flat: TimelineForecastSlot[] = [];
          payload.days.forEach((d, dayIdx) => {
            const shortDay =
              dayIdx === 0 ? "Hari ini" : dayIdx === 1 ? "Besok" : "Lusa";
            for (const s of d.slots ?? []) {
              flat.push({
                localDatetime: s.localDatetime,
                dayShort: shortDay,
                timeLabel: s.timeLabel,
                tempC: s.tempC,
                humidityPct: s.humidityPct,
                rainMm3h: s.rainMm3h,
                windKmh: s.windKmh,
                weatherDesc: s.weatherDesc,
                iconUrl: s.iconUrl,
              });
            }
          });
          setTimelineSlots(flat.slice(0, 20));
          setTimelineIdx(0);
          if (payload.location?.kelurahan) {
            setTimelineLocation(
              `Kel. ${payload.location.kelurahan}, ${payload.location.kecamatan ?? "Medan"}`
            );
          }
        }
      )
      .catch(() => {
        // Abaikan bila endpoint cuaca tidak tersedia
      })
      .finally(() => {
        if (!cancelled) setTimelineLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedAdm4]);

  // Muat grid H3 sesuai cakupan wilayah aktif (Sumut res-6 / Mebidang res-8 / Medan res-9) dengan cache memori
  useEffect(() => {
    if (!layers.hexGrid && !whatIfActive) return;
    const cached = h3CacheRef.current[regionScope];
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
    const url = REGION_SCOPE_META[regionScope].geojsonUrl;
    const timer = window.setTimeout(() => {
      fetch(url)
        .then((resp) => (resp.ok ? resp.json() : null))
        .then((gj: GeoJSON.FeatureCollection | null) => {
          if (!cancelled && gj?.features?.length) {
            h3CacheRef.current[regionScope] = gj;
            setH3ScoresGeoJson(gj);
          }
        })
        .catch(() => {
          // Abaikan jika berkas H3 gagal dimuat
        })
        .finally(() => {
          if (!cancelled) setLoadingScope(false);
        });
    }, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [layers.hexGrid, whatIfActive, regionScope]);

  // Lazy-fetch titik heatmap historis (Medan + Pratinjau Sumut) hanya saat toggle Heatmap aktif
  useEffect(() => {
    if (!layers.heatmap || heatmapPoints.features.length > 0) return;
    let cancelled = false;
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
    return () => {
      cancelled = true;
    };
  }, [layers.heatmap, heatmapPoints.features.length]);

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
      setVis("flood-hex-fill", vis.hexGrid);
      setVis("flood-hex-outline", vis.hexGrid);
      setVis("flood-hex-selected", vis.hexGrid);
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
            "line-color": "#0E4A2E",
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
          "line-color": "#16326E",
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
            "line-color": "#16326E",
            "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.2, 14, 1.8],
            "line-dasharray": [4, 3],
            "line-opacity": 0.38,
          },
        },
        "buildings-2d"
      );

      // Layer Heatmap kernel density historis 2020-2026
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
          paint: {
            "heatmap-weight": ["coalesce", ["get", "weight"], 1],
            "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 10, 0.9, 15, 1.8],
            "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 10, 22, 15, 42],
            "heatmap-opacity": 0.78,
            "heatmap-color": [
              "interpolate",
              ["linear"],
              ["heatmap-density"],
              0,
              "rgba(155, 231, 255, 0)",
              0.2,
              "#9BE7FF",
              0.45,
              "#4FB3F5",
              0.7,
              "#1E6FE0",
              1,
              "#0B2E9E",
            ],
          },
        },
        "buildings-2d"
      );

      // Layer H3 Res-9 Skor Kerawanan (0-100, AKTIF DEFAULT, klik untuk "Kenapa Skor Ini?")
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
              "#EEF4FB",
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
            "line-color": "#16326E",
            "line-width": 0.75,
            "line-opacity": 0.38,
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
            "line-color": "#F0A818",
            "line-width": 3,
            "line-opacity": 0.95,
          },
        },
        "buildings-2d"
      );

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

      map.on("mouseenter", "flood-hex-fill", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "flood-hex-fill", () => {
        map.getCanvas().style.cursor = "";
      });
      map.on("click", "flood-hex-fill", (e) => {
        const feat = e.features?.[0];
        const props = feat?.properties as Record<string, unknown> | undefined;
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
        setTimelineOpen(false);
        setWhatIfOpen(false);
        setAiOpen(false);
        setSelectedH3Cell({
          h3: props.h3,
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
      });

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
      const hexHits =
        map.getLayer("flood-hex-fill") &&
        map.getLayoutProperty("flood-hex-fill", "visibility") === "visible"
          ? map.queryRenderedFeatures(e.point, { layers: ["flood-hex-fill"] })
          : [];
      if (hexHits.length === 0) {
        setSelectedH3Cell(null);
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

    const hexSource = map.getSource("flood-hex-src") as GeoJSONSource | undefined;
    if (hexSource) {
      hexSource.setData(filteredH3GeoJson ?? EMPTY_FC);
    }

    const whatIfSource = map.getSource("whatif-blocks-src") as GeoJSONSource | undefined;
    if (whatIfSource) {
      whatIfSource.setData(whatIfResult ? whatIfResult.geojson : EMPTY_FC);
    }

    if (map.getLayer("whatif-blocks-3d")) {
      const scale = REGION_SCOPE_META[regionScope].extrusionScale;
      map.setPaintProperty("whatif-blocks-3d", "fill-extrusion-height", [
        "*",
        ["coalesce", ["get", "sim_depth_m"], 0.3],
        scale,
      ]);
    }

    if (map.getLayer("flood-hex-fill")) {
      const slotRain = timelineOpen ? (timelineSlots[timelineIdx]?.rainMm3h ?? 0) : 0;
      const boost = 1 + 0.8 * Math.min(1, slotRain / 12);
      map.setPaintProperty("flood-hex-fill", "fill-color", [
        "interpolate",
        ["linear"],
        ["*", ["coalesce", ["get", "score"], 20], boost],
        0,
        "#EEF4FB",
        30,
        "#A6E3FA",
        50,
        "#49ACEF",
        70,
        "#1B67D1",
        88,
        "#0D2C87",
      ]);
    }

    syncLayerVisibility(map, mode, layers);
  }, [
    filteredH3GeoJson,
    heatmapPoints,
    layers,
    mapStatus,
    mode,
    regionScope,
    syncLayerVisibility,
    timelineIdx,
    timelineOpen,
    timelineSlots,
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
    (next: MapLayerVisibility) => {
      const prev = layersRef.current;
      setLayers(next);
      const map = mapRef.current;
      if (map) {
        syncLayerVisibility(map, modeRef.current, next);
      }
      if (!next.hexGrid) {
        setSelectedH3Cell(null);
      }
      if (!prev.hexGrid && next.hexGrid) {
        showToast(`Skor Kerawanan H3 (${REGION_SCOPE_META[regionScope].shortLabel}) aktif. Ketuk sel untuk rincian ML.`);
      } else if (!prev.whatIf3d && next.whatIf3d) {
        showToast(`Blok 3D Simulator What-If aktif (skala vertikal dilebihkan ×${REGION_SCOPE_META[regionScope].extrusionScale}).`);
      } else if (!prev.heatmap && next.heatmap) {
        showToast("Heatmap riwayat banjir Sumut & Medan 2020-2026 aktif.");
      }
    },
    [regionScope, showToast, syncLayerVisibility]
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
      showToast(`Fokus ke ${target.name} (${target.kecamatan}).`);
    },
    [regionScope, showToast]
  );

  const dismissOnboarding = useCallback(() => {
    setShowOnboarding(false);
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, "1");
    } catch {
      // Abaikan pada mode privat browser
    }
  }, []);

  const activeTimelineSlot = timelineSlots[timelineIdx] ?? null;
  const hasRightPanel = Boolean(selectedH3Cell) || whatIfOpen || aiOpen;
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
          <div className="rounded-full bg-white/95 px-4 py-1.5 text-xs font-semibold text-[#1E3A8A] shadow-md ring-1 ring-[#1E3A8A]/15">
            Memuat peta risiko 3D &amp; grid H3 Sumatera Utara...
          </div>
        </div>
      ) : null}

      {mapStatus === "error" ? (
        <div
          role="alert"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#BBD6F0]/90 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-center shadow-xl ring-1 ring-[#1E3A8A]/15">
            <h2 className="font-editorial text-lg font-bold text-[#1E3A8A]">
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
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#1E3A8A] px-4 py-2 text-xs font-bold text-white hover:bg-[#152c6c]"
            >
              Muat ulang peta
            </button>
          </div>
        </div>
      ) : null}

      {/* Kontrol atas: Pencarian wilayah + Switcher Wilayah/Kategori + Nowcast (kiri) & Kapsul 2D/3D/Layer (kanan) */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:gap-3 sm:px-4 md:left-[84px] lg:left-[216px]">
        <MapControls
          regionScope={regionScope}
          floodCategory={floodCategory}
          loadingScope={loadingScope}
          mobileFilterOpen={mobileFilterOpen}
          hideAlertOnMobile={hasMobileSheetOpen}
          onMobileFilterOpenChange={(nextOpen) => {
            setMobileFilterOpen(nextOpen);
            if (nextOpen) {
              setLayerMenuOpen(false);
              setTimelineOpen(false);
              setSelectedH3Cell(null);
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
          layers={layers}
          onChange={handleLayersChange}
          onToggleMode={handleToggleMode}
          onLocateUser={handleLocateUser}
          onFitAll={handleFitAll}
          onOpenInsights={() => setInsightsOpen(true)}
          locating={locating}
          historicalCount={heatmapPoints.features.length || 134}
          h3CellCount={filteredH3GeoJson?.features.length ?? h3ScoresGeoJson?.features.length ?? 3398}
          scopeLabel={REGION_SCOPE_META[regionScope].shortLabel}
          open={layerMenuOpen}
          onOpenChange={(nextOpen) => {
            setLayerMenuOpen(nextOpen);
            if (nextOpen) {
              setMobileFilterOpen(false);
              setTimelineOpen(false);
              setSelectedH3Cell(null);
              setWhatIfOpen(false);
              setAiOpen(false);
            }
          }}
        />
      </div>

      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 top-[156px] z-50 flex justify-center px-4 sm:top-[160px] md:left-[84px] md:top-4 lg:left-[216px]">
          <div className="max-w-[90vw] rounded-full bg-[#16326E] px-4 py-1.5 text-center text-xs font-semibold text-white shadow-lg">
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
        {showOnboarding && !timelineOpen && !mobileFilterOpen && !hasMobileSheetOpen ? (
          <div
            role="region"
            aria-label="Panduan singkat Peta Banjir Medan"
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-2xl bg-[#FFFDF8] px-3 py-1.5 text-[10.5px] font-bold text-[#16326E] shadow-[0_8px_20px_rgba(14,34,80,0.22)] ring-1 ring-[#F0A818]/75 sm:text-[11px]"
          >
            <span className="inline-flex items-center gap-1">
              <Hexagon className="h-3.5 w-3.5 text-[#1B67D1]" aria-hidden="true" />
              Ketuk H3
            </span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="inline-flex items-center gap-1">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#0E4A2E]" aria-hidden="true" />
              What-If 3D
            </span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="inline-flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
              Tanya AI
            </span>
            <button
              type="button"
              onClick={dismissOnboarding}
              className="inline-flex min-h-9 items-center rounded-xl bg-[#16326E] px-2.5 text-[10.5px] font-extrabold text-white hover:bg-[#0E2250] sm:min-h-10 sm:px-3"
            >
              Paham
            </button>
          </div>
        ) : null}

        <WeatherTimelineBar
          open={timelineOpen}
          slots={timelineSlots}
          selectedIndex={timelineIdx}
          locationName={timelineLocation}
          loading={timelineLoading}
          onSelectIndex={setTimelineIdx}
          onOpenFullWeather={() => {
            setTimelineOpen(false);
            setActiveOverlay("cuaca");
          }}
          onClose={() => setTimelineOpen(false)}
        />

        <BottomCtaBar
          mode={mode}
          hexGridActive={layers.hexGrid || layers.whatIf3d}
          extrusionScaleLabel={`3D ×${REGION_SCOPE_META[regionScope].extrusionScale} skala dilebihkan`}
          timelineOpen={timelineOpen}
          timelineRainLabel={
            activeTimelineSlot ? `${activeTimelineSlot.rainMm3h}mm` : undefined
          }
          whatIfOpen={whatIfOpen}
          whatIfImpactedCount={whatIfResult?.impactedCells ?? null}
          aiOpen={aiOpen}
          geminiConfigured={aiStatus?.geminiConfigured ?? null}
          onToggleTimeline={() => {
            setTimelineOpen((prev) => {
              const next = !prev;
              if (next) {
                setMobileFilterOpen(false);
                setLayerMenuOpen(false);
                setSelectedH3Cell(null);
                setWhatIfOpen(false);
                setAiOpen(false);
              }
              return next;
            });
          }}
          onToggleWhatIf={() => {
            setWhatIfOpen((prev) => {
              const next = !prev;
              if (next) {
                setMobileFilterOpen(false);
                setTimelineOpen(false);
                setSelectedH3Cell(null);
                setAiOpen(false);
                setLayerMenuOpen(false);
                setLayers((cur) => ({ ...cur, whatIf3d: true }));
              }
              return next;
            });
          }}
          onToggleAi={() => {
            setAiOpen((prev) => {
              const next = !prev;
              if (next) {
                setMobileFilterOpen(false);
                setTimelineOpen(false);
                setWhatIfOpen(false);
                setLayerMenuOpen(false);
              }
              return next;
            });
          }}
        />
      </div>

      {/* Panel Kenapa Skor Ini? (7 Faktor + Perbandingan 3 Model ML) */}
      {selectedH3Cell && !aiOpen && !whatIfOpen ? (
        <ScoreExplanationSheet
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
        floodCategory={floodCategory}
        params={whatIfParams}
        result={whatIfResult}
        loadingData={loadingScope || !h3ScoresGeoJson}
        mode={mode}
        onChangeRegionScope={(sc) => handleChangeRegionScope(sc)}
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
