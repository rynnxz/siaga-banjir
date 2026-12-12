"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Award, CloudRain, FlaskConical, X } from "lucide-react";
import type { WeatherPayload } from "@/lib/server/weatherData";

const WeatherDashboard = dynamic(
  () => import("@/components/weather/WeatherDashboard").then((m) => m.WeatherDashboard),
  {
    ssr: false,
    loading: () => (
      <div className="p-6 text-center text-xs font-semibold text-slate-600">
        Memuat prakiraan cuaca BMKG...
      </div>
    ),
  }
);

const PassportDashboard = dynamic(
  () => import("@/components/badges/PassportDashboard").then((m) => m.PassportDashboard),
  {
    ssr: false,
    loading: () => (
      <div className="p-6 text-center text-xs font-semibold text-slate-600">
        Memuat Paspor Pelapor...
      </div>
    ),
  }
);

const LabsDashboard = dynamic(
  () => import("@/components/labs/LabsDashboard").then((m) => m.LabsDashboard),
  {
    ssr: false,
    loading: () => (
      <div className="p-6 text-center text-xs font-semibold text-slate-600">
        Memuat alat Rute Aman &amp; Simulasi DEM...
      </div>
    ),
  }
);

export type MapOverlayPanel = "cuaca" | "paspor" | "alat" | null;

interface MapOverlayModalsProps {
  activePanel: MapOverlayPanel;
  adm4Code?: string;
  onClose: () => void;
}

export function MapOverlayModals({
  activePanel,
  adm4Code = "12.71.15.1001",
  onClose,
}: MapOverlayModalsProps) {
  const [weatherData, setWeatherData] = useState<WeatherPayload | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherErr, setWeatherErr] = useState<string | null>(null);

  useEffect(() => {
    if (!activePanel) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activePanel, onClose]);

  useEffect(() => {
    if (activePanel !== "cuaca") return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setWeatherLoading(true);
        setWeatherErr(null);
      }
    });
    fetch(`/api/weather?adm4=${encodeURIComponent(adm4Code)}`)
      .then((r) => (r.ok ? (r.json() as Promise<WeatherPayload>) : null))
      .then((payload) => {
        if (cancelled) return;
        if (payload) {
          setWeatherData(payload);
        } else {
          setWeatherErr("Data prakiraan cuaca BMKG sedang tidak terjangkau.");
        }
      })
      .catch(() => {
        if (!cancelled) setWeatherErr("Gagal memuat data cuaca BMKG.");
      })
      .finally(() => {
        if (!cancelled) setWeatherLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activePanel, adm4Code]);

  if (!activePanel) return null;

  const meta =
    activePanel === "cuaca"
      ? { title: "Cuaca & Nowcast BMKG", icon: CloudRain }
      : activePanel === "paspor"
        ? { title: "Paspor Pelapor Medan", icon: Award }
        : { title: "Alat Peta: Rute Aman & Simulasi DEM", icon: FlaskConical };

  const Icon = meta.icon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0E2250]/55 p-0 md:items-center md:p-5 md:pl-[100px] lg:pl-[236px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl bg-[#FAF8F3] shadow-2xl ring-1 ring-[#16326E]/20 md:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 bg-[#16326E] px-4 py-3 text-white sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F0A818] text-[#0E2250]">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="font-editorial truncate text-base font-bold text-white sm:text-lg">
              {meta.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={`Tutup ${meta.title}`}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white transition hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-[#F0A818]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {activePanel === "cuaca" ? (
            weatherLoading && !weatherData ? (
              <div className="p-8 text-center text-xs font-semibold text-slate-600">
                Memuat prakiraan 3 hari BMKG &amp; curah hujan 72 jam...
              </div>
            ) : weatherErr && !weatherData ? (
              <div className="p-8 text-center text-xs font-semibold text-red-700">
                {weatherErr}
              </div>
            ) : weatherData ? (
              <WeatherDashboard initialData={weatherData} embedded />
            ) : null
          ) : activePanel === "paspor" ? (
            <PassportDashboard embedded onNavigate={onClose} />
          ) : (
            <LabsDashboard embedded />
          )}
        </div>
      </div>
    </div>
  );
}
