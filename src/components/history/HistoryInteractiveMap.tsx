"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { type GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import {
  Compass,
  Filter,
  Layers,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import { ensurePmtilesProtocol } from "@/lib/map/pmtilesProtocol";
import {
  createMedanPastelStyle,
  MEDAN_BOUNDS,
  SUMUT_FIT_BOUNDS,
  SUMUT_MAX_BOUNDS,
} from "@/lib/map/style";
import type { FloodEventRecord } from "@/lib/server/historyData";
import { SourceChip } from "@/components/layout/SourceChip";

export interface HistoryInteractiveMapProps {
  kabkotaCounts: Record<string, number>;
  kecCounts: Record<string, number>;
  kelCounts: Record<string, number>;
  events: FloodEventRecord[];
  years: number[];
  activeYear: string;
  activeKabKota: string;
  onChangeYear: (year: string) => void;
  onSelectAreaFilter?: (
    level: "kabkota" | "kecamatan" | "kelurahan",
    code: string
  ) => void;
  focusedEventId?: string | null;
  onClearFocusedEvent?: () => void;
  tall?: boolean;
}

interface AdminFeatureCollection extends GeoJSON.FeatureCollection {
  features: (GeoJSON.Feature & {
    properties: {
      code: string;
      name: string;
      short_name?: string;
      level: "kabkota" | "kecamatan" | "kelurahan";
      parent_code?: string | null;
      count?: number;
    };
  })[];
}

type MapDisplayMode = "hybrid" | "points" | "choropleth";

const CAUSE_COLORS: Record<string, string> = {
  "luapan sungai": "#16326E",
  rob: "#0E7490",
  drainase: "#D97706",
  "hujan lebat": "#1B67D1",
  bandang: "#B91C1C",
  lainnya: "#475569",
};

function getCauseColor(cause: string, origin: "history" | "report"): string {
  if (origin === "report") return "#DC2626";
  return CAUSE_COLORS[cause.toLowerCase()] ?? "#16326E";
}

export function HistoryInteractiveMap({
  kabkotaCounts,
  kecCounts,
  kelCounts,
  events,
  years,
  activeYear,
  activeKabKota,
  onChangeYear,
  onSelectAreaFilter,
  focusedEventId,
  onClearFocusedEvent,
  tall = false,
}: HistoryInteractiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const rawAdminRef = useRef<AdminFeatureCollection | null>(null);
  const rawKabKotaRef = useRef<AdminFeatureCollection | null>(null);

  const [displayMode, setDisplayMode] = useState<MapDisplayMode>("hybrid");
  const [level, setLevel] = useState<"kabkota" | "kecamatan" | "kelurahan">(
    activeKabKota === "12.71" ? "kecamatan" : "kabkota"
  );
  const [selectedArea, setSelectedArea] = useState<{
    code: string;
    name: string;
    count: number;
    level: "kabkota" | "kecamatan" | "kelurahan";
  } | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const sortedYearsAsc = useMemo(
    () => [...years].sort((a, b) => a - b),
    [years]
  );

  const eventsWithCoords = useMemo(
    () =>
      events.filter(
        (ev) =>
          typeof ev.lon === "number" &&
          typeof ev.lat === "number" &&
          Number.isFinite(ev.lon) &&
          Number.isFinite(ev.lat)
      ),
    [events]
  );

  const eventsById = useMemo(
    () => new Map(eventsWithCoords.map((ev) => [ev.id, ev])),
    [eventsWithCoords]
  );

  const eventsByIdRef = useRef(eventsById);
  useEffect(() => {
    eventsByIdRef.current = eventsById;
  }, [eventsById]);

  const activeSelectedId = focusedEventId ?? selectedEventId;
  const selectedEvent = activeSelectedId
    ? eventsById.get(activeSelectedId) ?? null
    : null;

  // Pemutar tahun riwayat (2020 -> 2026) agar pola perubahan wilayah terlihat hidup.
  useEffect(() => {
    if (!playing || sortedYearsAsc.length === 0) return;
    const timer = window.setInterval(() => {
      const idx = sortedYearsAsc.findIndex((y) => String(y) === activeYear);
      const nextIdx = idx < 0 || idx >= sortedYearsAsc.length - 1 ? 0 : idx + 1;
      onChangeYear(String(sortedYearsAsc[nextIdx]));
    }, 1800);
    return () => window.clearInterval(timer);
  }, [playing, sortedYearsAsc, activeYear, onChangeYear]);

  // Inisialisasi MapLibre memakai basemap vektor gratis OpenFreeMap (jalan, sungai, bangunan 2D Medan).
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    ensurePmtilesProtocol();

    const map = new MapLibreMap({
      container: containerRef.current,
      style: createMedanPastelStyle("2d"),
      bounds: activeKabKota === "12.71" ? MEDAN_BOUNDS : SUMUT_FIT_BOUNDS,
      fitBoundsOptions: { padding: 14 },
      maxBounds: SUMUT_MAX_BOUNDS,
      minZoom: 4.6,
      maxZoom: 16.5,
      attributionControl: false,
    });

    mapRef.current = map;

    map.on("load", async () => {
      try {
        const [medanResp, sumutResp] = await Promise.all([
          fetch("/data/admin_areas.geojson"),
          fetch("/data/sumut_kabkota.geojson"),
        ]);
        const gj = (await medanResp.json()) as AdminFeatureCollection;
        const sumutGj = (await sumutResp.json()) as AdminFeatureCollection;
        rawAdminRef.current = gj;
        rawKabKotaRef.current = sumutGj;

        // Masker inversi putih bersih di luar Provinsi Sumatera Utara (termasuk Kepulauan Nias)
        map.addSource("history-sumut-mask", {
          type: "geojson",
          data: "/data/sumut_mask.geojson",
        });
        map.addLayer({
          id: "history-outside-mask",
          type: "fill",
          source: "history-sumut-mask",
          filter: ["==", ["get", "role"], "outside-mask"],
          paint: {
            "fill-color": "#FFFFFF",
            "fill-opacity": 1,
          },
        });
        map.addLayer({
          id: "history-province-outline",
          type: "line",
          source: "history-sumut-mask",
          filter: ["==", ["get", "role"], "province-outline"],
          paint: {
            "line-color": "#16326E",
            "line-width": 1.6,
            "line-opacity": 0.45,
          },
        });

        map.addSource("history-choropleth-src", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });

        map.addLayer({
          id: "history-choropleth-fill",
          type: "fill",
          source: "history-choropleth-src",
          paint: {
            "fill-color": [
              "step",
              ["coalesce", ["get", "count"], 0],
              "rgba(250, 248, 243, 0.08)",
              1,
              "#A6E3FA",
              2,
              "#49ACEF",
              4,
              "#1B67D1",
              7,
              "#0D2C87",
            ],
            "fill-opacity": 0.46,
          },
        });

        map.addLayer({
          id: "history-choropleth-line",
          type: "line",
          source: "history-choropleth-src",
          paint: {
            "line-color": "#16326E",
            "line-width": 1.1,
            "line-opacity": 0.45,
          },
        });

        map.addSource("history-events-src", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });

        map.addLayer({
          id: "history-events-halo",
          type: "circle",
          source: "history-events-src",
          paint: {
            "circle-radius": [
              "interpolate",
              ["linear"],
              ["zoom"],
              10,
              6.5,
              14,
              10,
            ],
            "circle-color": "#FFFFFF",
            "circle-opacity": 0.92,
          },
        });

        map.addLayer({
          id: "history-events-dot",
          type: "circle",
          source: "history-events-src",
          paint: {
            "circle-radius": [
              "interpolate",
              ["linear"],
              ["zoom"],
              10,
              4.6,
              14,
              7.5,
            ],
            "circle-color": ["get", "color"],
            "circle-stroke-width": 1.2,
            "circle-stroke-color": "#0E2250",
          },
        });

        map.addLayer({
          id: "history-events-selected",
          type: "circle",
          source: "history-events-src",
          filter: ["==", ["get", "id"], ""],
          paint: {
            "circle-radius": 13,
            "circle-color": "rgba(240, 168, 24, 0.28)",
            "circle-stroke-width": 3,
            "circle-stroke-color": "#F0A818",
          },
        });

        map.on("click", "history-events-dot", (e) => {
          const feat = e.features?.[0];
          const id = feat?.properties?.id ? String(feat.properties.id) : null;
          if (!id) return;
          setSelectedArea(null);
          setSelectedEventId(id);
          const ev = eventsByIdRef.current.get(id);
          if (ev && typeof ev.lon === "number" && typeof ev.lat === "number") {
            map.flyTo({
              center: [ev.lon, ev.lat],
              zoom: Math.max(map.getZoom(), 13.8),
              duration: 500,
            });
          }
        });

        map.on("click", "history-choropleth-fill", (e) => {
          // Utamakan klik titik kejadian bila keduanya bertumpuk.
          const hitPoints = map.queryRenderedFeatures(e.point, {
            layers: ["history-events-dot"],
          });
          if (hitPoints.length > 0) return;

          const feat = e.features?.[0];
          if (!feat?.properties) return;
          setSelectedEventId(null);
          onClearFocusedEvent?.();
          const rawLvl = String(feat.properties.level);
          setSelectedArea({
            code: String(feat.properties.code),
            name: String(feat.properties.short_name || feat.properties.name),
            count: Number(feat.properties.count ?? 0),
            level:
              rawLvl === "kelurahan"
                ? "kelurahan"
                : rawLvl === "kecamatan"
                  ? "kecamatan"
                  : "kabkota",
          });
        });

        for (const lyr of ["history-events-dot", "history-choropleth-fill"]) {
          map.on("mouseenter", lyr, () => {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", lyr, () => {
            map.getCanvas().style.cursor = "";
          });
        }

        setMapReady(true);
      } catch {
        setMapReady(false);
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [activeKabKota, onClearFocusedEvent]);

  // Resize otomatis ketika tinggi peta berubah (mode Semua vs Peta Langsung).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = window.setTimeout(() => map.resize(), 120);
    return () => window.clearTimeout(t);
  }, [tall]);

  // Sinkronisasi data koroplet (33 Kab/Kota Sumut / 21 Kec Medan / 151 Kel Medan) + titik kejadian ke MapLibre.
  useEffect(() => {
    const map = mapRef.current;
    const rawMedan = rawAdminRef.current;
    const rawSumut = rawKabKotaRef.current;
    if (!map || !rawMedan || !rawSumut || !mapReady) return;

    const countsMap =
      level === "kabkota"
        ? kabkotaCounts
        : level === "kecamatan"
          ? kecCounts
          : kelCounts;
    const sourceFeatures =
      level === "kabkota"
        ? rawSumut.features
        : rawMedan.features.filter((f) => f.properties.level === level);

    const areaFeatures = sourceFeatures
      .filter((f) => Boolean(f.geometry))
      .map((f) => ({
        ...f,
        properties: {
          ...f.properties,
          count: countsMap[f.properties.code] ?? 0,
        },
      }));

    const choroSrc = map.getSource("history-choropleth-src") as
      | GeoJSONSource
      | undefined;
    choroSrc?.setData({
      type: "FeatureCollection",
      features: areaFeatures,
    });

    const eventFeatures: GeoJSON.Feature[] = eventsWithCoords.map((ev) => ({
      type: "Feature",
      properties: {
        id: ev.id,
        color: getCauseColor(ev.cause, ev.origin),
        label: ev.locationLabel,
      },
      geometry: {
        type: "Point",
        coordinates: [ev.lon as number, ev.lat as number],
      },
    }));

    const evSrc = map.getSource("history-events-src") as
      | GeoJSONSource
      | undefined;
    evSrc?.setData({
      type: "FeatureCollection",
      features: eventFeatures,
    });

    map.triggerRepaint();
  }, [kabkotaCounts, kecCounts, kelCounts, level, eventsWithCoords, mapReady]);

  // Sinkronisasi visibilitas layer (Gabungan / Titik Saja / Koroplet).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const showChoro = displayMode !== "points";
    const showPoints = displayMode !== "choropleth";

    if (map.getLayer("history-choropleth-fill")) {
      map.setLayoutProperty(
        "history-choropleth-fill",
        "visibility",
        showChoro ? "visible" : "none"
      );
      map.setPaintProperty(
        "history-choropleth-fill",
        "fill-opacity",
        displayMode === "choropleth" ? 0.78 : 0.44
      );
    }
    if (map.getLayer("history-choropleth-line")) {
      map.setLayoutProperty(
        "history-choropleth-line",
        "visibility",
        showChoro ? "visible" : "none"
      );
    }
    for (const id of [
      "history-events-halo",
      "history-events-dot",
      "history-events-selected",
    ]) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, "visibility", showPoints ? "visible" : "none");
      }
    }
    map.triggerRepaint();
  }, [displayMode, mapReady]);

  // Highlight + flyTo ketika pengguna memilih titik dari daftar linimasa atau klik di peta.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const targetId = activeSelectedId ?? "";
    if (map.getLayer("history-events-selected")) {
      map.setFilter("history-events-selected", ["==", ["get", "id"], targetId]);
    }

    if (focusedEventId) {
      const ev = eventsById.get(focusedEventId);
      if (ev && typeof ev.lon === "number" && typeof ev.lat === "number") {
        map.flyTo({
          center: [ev.lon, ev.lat],
          zoom: 14.5,
          duration: 650,
        });
      }
    }
  }, [activeSelectedId, focusedEventId, eventsById, mapReady]);

  function handleResetView() {
    const map = mapRef.current;
    if (!map) return;
    map.fitBounds(level === "kabkota" ? SUMUT_FIT_BOUNDS : MEDAN_BOUNDS, {
      padding: 24,
      duration: 550,
    });
  }

  function handleLevelSwitch(nextLvl: "kabkota" | "kecamatan" | "kelurahan") {
    setLevel(nextLvl);
    setSelectedArea(null);
    const map = mapRef.current;
    if (!map) return;
    map.fitBounds(nextLvl === "kabkota" ? SUMUT_FIT_BOUNDS : MEDAN_BOUNDS, {
      padding: 24,
      duration: 600,
    });
  }

  return (
    <section
      id="peta-riwayat"
      aria-label="Peta riwayat banjir langsung Kota Medan"
      className="min-w-0 overflow-hidden rounded-2xl border border-[#16326E]/12 bg-white p-3.5 shadow-xs sm:p-4"
    >
      {/* Baris judul + switcher mode tampilan */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-editorial flex items-center gap-2 text-lg font-bold text-[#16326E]">
            <Layers className="h-4 w-4 text-[#1B67D1]" aria-hidden="true" />
            <span>Peta Riwayat Banjir Langsung</span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Menampilkan {eventsWithCoords.length} titik kejadian banjir se-Sumatera Utara. Ketuk titik untuk detail atau wilayah untuk menyaring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label="Mode lapisan peta riwayat"
            className="inline-flex rounded-xl bg-[#EEF4FB] p-1"
          >
            {(
              [
                { id: "hybrid", label: "Gabungan" },
                { id: "points", label: "Titik" },
                { id: "choropleth", label: "Koroplet" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={displayMode === opt.id}
                onClick={() => setDisplayMode(opt.id)}
                className={`min-h-9 rounded-lg px-2.5 text-[11px] font-bold transition ${
                  displayMode === opt.id
                    ? "bg-[#16326E] text-white shadow-xs"
                    : "text-[#16326E] hover:bg-white/70"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {displayMode !== "points" ? (
            <div
              role="radiogroup"
              aria-label="Tingkat wilayah koroplet"
              className="inline-flex rounded-xl bg-[#FAF8F3] p-1 ring-1 ring-[#16326E]/12"
            >
              {(
                [
                  { id: "kabkota", label: "33 Kab/Kota" },
                  { id: "kecamatan", label: "21 Kec Medan" },
                  { id: "kelurahan", label: "151 Kel Medan" },
                ] as const
              ).map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  role="radio"
                  aria-checked={level === lvl.id}
                  onClick={() => handleLevelSwitch(lvl.id)}
                  className={`min-h-9 rounded-lg px-2 text-[11px] font-bold transition ${
                    level === lvl.id
                      ? "bg-[#0E4A2E] text-white"
                      : "text-[#0E4A2E] hover:bg-white"
                  }`}
                >
                  {lvl.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {/* Bilah Pemutar Tahun Riwayat (2020–2026) memakai flex-wrap agar nol scrollbar dan nol terpotong di semua layar */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
            playing
              ? "bg-[#F0A818] text-[#0E2250]"
              : "bg-[#16326E] text-white hover:bg-[#0e2250]"
          }`}
        >
          {playing ? (
            <>
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Jeda</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Putar Tahun</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            onChangeYear("all");
          }}
          className={`min-h-10 shrink-0 rounded-xl px-2.5 text-xs font-bold transition ${
            activeYear === "all"
              ? "bg-[#0E4A2E] text-white"
              : "bg-[#FAF8F3] text-slate-700 ring-1 ring-slate-200 hover:bg-[#EEF4FB]"
          }`}
        >
          Semua
        </button>

        {sortedYearsAsc.map((y) => {
          const isCur = activeYear === String(y);
          return (
            <button
              key={y}
              type="button"
              onClick={() => {
                setPlaying(false);
                onChangeYear(String(y));
              }}
              className={`tabular-nums min-h-10 shrink-0 rounded-xl px-2.5 text-xs font-bold transition ${
                isCur
                  ? "bg-[#0E4A2E] text-white shadow-xs"
                  : "bg-[#FAF8F3] text-slate-700 ring-1 ring-slate-200 hover:bg-[#EEF4FB]"
              }`}
            >
              {y}
            </button>
          );
        })}

        <button
          type="button"
          onClick={handleResetView}
          title="Reset tampilan peta ke seluruh Kota Medan"
          aria-label="Reset tampilan peta ke seluruh Kota Medan"
          className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-[#FAF8F3] px-2.5 text-xs font-bold text-[#16326E] ring-1 ring-slate-200 hover:bg-[#EEF4FB] sm:ml-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset Peta</span>
        </button>
      </div>

      {/* Kanvas Peta */}
      <div
        className={`relative mt-2.5 w-full overflow-hidden rounded-xl border border-[#16326E]/15 ${
          tall ? "h-[430px] sm:h-[490px] lg:h-[540px]" : "h-[360px] sm:h-[410px]"
        }`}
      >
        <div
          ref={containerRef}
          className="h-full w-full"
          aria-label="Peta interaktif riwayat kejadian banjir Kota Medan"
        />

        {/* Kartu detail wilayah koroplet saat diklik */}
        {selectedArea && !selectedEvent ? (
          <div className="absolute left-3 top-3 z-10 max-w-[260px] rounded-xl bg-white/96 p-3 text-xs shadow-lg ring-1 ring-[#16326E]/15 backdrop-blur-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-extrabold text-[#16326E]">
                  {selectedArea.level === "kelurahan"
                    ? `Kel. ${selectedArea.name}`
                    : selectedArea.name}
                </p>
                <p className="tabular-nums mt-0.5 font-semibold text-[#0E4A2E]">
                  {selectedArea.count} kejadian tercatat
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedArea(null)}
                aria-label="Tutup info wilayah"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            {onSelectAreaFilter ? (
              <button
                type="button"
                onClick={() => {
                  onSelectAreaFilter(selectedArea.level, selectedArea.code);
                  setSelectedArea(null);
                }}
                className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#16326E] px-2.5 text-[11px] font-bold text-white hover:bg-[#0e2250]"
              >
                <Filter className="h-3 w-3" aria-hidden="true" />
                <span>Saring seluruh halaman ke sini</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Kartu detail kejadian saat titik riwayat diklik */}
        {selectedEvent ? (
          <div className="absolute inset-x-2.5 bottom-2.5 z-10 max-h-[65%] overflow-y-auto rounded-2xl bg-white/98 p-3.5 text-xs shadow-xl ring-1 ring-[#16326E]/18 backdrop-blur-md sm:inset-x-auto sm:bottom-auto sm:left-3 sm:top-3 sm:w-[320px]">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="tabular-nums rounded-md bg-[#16326E] px-2 py-0.5 text-[10px] font-bold text-white">
                  {selectedEvent.eventDate}
                </span>
                <span className="rounded-md bg-[#EEF4FB] px-2 py-0.5 text-[10px] font-bold text-[#16326E] capitalize">
                  {selectedEvent.cause}
                </span>
                {selectedEvent.origin === "report" ? (
                  <span className="rounded-md bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                    Laporan Warga Live
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedEventId(null);
                  onClearFocusedEvent?.();
                }}
                aria-label="Tutup detail kejadian"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <h3 className="mt-1.5 text-sm font-extrabold text-slate-900">
              {selectedEvent.locationLabel}
            </h3>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-600">
              <MapPin className="h-3 w-3 shrink-0 text-[#0E4A2E]" aria-hidden="true" />
              <span>
                {selectedEvent.kelurahanName
                  ? `Kel. ${selectedEvent.kelurahanName}, `
                  : ""}
                {selectedEvent.kecamatanName}
              </span>
            </p>

            {selectedEvent.housesAffected || selectedEvent.peopleAffected ? (
              <p className="tabular-nums mt-1.5 rounded-lg bg-[#FAF8F3] px-2.5 py-1.5 text-[11px] font-semibold text-[#0E4A2E]">
                {selectedEvent.housesAffected
                  ? `${selectedEvent.housesAffected.toLocaleString("id-ID")} rumah`
                  : ""}
                {selectedEvent.housesAffected && selectedEvent.peopleAffected
                  ? " · "
                  : ""}
                {selectedEvent.peopleAffected
                  ? `${selectedEvent.peopleAffected.toLocaleString("id-ID")} jiwa terdampak`
                  : ""}
              </p>
            ) : null}

            {selectedEvent.notes ? (
              <p className="mt-1.5 leading-relaxed text-slate-700">
                {selectedEvent.notes}
              </p>
            ) : null}

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
              <SourceChip
                sourceName={selectedEvent.sourceName}
                dateLabel={selectedEvent.eventDate}
                confidence={selectedEvent.confidence}
                sourceUrl={selectedEvent.sourceUrl}
              />

              {typeof selectedEvent.lat === "number" &&
              typeof selectedEvent.lon === "number" ? (
                <Link
                  href={`/?lat=${selectedEvent.lat.toFixed(5)}&lon=${selectedEvent.lon.toFixed(5)}&label=${encodeURIComponent(selectedEvent.locationLabel)}`}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#16326E] px-3.5 text-xs font-bold text-white transition hover:bg-[#0e2250]"
                >
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Buka di Peta 3D</span>
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Legenda ringkas penyebab & koroplet (sembunyikan di mobile saat kartu detail terbuka agar tak bertabrakan) */}
        <div
          className={`absolute bottom-2.5 left-2.5 flex flex-wrap items-center gap-2 rounded-xl bg-white/94 px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 shadow-xs ring-1 ring-[#16326E]/10 backdrop-blur-xs ${
            selectedEvent ? "hidden sm:flex" : "flex"
          }`}
        >
          {displayMode !== "choropleth" ? (
            <>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#16326E]" aria-hidden="true" />
                <span>Luapan DAS</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0E7490]" aria-hidden="true" />
                <span>Rob</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" aria-hidden="true" />
                <span>Drainase</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" aria-hidden="true" />
                <span>Warga Live</span>
              </span>
            </>
          ) : (
            [
              { label: "0", color: "#FAF8F3" },
              { label: "1", color: "#A6E3FA" },
              { label: "2–3", color: "#49ACEF" },
              { label: "4–6", color: "#1B67D1" },
              { label: "7+", color: "#0D2C87" },
            ].map((b) => (
              <span key={b.label} className="inline-flex items-center gap-1">
                <span
                  className="inline-block h-3 w-3 rounded-xs border border-slate-300"
                  style={{ backgroundColor: b.color }}
                  aria-hidden="true"
                />
                <span>{b.label}</span>
              </span>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
