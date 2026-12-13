"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, Search, X } from "lucide-react";
import { MascotLogo } from "@/components/brand/MascotLogo";
import type { RiskRegionScope } from "@/lib/map/whatIfSimulator";

export interface KelurahanJumpTarget {
  code: string;
  name: string;
  kecamatan: string;
  adm4?: string;
  level?: "kabkota" | "kelurahan" | "hotspot";
  preferredScope?: RiskRegionScope;
  zoom?: number;
  coordinates: [number, number]; // [lon, lat]
}

const HOTSPOT_PRESETS: KelurahanJumpTarget[] = [
  { code: "12.07.26.2015", adm4: "12.07.26.2015", name: "Depan Unimed (Jl. Willem Iskandar)", kecamatan: "Percut Sei Tuan, Deli Serdang", level: "hotspot", preferredScope: "mebidang", zoom: 14.2, coordinates: [98.7171, 3.6091] },
  { code: "12.71.15.1001", adm4: "12.71.15.1001", name: "Kel. Aur (Kampung Aur)", kecamatan: "Medan Maimun, Kota Medan", level: "kelurahan", preferredScope: "medan", zoom: 15.0, coordinates: [98.6806, 3.5819] },
  { code: "12.71.08.1001", adm4: "12.71.08.1001", name: "Kel. Belawan I (Rob Pesisir)", kecamatan: "Medan Belawan, Kota Medan", level: "kelurahan", preferredScope: "medan", zoom: 14.2, coordinates: [98.685, 3.775] },
  { code: "12.07.02", adm4: "12.07.02.2001", name: "Tanjung Morawa & Sei Belumai", kecamatan: "Kab. Deli Serdang", level: "hotspot", preferredScope: "mebidang", zoom: 12.6, coordinates: [98.7941, 3.5195] },
  { code: "12.07.26.2005", adm4: "12.07.26.2005", name: "Jl. Perhubungan Laut Dendang & Sampali", kecamatan: "Percut Sei Tuan, Deli Serdang", level: "hotspot", preferredScope: "mebidang", zoom: 13.6, coordinates: [98.7267, 3.6207] },
  { code: "12.75", adm4: "12.75.01.1001", name: "Kota Binjai (Sungai Bingai)", kecamatan: "Mebidang, Sumut", level: "kabkota", preferredScope: "mebidang", zoom: 12.5, coordinates: [98.4854, 3.6001] },
  { code: "12.05", adm4: "12.05.07.1001", name: "Kab. Langkat (Stabat - Tanjung Pura)", kecamatan: "Sumatera Utara", level: "kabkota", preferredScope: "sumut", zoom: 10.2, coordinates: [98.426, 3.85] },
  { code: "12.76", adm4: "12.76.02.1001", name: "Kota Tebing Tinggi (Sungai Padang)", kecamatan: "Sumatera Utara", level: "kabkota", preferredScope: "sumut", zoom: 11.4, coordinates: [99.1625, 3.3285] },
  { code: "12.01", adm4: "12.01.03.1001", name: "Kab. Tapanuli Tengah & Sibolga", kecamatan: "Pantai Barat Sumut", level: "kabkota", preferredScope: "sumut", zoom: 10.6, coordinates: [98.826, 1.693] },
  { code: "12.78", adm4: "12.78.01.1001", name: "Kota Gunungsitoli & Kep. Nias", kecamatan: "Kepulauan Nias, Sumut", level: "kabkota", preferredScope: "sumut", zoom: 10.4, coordinates: [97.614, 1.283] },
];

function computeFeatureCentroid(geom: GeoJSON.Geometry): [number, number] | null {
  let ring: number[][] | null = null;
  if (geom.type === "Polygon") {
    ring = geom.coordinates[0] ?? null;
  } else if (geom.type === "MultiPolygon") {
    ring = geom.coordinates[0]?.[0] ?? null;
  }
  if (!ring || ring.length === 0) return null;
  let sumLon = 0;
  let sumLat = 0;
  for (const pt of ring) {
    sumLon += pt[0];
    sumLat += pt[1];
  }
  return [sumLon / ring.length, sumLat / ring.length];
}

interface KelurahanQuickJumpProps {
  onSelect: (target: KelurahanJumpTarget) => void;
}

export function KelurahanQuickJump({ onSelect }: KelurahanQuickJumpProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [allAreas, setAllAreas] = useState<KelurahanJumpTarget[]>(HOTSPOT_PRESETS);
  const [loadedFull, setLoadedFull] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open || loadedFull) return;
    let cancelled = false;
    Promise.all([
      fetch("/data/sumut_kabkota.geojson").then((r) => (r.ok ? r.json() : null)),
      fetch("/data/admin_areas.geojson").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(
        ([sumutFc, medanFc]: [
          GeoJSON.FeatureCollection | null,
          GeoJSON.FeatureCollection | null,
        ]) => {
          if (cancelled) return;
          const results: KelurahanJumpTarget[] = [...HOTSPOT_PRESETS.filter((h) => h.level === "hotspot")];

          if (sumutFc?.features) {
            for (const f of sumutFc.features) {
              const p = f.properties as Record<string, unknown> | null;
              const code = typeof p?.code === "string" ? p.code : "";
              const shortName =
                typeof p?.short_name === "string"
                  ? p.short_name
                  : typeof p?.name === "string"
                    ? p.name
                    : "";
              const lon = Number(p?.centroid_lon);
              const lat = Number(p?.centroid_lat);
              if (!code || !shortName || !Number.isFinite(lon) || !Number.isFinite(lat)) continue;
              const preferredScope: RiskRegionScope =
                code === "12.71"
                  ? "medan"
                  : code === "12.07" || code === "12.75"
                    ? "mebidang"
                    : "sumut";
              results.push({
                code,
                adm4: typeof p?.adm4 === "string" ? p.adm4 : undefined,
                name: shortName,
                kecamatan:
                  code === "12.71"
                    ? "Kota Medan (Detail Res-9)"
                    : code === "12.07" || code === "12.75"
                      ? "Koridor Mebidang (Res-8)"
                      : "Sumatera Utara (Res-6)",
                level: "kabkota",
                preferredScope,
                zoom: code === "12.71" ? 13.0 : code === "12.07" || code === "12.75" ? 11.4 : 9.8,
                coordinates: [lon, lat],
              });
            }
          }

          if (medanFc?.features) {
            const kecNames = new Map<string, string>();
            for (const f of medanFc.features) {
              const p = f.properties as Record<string, string | null> | null;
              if (p?.level === "kecamatan" && p.code && p.name) {
                kecNames.set(p.code, p.name);
              }
            }
            for (const f of medanFc.features) {
              const p = f.properties as Record<string, string | null> | null;
              if (p?.level !== "kelurahan" || !p.code || !p.name || !f.geometry) continue;
              const center = computeFeatureCentroid(f.geometry);
              if (!center) continue;
              results.push({
                code: p.code,
                adm4: p.code,
                name: `Kel. ${p.name}`,
                kecamatan: `${(p.parent_code ? kecNames.get(p.parent_code) : "") ?? "Medan"}, Kota Medan`,
                level: "kelurahan",
                preferredScope: "medan",
                zoom: 15.0,
                coordinates: center,
              });
            }
          }

          if (results.length > 0) {
            results.sort((a, b) => {
              const ord = { hotspot: 0, kabkota: 1, kelurahan: 2 };
              const oa = ord[a.level ?? "kelurahan"];
              const ob = ord[b.level ?? "kelurahan"];
              if (oa !== ob) return oa - ob;
              return a.name.localeCompare(b.name, "id");
            });
            setAllAreas(results);
            setLoadedFull(true);
          }
        }
      )
      .catch(() => {
        // Tetap pakai preset hotspot Sumut jika gagal memuat GeoJSON
      });
    return () => {
      cancelled = true;
    };
  }, [loadedFull, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClickOutside);
    };
  }, [open]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return HOTSPOT_PRESETS;
    return allAreas
      .filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.kecamatan.toLowerCase().includes(q) ||
          a.code.includes(q)
      )
      .slice(0, 10);
  }, [allAreas, query]);

  return (
    <div ref={wrapperRef} className="pointer-events-auto relative w-full max-w-[360px]">
      <h1 className="sr-only">Peta Banjir Sumatera Utara &amp; Kota Medan: Analitik Spasial 3D/2D &amp; AI</h1>
      <div className="flex h-12 items-center gap-2 rounded-2xl bg-[#FAF8F3] px-2.5 shadow-[0_6px_18px_rgba(14,34,80,0.18)] ring-1 ring-[#16326E]/15">
        <span className="md:hidden">
          <MascotLogo size="sm" />
        </span>
        <Search className="hidden h-4 w-4 shrink-0 text-[#16326E]/70 md:block" aria-hidden="true" />
        <label htmlFor="quick-jump-kel-input" className="sr-only">
          Cari 33 Kab/Kota Sumut, Depan Unimed, Deli Serdang, atau 151 kelurahan Medan
        </label>
        <input
          ref={inputRef}
          id="quick-jump-kel-input"
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          placeholder="Cari Unimed, Deli Serdang, Medan, 33 Kab/Kota..."
          className="h-full min-w-0 flex-1 bg-transparent text-xs font-semibold text-slate-900 placeholder:font-medium placeholder:text-slate-500 focus:outline-none sm:text-[13px]"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label="Hapus kata kunci pencarian"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div
          role="listbox"
          aria-label="Daftar wilayah Sumatera Utara, Deli Serdang, dan Kota Medan"
          className="absolute inset-x-0 top-full z-50 mt-1.5 w-full rounded-2xl bg-[#FAF8F3] p-2.5 shadow-[0_14px_34px_rgba(14,34,80,0.28)] ring-1 ring-[#16326E]/15"
        >
          <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            {query.trim()
              ? `Hasil (${matches.length} wilayah Sumut & Medan)`
              : "Titik Rawan Sumut, Depan Unimed & Medan"}
          </p>

          <ul className="max-h-[min(240px,42dvh)] space-y-0.5 overflow-y-auto">
            {matches.length === 0 ? (
              <li className="rounded-xl px-2.5 py-2 text-xs text-slate-600">
                Wilayah tidak ditemukan di Sumatera Utara.
              </li>
            ) : (
              matches.map((item) => (
                <li key={item.code}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(item);
                      setOpen(false);
                      setQuery("");
                    }}
                    className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition hover:bg-[#EEF4FB]"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 font-bold text-[#16326E]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F0A818]" aria-hidden="true" />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="shrink-0 truncate text-[11px] text-slate-600">{item.kecamatan}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
