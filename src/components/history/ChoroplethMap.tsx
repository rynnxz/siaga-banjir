"use client";

import { useEffect, useRef, useState } from "react";
import { type GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { ensurePmtilesProtocol } from "@/lib/map/pmtilesProtocol";
import { MEDAN_BOUNDS } from "@/lib/map/style";

interface ChoroplethMapProps {
  kecCounts: Record<string, number>;
  kelCounts: Record<string, number>;
}

interface AdminFeatureCollection extends GeoJSON.FeatureCollection {
  features: (GeoJSON.Feature & {
    properties: {
      code: string;
      name: string;
      level: "kecamatan" | "kelurahan";
      parent_code: string | null;
      count?: number;
    };
  })[];
}

export function ChoroplethMap({ kecCounts, kelCounts }: ChoroplethMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const rawAdminRef = useRef<AdminFeatureCollection | null>(null);

  const [level, setLevel] = useState<"kecamatan" | "kelurahan">("kecamatan");
  const [selectedArea, setSelectedArea] = useState<{ name: string; count: number; level: string } | null>(null);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    ensurePmtilesProtocol();

    const map = new MapLibreMap({
      container: containerRef.current,
      style: {
        version: 8,
        name: "Koroplet Medan",
        sources: {},
        layers: [
          {
            id: "bg",
            type: "background",
            paint: { "background-color": "#EEF4FB" },
          },
        ],
      },
      bounds: MEDAN_BOUNDS,
      fitBoundsOptions: { padding: 18 },
      maxBounds: [
        [98.48, 3.4],
        [98.84, 3.86],
      ],
      minZoom: 9.5,
      maxZoom: 14.5,
      attributionControl: false,
    });

    mapRef.current = map;

    map.on("load", async () => {
      try {
        const resp = await fetch("/data/admin_areas.geojson");
        const gj = (await resp.json()) as AdminFeatureCollection;
        rawAdminRef.current = gj;

        map.addSource("choropleth-src", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });

        map.addLayer({
          id: "choropleth-fill",
          type: "fill",
          source: "choropleth-src",
          paint: {
            "fill-color": [
              "step",
              ["coalesce", ["get", "count"], 0],
              "#FAF8F3",
              1,
              "#A6E3FA",
              2,
              "#49ACEF",
              4,
              "#1B67D1",
              7,
              "#0D2C87",
            ],
            "fill-opacity": 0.9,
          },
        });

        map.addLayer({
          id: "choropleth-line",
          type: "line",
          source: "choropleth-src",
          paint: {
            "line-color": "#16326E",
            "line-width": 1,
            "line-opacity": 0.45,
          },
        });

        map.on("click", "choropleth-fill", (e) => {
          const feat = e.features?.[0];
          if (!feat?.properties) return;
          setSelectedArea({
            name: String(feat.properties.name),
            count: Number(feat.properties.count ?? 0),
            level: String(feat.properties.level),
          });
        });

        map.on("mouseenter", "choropleth-fill", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "choropleth-fill", () => {
          map.getCanvas().style.cursor = "";
        });

        setMapReady(true);
      } catch {
        setMapReady(false);
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const raw = rawAdminRef.current;
    if (!map || !raw || !mapReady) return;

    const countsMap = level === "kecamatan" ? kecCounts : kelCounts;
    const filteredFeatures = raw.features
      .filter((f) => f.properties.level === level && f.geometry)
      .map((f) => ({
        ...f,
        properties: {
          ...f.properties,
          count: countsMap[f.properties.code] ?? 0,
        },
      }));

    const src = map.getSource("choropleth-src") as GeoJSONSource | undefined;
    src?.setData({
      type: "FeatureCollection",
      features: filteredFeatures,
    });
  }, [kecCounts, kelCounts, level, mapReady]);

  return (
    <section className="rounded-2xl border border-[#16326E]/12 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-editorial text-base font-bold text-[#16326E]">
            Di mana sebaran spasial kejadian banjir?
          </h3>
          <p className="mt-0.5 text-xs text-slate-600">
            Ketuk wilayah pada peta koroplet untuk melihat jumlah kejadian tercatat.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Tingkat wilayah peta koroplet"
          className="inline-flex rounded-xl bg-[#EEF4FB] p-1"
        >
          {(["kecamatan", "kelurahan"] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              role="radio"
              aria-checked={level === lvl}
              onClick={() => {
                setLevel(lvl);
                setSelectedArea(null);
              }}
              className={`min-h-11 rounded-lg px-3 text-xs font-bold capitalize transition ${
                level === lvl
                  ? "bg-[#16326E] text-white shadow-xs"
                  : "text-[#16326E] hover:bg-white/70"
              }`}
            >
              {lvl === "kecamatan" ? "21 Kecamatan" : "151 Kelurahan"}
            </button>
          ))}
        </div>
      </div>

      <div className="relative mt-3 h-[340px] w-full overflow-hidden rounded-xl border border-[#16326E]/15">
        <div ref={containerRef} className="h-full w-full" aria-label="Peta koroplet kejadian banjir Kota Medan" />

        {selectedArea ? (
          <div className="pointer-events-none absolute left-3 top-3 rounded-xl bg-white/95 px-3 py-2 text-xs shadow-md ring-1 ring-[#16326E]/15">
            <p className="font-extrabold text-[#16326E]">
              {selectedArea.level === "kelurahan" ? `Kel. ${selectedArea.name}` : selectedArea.name}
            </p>
            <p className="tabular-nums font-semibold text-[#0E4A2E]">
              {selectedArea.count} kejadian tercatat
            </p>
          </div>
        ) : null}

        {/* Legenda skala monokromatik biru */}
        <div className="absolute bottom-2.5 left-2.5 flex flex-wrap items-center gap-2 rounded-lg bg-white/95 px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 shadow-xs ring-1 ring-[#16326E]/10">
          {[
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
          ))}
        </div>
      </div>
    </section>
  );
}
