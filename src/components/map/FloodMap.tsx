"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Camera, Hexagon } from "lucide-react";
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
  MEDAN_CENTER,
  SUMUT_FIT_BOUNDS,
  SUMUT_MAX_BOUNDS,
} from "@/lib/map/style";
import { ensurePmtilesProtocol } from "@/lib/map/pmtilesProtocol";
import { buildMarkerElement } from "@/lib/map/markerDom";
import {
  PHASE1_PREVIEW_FLOOD_BLOCKS,
  PHASE1_PREVIEW_MARKERS,
} from "@/lib/mockReports";
import type { PublicFloodReport, ReportsFeedResponse } from "@/lib/server/reportsStore";
import { MapControls } from "@/components/map/MapControls";
import type { KelurahanJumpTarget } from "@/components/map/KelurahanQuickJump";
import { BottomCtaBar } from "@/components/map/BottomCtaBar";
import {
  ReportDetailSheet,
  type DetailMarkerItem,
} from "@/components/map/ReportDetailSheet";
import { InsightsModal } from "@/components/map/InsightsModal";
import {
  LayerToggle,
  type MapLayerVisibility,
  type MarkerStatusFilter,
} from "@/components/map/LayerToggle";
import { ReportWizard } from "@/components/report/ReportWizard";
import {
  WeatherTimelineBar,
  type TimelineForecastSlot,
} from "@/components/map/WeatherTimelineBar";
import {
  ScoreExplanationSheet,
  type SelectedH3CellScore,
} from "@/components/map/ScoreExplanationSheet";
import type { LiveScoreContext } from "@/lib/server/scoresData";
import {
  MapOverlayModals,
  type MapOverlayPanel,
} from "@/components/map/MapOverlayModals";
import {
  evaluateBadges,
  readPassportActivity,
  recordBadgeActivity,
} from "@/lib/badges";
import { clusterMarkersForViewport } from "@/lib/map/markerCluster";
import {
  notifyRealtimeReportChange,
  useRealtimeReports,
} from "@/lib/hooks/useRealtimeReports";

function haversineMeters(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const R = 6371000;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

function calcLiveScoreClient(rain3hMm: number, forecast6hMm: number, nearbyReports: number): number {
  const r3 = Math.max(0, Math.min(1, rain3hMm / 30));
  const f6 = Math.max(0, Math.min(1, forecast6hMm / 40));
  const rep = Math.max(0, Math.min(1, nearbyReports / 3));
  return Math.round((0.45 * r3 + 0.35 * f6 + 0.2 * rep) * 1000) / 1000;
}

const EMPTY_FC: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

function formatRelativeMinutes(isoDate: string): string {
  const diffMin = Math.max(1, Math.round((Date.now() - Date.parse(isoDate)) / 60000));
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const hrs = Math.round(diffMin / 60);
  return `${hrs} jam lalu`;
}

function mapLiveReportToMarker(r: PublicFloodReport, order: number): DetailMarkerItem {
  const depth = DEPTH_CLASSES[r.depthClass];
  const isTpl = Boolean(r.isTemplate);
  return {
    id: r.id,
    order,
    title: r.locationLabel,
    subtitleItalic: r.subtitleItalic || depth.label.toLowerCase(),
    kecamatan: r.kecamatanName || "Kota Medan",
    kelurahan: r.kelurahanName || "",
    coordinates: r.centroid,
    kind: r.kind,
    depthClass: r.depthClass,
    lengthM: r.lengthM ?? undefined,
    areaM2: r.areaM2 ?? undefined,
    affectedBuildingsEst: r.affectedBuildingsEst ?? undefined,
    timeAgoLabel: isTpl
      ? `template · ${depth.label.toLowerCase()}`
      : `${depth.label.toLowerCase()} · ${formatRelativeMinutes(r.createdAt)}`,
    status: r.status === "receded" ? "receded" : "active",
    note:
      r.note ||
      `Laporan warga (${formatRelativeMinutes(r.createdAt)}). ${
        r.isLocalPreview ? "Tersimpan pada pratinjau lokal sementara." : "Tersimpan di PostGIS."
      }`,
    photoDataUri: r.thumbUrls[0] || PHASE1_PREVIEW_MARKERS[0].photoDataUri,
    isPreviewSample: isTpl,
    isLiveReport: true,
    confirms: r.confirms,
    recededVotes: r.recededVotes ?? 0,
    photoGeoOk: r.photoGeoOk,
    sourceName: r.sourceName || "Laporan Warga",
    sourceDate: r.sourceDate || formatRelativeMinutes(r.createdAt),
    confidence: r.confidence ?? (r.confirms >= 1 || r.photoGeoOk ? 2 : 1),
    sourceUrl: r.sourceUrl || "",
  };
}

function buildFloodBlocksFromReports(reports: PublicFloodReport[]): GeoJSON.FeatureCollection {
  const liveFeatures: GeoJSON.Feature[] = [];
  for (const r of reports) {
    if (!r.floodPolygon) continue;
    const label =
      r.kind === "line" && r.lengthM
        ? `± ${r.lengthM} m`
        : r.areaM2
          ? `± ${r.areaM2.toLocaleString("id-ID")} m²${
              r.affectedBuildingsEst ? ` · ~${r.affectedBuildingsEst} bgn` : ""
            }`
          : DEPTH_CLASSES[r.depthClass].label;

    liveFeatures.push({
      type: "Feature",
      properties: {
        id: r.id,
        kind: r.kind,
        depth_class: r.depthClass,
        depth_m: r.depthM,
        label,
      },
      geometry: r.floodPolygon,
    });
  }

  // Gunakan blok pratinjau bila belum ada blok laporan warga aktif agar peta 3D tetap informatif.
  if (liveFeatures.length === 0) {
    return PHASE1_PREVIEW_FLOOD_BLOCKS;
  }
  return {
    type: "FeatureCollection",
    features: liveFeatures,
  };
}

const ONBOARDING_STORAGE_KEY = "peta_banjir_medan_onboarding_v1";
const ADM4_CODE_RE = /^12\.\d{2}\.\d{2}\.\d{4}$/;

export function FloodMap() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Map<string, Marker>>(new Map());
  const userMarkerRef = useRef<Marker | null>(null);

  const [mapInstance, setMapInstance] = useState<MapLibreMap | null>(null);
  const [mode, setMode] = useState<"3d" | "2d">("3d");
  const [selectedId, setSelectedId] = useState<string | null>("preview-aur");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [activeOverlay, setActiveOverlay] = useState<MapOverlayPanel>(null);
  const [passportCount, setPassportCount] = useState<number>(0);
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

  const [feed, setFeed] = useState<ReportsFeedResponse>({
    storageMode: "local-preview",
    realtimeAvailable: false,
    lastSyncedAt: "",
    reports: [],
    unionedFloods: EMPTY_FC,
    heatmapPoints: EMPTY_FC,
    hexGrid: EMPTY_FC,
  });

  const [layers, setLayers] = useState<MapLayerVisibility>({
    floodBlocks: true,
    useUnionedBlocks: false,
    heatmap: false,
    hexGrid: false,
  });
  const [markerFilter, setMarkerFilter] = useState<MarkerStatusFilter>("all");

  const [scoreContext, setScoreContext] = useState<LiveScoreContext | null>(null);
  const [h3ScoresGeoJson, setH3ScoresGeoJson] = useState<GeoJSON.FeatureCollection | null>(null);
  const [selectedH3Cell, setSelectedH3Cell] = useState<SelectedH3CellScore | null>(null);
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

  const [mapZoom, setMapZoom] = useState<number>(CAMERA_3D.zoom);

  const allMarkers: DetailMarkerItem[] = useMemo(() => {
    const liveItems = feed.reports.map((r, i) => mapLiveReportToMarker(r, i + 1));
    const merged: DetailMarkerItem[] =
      liveItems.length > 0
        ? liveItems
        : PHASE1_PREVIEW_MARKERS.map((m, i) => ({
            ...m,
            order: i + 1,
            isLiveReport: false,
          }));
    if (markerFilter === "all") return merged;
    return merged.filter((m) => m.status === markerFilter);
  }, [feed.reports, markerFilter]);

  const effectiveSelectedId = useMemo(
    () =>
      allMarkers.some((m) => m.id === selectedId)
        ? selectedId
        : (allMarkers[0]?.id ?? null),
    [allMarkers, selectedId]
  );

  const selectedItem =
    allMarkers.find((m) => m.id === effectiveSelectedId) ?? null;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  const refreshFeed = useCallback(async () => {
    try {
      const resp = await fetch("/api/reports", { cache: "no-store" });
      if (!resp.ok) return;
      const data = (await resp.json()) as ReportsFeedResponse;
      setFeed(data);
    } catch {
      // Tetap gunakan data terakhir bila koneksi sedang terputus
    }
  }, []);

  const { syncState, lastSyncedLabel } = useRealtimeReports({
    storageMode: feed.storageMode,
    onRefresh: refreshFeed,
  });

  // Sinkronkan jumlah cap Paspor & tangani deep-link ?panel=cuaca|paspor|alat (K-2).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const { earnedCount } = evaluateBadges(readPassportActivity());
    const panel = new URLSearchParams(window.location.search).get("panel");
    const dismissedOnboarding =
      window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === "1";
    queueMicrotask(() => {
      setPassportCount(earnedCount);
      if (!dismissedOnboarding) setShowOnboarding(true);
      if (panel === "cuaca" || panel === "paspor" || panel === "alat") {
        setActiveOverlay(panel);
      }
    });
  }, []);

  // Tangani deep-link dari halaman /riwayat (?lat=...&lon=...&label=...) begitu peta siap.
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
        zoom: 15.6,
        pitch: CAMERA_3D.pitch,
        bearing: CAMERA_3D.bearing,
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

  useEffect(() => {
    let cancelled = false;
    fetch("/api/reports", { cache: "no-store" })
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((data: ReportsFeedResponse | null) => {
        if (!cancelled && data) setFeed(data);
      })
      .catch(() => {
        // Tetap gunakan data terakhir bila koneksi sedang terputus
      });

    fetch("/api/weather?summary=1")
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((w: { hasActiveAlert?: boolean; alertHeadline?: string } | null) => {
        if (!cancelled && w?.hasActiveAlert) {
          setNowcastBanner({
            isAlert: true,
            headline: w.alertHeadline || "SIAGA HUJAN LEBAT",
            subline: "NOWCAST BMKG SUMUT",
            href: "/cuaca",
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

    return () => {
      cancelled = true;
    };
  }, []);

  // A-10: Sinkronkan timeline cuaca BMKG secara dinamis mengikuti adm4 lokasi yang dicari pengguna.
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

  // A-09: Lazy-fetch h3_scores_medan.geojson (1,2 MB) HANYA saat toggle Skor H3 diaktifkan.
  useEffect(() => {
    if (!layers.hexGrid || h3ScoresGeoJson) return;
    let cancelled = false;
    fetch("/data/h3_scores_medan.geojson")
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((gj: GeoJSON.FeatureCollection | null) => {
        if (!cancelled && gj?.features?.length) setH3ScoresGeoJson(gj);
      })
      .catch(() => {
        // Fallback ke hex grid lokal jika berkas H3 belum tersedia
      });
    return () => {
      cancelled = true;
    };
  }, [layers.hexGrid, h3ScoresGeoJson]);

  const syncLayerVisibility = useCallback(
    (map: MapLibreMap, targetMode: "3d" | "2d", vis: MapLayerVisibility) => {
      // Jangan blokir dengan map.isStyleLoaded() karena tile vektor terus mengalir saat pan/zoom.
      // Cukup periksa keberadaan layer satu per satu lalu panggil triggerRepaint().
      const setVis = (id: string, show: boolean) => {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, "visibility", show ? "visible" : "none");
        }
      };

      setVis("buildings-3d", targetMode === "3d");
      setVis("buildings-2d", targetMode === "2d");
      setVis("flood-blocks-3d", vis.floodBlocks && targetMode === "3d");
      setVis("flood-blocks-2d-fill", vis.floodBlocks && targetMode === "2d");
      setVis("flood-blocks-2d-outline", vis.floodBlocks && targetMode === "2d");
      setVis("flood-blocks-2d-label", vis.floodBlocks && targetMode === "2d");
      setVis("flood-heatmap", vis.heatmap);
      setVis("flood-hex-fill", vis.hexGrid);
      setVis("flood-hex-outline", vis.hexGrid);
      setVis("flood-hex-selected", vis.hexGrid);
      map.triggerRepaint();
    },
    []
  );

  const fitAllMarkers = useCallback(
    (map: MapLibreMap, targetPitch = 0) => {
      const bounds = new LngLatBounds(SUMUT_FIT_BOUNDS[0], SUMUT_FIT_BOUNDS[1]);
      for (const item of allMarkers) {
        bounds.extend(item.coordinates);
      }
      map.fitBounds(bounds, {
        padding: { top: 84, bottom: 130, left: 32, right: 56 },
        pitch: targetPitch,
        bearing: targetPitch === 0 ? 0 : CAMERA_3D.bearing,
        duration: 650,
        maxZoom: 13.5,
      });
    },
    [allMarkers]
  );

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
        center: MEDAN_CENTER,
        zoom: initialRenderMode === "2d" ? CAMERA_2D.zoom : CAMERA_3D.zoom,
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
      setMapInstance(map);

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

      // Masker inversi tipis semi-transparan di luar Provinsi Sumatera Utara (termasuk Kepulauan Nias).
      // Outer ring mencakup seluruh dunia (-179.9..179.9, -84.9..84.9) agar wilayah luar selalu teredup mulus.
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
            "line-opacity": 0.35,
          },
        },
        "buildings-2d"
      );

      // Layer Heatmap kernel density (historis 2020-2026 + laporan aktif)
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

      // Layer H3 Res-9 Flood Score v1 (0-100, klik untuk "Kenapa Skor Ini?")
      map.addSource("flood-hex-src", {
        type: "geojson",
        data: EMPTY_FC,
      });
      map.addLayer(
        {
          id: "flood-hex-fill",
          type: "fill",
          source: "flood-hex-src",
          layout: { visibility: "none" },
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
            "fill-opacity": 0.54,
          },
        },
        "buildings-2d"
      );
      map.addLayer(
        {
          id: "flood-hex-outline",
          type: "line",
          source: "flood-hex-src",
          layout: { visibility: "none" },
          paint: {
            "line-color": "#16326E",
            "line-width": 0.8,
            "line-opacity": 0.42,
          },
        },
        "buildings-2d"
      );
      map.addLayer(
        {
          id: "flood-hex-selected",
          type: "line",
          source: "flood-hex-src",
          layout: { visibility: "none" },
          filter: ["==", ["get", "h3"], ""],
          paint: {
            "line-color": "#F0A818",
            "line-width": 3,
            "line-opacity": 0.95,
          },
        },
        "buildings-2d"
      );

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
        const clickLon = e.lngLat.lng;
        const clickLat = e.lngLat.lat;
        const nearbyReports = (ctx?.activeReports ?? []).filter(
          (r) => haversineMeters(clickLon, clickLat, r.lon, r.lat) <= 500
        ).length;
        const liveScore01 = calcLiveScoreClient(
          ctx?.liveRain3hMm ?? 0,
          ctx?.liveForecast6hMm ?? 0,
          nearbyReports
        );
        const baseScore100 = Number(props.score ?? 0);
        const finalScore100 =
          Math.round(Math.min(100, Math.max(0, baseScore100 * (1 + 0.8 * liveScore01))) * 10) / 10;

        if (map.getLayer("flood-hex-selected")) {
          map.setFilter("flood-hex-selected", ["==", ["get", "h3"], props.h3]);
        }

        setSheetOpen(false);
        setLayerMenuOpen(false);
        recordBadgeActivity({ type: "score_inspected" });
        setSelectedH3Cell({
          h3: props.h3,
          kelCode: String(props.kel_code ?? ""),
          kel: String(props.kel ?? "Medan"),
          kec: String(props.kec ?? "Kota Medan"),
          baseScore100,
          finalScore100,
          staticScore01: Number(props.static ?? 0),
          historyScore01: Number(props.history ?? 0),
          liveScore01,
          nearbyActiveReports: nearbyReports,
          factors: {
            rendahRelatif: Number(props.f_low ?? 0),
            dekatSungai: Number(props.f_riv ?? 0),
            padatBangunan: Number(props.f_urb ?? 0),
            datar: Number(props.f_flt ?? 0),
            kerapatanHistoris: Number(props.f_hst ?? 0),
          },
          contributions: {
            rendahRelatif: Number(props.c_low ?? 0),
            dekatSungai: Number(props.c_riv ?? 0),
            padatBangunan: Number(props.c_urb ?? 0),
            datar: Number(props.c_flt ?? 0),
            kerapatanHistoris: Number(props.c_hst ?? 0),
          },
          phys: {
            elevationM: Number(props.elev_m ?? 0),
            handM: Number(props.hand_m ?? 0),
            distRiverM: Number(props.dist_m ?? 0),
            slopePct: Number(props.slope ?? 0),
            kelEventsTotal: Number(props.ev_cnt ?? 0),
          },
        });
      });

      // Layer Blok Biru 3D & 2D (live laporan + gabungan union)
      map.addSource("flood-blocks-src", {
        type: "geojson",
        data: PHASE1_PREVIEW_FLOOD_BLOCKS,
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
        id: "flood-blocks-3d",
        type: "fill-extrusion",
        source: "flood-blocks-src",
        layout: { visibility: "visible" },
        paint: {
          "fill-extrusion-color": depthColorExpr as string,
          "fill-extrusion-height": [
            "*",
            ["coalesce", ["get", "depth_m"], 0.45],
            DEFAULT_VERTICAL_EXAGGERATION,
          ],
          "fill-extrusion-base": 0,
          "fill-extrusion-opacity": 0.8,
        },
      });

      map.addLayer({
        id: "flood-blocks-2d-fill",
        type: "fill",
        source: "flood-blocks-src",
        layout: { visibility: "none" },
        paint: {
          "fill-color": depthColorExpr as string,
          "fill-opacity": 0.56,
        },
      });

      map.addLayer({
        id: "flood-blocks-2d-outline",
        type: "line",
        source: "flood-blocks-src",
        layout: { visibility: "none" },
        paint: {
          "line-color": "#0B2E9E",
          "line-width": 2,
        },
      });

      map.addLayer({
        id: "flood-blocks-2d-label",
        type: "symbol",
        source: "flood-blocks-src",
        layout: {
          visibility: "none",
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 11,
        },
        paint: {
          "text-color": "#0B2E9E",
          "text-halo-color": "#FFFFFF",
          "text-halo-width": 2,
        },
      });

      // Terapkan status layer terkini segera setelah seluruh layer selesai dipasang
      syncLayerVisibility(map, modeRef.current, layersRef.current);

      // A-09: Monitor frame rate awal WebGL bila mode 3D aktif; fallback otomatis ke 2D bila sangat lambat (<8 FPS).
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

    map.on("zoomend", () => {
      setMapZoom(Math.round(map.getZoom() * 2) / 2);
    });

    map.on("click", (e) => {
      const hexHits =
        map.getLayer("flood-hex-fill") &&
        map.getLayoutProperty("flood-hex-fill", "visibility") === "visible"
          ? map.queryRenderedFeatures(e.point, { layers: ["flood-hex-fill"] })
          : [];
      if (hexHits.length === 0) {
        setSheetOpen(false);
        setSelectedH3Cell(null);
        if (map.getLayer("flood-hex-selected")) {
          map.setFilter("flood-hex-selected", ["==", ["get", "h3"], ""]);
        }
      }
    });

    const markersStore = markersRef.current;
    return () => {
      if (perfRafId !== null) window.cancelAnimationFrame(perfRafId);
      markersStore.forEach((m) => m.remove());
      markersStore.clear();
      userMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
      setMapInstance(null);
    };
  }, [reloadNonce, showToast, syncLayerVisibility]);

  // Sinkronkan sumber GeoJSON & visibilitas layer saat feed, mode, atau toggle layer berubah
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mapStatus !== "ready") return;

    const blocksSource = map.getSource("flood-blocks-src") as GeoJSONSource | undefined;
    if (blocksSource) {
      const data =
        layers.useUnionedBlocks && feed.unionedFloods.features.length > 0
          ? feed.unionedFloods
          : buildFloodBlocksFromReports(feed.reports);
      blocksSource.setData(data);
    }

    const heatSource = map.getSource("flood-heatmap-src") as GeoJSONSource | undefined;
    if (heatSource) heatSource.setData(feed.heatmapPoints);

    const hexSource = map.getSource("flood-hex-src") as GeoJSONSource | undefined;
    if (hexSource) {
      hexSource.setData(h3ScoresGeoJson ?? feed.hexGrid);
    }

    // Perbarui warna layer H3 dinamis mengikuti slot hujan pada Timeline Cuaca bila sedang dibuka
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
  }, [feed, h3ScoresGeoJson, layers, mapStatus, mode, syncLayerVisibility, timelineIdx, timelineOpen, timelineSlots]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && sheetOpen && !wizardOpen) {
        setSheetOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sheetOpen, wizardOpen]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current.clear();

    // Sembunyikan marker sementara saat pengguna menggambar lokasi agar peta bersih
    if (wizardOpen) return;

    const entries = clusterMarkersForViewport(allMarkers, mapZoom);
    const orderedSingles = entries
      .filter((e): e is { type: "single"; item: DetailMarkerItem } => e.type === "single")
      .sort((a, b) =>
        a.item.id === effectiveSelectedId ? 1 : b.item.id === effectiveSelectedId ? -1 : a.item.order - b.item.order
      );
    const clusters = entries.filter((e) => e.type === "cluster");

    for (const cl of clusters) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("aria-label", `Kelompok ${cl.count} titik banjir, ketuk untuk memperbesar`);
      btn.style.cssText =
        "display:flex;align-items:center;justify-content:center;min-width:40px;height:40px;padding:0 10px;border-radius:9999px;background:#16326E;color:#FCD34D;font-weight:900;font-size:13px;border:2.5px solid #FFFFFF;box-shadow:0 6px 16px rgba(14,34,80,0.35);cursor:pointer;";
      btn.textContent = `${cl.count}`;
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        map.easeTo({ center: cl.coordinates, zoom: Math.min(16, map.getZoom() + 2), duration: 450 });
      });
      const marker = new Marker({ element: btn, anchor: "center" })
        .setLngLat(cl.coordinates)
        .addTo(map);
      markersRef.current.set(cl.id, marker);
    }

    for (const entry of orderedSingles) {
      const item = entry.item;
      const isSelected = item.id === effectiveSelectedId;
      const el = buildMarkerElement(item, isSelected, () => {
        setSelectedId(item.id);
        setSheetOpen(true);
        setLayerMenuOpen(false);
        setSelectedH3Cell(null);
        map.easeTo({
          center: item.coordinates,
          duration: 500,
          offset: window.innerWidth >= 768 ? [-140, 0] : [0, -60],
        });
      });
      el.style.zIndex = isSelected ? "25" : "10";

      const marker = new Marker({
        element: el,
        anchor: "bottom",
        pitchAlignment: "viewport",
        rotationAlignment: "viewport",
      })
        .setLngLat(item.coordinates)
        .addTo(map);

      markersRef.current.set(item.id, marker);
    }
  }, [allMarkers, effectiveSelectedId, mapZoom, wizardOpen]);

  const handleToggleMode = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const nextMode: "3d" | "2d" = mode === "3d" ? "2d" : "3d";
    setMode(nextMode);
    syncLayerVisibility(map, nextMode, layers);

    if (nextMode === "2d") {
      fitAllMarkers(map, CAMERA_2D.pitch);
    } else {
      const targetCenter = selectedItem?.coordinates ?? MEDAN_CENTER;
      map.easeTo({
        center: targetCenter,
        zoom: CAMERA_3D.zoom,
        pitch: CAMERA_3D.pitch,
        bearing: CAMERA_3D.bearing,
        duration: 600,
      });
    }
  }, [fitAllMarkers, layers, mode, selectedItem, syncLayerVisibility]);

  const handleFitAll = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    fitAllMarkers(map, mode === "3d" ? 45 : 0);
  }, [fitAllMarkers, mode]);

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
        dot.className =
          "h-4 w-4 rounded-full bg-[#1E6FE0] ring-4 ring-white shadow-md";
        userMarkerRef.current = new Marker({ element: dot })
          .setLngLat(coords)
          .addTo(map);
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

  const handleFocus3D = useCallback(
    (item: DetailMarkerItem) => {
      const map = mapRef.current;
      if (!map) return;
      setMode("3d");
      syncLayerVisibility(map, "3d", layers);
      map.easeTo({
        center: item.coordinates,
        zoom: 15.6,
        pitch: CAMERA_3D.pitch,
        bearing: CAMERA_3D.bearing,
        duration: 600,
      });
    },
    [layers, syncLayerVisibility]
  );

  const handleReportSubmitted = useCallback(
    (created: PublicFloodReport, storageMode: "supabase" | "local-preview") => {
      refreshFeed();
      notifyRealtimeReportChange();
      setSelectedId(created.id);
      setSheetOpen(true);
      setMode("3d");

      const { earnedCount } = recordBadgeActivity({
        type: "report_submitted",
        kind: created.kind,
      });
      setPassportCount(earnedCount);

      const map = mapRef.current;
      if (
        map &&
        Array.isArray(created.centroid) &&
        created.centroid.length === 2 &&
        Number.isFinite(created.centroid[0]) &&
        Number.isFinite(created.centroid[1])
      ) {
        syncLayerVisibility(map, "3d", layers);
        map.easeTo({
          center: created.centroid,
          zoom: 15.8,
          pitch: CAMERA_3D.pitch,
          bearing: CAMERA_3D.bearing,
          duration: 650,
        });
      }

      showToast(
        storageMode === "supabase"
          ? "Laporan terkirim dan tampil sebagai blok 3D di peta."
          : "Laporan aktif di pratinjau lokal (jalankan migrasi SQL Supabase untuk simpan permanen)."
      );
    },
    [layers, refreshFeed, showToast, syncLayerVisibility]
  );

  const handleVoteUpdated = useCallback(
    (
      reportId: string,
      patch: { status?: "active" | "receded"; confirms?: number; recededVotes?: number }
    ) => {
      const { earnedCount } = recordBadgeActivity({ type: "vote_cast" });
      setPassportCount(earnedCount);
      notifyRealtimeReportChange();
      setFeed((prev) => ({
        ...prev,
        reports: prev.reports.map((r) =>
          r.id === reportId
            ? {
                ...r,
                status: patch.status ?? r.status,
                confirms: patch.confirms ?? r.confirms,
                recededVotes: patch.recededVotes ?? r.recededVotes,
              }
            : r
        ),
      }));
    },
    []
  );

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
        showToast("Skor Kerawanan H3 (2.269 sel Medan) aktif. Ketuk sel untuk rincian.");
      } else if (!prev.heatmap && next.heatmap) {
        showToast("Heatmap riwayat & laporan banjir aktif.");
      }
    },
    [showToast, syncLayerVisibility]
  );

  const handleJumpKelurahan = useCallback(
    (target: KelurahanJumpTarget) => {
      const map = mapRef.current;
      if (!map) return;
      const targetZoom = target.zoom ?? 15.2;
      map.flyTo({
        center: target.coordinates,
        zoom: targetZoom,
        pitch: modeRef.current === "3d" && targetZoom >= 13.5 ? CAMERA_3D.pitch : 0,
        duration: 750,
      });
      if (target.adm4 && ADM4_CODE_RE.test(target.adm4)) {
        setSelectedAdm4(target.adm4);
      }
      showToast(`Fokus ke ${target.name} (${target.kecamatan}).`);
    },
    [showToast]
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

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#BBD6F0]">
      {/* Isolasi stacking context agar marker peta tidak pernah menutupi kontrol melayang. */}
      <div
        ref={containerRef}
        className="isolate relative z-0 h-full w-full"
        aria-label="Peta interaktif 3D/2D banjir Kota Medan"
      />

      {mapStatus === "loading" ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-20 z-30 flex justify-center px-4"
        >
          <div className="rounded-full bg-white/95 px-4 py-1.5 text-xs font-semibold text-[#1E3A8A] shadow-md ring-1 ring-[#1E3A8A]/15">
            Memuat peta 3D Kota Medan...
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

      {!wizardOpen ? (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-4 md:left-[84px] lg:left-[216px]">
          <MapControls
            onJumpKelurahan={handleJumpKelurahan}
            passportEarnedCount={passportCount}
            onOpenPassport={() => {
              setSheetOpen(false);
              setLayerMenuOpen(false);
              setActiveOverlay("paspor");
            }}
            onOpenWeather={() => {
              setSheetOpen(false);
              setLayerMenuOpen(false);
              setActiveOverlay("cuaca");
            }}
            alertBanner={nowcastBanner}
          />

          <LayerToggle
            mode={mode}
            layers={layers}
            markerFilter={markerFilter}
            onChange={handleLayersChange}
            onChangeMarkerFilter={setMarkerFilter}
            onToggleMode={handleToggleMode}
            onLocateUser={handleLocateUser}
            onFitAll={handleFitAll}
            onOpenInsights={() => setInsightsOpen(true)}
            onOpenTools={() => {
              setLayerMenuOpen(false);
              setActiveOverlay("alat");
            }}
            locating={locating}
            liveReportCount={feed.reports.length}
            historicalCount={feed.heatmapPoints.features.length}
            syncState={syncState}
            lastSyncedLabel={lastSyncedLabel}
            open={layerMenuOpen}
            onOpenChange={(nextOpen) => {
              setLayerMenuOpen(nextOpen);
              if (nextOpen) {
                setSheetOpen(false);
                setSelectedH3Cell(null);
              }
            }}
          />
        </div>
      ) : null}

      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4 md:left-[84px] lg:left-[216px]">
          <div className="rounded-full bg-[#16326E] px-4 py-1.5 text-center text-xs font-semibold text-white shadow-lg">
            {toast}
          </div>
        </div>
      ) : null}

      {/* Empty state saat filter status Aktif/Surut menghasilkan 0 titik di peta */}
      {!wizardOpen && mapStatus === "ready" && markerFilter !== "all" && allMarkers.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-24 z-20 flex justify-center px-4 md:left-[84px] lg:left-[216px]"
        >
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-white/97 px-4 py-2.5 text-xs text-slate-800 shadow-[0_10px_24px_rgba(14,34,80,0.22)] ring-1 ring-[#16326E]/15">
            <span className="font-semibold">
              {markerFilter === "receded"
                ? "Belum ada titik berstatus Surut saat ini."
                : "Belum ada titik berstatus Aktif saat ini."}
            </span>
            <button
              type="button"
              onClick={() => setMarkerFilter("all")}
              className="inline-flex min-h-11 items-center rounded-xl bg-[#16326E] px-3 text-xs font-bold text-white hover:bg-[#0f2454]"
            >
              Tampilkan Semua Titik
            </button>
          </div>
        </div>
      ) : null}

      {sheetOpen && selectedItem && !wizardOpen ? (
        <>
          <div className="pointer-events-none fixed inset-x-0 bottom-[74px] z-30 flex justify-center px-2.5 md:hidden">
            <ReportDetailSheet
              item={selectedItem}
              mode={mode}
              onClose={() => setSheetOpen(false)}
              onFocus3D={handleFocus3D}
              onVoteUpdated={handleVoteUpdated}
            />
          </div>

          <div className="pointer-events-none fixed bottom-4 right-4 z-30 hidden md:flex md:flex-col md:items-end">
            <ReportDetailSheet
              item={selectedItem}
              mode={mode}
              onClose={() => setSheetOpen(false)}
              onFocus3D={handleFocus3D}
              onVoteUpdated={handleVoteUpdated}
            />
          </div>
        </>
      ) : null}

      {!wizardOpen ? (
        <div
          className={`pointer-events-none fixed inset-x-0 bottom-[76px] z-20 flex flex-col items-center gap-2 px-3 md:bottom-4 md:left-[84px] lg:left-[216px] ${
            (sheetOpen && selectedItem) || selectedH3Cell
              ? "hidden md:flex md:pr-[380px]"
              : "flex"
          }`}
        >
          {/* A-10: Strip onboarding 1x kunjungan pertama (3 ikon, <=15 kata, 1 tap tutup) */}
          {showOnboarding && !timelineOpen ? (
            <div
              role="region"
              aria-label="Panduan singkat Peta Banjir Medan"
              className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-[#FFFDF8] px-3 py-1.5 text-[11px] font-bold text-[#16326E] shadow-[0_8px_20px_rgba(14,34,80,0.22)] ring-1 ring-[#F0A818]/75"
            >
              <span className="inline-flex items-center gap-1">
                <Box className="h-3.5 w-3.5 text-[#1B67D1]" aria-hidden="true" />
                Lihat 3D
              </span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="inline-flex items-center gap-1">
                <Hexagon className="h-3.5 w-3.5 text-[#0E4A2E]" aria-hidden="true" />
                Cek Skor H3
              </span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="inline-flex items-center gap-1">
                <Camera className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                Lapor Berfoto
              </span>
              <button
                type="button"
                onClick={dismissOnboarding}
                className="inline-flex min-h-11 items-center rounded-xl bg-[#16326E] px-3 text-[11px] font-extrabold text-white hover:bg-[#0E2250]"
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
            hexGridActive={layers.hexGrid}
            timelineOpen={timelineOpen}
            timelineRainLabel={
              activeTimelineSlot ? `${activeTimelineSlot.rainMm3h}mm` : undefined
            }
            onToggleTimeline={() => setTimelineOpen((v) => !v)}
            onOpenReport={() => {
              setSheetOpen(false);
              setTimelineOpen(false);
              setWizardOpen(true);
            }}
          />
        </div>
      ) : null}

      {!wizardOpen && selectedH3Cell ? (
        <ScoreExplanationSheet
          cell={selectedH3Cell}
          metrics={scoreContext?.metrics ?? null}
          liveRain3hMm={scoreContext?.liveRain3hMm ?? 0}
          liveForecast6hMm={scoreContext?.liveForecast6hMm ?? 0}
          onClose={() => {
            setSelectedH3Cell(null);
            const map = mapRef.current;
            if (map && map.getLayer("flood-hex-selected")) {
              map.setFilter("flood-hex-selected", ["==", ["get", "h3"], ""]);
            }
          }}
        />
      ) : null}

      <InsightsModal
        open={insightsOpen}
        onClose={() => setInsightsOpen(false)}
      />

      <ReportWizard
        open={wizardOpen}
        map={mapInstance}
        onClose={() => setWizardOpen(false)}
        onSubmitted={handleReportSubmitted}
      />

      <MapOverlayModals
        activePanel={activeOverlay}
        adm4Code={selectedAdm4}
        onClose={() => {
          setActiveOverlay(null);
          setPassportCount(evaluateBadges(readPassportActivity()).earnedCount);
        }}
      />
    </div>
  );
}
