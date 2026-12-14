"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, X } from "lucide-react";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { FlowCell } from "@/lib/map/surfaceFlow";

interface Slot {
  localDatetime: string;
  weatherDesc: string;
  rainMm3h: number;
  rainAvailable: boolean;
}

function Outlook({
  focus,
  onDetails,
}: {
  focus: FlowCell;
  onDetails: () => void;
}) {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [index, setIndex] = useState(0);
  const valid = /^12\.\d{2}\.\d{2}\.\d{4}$/.test(focus.code);
  useEffect(() => {
    if (!valid) return;
    const abort = new AbortController();
    fetch("/api/weather?adm4=" + encodeURIComponent(focus.code), {
      signal: abort.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (abort.signal.aborted) return;
        if (
          !data ||
          data.forecastIsSample !== false ||
          data.location?.adm4 !== focus.code
        ) {
          setSlots([]);
          return;
        }
        const upcoming: Slot[] = data.days
          .flatMap((day: { slots: Slot[] }) => day.slots)
          .filter((slot: Slot) => {
            const time = Date.parse(
              slot.localDatetime.replace(" ", "T") + "+07:00",
            );
            return time >= Date.now() && time <= Date.now() + 72 * 3600000;
          });
        setSlots(upcoming);
      })
      .catch(() => {
        if (!abort.signal.aborted) setSlots([]);
      });
    return () => abort.abort();
  }, [focus.code, valid]);
  const slot = slots?.[index];
  const peak = slots
    ?.filter((s) => s.rainAvailable && s.rainMm3h > 0)
    .sort((a, b) => b.rainMm3h - a.rainMm3h)[0];
  function dateLabel(s: Slot) {
    return (
      new Date(s.localDatetime.replace(" ", "T") + "+07:00").toLocaleString(
        "id-ID",
        {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Jakarta",
        },
      ) + " WIB"
    );
  }
  const level =
    focus.score >= 70
      ? "sangat tinggi"
      : focus.score >= 50
        ? "tinggi"
        : focus.score >= 30
          ? "sedang"
          : "rendah";
  return (
    <div className="mt-2 text-sm">
      <strong>
        {focus.name} · Kerawanan dasar {level}
      </strong>
      {slot && slots ? (
        <>
          <div className="my-2 flex items-center justify-between gap-2">
            <span>
              {dateLabel(slot)} · {slot.weatherDesc}
              {slot.rainAvailable && " · " + slot.rainMm3h + " mm/3 jam"}
            </span>
            <button className="underline" onClick={onDetails}>
              Detail
            </button>
          </div>
          {peak && (
            <button
              className="block rounded-lg bg-cyan-50 px-2 py-1 text-left text-xs font-semibold text-cyan-950"
              onClick={() => setIndex(slots.indexOf(peak))}
            >
              Hujan terbanyak · {dateLabel(peak)} · {peak.rainMm3h} mm/3 jam →
            </button>
          )}
          <input
            className="my-2 w-full accent-teal-700"
            aria-label="Waktu prakiraan BMKG"
            type="range"
            min="0"
            max={slots.length - 1}
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
          />
          <p>
            {/hujan/i.test(slot.weatherDesc) ||
            (slot.rainAvailable && slot.rainMm3h > 0)
              ? "Ada potensi genangan di bagian rendah jika air hujan sulit mengalir."
              : "Prakiraan ini hanya mencakup cuaca setempat. Aliran dari hulu belum dimodelkan."}
          </p>
        </>
      ) : (
        <p>
          {valid && slots === null
            ? "Memuat prakiraan BMKG…"
            : "Prakiraan BMKG untuk titik ini belum tersedia."}
        </p>
      )}
      <p className="mt-1 text-xs text-slate-600">
        Jam dan kedalaman banjir belum dapat diprediksi.{" "}
        <a
          className="underline"
          href="https://www.bmkg.go.id/"
          target="_blank"
          rel="noreferrer"
        >
          Cek BMKG ↗
        </a>
      </p>
    </div>
  );
}

interface Props {
  mapRef: React.RefObject<MapLibreMap | null>;
  route: { focus: FlowCell; path: FlowCell[] };
  onClose: () => void;
  onOpenFullWeather: () => void;
}

export function WeatherTimelineBar({
  mapRef,
  route,
  onClose,
  onOpenFullWeather,
}: Props) {
  const { path, focus } = route;
  const [forecast, setForecast] = useState(false);
  const [playing, setPlaying] = useState(
    () =>
      path.length > 1 &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [progress, setProgress] = useState(0);
  const panel = useRef<HTMLElement>(null);
  const last = path.length - 1;
  const current = path[Math.floor(progress * last)];
  const finished = progress >= 1;
  useEffect(() => {
    if (!playing || forecast || finished) return;
    const timer = setInterval(
      () => setProgress((p) => Math.min(1, p + 0.005)),
      50,
    );
    return () => clearInterval(timer);
  }, [playing, forecast, finished]);
  const position = useRef(0);
  const showingForecast = useRef(false);
  const repaint = useRef<() => void>(() => {});
  useEffect(() => {
    position.current = progress;
    showingForecast.current = forecast;
    repaint.current();
  }, [progress, forecast]);
  useEffect(() => {
    const owner = mapRef;
    const map = owner.current;
    if (!map) return;
    const container = map.getContainer();
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 pointer-events-none z-10";
    container.append(canvas);
    const ctx = canvas.getContext("2d")!;
    const start = {
      center: map.getCenter(),
      zoom: map.getZoom(),
      pitch: map.getPitch(),
      bearing: map.getBearing(),
    };
    function paint() {
      const pts = path.map((c) => map!.project(c.point));
      const t = position.current * last;
      const idx = Math.floor(t);
      const a = pts[idx],
        b = pts[Math.min(last, idx + 1)];
      const x = a.x + (b.x - a.x) * (t - idx),
        y = a.y + (b.y - a.y) * (t - idx);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (showingForecast.current) {
        const point = map!.project(focus.point);
        ctx.beginPath();
        ctx.arc(point.x, point.y, 14, 0, Math.PI * 2);
        ctx.fillStyle = "#0f5257";
        ctx.fill();
        ctx.strokeStyle = "white";
        ctx.lineWidth = 4;
        ctx.stroke();
        return;
      }
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = "#07374c";
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.setLineDash([3, 9]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "white";
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      for (const p of pts.slice(0, idx + 1)) ctx.lineTo(p.x, p.y);
      ctx.lineTo(x, y);
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#2aeaff";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 10 + Math.max(0, t - last + 0.4) * 42, 0, 2 * Math.PI);
      ctx.fillStyle = "#00cfff88";
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.stroke();
      for (const i of new Set([0, last])) {
        ctx.fillStyle = i === 0 ? "#a4400a" : "#07374c";
        ctx.beginPath();
        ctx.arc(pts[i].x, pts[i].y, 15, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "white";
        ctx.font = "bold 15px system-ui";
        ctx.textAlign = "center";
        ctx.fillText(i === 0 ? "A" : "B", pts[i].x, pts[i].y + 5);
      }
    }
    function fit() {
      const w = container.clientWidth,
        h = container.clientHeight;
      const scale = Math.min(devicePixelRatio, 2);
      canvas.width = w * scale;
      canvas.height = h * scale;
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.scale(scale, scale);
      const xs = path.map((c) => c.point[0]),
        ys = path.map((c) => c.point[1]);
      const bottom = Math.max(
        40,
        h - (panel.current?.getBoundingClientRect().top ?? h) + 30,
      );
      map!.fitBounds(
        [
          [Math.min(...xs), Math.min(...ys)],
          [Math.max(...xs), Math.max(...ys)],
        ],
        {
          padding: {
            left: 42,
            right: 42,
            top: 65,
            bottom: Math.min(h - 105, bottom),
          },
          maxZoom: 15,
          pitch: 0,
          bearing: 0,
          duration: 0,
        },
      );
      paint();
    }
    repaint.current = paint;
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    if (panel.current) observer.observe(panel.current);
    map.on("move", paint);
    return () => {
      observer.disconnect();
      map.off("move", paint);
      repaint.current = () => {};
      canvas.remove();
      if (owner.current === map) map.jumpTo(start);
    };
  }, [mapRef, path, last, focus]);

  return (
    <section
      ref={panel}
      className="pointer-events-auto w-full max-w-[570px] max-h-[47dvh] overflow-auto rounded-2xl bg-white p-3 text-[#0F2E35] shadow-xl"
    >
      <header className="flex items-center gap-2 text-sm font-bold">
        <button
          aria-pressed={!forecast}
          className="rounded-lg p-2 aria-pressed:bg-[#103841] aria-pressed:text-white"
          onClick={() => setForecast(false)}
        >
          Aliran air
        </button>
        <button
          aria-pressed={forecast}
          className="rounded-lg p-2 aria-pressed:bg-[#103841] aria-pressed:text-white"
          onClick={() => {
            setPlaying(false);
            setForecast(true);
          }}
        >
          Prakiraan hujan
        </button>
        <button
          className="ml-auto p-2"
          aria-label="Tutup aliran air"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>
      {forecast ? (
        <Outlook focus={focus} onDetails={onOpenFullWeather} />
      ) : (
        <>
          <p className="mt-2 text-sm font-bold">
            A · {path[0].name} ({path[0].height} m){" "}
            {last > 0 && (
              <>
                {" "}
                → B · {path[last].name} ({path[last].height} m)
              </>
            )}
          </p>
          {last > 0 ? (
            <>
              <div className="flex items-center gap-3 py-2">
                <button
                  aria-label={
                    playing && progress < 1 ? "Jeda aliran" : "Putar aliran"
                  }
                  className="rounded-full bg-[#0f5257] p-3 text-white"
                  onClick={() => {
                    if (progress >= 1) {
                      setProgress(0);
                      setPlaying(true);
                    } else setPlaying(!playing);
                  }}
                >
                  {playing && progress < 1 ? (
                    <Pause size={17} />
                  ) : (
                    <Play size={17} />
                  )}
                </button>
                <input
                  type="range"
                  className="min-w-0 flex-1 accent-teal-700"
                  aria-label="Tahap aliran"
                  min={0}
                  max={100}
                  value={Math.round(progress * 100)}
                  onChange={(e) => {
                    setPlaying(false);
                    setProgress(Number(e.target.value) / 100);
                  }}
                />
                <span className="text-xs font-bold">
                  {Math.floor(progress * last) + 1}/{path.length}
                </span>
              </div>
              <p className="text-sm">
                {progress === 1 ? "Akhir jalur contoh" : "Air mengalir dari"} ·{" "}
                {current.name}, elevasi {current.height} m
              </p>
            </>
          ) : (
            <p className="text-sm">
              Tidak ditemukan jalur turun antararea di titik ini. Pilih titik
              lain.
            </p>
          )}
          <p className="mt-1 text-xs text-slate-600">
            Contoh jalur menurun antararea. Animasi menunjukkan urutan, bukan
            waktu tiba atau luas banjir. Drainase dan rembesan belum dihitung.
          </p>
        </>
      )}
    </section>
  );
}
