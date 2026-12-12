"use client";

import { useEffect, useState } from "react";
import { CloudRain, Pause, Play, X } from "lucide-react";

export interface TimelineForecastSlot {
  localDatetime: string;
  dayShort: string;
  timeLabel: string;
  tempC: number;
  humidityPct: number;
  rainMm3h: number;
  windKmh: number;
  weatherDesc: string;
  iconUrl: string;
}

interface WeatherTimelineBarProps {
  open: boolean;
  slots: TimelineForecastSlot[];
  selectedIndex: number;
  locationName: string;
  loading: boolean;
  onSelectIndex: (idx: number) => void;
  onOpenFullWeather?: () => void;
  onClose: () => void;
}

export function WeatherTimelineBar({
  open,
  slots,
  selectedIndex,
  locationName,
  loading,
  onSelectIndex,
  onOpenFullWeather,
  onClose,
}: WeatherTimelineBarProps) {
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!open || !playing || slots.length <= 1) return;
    const id = window.setInterval(() => {
      onSelectIndex((selectedIndex + 1) % slots.length);
    }, 1500);
    return () => window.clearInterval(id);
  }, [onSelectIndex, open, playing, selectedIndex, slots.length]);

  if (!open) return null;

  const current = slots[selectedIndex] ?? slots[0] ?? null;
  const maxRain = Math.max(2, ...slots.map((s) => s.rainMm3h));

  return (
    <section
      aria-label="Timeline prakiraan cuaca BMKG"
      className="pointer-events-auto w-full max-w-[600px] rounded-2xl bg-[#FAF8F3] p-3 shadow-[0_12px_30px_rgba(14,34,80,0.28)] ring-1 ring-[#16326E]/18"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            disabled={slots.length <= 1}
            aria-label={playing ? "Jeda simulasi waktu cuaca" : "Putar simulasi waktu cuaca"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#16326E] text-white transition hover:bg-[#0E2250] disabled:bg-slate-300"
          >
            {playing ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px]" aria-hidden="true" />
            )}
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <CloudRain className="h-3.5 w-3.5 shrink-0 text-[#1B67D1]" aria-hidden="true" />
              <p className="truncate text-xs font-extrabold text-[#16326E]">
                Timeline Cuaca · {locationName}
              </p>
            </div>
            {current ? (
              <p className="truncate text-[11px] font-medium text-slate-700 tabular-nums">
                {current.dayShort} {current.timeLabel} ·{" "}
                <strong className="text-[#16326E]">{current.tempC}°C</strong> ·{" "}
                {current.weatherDesc} ·{" "}
                <strong className={current.rainMm3h > 0 ? "text-[#1B67D1]" : "text-[#0E4A2E]"}>
                  {current.rainMm3h} mm/3j
                </strong>
              </p>
            ) : (
              <p className="text-[11px] text-slate-600">
                {loading ? "Memuat slot prakiraan BMKG..." : "Slot prakiraan belum tersedia."}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onOpenFullWeather ? (
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                onOpenFullWeather();
              }}
              className="inline-flex min-h-11 items-center rounded-xl bg-[#EEF4FB] px-3 text-[11px] font-bold text-[#16326E] hover:bg-[#dce9f8]"
            >
              3 Hari
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              onClose();
            }}
            aria-label="Tutup timeline cuaca"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {slots.length > 0 ? (
        <div className="mt-2.5">
          {/* Slider cepat lintas 24-72 jam */}
          <label htmlFor="weather-timeline-range" className="sr-only">
            Geser waktu prakiraan cuaca BMKG
          </label>
          <input
            id="weather-timeline-range"
            type="range"
            min={0}
            max={Math.max(0, slots.length - 1)}
            value={Math.min(selectedIndex, Math.max(0, slots.length - 1))}
            onChange={(e) => {
              setPlaying(false);
              onSelectIndex(Number(e.target.value));
            }}
            className="h-1.5 w-full cursor-pointer accent-[#1B67D1]"
          />

          {/* Deret pil waktu dengan batang curah hujan mini */}
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
            {slots.map((slot, idx) => {
              const active = idx === selectedIndex;
              const barHeight = Math.max(3, Math.round((slot.rainMm3h / maxRain) * 18));
              return (
                <button
                  key={`${slot.localDatetime}-${idx}`}
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    onSelectIndex(idx);
                  }}
                  className={`flex min-w-[66px] shrink-0 flex-col items-center rounded-xl px-2 py-1.5 text-center transition ${
                    active
                      ? "bg-[#16326E] text-white shadow-xs ring-2 ring-[#F0A818]"
                      : "bg-[#FAF8F3] text-slate-800 ring-1 ring-[#16326E]/10 hover:bg-[#EEF4FB]"
                  }`}
                >
                  <span
                    className={`text-[9px] font-bold uppercase ${
                      active ? "text-[#FCD34D]" : "text-slate-500"
                    }`}
                  >
                    {slot.dayShort}
                  </span>
                  <span className="text-[11px] font-extrabold tabular-nums">
                    {slot.timeLabel.replace(" WIB", "")}
                  </span>
                  <div className="mt-1 flex h-5 w-full items-end justify-center">
                    <span
                      className={`w-3 rounded-t-xs ${
                        slot.rainMm3h >= 2
                          ? active
                            ? "bg-[#F0A818]"
                            : "bg-[#1B67D1]"
                          : slot.rainMm3h > 0
                            ? "bg-[#49ACEF]"
                            : active
                              ? "bg-white/30"
                              : "bg-slate-200"
                      }`}
                      style={{ height: `${barHeight}px` }}
                    />
                  </div>
                  <span
                    className={`mt-0.5 text-[9px] font-semibold tabular-nums ${
                      active ? "text-blue-100" : "text-slate-600"
                    }`}
                  >
                    {slot.rainMm3h}mm
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
