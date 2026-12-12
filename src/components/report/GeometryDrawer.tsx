"use client";

import { useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import {
  TerraDraw,
  TerraDrawLineStringMode,
  TerraDrawPointMode,
  TerraDrawPolygonMode,
} from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import {
  AlertCircle,
  Crosshair,
  LocateFixed,
  MapPin,
  Minus,
  Pentagon,
  RotateCcw,
} from "lucide-react";
import {
  bufferLineToCorridorPolygon,
  computeGeometryMetrics,
  type ReportGeometry,
  type ReportKind,
} from "@/lib/map/geometryPreview";
import { isWithinSumutBounds } from "@/lib/map/kelurahanLookup";

interface GeometryDrawerProps {
  map: MapLibreMap | null;
  active: boolean;
  kind: ReportKind;
  geometry: ReportGeometry | null;
  onChangeKind: (next: ReportKind) => void;
  onChangeGeometry: (geom: ReportGeometry | null) => void;
  onConfirmStep: () => void;
  onBackStep: () => void;
  onCancel: () => void;
}

const PREVIEW_SOURCE_ID = "report-draft-preview-src";
const PREVIEW_FILL_LAYER = "report-draft-preview-fill";
const PREVIEW_OUTLINE_LAYER = "report-draft-preview-outline";
const PREVIEW_LINE_LAYER = "report-draft-preview-line";
const PREVIEW_POINT_LAYER = "report-draft-preview-point";

function mapKindToTerraMode(kind: ReportKind): "point" | "linestring" | "polygon" {
  if (kind === "line") return "linestring";
  if (kind === "polygon") return "polygon";
  return "point";
}

function buildDraftPreviewGeoJson(
  geometry: ReportGeometry | null,
  kind: ReportKind
): GeoJSON.FeatureCollection {
  if (!geometry) return { type: "FeatureCollection", features: [] };

  const features: GeoJSON.Feature[] = [];
  if (geometry.type === "Point") {
    features.push({
      type: "Feature",
      properties: { role: "point" },
      geometry,
    });
  } else if (geometry.type === "LineString") {
    features.push({
      type: "Feature",
      properties: { role: "line" },
      geometry,
    });
    if (kind === "line" && geometry.coordinates.length >= 2) {
      features.push({
        type: "Feature",
        properties: { role: "buffer" },
        geometry: bufferLineToCorridorPolygon(geometry.coordinates, 4),
      });
    }
  } else if (geometry.type === "Polygon") {
    features.push({
      type: "Feature",
      properties: { role: "polygon" },
      geometry,
    });
  }

  return { type: "FeatureCollection", features };
}

function removePreviewLayers(map: MapLibreMap): void {
  try {
    for (const lid of [
      PREVIEW_POINT_LAYER,
      PREVIEW_LINE_LAYER,
      PREVIEW_OUTLINE_LAYER,
      PREVIEW_FILL_LAYER,
    ]) {
      if (map.getLayer(lid)) map.removeLayer(lid);
    }
    if (map.getSource(PREVIEW_SOURCE_ID)) {
      map.removeSource(PREVIEW_SOURCE_ID);
    }
  } catch {
    // Abaikan jika map sudah dilepas
  }
}

export function GeometryDrawer({
  map,
  active,
  kind,
  geometry,
  onChangeKind,
  onChangeGeometry,
  onConfirmStep,
  onBackStep,
  onCancel,
}: GeometryDrawerProps) {
  const drawRef = useRef<TerraDraw | null>(null);
  const onChangeGeomRef = useRef(onChangeGeometry);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  useEffect(() => {
    onChangeGeomRef.current = onChangeGeometry;
  }, [onChangeGeometry]);

  // Render layer pratinjau GeoJSON langsung di MapLibre sehingga "Pakai Pusat Peta" & GPS selalu terlihat nyata di peta.
  useEffect(() => {
    if (!active || !map) return;

    const fc = buildDraftPreviewGeoJson(geometry, kind);
    const ensureAndUpdate = () => {
      try {
        const existing = map.getSource(PREVIEW_SOURCE_ID) as GeoJSONSource | undefined;
        if (existing) {
          existing.setData(fc);
          return;
        }
        map.addSource(PREVIEW_SOURCE_ID, {
          type: "geojson",
          data: fc,
        });
        map.addLayer({
          id: PREVIEW_FILL_LAYER,
          type: "fill",
          source: PREVIEW_SOURCE_ID,
          filter: ["==", ["geometry-type"], "Polygon"],
          paint: {
            "fill-color": "#1E6FE0",
            "fill-opacity": 0.36,
          },
        });
        map.addLayer({
          id: PREVIEW_OUTLINE_LAYER,
          type: "line",
          source: PREVIEW_SOURCE_ID,
          filter: ["==", ["geometry-type"], "Polygon"],
          paint: {
            "line-color": "#0B2E9E",
            "line-width": 3,
          },
        });
        map.addLayer({
          id: PREVIEW_LINE_LAYER,
          type: "line",
          source: PREVIEW_SOURCE_ID,
          filter: ["==", ["geometry-type"], "LineString"],
          paint: {
            "line-color": "#1E6FE0",
            "line-width": 5,
          },
        });
        map.addLayer({
          id: PREVIEW_POINT_LAYER,
          type: "circle",
          source: PREVIEW_SOURCE_ID,
          filter: ["==", ["geometry-type"], "Point"],
          paint: {
            "circle-radius": 10,
            "circle-color": "#1E6FE0",
            "circle-stroke-color": "#FFFFFF",
            "circle-stroke-width": 3.5,
          },
        });
      } catch {
        // Style peta masih memuat; akan diperbarui saat event style.load
      }
    };

    ensureAndUpdate();
    map.on("style.load", ensureAndUpdate);
    return () => {
      map.off("style.load", ensureAndUpdate);
      removePreviewLayers(map);
    };
  }, [active, map, geometry, kind]);

  // Mulai Terra Draw pada kanvas MapLibre saat langkah gambar aktif (otomatis pitch 0° agar presisi sentuh akurat).
  useEffect(() => {
    if (!active || !map) return;

    map.easeTo({ pitch: 0, bearing: 0, duration: 350 });

    const draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map }),
      modes: [
        new TerraDrawPointMode({
          styles: {
            pointColor: "#1E6FE0",
            pointOutlineColor: "#FFFFFF",
            pointOutlineWidth: 3,
            pointWidth: 9,
          },
        }),
        new TerraDrawLineStringMode({
          styles: {
            lineStringColor: "#1E6FE0",
            lineStringWidth: 5,
            closingPointColor: "#F0A818",
            closingPointOutlineColor: "#FFFFFF",
            closingPointOutlineWidth: 2,
          },
        }),
        new TerraDrawPolygonMode({
          styles: {
            fillColor: "#4FB3F5",
            fillOpacity: 0.45,
            outlineColor: "#0B2E9E",
            outlineWidth: 3,
            closingPointColor: "#F0A818",
            closingPointOutlineColor: "#FFFFFF",
            closingPointOutlineWidth: 2,
          },
        }),
      ],
    });

    draw.start();
    draw.setMode(mapKindToTerraMode(kind));
    drawRef.current = draw;

    const handleFinish = (id: string | number) => {
      const snapshot = draw.getSnapshot();
      const finished = snapshot.find((f) => f.id === id);
      if (!finished) return;
      const others = snapshot
        .filter((f) => f.id !== id && f.id !== undefined)
        .map((f) => f.id!);
      if (others.length > 0) {
        draw.removeFeatures(others);
      }
      const g = finished.geometry;
      if (g.type === "Point" || g.type === "LineString" || g.type === "Polygon") {
        setGpsError(null);
        onChangeGeomRef.current(g);
      }
    };

    draw.on("finish", handleFinish);

    return () => {
      draw.off("finish", handleFinish);
      try {
        draw.stop();
      } catch {
        // Abaikan jika peta sudah dibersihkan
      }
      drawRef.current = null;
    };
  }, [active, map, kind]);

  if (!active) return null;

  const metrics = geometry ? computeGeometryMetrics(geometry) : null;

  function handleClear() {
    drawRef.current?.clear();
    setGpsError(null);
    onChangeGeometry(null);
  }

  function applyCoordsAsGeometry(lon: number, lat: number) {
    const cleanLon = Number(lon.toFixed(6));
    const cleanLat = Number(lat.toFixed(6));
    drawRef.current?.clear();
    setGpsError(null);

    if (kind === "point") {
      onChangeGeometry({ type: "Point", coordinates: [cleanLon, cleanLat] });
    } else if (kind === "line") {
      onChangeGeometry({
        type: "LineString",
        coordinates: [
          [Number((cleanLon - 0.0005).toFixed(6)), cleanLat],
          [Number((cleanLon + 0.0005).toFixed(6)), cleanLat],
        ],
      });
    } else {
      onChangeGeometry({
        type: "Polygon",
        coordinates: [
          [
            [Number((cleanLon - 0.00045).toFixed(6)), Number((cleanLat - 0.00035).toFixed(6))],
            [Number((cleanLon + 0.00045).toFixed(6)), Number((cleanLat - 0.00035).toFixed(6))],
            [Number((cleanLon + 0.00045).toFixed(6)), Number((cleanLat + 0.00035).toFixed(6))],
            [Number((cleanLon - 0.00045).toFixed(6)), Number((cleanLat + 0.00035).toFixed(6))],
            [Number((cleanLon - 0.00045).toFixed(6)), Number((cleanLat - 0.00035).toFixed(6))],
          ],
        ],
      });
    }
  }

  function handleUseMapCenter() {
    if (!map) return;
    const c = map.getCenter();
    if (!isWithinSumutBounds([c.lng, c.lat])) {
      setGpsError("Pusat peta di luar Sumatera Utara. Geser peta ke wilayah Medan atau Sumut.");
      return;
    }
    applyCoordsAsGeometry(c.lng, c.lat);
  }

  function handleUseMyGps() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsError("Perangkat tidak mendukung GPS. Pakai tombol 'Pakai Pusat Peta' atau ketuk peta.");
      return;
    }
    setLocating(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const coords: [number, number] = [pos.coords.longitude, pos.coords.latitude];
        if (!isWithinSumutBounds(coords)) {
          setGpsError("Koordinat GPS terdeteksi di luar Sumatera Utara. Geser peta & pakai pusat peta.");
          return;
        }
        map?.flyTo({ center: coords, zoom: 16, pitch: 0, duration: 550 });
        applyCoordsAsGeometry(coords[0], coords[1]);
      },
      (err) => {
        setLocating(false);
        const reason =
          err.code === err.PERMISSION_DENIED
            ? "Izin GPS ditolak."
            : err.code === err.TIMEOUT
              ? "GPS terlalu lama merespons."
              : "Sinyal GPS gagal didapat.";
        setGpsError(`${reason} Geser peta ke lokasi genangan lalu tekan 'Pakai Pusat Peta'.`);
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  }

  const instructions =
    kind === "point"
      ? "Ketuk titik genangan di peta atau tekan Pakai Pusat Peta."
      : kind === "line"
        ? "Ketuk titik sepanjang jalan banjir, ketuk ulang titik terakhir untuk selesai."
        : "Ketuk minimal 3 sudut area banjir, lalu ketuk titik awal untuk menutup.";

  return (
    <>
      {/* Bidik pusat peta agar 'Pakai Pusat Peta' jelas terlihat posisinya */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center md:left-[84px] lg:left-[216px]"
      >
        <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#16326E]/60 bg-white/40 shadow-xs">
          <span className="h-2 w-2 rounded-full bg-[#F0A818] ring-2 ring-[#16326E]" />
        </div>
      </div>

      {/* Bilah alat gambar di bagian atas peta */}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-3 md:left-[84px] lg:left-[216px]">
        <div className="pointer-events-auto w-full max-w-lg rounded-2xl bg-white/97 p-3 shadow-[0_12px_28px_rgba(15,40,90,0.32)] ring-1 ring-[#1E3A8A]/15 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-[#1E3A8A]">
                Atur Lokasi &amp; Bentuk Genangan
              </p>
              <p className="text-[11px] text-slate-600">{instructions}</p>
            </div>
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-11 items-center rounded-xl bg-slate-100 px-3 text-xs font-bold text-slate-700 hover:bg-slate-200"
            >
              Batal
            </button>
          </div>

          <div
            role="radiogroup"
            aria-label="Pilih bentuk genangan banjir"
            className="mt-2.5 grid grid-cols-3 gap-1.5"
          >
            {(
              [
                { id: "point", label: "Titik", icon: MapPin },
                { id: "line", label: "Garis 3D", icon: Minus },
                { id: "polygon", label: "Area 3D", icon: Pentagon },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const selected = kind === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    onChangeKind(id);
                    onChangeGeometry(null);
                  }}
                  className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition ${
                    selected
                      ? "bg-[#1E3A8A] text-white shadow-xs"
                      : "bg-[#EAF3FB] text-[#1E3A8A] hover:bg-[#dcebfa]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bilah pratinjau metrik & tombol konfirmasi di bawah peta */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[82px] z-40 flex justify-center px-3 md:bottom-4 md:left-[84px] lg:left-[216px]">
        <div className="pointer-events-auto w-full max-w-lg rounded-2xl bg-white/97 p-3 shadow-[0_12px_28px_rgba(15,40,90,0.34)] ring-1 ring-[#1E3A8A]/15">
          {gpsError ? (
            <div
              role="alert"
              className="mb-2 flex items-start gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] font-semibold text-amber-950"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{gpsError}</span>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {metrics ? (
              <div className="font-semibold text-[#0E4A2E]">
                {metrics.kind === "line"
                  ? `Koridor garis: ± ${metrics.lengthM ?? 0} m (blok 3D ±4 m)`
                  : metrics.kind === "polygon"
                    ? `Area genangan: ± ${(metrics.areaM2 ?? 0).toLocaleString("id-ID")} m² (~${metrics.affectedBuildingsEst ?? 1} bgn)`
                    : `Pin lokasi: ${metrics.centroid[1].toFixed(4)}, ${metrics.centroid[0].toFixed(4)}`}
              </div>
            ) : (
              <div className="text-slate-600">
                Belum ada bentuk terpasang di peta.
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleUseMapCenter}
                title="Pasang langsung di titik tengah bidikan peta"
                className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#F0A818] px-3 text-[11px] font-extrabold text-[#0E2250] shadow-xs hover:bg-[#e39b0e]"
              >
                <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pakai Pusat Peta</span>
              </button>
              <button
                type="button"
                disabled={locating}
                onClick={handleUseMyGps}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#EEF4FB] px-2.5 text-[11px] font-bold text-[#16326E] hover:bg-[#dcebfa] disabled:opacity-60"
              >
                <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{locating ? "Mencari GPS..." : "GPS Saya"}</span>
              </button>
              {geometry ? (
                <button
                  type="button"
                  onClick={handleClear}
                  aria-label="Hapus gambar lokasi"
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-slate-100 px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ulangi</span>
                </button>
              ) : null}
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onBackStep}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-100 px-3 text-xs font-bold text-slate-800 hover:bg-slate-200"
            >
              Kembali ke Form
            </button>
            <button
              type="button"
              disabled={!geometry}
              onClick={onConfirmStep}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0E4A2E] px-3 text-xs font-bold text-white transition hover:bg-[#0b3c25] disabled:bg-slate-300 disabled:text-slate-600"
            >
              Pakai Lokasi Ini
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
