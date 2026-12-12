"use client";

import { useEffect, useMemo, useState } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { Turnstile } from "@marsidev/react-turnstile";
import {
  Camera,
  Check,
  CheckCircle2,
  Droplets,
  MapPin,
  Send,
  X,
} from "lucide-react";
import { DEPTH_CLASSES } from "@/lib/map/style";
import {
  computeGeometryMetrics,
  type ReportGeometry,
  type ReportKind,
} from "@/lib/map/geometryPreview";
import { isPhotoNearLocation, type ProcessedPhoto } from "@/lib/photo";
import { getOrCreateAnonDeviceId } from "@/lib/deviceId";
import { PhotoUploader } from "@/components/report/PhotoUploader";
import { GeometryDrawer } from "@/components/report/GeometryDrawer";
import type { PublicFloodReport } from "@/lib/server/reportsStore";

interface ReportWizardProps {
  open: boolean;
  map: MapLibreMap | null;
  onClose: () => void;
  onSubmitted: (report: PublicFloodReport, storageMode: "supabase" | "local-preview") => void;
}

export function ReportWizard({
  open,
  map,
  onClose,
  onSubmitted,
}: ReportWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [photos, setPhotos] = useState<ProcessedPhoto[]>([]);
  const [kind, setKind] = useState<ReportKind>("line");
  const [geometry, setGeometry] = useState<ReportGeometry | null>(null);
  const [depthClass, setDepthClass] = useState<1 | 2 | 3 | 4>(2);
  const [locationLabel, setLocationLabel] = useState("");
  const [note, setNote] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || "";

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const metrics = useMemo(
    () => (geometry ? computeGeometryMetrics(geometry) : null),
    [geometry]
  );

  // Perbarui kecocokan GPS EXIF <= 300 m saat lokasi selesai digambar
  const photosWithGeoCheck = useMemo(() => {
    const centroid = metrics?.centroid ?? null;
    return photos.map((p) => ({
      ...p,
      photoGeoOk: isPhotoNearLocation(p.exifCoords, centroid),
    }));
  }, [photos, metrics]);

  const anyPhotoGeoMatch = photosWithGeoCheck.some((p) => p.photoGeoOk === true);

  function resetAndClose() {
    setStep(1);
    setPhotos([]);
    setGeometry(null);
    setLocationLabel("");
    setNote("");
    setHoneypot("");
    setTurnstileToken("");
    setSubmitError(null);
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (photosWithGeoCheck.length < 1 || !geometry) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const resp = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          geometry,
          depthClass,
          locationLabel: locationLabel.trim(),
          note: note.trim(),
          photos: photosWithGeoCheck.map((p) => ({
            originalDataUrl: p.originalDataUrl,
            thumbDataUrl: p.thumbDataUrl,
            phash: p.phash,
            photoGeoOk: p.photoGeoOk,
          })),
          clientDeviceId: getOrCreateAnonDeviceId(),
          turnstileToken,
          honeypot,
        }),
      });

      const data = (await resp.json()) as {
        error?: string;
        report?: PublicFloodReport;
        storageMode?: "supabase" | "local-preview";
      };

      if (!resp.ok || !data.report) {
        setSubmitError(data.error ?? "Gagal mengirim laporan. Coba lagi.");
        return;
      }

      onSubmitted(data.report, data.storageMode ?? "local-preview");
      resetAndClose();
    } catch {
      setSubmitError("Koneksi gagal saat mengirim laporan banjir.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) return null;

  // Tahap 2 memakai kanvas peta terbuka penuh bersama Terra Draw
  if (step === 2) {
    return (
      <GeometryDrawer
        map={map}
        active
        kind={kind}
        geometry={geometry}
        onChangeKind={setKind}
        onChangeGeometry={setGeometry}
        onConfirmStep={() => setStep(3)}
        onBackStep={() => setStep(1)}
        onCancel={resetAndClose}
      />
    );
  }

  const photoDone = photosWithGeoCheck.length >= 1;
  const geomDone = Boolean(geometry);
  const depthDone = step > 3;

  const canSubmit =
    photoDone &&
    geomDone &&
    locationLabel.trim().length >= 2 &&
    (!turnstileSiteKey || Boolean(turnstileToken)) &&
    !submitting;

  const geomSummary = !geometry
    ? "Belum ditandai di peta"
    : kind === "line"
      ? `Koridor garis ±${metrics?.lengthM ?? 0} m (buffer ±4 m)`
      : kind === "polygon"
        ? `Area poligon ±${(metrics?.areaM2 ?? 0).toLocaleString("id-ID")} m²`
        : "Titik genangan lokal";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-wizard-title"
      className="fixed inset-0 z-50 flex items-end justify-end bg-[#0E2250]/45 backdrop-blur-[2px] md:items-stretch"
      onClick={resetAndClose}
    >
      <div
        className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-[#FAF8F3] shadow-2xl ring-1 ring-[#16326E]/15 md:h-full md:max-h-none md:max-w-[500px] md:rounded-l-3xl md:rounded-tr-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Drawer */}
        <div className="flex items-center justify-between gap-3 bg-[#16326E] px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0A818] text-[#0E2250]">
              <Camera className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="report-wizard-title"
                className="font-editorial text-lg font-bold leading-tight text-white"
              >
                Alur Lapor Banjir Warga
              </h2>
              <p className="text-[11px] text-blue-100">
                Anonim · aktif 24 jam · EXIF foto dihapus otomatis
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Tutup form laporan"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/12 text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-[#F0A818]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Vertical Interactive Timeline Stepper */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <ol className="relative space-y-3" aria-label="Linimasa langkah pelaporan banjir">
            {/* LANGKAH 1: FOTO BUKTI */}
            <li className="relative pl-9">
              <span
                aria-hidden="true"
                className={`absolute left-[13px] top-8 bottom-[-16px] w-0.5 ${
                  photoDone ? "bg-[#0E4A2E]" : "bg-slate-300"
                }`}
              />
              <span
                aria-hidden="true"
                className={`absolute left-0 top-1 flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${
                  step === 1
                    ? "bg-[#16326E] text-[#FCD34D] ring-4 ring-[#F0A818]/40"
                    : photoDone
                      ? "bg-[#0E4A2E] text-white"
                      : "bg-slate-200 text-slate-600"
                }`}
              >
                {photoDone && step !== 1 ? <Check className="h-4 w-4" /> : "1"}
              </span>

              <div
                className={`rounded-2xl p-3.5 transition ${
                  step === 1
                    ? "bg-white shadow-sm ring-2 ring-[#16326E]/20"
                    : "bg-white/80 ring-1 ring-[#16326E]/10"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-[#16326E]">
                      01 · Foto Bukti Lapangan (Wajib)
                    </p>
                    {step !== 1 ? (
                      <p className="mt-0.5 text-[11px] font-medium text-[#0E4A2E]">
                        {photosWithGeoCheck.length} foto WebP siap (EXIF dibersihkan)
                      </p>
                    ) : null}
                  </div>
                  {step !== 1 ? (
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="min-h-9 rounded-lg bg-[#EEF4FB] px-2.5 text-[11px] font-bold text-[#16326E] hover:bg-[#dce9f8]"
                    >
                      Ubah
                    </button>
                  ) : null}
                </div>

                {step === 1 ? (
                  <div className="mt-3 space-y-3">
                    <PhotoUploader
                      photos={photosWithGeoCheck}
                      onChange={setPhotos}
                      targetCoords={metrics?.centroid ?? null}
                    />
                    <button
                      type="button"
                      disabled={!photoDone}
                      onClick={() => setStep(2)}
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0E4A2E] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#093621] disabled:bg-slate-300 disabled:text-slate-600"
                    >
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {photoDone
                          ? "Lanjut: Tandai Lokasi di Peta"
                          : "Unggah minimal 1 foto untuk melanjutkan"}
                      </span>
                    </button>
                  </div>
                ) : null}
              </div>
            </li>

            {/* LANGKAH 2: LOKASI & BENTUK 3D DI PETA */}
            <li className="relative pl-9">
              <span
                aria-hidden="true"
                className={`absolute left-[13px] top-8 bottom-[-16px] w-0.5 ${
                  geomDone ? "bg-[#0E4A2E]" : "bg-slate-300"
                }`}
              />
              <span
                aria-hidden="true"
                className={`absolute left-0 top-1 flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${
                  geomDone
                    ? "bg-[#0E4A2E] text-white"
                    : photoDone
                      ? "bg-[#16326E]/15 text-[#16326E]"
                      : "bg-slate-200 text-slate-500"
                }`}
              >
                {geomDone ? <Check className="h-4 w-4" /> : "2"}
              </span>

              <div className="rounded-2xl bg-white/85 p-3.5 ring-1 ring-[#16326E]/10">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-[#16326E]">
                      02 · Tandai Titik, Garis Jalan, atau Area 3D
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-600">
                      {geomSummary}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!photoDone}
                    onClick={() => setStep(2)}
                    className="min-h-9 shrink-0 rounded-lg bg-[#EEF4FB] px-2.5 text-[11px] font-bold text-[#16326E] hover:bg-[#dce9f8] disabled:opacity-45"
                  >
                    {geomDone ? "Gambar Ulang" : "Buka Peta"}
                  </button>
                </div>
              </div>
            </li>

            {/* LANGKAH 3: TINGGI GENANGAN AIR */}
            <li className="relative pl-9">
              <span
                aria-hidden="true"
                className={`absolute left-[13px] top-8 bottom-[-16px] w-0.5 ${
                  depthDone ? "bg-[#0E4A2E]" : "bg-slate-300"
                }`}
              />
              <span
                aria-hidden="true"
                className={`absolute left-0 top-1 flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${
                  step === 3
                    ? "bg-[#16326E] text-[#FCD34D] ring-4 ring-[#F0A818]/40"
                    : depthDone
                      ? "bg-[#0E4A2E] text-white"
                      : "bg-slate-200 text-slate-500"
                }`}
              >
                {depthDone ? <Check className="h-4 w-4" /> : "3"}
              </span>

              <div
                className={`rounded-2xl p-3.5 transition ${
                  step === 3
                    ? "bg-white shadow-sm ring-2 ring-[#16326E]/20"
                    : "bg-white/80 ring-1 ring-[#16326E]/10"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-[#16326E]">
                      03 · Perkiraan Tinggi Genangan Air
                    </p>
                    {step !== 3 ? (
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        {geomDone
                          ? `${DEPTH_CLASSES[depthClass].label} (~${Math.round(DEPTH_CLASSES[depthClass].meters * 100)} cm)`
                          : "Pilih setelah lokasi ditandai di peta"}
                      </p>
                    ) : null}
                  </div>
                  {step !== 3 && geomDone ? (
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="min-h-9 rounded-lg bg-[#EEF4FB] px-2.5 text-[11px] font-bold text-[#16326E] hover:bg-[#dce9f8]"
                    >
                      Ubah
                    </button>
                  ) : null}
                </div>

                {step === 3 ? (
                  <div className="mt-3 space-y-3">
                    <p className="text-[11px] text-slate-600">
                      Garis &amp; area dirender sebagai blok biru 3D dengan skala vertikal ×8 agar terlihat jelas di antara bangunan.
                    </p>
                    <div
                      role="radiogroup"
                      aria-label="Tinggi genangan air"
                      className="grid grid-cols-2 gap-2"
                    >
                      {([1, 2, 3, 4] as const).map((cls) => {
                        const info = DEPTH_CLASSES[cls];
                        const selected = depthClass === cls;
                        const darkText = cls <= 2;
                        return (
                          <button
                            key={cls}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setDepthClass(cls)}
                            className={`flex min-h-[72px] flex-col items-start justify-between rounded-xl border-2 p-2.5 text-left transition ${
                              selected
                                ? "border-[#16326E] ring-2 ring-[#F0A818]"
                                : "border-slate-200 hover:border-slate-400"
                            }`}
                            style={{
                              backgroundColor: info.color,
                              color: darkText ? "#0E2250" : "#FFFFFF",
                            }}
                          >
                            <span className="inline-flex items-center gap-1 text-sm font-extrabold">
                              <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
                              {info.label}
                            </span>
                            <span className="text-[11px] font-semibold opacity-95 tabular-nums">
                              ~{Math.round(info.meters * 100)} cm (3D: {(info.meters * 8).toFixed(1)} m)
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setStep(4)}
                      className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0E4A2E] px-4 text-xs font-bold text-white hover:bg-[#093621]"
                    >
                      Lanjut ke Detail &amp; Kirim Laporan
                    </button>
                  </div>
                ) : null}
              </div>
            </li>

            {/* LANGKAH 4: DETAIL & KIRIM */}
            <li className="relative pl-9">
              <span
                aria-hidden="true"
                className={`absolute left-0 top-1 flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${
                  step === 4
                    ? "bg-[#16326E] text-[#FCD34D] ring-4 ring-[#F0A818]/40"
                    : "bg-slate-200 text-slate-500"
                }`}
              >
                4
              </span>

              <div
                className={`rounded-2xl p-3.5 transition ${
                  step === 4
                    ? "bg-white shadow-sm ring-2 ring-[#16326E]/20"
                    : "bg-white/75 ring-1 ring-[#16326E]/10"
                }`}
              >
                <p className="text-xs font-extrabold text-[#16326E]">
                  04 · Keterangan Singkat &amp; Kirim ke Peta Live
                </p>
                {step !== 4 ? (
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Isi nama jalan/patokan lalu publikasikan ke peta 3D Medan &amp; Sumut.
                  </p>
                ) : (
                  <form onSubmit={handleSubmit} className="mt-3 space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#EEF4FB] px-3 py-2 text-[11px] text-slate-800">
                      <span className="font-bold text-[#16326E]">{geomSummary}</span>
                      <span>·</span>
                      <span className="font-semibold">{DEPTH_CLASSES[depthClass].label}</span>
                      {anyPhotoGeoMatch ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#0E4A2E] px-2 py-0.5 text-[10px] font-bold text-white">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          GPS foto cocok (&le;300 m)
                        </span>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="report-location-input"
                        className="block text-xs font-bold text-[#16326E]"
                      >
                        Nama jalan atau patokan lokasi (wajib)
                      </label>
                      <input
                        id="report-location-input"
                        type="text"
                        required
                        minLength={2}
                        maxLength={120}
                        value={locationLabel}
                        onChange={(e) => setLocationLabel(e.target.value)}
                        placeholder="Contoh: Jl. Brigjend Katamso dekat Simpang Aur"
                        className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 py-2 text-sm text-slate-900 focus:border-[#16326E] focus:outline-2 focus:outline-[#16326E]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="report-note-input"
                        className="block text-xs font-bold text-[#16326E]"
                      >
                        Catatan kondisi lapangan (opsional)
                      </label>
                      <textarea
                        id="report-note-input"
                        rows={2}
                        maxLength={500}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Contoh: Motor tidak bisa melintas, arus deras dari Sungai Deli."
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 py-2 text-sm text-slate-900 focus:border-[#16326E] focus:outline-2 focus:outline-[#16326E]"
                      />
                    </div>

                    {/* Honeypot anti-bot tersembunyi */}
                    <div className="sr-only" aria-hidden="true">
                      <label htmlFor="report-hp-field">Kosongkan kolom ini</label>
                      <input
                        id="report-hp-field"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={honeypot}
                        onChange={(e) => setHoneypot(e.target.value)}
                      />
                    </div>

                    {turnstileSiteKey ? (
                      <div className="flex justify-center pt-1">
                        <Turnstile
                          siteKey={turnstileSiteKey}
                          onSuccess={(tok) => setTurnstileToken(tok)}
                          onExpire={() => setTurnstileToken("")}
                        />
                      </div>
                    ) : null}

                    {submitError ? (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900"
                      >
                        {submitError}
                      </div>
                    ) : null}

                    <button
                      type="submit"
                      disabled={!canSubmit}
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F0A818] px-4 text-xs font-extrabold text-[#0E2250] shadow-xs transition hover:bg-[#e39b0e] disabled:bg-slate-300 disabled:text-slate-600"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>{submitting ? "Mengirim..." : "Publikasikan Laporan Banjir"}</span>
                    </button>
                  </form>
                )}
              </div>
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}
