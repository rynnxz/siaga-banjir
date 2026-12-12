"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  type GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
} from "maplibre-gl";
import {
  AlertTriangle,
  CloudRain,
  FlaskConical,
  Navigation,
  RefreshCw,
  Route,
  Waves,
} from "lucide-react";
import { ensurePmtilesProtocol } from "@/lib/map/pmtilesProtocol";
import {
  createMedanPastelStyle,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  MEDAN_CENTER,
  SUMUT_MAX_BOUNDS,
} from "@/lib/map/style";
import { PHASE1_PREVIEW_FLOOD_BLOCKS } from "@/lib/mockReports";
import {
  MEDAN_LANDMARKS,
  simulateDemFloodCells,
  type SafeRouteResponse,
} from "@/lib/routing/safeRoute";
import { REGION_SCOPE_META, type RiskRegionScope } from "@/lib/map/whatIfSimulator";
import { AttributionFooter } from "@/components/layout/AttributionFooter";

const EMPTY_FC: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

interface LabsDashboardProps {
  embedded?: boolean;
}

export function LabsDashboard({ embedded = false }: LabsDashboardProps = {}) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const pinMarkersRef = useRef<Marker[]>([]);

  const [tab, setTab] = useState<"route" | "dem">("route");
  const [mapReady, setMapReady] = useState(false);

  // State Lab 1: Rute Hindari Banjir (Valhalla exclude_polygons)
  const [originId, setOriginId] = useState("merdeka");
  const [destId, setDestId] = useState("katamso");
  const [travelMode, setTravelMode] = useState<"auto" | "motorcycle" | "pedestrian">("auto");
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeData, setRouteData] = useState<SafeRouteResponse | null>(null);

  // State Lab 2: Simulasi Hujan & Rob berbasis Copernicus DEM GLO-30 (bebas pilih Sumut / Mebidang / Medan)
  const [demScope, setDemScope] = useState<RiskRegionScope>("mebidang");
  const [h3BaseGeoJson, setH3BaseGeoJson] = useState<GeoJSON.FeatureCollection>(EMPTY_FC);
  const [rainMmDay, setRainMmDay] = useState<number>(110);
  const [tideSurgeM, setTideSurgeM] = useState<number>(0.8);

  const originLandmark = useMemo(
    () => MEDAN_LANDMARKS.find((l) => l.id === originId) ?? MEDAN_LANDMARKS[0],
    [originId],
  );
  const destLandmark = useMemo(
    () => MEDAN_LANDMARKS.find((l) => l.id === destId) ?? MEDAN_LANDMARKS[1],
    [destId],
  );

  const demSim = useMemo(
    () => simulateDemFloodCells(h3BaseGeoJson, rainMmDay, tideSurgeM),
    [h3BaseGeoJson, rainMmDay, tideSurgeM],
  );

  // A-09: Muat GeoJSON H3 Copernicus DEM sesuai cakupan wilayah secara lazy saat tab simulasi DEM dibuka.
  useEffect(() => {
    if (tab !== "dem") return;
    let cancelled = false;
    fetch(REGION_SCOPE_META[demScope].geojsonUrl)
      .then((r) => (r.ok ? r.json() : null))
      .then((gj: GeoJSON.FeatureCollection | null) => {
        if (!cancelled && gj?.features?.length) {
          setH3BaseGeoJson(gj);
        }
      })
      .catch(() => {
        // Biarkan kosong jika gagal memuat
      });
    return () => {
      cancelled = true;
    };
  }, [tab, demScope]);

  const fetchSafeRoute = useCallback(
    async (
      orig: [number, number],
      dest: [number, number],
      mode: "auto" | "motorcycle" | "pedestrian",
    ) => {
      setRouteLoading(true);
      setRouteError(null);
      try {
        const res = await fetch("/api/safe-route", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            origin: orig,
            destination: dest,
            mode,
            includeSampleBlocks: true,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error ?? "Gagal menghitung rute aman.");
        }
        setRouteData(json as SafeRouteResponse);
      } catch (err) {
        setRouteError(
          err instanceof Error
            ? err.message
            : "Layanan routing publik Valhalla sedang tidak tersedia.",
        );
      } finally {
        setRouteLoading(false);
      }
    },
    [],
  );

  // K-7: Tanpa auto-fetch Valhalla saat mount agar bebas HTTP 429; pengguna menekan tombol "Hitung Rute Aman".

  // Inisialisasi peta MapLibre untuk /labs
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return;

    ensurePmtilesProtocol();
    const map = new MapLibreMap({
      container: el,
      style: createMedanPastelStyle(),
      center: MEDAN_CENTER,
      zoom: 13.6,
      pitch: 0,
      bearing: 0,
      minZoom: MAP_MIN_ZOOM,
      maxZoom: MAP_MAX_ZOOM,
      maxBounds: SUMUT_MAX_BOUNDS,
      attributionControl: false,
    });
    mapRef.current = map;

    map.on("load", () => {
      if (map.getLayer("buildings-3d")) {
        map.setLayoutProperty("buildings-3d", "visibility", "none");
      }
      if (map.getLayer("buildings-2d")) {
        map.setLayoutProperty("buildings-2d", "visibility", "visible");
      }

      // Layer Simulasi DEM H3
      map.addSource("labs-dem-src", { type: "geojson", data: EMPTY_FC });
      map.addLayer({
        id: "labs-dem-fill",
        type: "fill",
        source: "labs-dem-src",
        layout: { visibility: "none" },
        paint: {
          "fill-color": [
            "interpolate",
            ["linear"],
            ["coalesce", ["get", "sim_depth_m"], 0.2],
            0.1,
            "#A6E3FA",
            0.5,
            "#49ACEF",
            1.0,
            "#1B67D1",
            1.8,
            "#0D2C87",
          ],
          "fill-opacity": 0.65,
        },
      });
      map.addLayer({
        id: "labs-dem-outline",
        type: "line",
        source: "labs-dem-src",
        layout: { visibility: "none" },
        paint: { "line-color": "#16326E", "line-width": 0.6, "line-opacity": 0.4 },
      });

      // Layer Poligon Banjir yang Dihindari
      map.addSource("labs-flood-blocks-src", {
        type: "geojson",
        data: PHASE1_PREVIEW_FLOOD_BLOCKS,
      });
      map.addLayer({
        id: "labs-flood-blocks-fill",
        type: "fill",
        source: "labs-flood-blocks-src",
        paint: { "fill-color": "#1B67D1", "fill-opacity": 0.52 },
      });
      map.addLayer({
        id: "labs-flood-blocks-outline",
        type: "line",
        source: "labs-flood-blocks-src",
        paint: { "line-color": "#0D2C87", "line-width": 2 },
      });

      // Layer Rute Normal (abu putus-putus)
      map.addSource("labs-normal-route-src", { type: "geojson", data: EMPTY_FC });
      map.addLayer({
        id: "labs-normal-route-line",
        type: "line",
        source: "labs-normal-route-src",
        paint: {
          "line-color": "#64748B",
          "line-width": 4,
          "line-dasharray": [2, 2],
          "line-opacity": 0.85,
        },
      });

      // Layer Rute Aman Hindari Banjir (amber tebal berbingkai navy)
      map.addSource("labs-safe-route-src", { type: "geojson", data: EMPTY_FC });
      map.addLayer({
        id: "labs-safe-route-casing",
        type: "line",
        source: "labs-safe-route-src",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#16326E", "line-width": 9, "line-opacity": 0.9 },
      });
      map.addLayer({
        id: "labs-safe-route-line",
        type: "line",
        source: "labs-safe-route-src",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#F0A818", "line-width": 5.5, "line-opacity": 1 },
      });

      setMapReady(true);
    });

    return () => {
      pinMarkersRef.current.forEach((m) => m.remove());
      pinMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Sinkronkan layer peta ketika tab, rute, atau slider DEM berubah
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const setVis = (id: string, show: boolean) => {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, "visibility", show ? "visible" : "none");
      }
    };

    const isRoute = tab === "route";
    setVis("labs-flood-blocks-fill", isRoute);
    setVis("labs-flood-blocks-outline", isRoute);
    setVis("labs-normal-route-line", isRoute);
    setVis("labs-safe-route-casing", isRoute);
    setVis("labs-safe-route-line", isRoute);
    setVis("labs-dem-fill", !isRoute);
    setVis("labs-dem-outline", !isRoute);

    // Perbarui sumber data DEM
    const demSrc = map.getSource("labs-dem-src") as GeoJSONSource | undefined;
    if (demSrc) {
      demSrc.setData(demSim.geojson);
    }

    // Perbarui sumber data Rute
    const normalSrc = map.getSource("labs-normal-route-src") as GeoJSONSource | undefined;
    const safeSrc = map.getSource("labs-safe-route-src") as GeoJSONSource | undefined;
    if (normalSrc) {
      normalSrc.setData(
        routeData?.normalRoute
          ? {
              type: "FeatureCollection",
              features: [
                { type: "Feature", properties: {}, geometry: routeData.normalRoute.geometry },
              ],
            }
          : EMPTY_FC,
      );
    }
    if (safeSrc) {
      safeSrc.setData(
        routeData?.safeRoute
          ? {
              type: "FeatureCollection",
              features: [
                { type: "Feature", properties: {}, geometry: routeData.safeRoute.geometry },
              ],
            }
          : EMPTY_FC,
      );
    }

    // Perbarui marker Asal (A) & Tujuan (B)
    pinMarkersRef.current.forEach((m) => m.remove());
    pinMarkersRef.current = [];

    if (isRoute) {
      const makeBadge = (text: string, bg: string) => {
        const div = document.createElement("div");
        div.style.cssText = `width:28px;height:28px;border-radius:9999px;background:${bg};color:#FFFFFF;font-weight:900;font-size:12px;display:flex;align-items:center;justify-content:center;border:2.5px solid #FFFFFF;box-shadow:0 4px 12px rgba(14,34,80,0.35);`;
        div.textContent = text;
        return div;
      };
      pinMarkersRef.current.push(
        new Marker({ element: makeBadge("A", "#0E4A2E") })
          .setLngLat(originLandmark.coordinates)
          .addTo(map),
        new Marker({ element: makeBadge("B", "#16326E") })
          .setLngLat(destLandmark.coordinates)
          .addTo(map),
      );

      if (routeData?.safeRoute?.geometry?.coordinates?.length) {
        const bounds = new LngLatBounds();
        for (const c of routeData.safeRoute.geometry.coordinates) {
          bounds.extend([c[0], c[1]]);
        }
        bounds.extend(originLandmark.coordinates);
        bounds.extend(destLandmark.coordinates);
        map.fitBounds(bounds, { padding: 52, duration: 500, maxZoom: 15.2 });
      }
    } else {
      map.easeTo({ center: [98.675, 3.635], zoom: 11.1, duration: 500 });
    }

    map.triggerRepaint();
  }, [demSim.geojson, destLandmark.coordinates, mapReady, originLandmark.coordinates, routeData, tab]);

  const Wrapper = embedded ? "div" : "main";

  return (
    <Wrapper
      className={
        embedded
          ? "mx-auto max-w-5xl px-4 pb-8 pt-4 sm:px-6"
          : "mx-auto min-h-dvh max-w-6xl px-4 pb-28 pt-5 sm:px-6 md:pb-12"
      }
    >
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#16326E]/12 pb-3.5">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0E4A2E]">
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            Alat Bantu Peta · Kota Medan
          </p>
          {!embedded ? (
            <h1 className="font-editorial mt-0.5 text-2xl font-bold text-[#16326E] sm:text-3xl">
              Rute Hindari Banjir &amp; Simulasi DEM
            </h1>
          ) : null}
          <p className="mt-1 max-w-xl text-xs text-slate-600 sm:text-sm">
            Routing memutar hindari blok banjir (Valhalla OSM) &amp; simulasi hujan/rob berbasis Copernicus DEM 30 m.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Pilih mode laboratorium" className="inline-flex rounded-xl bg-[#EEF4FB] p-1">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "route"}
              onClick={() => setTab("route")}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition ${
                tab === "route"
                  ? "bg-[#16326E] text-white shadow-xs"
                  : "text-[#16326E] hover:bg-white/60"
              }`}
            >
              <Route className="h-4 w-4" aria-hidden="true" />
              <span>Rute Aman</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "dem"}
              onClick={() => setTab("dem")}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition ${
                tab === "dem"
                  ? "bg-[#16326E] text-white shadow-xs"
                  : "text-[#16326E] hover:bg-white/60"
              }`}
            >
              <Waves className="h-4 w-4" aria-hidden="true" />
              <span>Simulasi DEM 30 m</span>
            </button>
          </div>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-xl bg-white px-3.5 text-xs font-bold text-[#16326E] ring-1 ring-[#16326E]/15 hover:bg-[#EEF4FB]"
          >
            Kembali ke Peta
          </Link>
        </div>
      </header>

      {/* Workspace 2 Kolom */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Panel Kontrol Kiri */}
        <section className="flex flex-col gap-4 lg:col-span-5">
          {tab === "route" ? (
            <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-[#16326E]/12 sm:p-5">
              <div className="flex items-center gap-2">
                <Navigation className="h-4 w-4 text-[#F0A818]" aria-hidden="true" />
                <h2 className="font-editorial text-lg font-bold text-[#16326E]">
                  Rute Aman Hindari Genangan
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Menggunakan parameter <code>exclude_polygons</code> Valhalla terhadap blok genangan aktif (dan blok pantau Kampung Aur/Sei Mati bila belum ada laporan baru).
              </p>

              <div className="mt-3.5 space-y-3">
                <div>
                  <label htmlFor="labs-origin" className="block text-xs font-bold text-[#16326E]">
                    Titik Asal (A)
                  </label>
                  <select
                    id="labs-origin"
                    value={originId}
                    onChange={(e) => setOriginId(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-xs font-medium text-slate-900"
                  >
                    {MEDAN_LANDMARKS.map((lm) => (
                      <option key={lm.id} value={lm.id}>
                        {lm.name} ({lm.area})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="labs-dest" className="block text-xs font-bold text-[#16326E]">
                    Titik Tujuan (B)
                  </label>
                  <select
                    id="labs-dest"
                    value={destId}
                    onChange={(e) => setDestId(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-xs font-medium text-slate-900"
                  >
                    {MEDAN_LANDMARKS.map((lm) => (
                      <option key={lm.id} value={lm.id}>
                        {lm.name} ({lm.area})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-bold text-[#16326E]">Moda Perjalanan</span>
                  <div className="mt-1 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "auto", label: "Mobil" },
                        { id: "motorcycle", label: "Motor" },
                        { id: "pedestrian", label: "Jalan Kaki" },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTravelMode(m.id)}
                        className={`min-h-11 rounded-xl text-xs font-bold transition ${
                          travelMode === m.id
                            ? "bg-[#16326E] text-white"
                            : "bg-[#FAF8F3] text-slate-800 ring-1 ring-slate-200 hover:bg-[#EEF4FB]"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={routeLoading || originId === destId}
                  onClick={() =>
                    void fetchSafeRoute(
                      originLandmark.coordinates,
                      destLandmark.coordinates,
                      travelMode,
                    )
                  }
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F0A818] px-4 text-xs font-extrabold text-[#0E2250] transition hover:bg-[#e39b0e] disabled:bg-slate-300 disabled:text-slate-600"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${routeLoading ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>
                    {originId === destId
                      ? "Pilih asal & tujuan yang berbeda"
                      : routeLoading
                        ? "Menghitung rute memutar..."
                        : "Hitung Rute Aman"}
                  </span>
                </button>
              </div>

              {!routeData && !routeLoading && !routeError ? (
                <div className="mt-3 rounded-xl bg-[#EEF4FB] p-3 text-xs text-[#16326E]">
                  Pilih asal, tujuan, dan moda, lalu tekan <strong>Hitung Rute Aman</strong> untuk menghitung jalur memutar menghindari genangan (cache 10 menit).
                </div>
              ) : null}

              {routeError ? (
                <div
                  role="alert"
                  className="mt-3 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-900 ring-1 ring-red-200"
                >
                  {routeError}
                </div>
              ) : null}

              {routeData ? (
                <div className="mt-4 space-y-3 border-t border-slate-200 pt-3.5">
                  {routeData.warning ? (
                    <div className="rounded-xl bg-[#FFF8E6] p-2.5 text-[11px] font-medium text-[#7C2D12] ring-1 ring-[#F0A818]/50">
                      {routeData.warning}
                    </div>
                  ) : null}

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-[#FFF8E6] p-3 ring-1 ring-[#F0A818]">
                      <p className="text-[10px] font-extrabold uppercase text-[#7C2D12]">
                        Rute Aman (Garis Amber)
                      </p>
                      <p className="mt-0.5 text-xl font-black text-[#16326E] tabular-nums">
                        {routeData.safeRoute.distanceKm} km
                      </p>
                      <p className="text-xs font-semibold text-slate-700 tabular-nums">
                        ±{routeData.safeRoute.durationMin} menit · hindari{" "}
                        {routeData.avoidedPolygonsCount} blok
                      </p>
                    </div>

                    <div className="rounded-xl bg-[#FAF8F3] p-3 ring-1 ring-slate-200">
                      <p className="text-[10px] font-extrabold uppercase text-slate-600">
                        Rute Normal (Putus-Putus)
                      </p>
                      <p className="mt-0.5 text-xl font-black text-slate-800 tabular-nums">
                        {routeData.normalRoute ? `${routeData.normalRoute.distanceKm} km` : "N/A"}
                      </p>
                      <p className="text-xs font-semibold text-slate-600 tabular-nums">
                        Selisih memutar:{" "}
                        {routeData.detourKm > 0 ? `+${routeData.detourKm} km` : "0 km"} (
                        {routeData.detourMin >= 0 ? `+${routeData.detourMin}` : routeData.detourMin}{" "}
                        mnt)
                      </p>
                    </div>
                  </div>

                  {routeData.safeRoute.maneuvers.length > 0 ? (
                    <div>
                      <p className="text-xs font-bold text-[#16326E]">
                        Petunjuk Arah Rute Aman ({routeData.provider})
                      </p>
                      <ol className="mt-1.5 max-h-[190px] space-y-1.5 overflow-y-auto pr-1 text-[11px] text-slate-700">
                        {routeData.safeRoute.maneuvers.map((m, idx) => (
                          <li
                            key={`${idx}-${m.instruction}`}
                            className="flex items-start justify-between gap-2 rounded-lg bg-[#FAF8F3] px-2.5 py-1.5"
                          >
                            <span>
                              <strong className="text-[#16326E]">{idx + 1}.</strong> {m.instruction}
                            </span>
                            {m.lengthKm > 0 ? (
                              <span className="shrink-0 font-mono text-[10px] text-slate-500">
                                {m.lengthKm} km
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-[#16326E]/12 sm:p-5">
              <div className="flex items-center gap-2">
                <CloudRain className="h-4 w-4 text-[#1B67D1]" aria-hidden="true" />
                <h2 className="font-editorial text-lg font-bold text-[#16326E]">
                  Simulasi Hujan &amp; Pasang Rob (DEM 30 m)
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Pilih cakupan wilayah Sumatera Utara, Mebidang (+Deli Serdang/Unimed), atau Medan, lalu geser hujan &amp; rob berbasis elevasi <strong>Copernicus DEM GLO-30</strong>.
              </p>

              <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                {(["sumut", "mebidang", "medan"] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => {
                      setDemScope(sc);
                      const m = mapRef.current;
                      if (m) {
                        m.easeTo({
                          center: REGION_SCOPE_META[sc].center,
                          zoom: REGION_SCOPE_META[sc].zoom,
                          duration: 600,
                        });
                      }
                    }}
                    className={`min-h-9 rounded-lg px-2 text-[10.5px] font-extrabold transition ${
                      demScope === sc
                        ? "bg-[#16326E] text-white"
                        : "bg-[#EEF4FB] text-[#16326E] hover:bg-[#dce9f8]"
                    }`}
                  >
                    {REGION_SCOPE_META[sc].shortLabel}
                  </button>
                ))}
              </div>

              {/* Preset Skenario */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setRainMmDay(45);
                    setTideSurgeM(0.2);
                  }}
                  className="min-h-9 rounded-lg bg-[#EEF4FB] px-2.5 text-[11px] font-bold text-[#16326E] hover:bg-[#dce9f8]"
                >
                  Hujan Sedang (45 mm)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRainMmDay(110);
                    setTideSurgeM(0.8);
                  }}
                  className="min-h-9 rounded-lg bg-[#EEF4FB] px-2.5 text-[11px] font-bold text-[#16326E] hover:bg-[#dce9f8]"
                >
                  Lebat Siaga (110 mm)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRainMmDay(165);
                    setTideSurgeM(1.4);
                  }}
                  className="min-h-9 rounded-lg bg-[#FFF8E6] px-2.5 text-[11px] font-bold text-[#7C2D12] ring-1 ring-[#F0A818]/60 hover:bg-[#fef0c7]"
                >
                  Ekstrem Nov 2024 (165 mm + Rob)
                </button>
              </div>

              {/* Slider Hujan & Pasang Rob */}
              <div className="mt-4 space-y-3.5">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="dem-rain-slider" className="font-bold text-[#16326E]">
                      Curah Hujan Harian
                    </label>
                    <span className="font-extrabold text-[#1B67D1] tabular-nums">
                      {rainMmDay} mm/hari (naik sungai ±{demSim.riverStageRiseM} m)
                    </span>
                  </div>
                  <input
                    id="dem-rain-slider"
                    type="range"
                    min={0}
                    max={200}
                    step={5}
                    value={rainMmDay}
                    onChange={(e) => setRainMmDay(Number(e.target.value))}
                    className="mt-1.5 h-2 w-full cursor-pointer accent-[#1B67D1]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="dem-tide-slider" className="font-bold text-[#16326E]">
                      Pasang Rob Pesisir (Medan Utara)
                    </label>
                    <span className="font-extrabold text-[#0E4A2E] tabular-nums">
                      +{tideSurgeM.toFixed(1)} m dpl
                    </span>
                  </div>
                  <input
                    id="dem-tide-slider"
                    type="range"
                    min={0}
                    max={2.5}
                    step={0.1}
                    value={tideSurgeM}
                    onChange={(e) => setTideSurgeM(Number(e.target.value))}
                    className="mt-1.5 h-2 w-full cursor-pointer accent-[#0E4A2E]"
                  />
                </div>
              </div>

              {/* Hasil Ringkas Simulasi */}
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#EEF4FB] p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-600">Sel H3 Terdampak</p>
                  <p className="mt-0.5 text-xl font-black text-[#16326E] tabular-nums">
                    {demSim.impactedCells.toLocaleString("id-ID")}
                    <span className="text-xs font-semibold text-slate-600">
                      {" "}
                      / {demSim.totalCells.toLocaleString("id-ID")}
                    </span>
                  </p>
                </div>
                <div className="rounded-xl bg-[#EEF6F0] p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-600">
                    Estimasi Luas Genangan
                  </p>
                  <p className="mt-0.5 text-xl font-black text-[#0E4A2E] tabular-nums">
                    ±{demSim.estimatedAreaKm2} km²
                  </p>
                </div>
              </div>

              {demSim.topKelurahan.length > 0 ? (
                <div className="mt-4">
                  <p className="text-xs font-bold text-[#16326E]">
                    Kelurahan Paling Terdampak pada Skenario Ini
                  </p>
                  <ul className="mt-1.5 space-y-1.5 text-xs">
                    {demSim.topKelurahan.map((k) => (
                      <li
                        key={`${k.kel}-${k.kec}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#FAF8F3] px-3 py-1.5"
                      >
                        <span>
                          <strong className="text-[#16326E]">{k.kel}</strong>{" "}
                          <span className="text-slate-600">({k.kec})</span>
                        </span>
                        <span className="font-bold text-[#1B67D1] tabular-nums">
                          {k.cells} sel · maks {k.maxDepthM} m
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-3 rounded-xl bg-[#FAF8F3] p-3 text-xs text-slate-600">
                  Tidak ada sel yang melewati ambang genangan pada skenario hujan &amp; pasang ini.
                </p>
              )}
            </div>
          )}

          {/* Disclaimer wajib */}
          <div className="flex items-start gap-2 rounded-2xl bg-[#FFF8E6] p-3.5 text-[11px] font-medium text-[#7C2D12] ring-1 ring-[#F0A818]/60">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
            <span>
              <strong>Simulasi indikatif, bukan model hidrodinamika atau peringatan resmi.</strong>{" "}
              Selalu ikuti rambu lapangan, arahan BPBD Kota Medan, dan peringatan dini BMKG saat berkendara.
            </span>
          </div>
        </section>

        {/* Kanvas Peta Kanan */}
        <section
          aria-label="Peta interaktif laboratorium rute dan DEM"
          className="relative overflow-hidden rounded-2xl bg-[#C4DCF0] shadow-sm ring-1 ring-[#16326E]/15 lg:col-span-7"
        >
          <div ref={mapContainerRef} className="h-[440px] w-full lg:h-[620px]" />

          {/* Legenda kompak di atas peta */}
          <div className="pointer-events-none absolute left-3 top-3 rounded-xl bg-white/95 px-3 py-2 text-[11px] shadow-md ring-1 ring-[#16326E]/15">
            {tab === "route" ? (
              <div className="flex flex-wrap items-center gap-3 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-5 rounded-full bg-[#F0A818] ring-1 ring-[#16326E]" />
                  Rute Aman
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-5 border-t-2 border-dashed border-slate-500" />
                  Rute Normal
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-xs bg-[#1B67D1]/70 ring-1 ring-[#0D2C87]" />
                  Blok Banjir
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-800">
                <span>Kedalaman simulasi:</span>
                <span className="rounded bg-[#A6E3FA] px-1.5 py-0.5 text-[10px] text-[#0E2250]">
                  0,1–0,5 m
                </span>
                <span className="rounded bg-[#49ACEF] px-1.5 py-0.5 text-[10px] text-[#0E2250]">
                  0,5–1,0 m
                </span>
                <span className="rounded bg-[#1B67D1] px-1.5 py-0.5 text-[10px] text-white">
                  1,0–1,8 m
                </span>
                <span className="rounded bg-[#0D2C87] px-1.5 py-0.5 text-[10px] text-white">
                  &gt;1,8 m
                </span>
              </div>
            )}
          </div>

          <div className="absolute bottom-2 right-2">
            <AttributionFooter compact />
          </div>
        </section>
      </div>
    </Wrapper>
  );
}
