"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, Search, X } from "lucide-react";

export interface KelurahanJumpTarget {
  code: string;
  name: string;
  kecamatan: string;
  coordinates: [number, number]; // [lon, lat]
}

const HOTSPOT_PRESETS: KelurahanJumpTarget[] = [
  { code: "12.71.15.1001", name: "Aur", kecamatan: "Medan Maimun", coordinates: [98.6806, 3.5819] },
  { code: "12.71.11.1001", name: "Gedung Johor", kecamatan: "Medan Johor", coordinates: [98.6744, 3.5326] },
  { code: "12.71.15.1005", name: "Sei Mati", kecamatan: "Medan Maimun", coordinates: [98.6838, 3.5754] },
  { code: "12.71.08.1001", name: "Belawan I", kecamatan: "Medan Belawan", coordinates: [98.6868, 3.7752] },
  { code: "12.71.21.1004", name: "Beringin", kecamatan: "Medan Selayang", coordinates: [98.6345, 3.5592] },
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
    fetch("/data/admin_areas.geojson")
      .then((r) => (r.ok ? r.json() : null))
      .then((fc: GeoJSON.FeatureCollection | null) => {
        if (cancelled || !fc?.features) return;
        const kecNames = new Map<string, string>();
        for (const f of fc.features) {
          const p = f.properties as Record<string, string | null> | null;
          if (p?.level === "kecamatan" && p.code && p.name) {
            kecNames.set(p.code, p.name);
          }
        }
        const kels: KelurahanJumpTarget[] = [];
        for (const f of fc.features) {
          const p = f.properties as Record<string, string | null> | null;
          if (p?.level !== "kelurahan" || !p.code || !p.name || !f.geometry) continue;
          const center = computeFeatureCentroid(f.geometry);
          if (!center) continue;
          kels.push({
            code: p.code,
            name: p.name,
            kecamatan: (p.parent_code ? kecNames.get(p.parent_code) : "") ?? "Kota Medan",
            coordinates: center,
          });
        }
        if (kels.length > 0) {
          kels.sort((a, b) => a.name.localeCompare(b.name, "id"));
          setAllAreas(kels);
          setLoadedFull(true);
        }
      })
      .catch(() => {
        // Tetap pakai 5 preset hotspot jika gagal memuat GeoJSON
      });
    return () => {
      cancelled = true;
    };
  }, [loadedFull, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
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
          a.code.includes(q),
      )
      .slice(0, 8);
  }, [allAreas, query]);

  return (
    <div ref={wrapperRef} className="pointer-events-auto relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          window.setTimeout(() => inputRef.current?.focus(), 40);
        }}
        aria-expanded={open}
        aria-label="Cari cepat 151 kelurahan Kota Medan"
        title="Cari cepat 151 kelurahan Kota Medan"
        className="flex h-11 items-center gap-1.5 rounded-xl bg-white/95 px-2.5 text-xs font-bold text-[#16326E] shadow-[0_6px_18px_rgba(15,40,90,0.2)] ring-1 ring-[#16326E]/10 transition hover:bg-[#EEF4FB] active:scale-95 focus-visible:outline-2 focus-visible:outline-[#F0A818] sm:h-12 sm:px-3.5"
      >
        <Search className="h-4 w-4 shrink-0 text-[#16326E]" strokeWidth={2.3} aria-hidden="true" />
        <span className="hidden sm:inline">Cari Kelurahan...</span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Pencarian cepat kelurahan Medan"
          className="absolute right-0 mt-2 w-[276px] rounded-2xl bg-white/98 p-3 shadow-[0_14px_34px_rgba(14,34,80,0.32)] ring-1 ring-[#16326E]/15 backdrop-blur-md sm:w-[310px]"
        >
          <div className="flex items-center gap-1.5">
            <label htmlFor="quick-jump-kel-input" className="sr-only">
              Ketik nama kelurahan atau kecamatan Medan
            </label>
            <input
              ref={inputRef}
              id="quick-jump-kel-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ketik kelurahan (mis. Aur, Belawan)..."
              className="min-h-10 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-xs font-medium text-slate-900 focus:border-[#16326E] focus:outline-2 focus:outline-[#16326E]"
            />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup pencarian kelurahan"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            {query.trim() ? `Hasil (${matches.length} dari 151 kelurahan)` : "5 Titik Rawan Berulang"}
          </p>

          <ul className="mt-1.5 max-h-[220px] space-y-1 overflow-y-auto">
            {matches.length === 0 ? (
              <li className="rounded-xl bg-[#FAF8F3] px-3 py-2 text-xs text-slate-600">
                Kelurahan tidak ditemukan.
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
                    className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition hover:bg-[#EEF4FB]"
                  >
                    <span className="flex items-center gap-1.5 font-bold text-[#16326E]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F0A818]" aria-hidden="true" />
                      <span>{item.name}</span>
                    </span>
                    <span className="truncate text-[11px] text-slate-600">{item.kecamatan}</span>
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
