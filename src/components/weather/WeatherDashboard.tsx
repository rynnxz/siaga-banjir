"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as echarts from "echarts/core";
import { BarChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { SourceChip } from "@/components/layout/SourceChip";
import { AttributionFooter } from "@/components/layout/AttributionFooter";
import { PushSubscribeButton } from "@/components/weather/PushSubscribeButton";
import { recordBadgeActivity } from "@/lib/badges";
import type { WeatherPayload } from "@/lib/server/weatherData";

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

interface WeatherDashboardProps {
  initialData: WeatherPayload;
}

function RainChartCard({
  points,
  locationLabel,
}: {
  points: WeatherPayload["hourlyRain"];
  locationLabel: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || points.length === 0) return;

    const chart = echarts.init(el, undefined, { renderer: "canvas" });
    chartRef.current = chart;

    chart.setOption({
      animationDuration: 300,
      backgroundColor: "#FFFFFF",
      tooltip: {
        trigger: "axis",
        backgroundColor: "#0E2250",
        borderWidth: 0,
        textStyle: { color: "#FFFFFF", fontSize: 12 },
        valueFormatter: (val: unknown) => `${val} mm/jam`,
      },
      grid: { left: 42, right: 16, top: 20, bottom: 52 },
      xAxis: {
        type: "category",
        data: points.map((p) => p.label),
        axisLabel: {
          color: "#475569",
          fontSize: 10,
          interval: 5,
          rotate: 28,
        },
        axisLine: { lineStyle: { color: "#CBD5E1" } },
      },
      yAxis: {
        type: "value",
        name: "mm/jam",
        nameTextStyle: { color: "#475569", fontSize: 10 },
        minInterval: 1,
        axisLabel: { color: "#475569", fontSize: 11 },
        splitLine: { lineStyle: { color: "#E2E8F0", type: "dashed" } },
      },
      series: [
        {
          name: "Curah hujan",
          type: "bar",
          data: points.map((p) => ({
            value: p.precipitationMm,
            itemStyle: {
              color:
                p.precipitationMm >= 10
                  ? "#0D2C87"
                  : p.precipitationMm >= 4
                    ? "#1B67D1"
                    : "#49ACEF",
              borderRadius: [3, 3, 0, 0],
            },
          })),
          barMaxWidth: 14,
        },
      ],
    });

    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, [points]);

  const handleDownloadPng = () => {
    const chart = chartRef.current;
    if (!chart) return;
    const dataUrl = chart.getDataURL({
      type: "png",
      pixelRatio: 2,
      backgroundColor: "#FFFFFF",
    });
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `curah-hujan-72jam-${locationLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[#16326E]/10 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#16326E]">
            Prakiraan Curah Hujan Per Jam (72 Jam)
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Model cuaca Open-Meteo untuk koordinat {locationLabel} (zona WIB). Intensitas tinggi (&gt;=10 mm/jam) diwarnai biru tua.
          </p>
        </div>
        {points.length > 0 && (
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#EEF4FB] px-3 py-1.5 text-xs font-semibold text-[#16326E] transition hover:bg-[#dce9f8]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Unduh PNG
          </button>
        )}
      </div>

      {points.length === 0 ? (
        <div className="mt-4 rounded-xl bg-[#FAF8F3] p-5 text-center text-sm text-slate-600 ring-1 ring-slate-200">
          Data curah hujan per jam Open-Meteo sedang tidak dapat dijangkau. Prakiraan 3 jam BMKG di atas tetap tersedia.
        </div>
      ) : (
        <div
          ref={containerRef}
          className="mt-3 h-[260px] w-full"
          role="img"
          aria-label={`Grafik batang curah hujan 72 jam ke depan untuk ${locationLabel}`}
        />
      )}
    </section>
  );
}

export function WeatherDashboard({ initialData }: WeatherDashboardProps) {
  const [data, setData] = useState<WeatherPayload>(initialData);
  const [selectedKab, setSelectedKab] = useState<string>(() =>
    initialData.adm4.slice(0, 5) || "12.71"
  );
  const [selectedKel, setSelectedKel] = useState<string>(initialData.adm4);
  const [selectedKec, setSelectedKec] = useState<string>(() => {
    const found = initialData.kelurahanOptions.find((k) => k.code === initialData.adm4);
    return found?.parentCode ?? initialData.kecamatanOptions[0]?.code ?? "12.71.15";
  });
  const [activeDayIdx, setActiveDayIdx] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    recordBadgeActivity({ type: "weather_checked" });
  }, []);

  const isMedan = selectedKab === "12.71";

  const filteredKelurahan = useMemo(() => {
    return data.kelurahanOptions.filter((k) => k.parentCode === selectedKec);
  }, [data.kelurahanOptions, selectedKec]);

  const fetchForAdm4 = async (adm4Code: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/weather?adm4=${encodeURIComponent(adm4Code)}`);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error ?? "Gagal mengambil prakiraan BMKG.");
      }
      setData(json as WeatherPayload);
      setActiveDayIdx(0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat prakiraan cuaca.");
    } finally {
      setLoading(false);
    }
  };

  const handleKabKotaChange = (nextKab: string) => {
    setSelectedKab(nextKab);
    if (nextKab === "12.71") {
      const firstKel =
        data.kelurahanOptions.find((k) => k.code === selectedKel) ??
        data.kelurahanOptions[0];
      if (firstKel) {
        setSelectedKec(firstKel.parentCode ?? "12.71.15");
        setSelectedKel(firstKel.code);
        void fetchForAdm4(firstKel.code);
      }
      return;
    }
    const kabObj = data.kabkotaOptions.find((k) => k.code === nextKab);
    if (kabObj?.adm4) {
      setSelectedKel(kabObj.adm4);
      void fetchForAdm4(kabObj.adm4);
    }
  };

  const handleKecamatanChange = (nextKec: string) => {
    setSelectedKec(nextKec);
    const firstKel = data.kelurahanOptions.find((k) => k.parentCode === nextKec);
    if (firstKel) {
      setSelectedKel(firstKel.code);
      void fetchForAdm4(firstKel.code);
    }
  };

  const handleKelurahanChange = (nextKel: string) => {
    setSelectedKel(nextKel);
    void fetchForAdm4(nextKel);
  };

  const activeDay = data.days[activeDayIdx] ?? data.days[0] ?? null;
  const firstSlot = data.days[0]?.slots[0] ?? null;

  return (
    <main className="mx-auto min-h-dvh max-w-6xl px-4 pb-28 pt-5 sm:px-6 md:pb-12">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#16326E]/10 pb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0E4A2E]">
            Prakiraan Resmi &amp; Peringatan Dini · Sumatera Utara
          </p>
          <h1 className="font-editorial mt-0.5 text-2xl font-bold text-[#16326E] sm:text-3xl">
            Cuaca &amp; Nowcast BMKG
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Prakiraan 3 hari per 3 jam level kelurahan (kode Kemendagri{" "}
            <span className="font-mono text-xs text-[#16326E]">{data.location.adm4}</span>) di-cache{" "}
            {data.cacheTtlHours} jam di server agar ramah batas kuota 60 permintaan/menit BMKG.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SourceChip
            sourceName="BMKG API"
            dateLabel="Cache 3 jam"
            confidence={3}
            sourceUrl="https://data.bmkg.go.id/"
          />
          <SourceChip
            sourceName="Open-Meteo"
            dateLabel="72 jam"
            confidence={2}
            sourceUrl="https://open-meteo.com/"
          />
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-xl bg-[#16326E] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0E2250]"
          >
            Kembali ke Peta
          </Link>
        </div>
      </header>

      {/* Peringatan Dini Nowcast BMKG Sumatera Utara */}
      <section aria-label="Peringatan dini nowcast BMKG" className="mt-4">
        {data.nowcast.hasActiveAlert ? (
          <div className="rounded-2xl border border-[#F0A818] bg-[#FFF8E6] p-4 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#B45309] text-xs font-extrabold text-white">
                  !
                </span>
                <h2 className="text-sm font-extrabold text-[#7C2D12]">
                  Peringatan Dini Nowcast BMKG Aktif di Sumatera Utara ({data.nowcast.sumutAlerts.length})
                </h2>
              </div>
              <SourceChip
                sourceName="BMKG Nowcast RSS"
                dateLabel="CAP Resmi"
                confidence={3}
                sourceUrl="https://www.bmkg.go.id/alerts/nowcast/id/rss.xml"
              />
            </div>
            <div className="mt-3 space-y-2.5">
              {data.nowcast.sumutAlerts.map((alert) => (
                <article
                  key={alert.guid}
                  className="rounded-xl bg-white p-3.5 text-sm ring-1 ring-[#F0A818]/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold text-[#16326E]">{alert.title}</h3>
                    <span className="text-[11px] font-medium text-slate-600">{alert.pubDate}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                    {alert.description}
                  </p>
                  {alert.link && (
                    <a
                      href={alert.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex text-xs font-semibold text-[#16326E] underline decoration-[#16326E]/40 hover:text-[#0E2250]"
                    >
                      Buka berkas peringatan resmi BMKG
                    </a>
                  )}
                </article>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#EEF6F0] px-4 py-3.5 ring-1 ring-[#0E4A2E]/20">
            <div className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0E4A2E] text-[11px] font-bold text-white"
              >
                ✓
              </span>
              <div>
                <p className="text-sm font-bold text-[#0E4A2E]">
                  Tidak ada peringatan dini nowcast BMKG aktif untuk Sumatera Utara saat ini
                </p>
                <p className="mt-0.5 text-xs text-slate-700">
                  Feed RSS nowcast nasional BMKG dipantau otomatis setiap 15 menit (saat ini tercatat{" "}
                  <span className="font-semibold tabular-nums">{data.nowcast.nationalCount}</span>{" "}
                  peringatan di provinsi lain Indonesia).
                </p>
              </div>
            </div>
            <SourceChip
              sourceName="BMKG Nowcast RSS"
              dateLabel={data.nowcast.isFallbackCache ? "Cache sampel" : "Pantau 15 mnt"}
              confidence={3}
              sourceUrl="https://www.bmkg.go.id/alerts/nowcast/id/rss.xml"
            />
          </div>
        )}
      </section>

      {/* Pemilih 33 Kab/Kota Sumatera Utara + Detail 151 Kelurahan Kota Medan */}
      <section
        aria-label="Pilih lokasi prakiraan cuaca Sumatera Utara"
        className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[#16326E]/10"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <div>
            <label
              htmlFor="cuaca-kabkota"
              className="block text-xs font-bold text-[#16326E]"
            >
              Kabupaten / Kota Sumut ({data.kabkotaOptions.length})
            </label>
            <select
              id="cuaca-kabkota"
              value={selectedKab}
              onChange={(e) => handleKabKotaChange(e.target.value)}
              disabled={loading}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-sm font-medium text-slate-900 focus:border-[#16326E] focus:outline-2 focus:outline-[#16326E]"
            >
              {data.kabkotaOptions.map((kab) => (
                <option key={kab.code} value={kab.code}>
                  {kab.shortName}
                  {kab.hasHighResPilot ? " (Detail 151 Kel)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="cuaca-kecamatan"
              className="block text-xs font-bold text-[#16326E]"
            >
              Kecamatan {isMedan ? `Kota Medan (${data.kecamatanOptions.length})` : "(Khusus Medan)"}
            </label>
            <select
              id="cuaca-kecamatan"
              value={selectedKec}
              onChange={(e) => handleKecamatanChange(e.target.value)}
              disabled={loading || !isMedan}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-sm font-medium text-slate-900 focus:border-[#16326E] focus:outline-2 focus:outline-[#16326E] disabled:opacity-55"
            >
              {isMedan ? (
                data.kecamatanOptions.map((kec) => (
                  <option key={kec.code} value={kec.code}>
                    {kec.name}
                  </option>
                ))
              ) : (
                <option value="">Ibu kota {data.location.kecamatan || "terpilih"}</option>
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="cuaca-kelurahan"
              className="block text-xs font-bold text-[#16326E]"
            >
              Kelurahan / Desa (adm4 BMKG)
            </label>
            <select
              id="cuaca-kelurahan"
              value={selectedKel}
              onChange={(e) => handleKelurahanChange(e.target.value)}
              disabled={loading || !isMedan}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 text-sm font-medium text-slate-900 focus:border-[#16326E] focus:outline-2 focus:outline-[#16326E] disabled:opacity-55"
            >
              {isMedan ? (
                filteredKelurahan.map((kel) => (
                  <option key={kel.code} value={kel.code}>
                    {kel.name} ({kel.code})
                  </option>
                ))
              ) : (
                <option value={selectedKel}>
                  {data.location.kelurahan} ({data.location.adm4})
                </option>
              )}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#EEF4FB] px-3.5 py-2.5 text-xs text-[#16326E]">
            <div>
              <p className="font-bold">
                {data.location.kelurahan}, {data.location.kotkab || data.location.kecamatan}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                {data.location.lat.toFixed(4)}° LU, {data.location.lon.toFixed(4)}° BT
                {data.isFallbackCache ? " · Cache cadangan" : " · Live BMKG"}
              </p>
            </div>
            {loading && (
              <span className="rounded-full bg-[#16326E] px-2.5 py-1 text-[11px] font-semibold text-white">
                Memuat...
              </span>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#16326E]/10 pt-3">
          <PushSubscribeButton
            kelurahanCode={data.location.adm4}
            kelurahanName={data.location.kelurahan}
          />
          <span className="text-[11px] text-slate-600">
            Opsional · hanya menyimpan kode kelurahan &amp; endpoint push (tanpa PII).
          </span>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900 ring-1 ring-red-200"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => void fetchForAdm4(selectedKel)}
              className="min-h-11 rounded-lg bg-red-800 px-3 py-1 text-xs font-bold text-white hover:bg-red-900"
            >
              Coba Lagi
            </button>
          </div>
        )}
      </section>

      {/* 3 KPI Ringkas */}
      <section
        aria-label="Ringkasan indikator cuaca"
        className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3"
      >
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[#16326E]/10">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Kondisi Terdekat (BMKG)
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-[#16326E] tabular-nums">
            {firstSlot ? `${firstSlot.tempC}°C` : "N/A"}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-700">
            {firstSlot
              ? `${firstSlot.weatherDesc} · Kelembapan ${firstSlot.humidityPct}% · ${firstSlot.timeLabel}`
              : "Data slot terdekat belum tersedia"}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[#16326E]/10">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Akumulasi Hujan 24 Jam
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-[#1B67D1] tabular-nums">
            {data.rainSummary.total24hMm} mm
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Estimasi Open-Meteo 24 jam ke depan. Waspada genangan lokal bila &gt;=50 mm/hari.
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[#16326E]/10">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Total 72 Jam &amp; Puncak Jam
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-[#0E4A2E] tabular-nums">
            {data.rainSummary.total72hMm} mm
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            Puncak: {data.rainSummary.maxHourlyMm} mm/jam ({data.rainSummary.peakTimeLabel})
          </p>
        </div>
      </section>

      {/* Prakiraan 3 Hari BMKG */}
      <section
        aria-label="Prakiraan cuaca 3 hari BMKG"
        className="mt-5 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[#16326E]/10 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#16326E]">
              Prakiraan 3 Hari Per 3 Jam (BMKG)
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Sumber: Badan Meteorologi, Klimatologi, dan Geofisika (BMKG) untuk Kel.{" "}
              {data.location.kelurahan}.
            </p>
          </div>

          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Pilih hari prakiraan">
            {data.days.map((day, idx) => {
              const selected = idx === activeDayIdx;
              return (
                <button
                  key={day.date}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveDayIdx(idx)}
                  className={`min-h-11 rounded-xl px-3.5 py-2 text-left text-xs font-bold transition ${
                    selected
                      ? "bg-[#16326E] text-white shadow-xs"
                      : "bg-[#FAF8F3] text-[#16326E] ring-1 ring-[#16326E]/15 hover:bg-[#EEF4FB]"
                  }`}
                >
                  <div>{day.dateLabel}</div>
                  <div
                    className={`mt-0.5 text-[10px] font-medium tabular-nums ${
                      selected ? "text-[#FCD34D]" : "text-slate-600"
                    }`}
                  >
                    {day.minTempC}–{day.maxTempC}°C · {day.totalRainMm} mm
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {activeDay ? (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {activeDay.slots.map((slot) => {
              const isRain = slot.rainMm3h > 0 || slot.weatherDesc.toLowerCase().includes("hujan");
              return (
                <article
                  key={slot.localDatetime || slot.datetimeUtc}
                  className={`rounded-xl p-3.5 ring-1 transition ${
                    isRain
                      ? "bg-[#EEF4FB] ring-[#49ACEF]/50"
                      : "bg-[#FAF8F3] ring-[#16326E]/10"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#16326E] tabular-nums">
                      {slot.timeLabel}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                        slot.rainMm3h >= 2
                          ? "bg-[#1B67D1] text-white"
                          : slot.rainMm3h > 0
                            ? "bg-[#A6E3FA] text-[#0E2250]"
                            : "bg-white text-slate-700 ring-1 ring-slate-200"
                      }`}
                    >
                      {slot.rainMm3h} mm/3j
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center gap-3">
                    {slot.iconUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={slot.iconUrl}
                        alt={slot.weatherDesc}
                        width={40}
                        height={40}
                        className="h-10 w-10 shrink-0"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-xs font-bold text-[#16326E]">
                        BMKG
                      </div>
                    )}
                    <div>
                      <p className="text-xl font-extrabold text-[#16326E] tabular-nums">
                        {slot.tempC}°C
                      </p>
                      <p className="text-xs font-semibold text-slate-800">{slot.weatherDesc}</p>
                    </div>
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-1.5 border-t border-[#16326E]/10 pt-2 text-[11px] text-slate-700 tabular-nums">
                    <div>
                      <dt className="text-slate-500">Kelembapan</dt>
                      <dd className="font-semibold text-slate-900">{slot.humidityPct}%</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Angin</dt>
                      <dd className="font-semibold text-slate-900">
                        {slot.windKmh} km/j {slot.windDir}
                      </dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-600">
            Slot prakiraan BMKG belum tersedia untuk kelurahan ini.
          </p>
        )}
      </section>

      {/* Grafik Curah Hujan Per Jam Open-Meteo */}
      <div className="mt-5">
        <RainChartCard
          points={data.hourlyRain}
          locationLabel={`Kel. ${data.location.kelurahan}, ${data.location.kecamatan}`}
        />
      </div>

      {/* Atribusi wajib & catatan */}
      <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 text-xs text-slate-600 ring-1 ring-[#16326E]/10">
        <p className="max-w-2xl leading-relaxed">
          Data prakiraan cuaca &amp; peringatan dini bersumber dari{" "}
          <strong className="text-[#16326E]">
            BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)
          </strong>{" "}
          dan model curah hujan per jam dari{" "}
          <strong className="text-[#16326E]">Open-Meteo (CC BY 4.0, non-komersial)</strong>.
          Informasi bersifat indikatif sebagai pendukung kesiapsiagaan banjir.
        </p>
        <AttributionFooter />
      </footer>
    </main>
  );
}
