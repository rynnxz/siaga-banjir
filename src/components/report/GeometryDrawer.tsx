"use client";

import { useEffect, useRef } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import {
  TerraDraw,
  TerraDrawLineStringMode,
  TerraDrawPointMode,
  TerraDrawPolygonMode,
} from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import { Crosshair, MapPin, Minus, Pentagon, RotateCcw } from "lucide-react";
import {
  computeGeometryMetrics,
  type ReportGeometry,
  type ReportKind,
} from "@/lib/map/geometryPreview";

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

function mapKindToTerraMode(kind: ReportKind): "point" | "linestring" | "polygon" {
  if (kind === "line") return "linestring";
  if (kind === "polygon") return "polygon";
  return "point";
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

  useEffect(() => {
    onChangeGeomRef.current = onChangeGeometry;
  }, [onChangeGeometry]);

  // Mulai Terra Draw pada kanvas MapLibre saat langkah gambar aktif (otomatis pitch 0° agar presisi sentuh akurat).
  useEffect(() => {
    if (!active || !map) return;

    map.easeTo({ pitch: 0, bearing: 0, duration: 400 });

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
      // Pertahankan hanya 1 bentuk terakhir per laporan agar pengguna tidak bingung dengan duplikat bentuk.
      const finished = snapshot.find((f) => f.id === id);
      if (!finished) return;
      const others = snapshot.filter((f) => f.id !== id && f.id !== undefined).map((f) => f.id!);
      if (others.length > 0) {
        draw.removeFeatures(others);
      }
      const g = finished.geometry;
      if (g.type === "Point" || g.type === "LineString" || g.type === "Polygon") {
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
    onChangeGeometry(null);
  }

  function handleUseMapCenter() {
    if (!map) return;
    const c = map.getCenter();
    const lon = Number(c.lng.toFixed(6));
    const lat = Number(c.lat.toFixed(6));
    drawRef.current?.clear();

    if (kind === "point") {
      onChangeGeometry({ type: "Point", coordinates: [lon, lat] });
    } else if (kind === "line") {
      // Fallback aksesibilitas keyboard/cepat: buat segmen jalan ±110 m di pusat tampilan peta.
      onChangeGeometry({
        type: "LineString",
        coordinates: [
          [Number((lon - 0.0005).toFixed(6)), lat],
          [Number((lon + 0.0005).toFixed(6)), lat],
        ],
      });
    } else {
      onChangeGeometry({
        type: "Polygon",
        coordinates: [
          [
            [Number((lon - 0.00045).toFixed(6)), Number((lat - 0.00035).toFixed(6))],
            [Number((lon + 0.00045).toFixed(6)), Number((lat - 0.00035).toFixed(6))],
            [Number((lon + 0.00045).toFixed(6)), Number((lat + 0.00035).toFixed(6))],
            [Number((lon - 0.00045).toFixed(6)), Number((lat + 0.00035).toFixed(6))],
            [Number((lon - 0.00045).toFixed(6)), Number((lat - 0.00035).toFixed(6))],
          ],
        ],
      });
    }
  }

  const instructions =
    kind === "point"
      ? "Ketuk 1 titik genangan langsung di peta Medan."
      : kind === "line"
        ? "Ketuk titik-titik menyusuri jalan banjir, lalu ketuk ulang titik terakhir untuk selesai."
        : "Ketuk minimal 3 sudut mengelilingi area banjir, lalu ketuk titik awal untuk menutup poligon.";

  return (
    <>
      {/* Bilah alat gambar di bagian atas peta (bergeser rapi di samping sidebar pada tablet/desktop) */}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-3 md:left-[84px] lg:left-[216px]">
        <div className="pointer-events-auto w-full max-w-lg rounded-2xl bg-white/97 p-3 shadow-[0_12px_28px_rgba(15,40,90,0.32)] ring-1 ring-[#1E3A8A]/15 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-[#1E3A8A]">
                Langkah 2 dari 4: Gambar Lokasi Banjir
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
                { id: "line", label: "Garis Jalan", icon: Minus },
                { id: "polygon", label: "Area", icon: Pentagon },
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

      {/* Bilah pratinjau metrik & tombol lanjut di bawah peta */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[82px] z-40 flex justify-center px-3 md:bottom-4 md:left-[84px] lg:left-[216px]">
        <div className="pointer-events-auto w-full max-w-lg rounded-2xl bg-white/97 p-3 shadow-[0_12px_28px_rgba(15,40,90,0.34)] ring-1 ring-[#1E3A8A]/15">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {metrics ? (
              <div className="font-semibold text-[#0E4A2E]">
                {metrics.kind === "line"
                  ? `Koridor jalan tergambar: ± ${metrics.lengthM ?? 0} m (buffer ±4 m menjadi blok 3D)`
                  : metrics.kind === "polygon"
                    ? `Area tergambar: ± ${(metrics.areaM2 ?? 0).toLocaleString("id-ID")} m² (~${metrics.affectedBuildingsEst ?? 1} bangunan)`
                    : `Titik dipilih: ${metrics.centroid[1].toFixed(4)}, ${metrics.centroid[0].toFixed(4)}`}
              </div>
            ) : (
              <div className="text-slate-600">
                Belum ada bentuk tergambar di peta.
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleUseMapCenter}
                title="Pasang di titik tengah peta (alternatif cepat & aksesibilitas keyboard)"
                className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#F6EFE0] px-2.5 text-[11px] font-bold text-[#0E4A2E] hover:bg-[#ede2ca]"
              >
                <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pakai Pusat Peta</span>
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
              Kembali ke Foto
            </button>
            <button
              type="button"
              disabled={!geometry}
              onClick={onConfirmStep}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0E4A2E] px-3 text-xs font-bold text-white transition hover:bg-[#0b3c25] disabled:bg-slate-300 disabled:text-slate-600"
            >
              Lanjut ke Tinggi Air
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
