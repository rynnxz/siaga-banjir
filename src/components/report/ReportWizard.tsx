"use client";

import { useEffect, useMemo, useState } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { Turnstile } from "@marsidev/react-turnstile";
import { Camera, CheckCircle2, MapPin, Send, X } from "lucide-react";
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

const STEP_LABELS = ["1. Foto", "2. Lokasi", "3. Tinggi Air", "4. Kirim"] as const;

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

  // Langkah 2 memakai kanvas peta terbuka penuh bersama Terra Draw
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

  const canSubmit =
    photosWithGeoCheck.length >= 1 &&
    Boolean(geometry) &&
    locationLabel.trim().length >= 2 &&
    (!turnstileSiteKey || Boolean(turnstileToken)) &&
    !submitting;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-wizard-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-3 pb-24 backdrop-blur-[2px] md:items-center md:pb-6"
      onClick={resetAndClose}
    >
      <div
        className="max-h-[82dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-[#1E3A8A]/15"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0A818] text-slate-950">
              <Camera className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="report-wizard-title"
                className="font-editorial text-lg font-bold text-[#1E3A8A]"
              >
                Lapor Banjir Medan
              </h2>
              <p className="text-xs text-slate-600">
                Laporan anonim, aktif 24 jam, tanpa menyimpan data pribadi.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Tutup form laporan"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-[#1E3A8A]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Indikator 4 langkah */}
        <ol className="mt-4 grid grid-cols-4 gap-1.5" aria-label="Tahap pelaporan">
          {STEP_LABELS.map((label, idx) => {
            const num = (idx + 1) as 1 | 2 | 3 | 4;
            const current = step === num;
            const done = step > num;
            return (
              <li
                key={label}
                className={`rounded-lg px-2 py-1.5 text-center text-[11px] font-bold ${
                  current
                    ? "bg-[#1E3A8A] text-white"
                    : done
                      ? "bg-[#0E4A2E] text-white"
                      : "bg-slate-100 text-slate-600"
                }`}
              >
                {label}
              </li>
            );
          })}
        </ol>

        <div className="mt-4">
          {step === 1 ? (
            <div className="space-y-4">
              <PhotoUploader
                photos={photosWithGeoCheck}
                onChange={setPhotos}
                targetCoords={metrics?.centroid ?? null}
              />

              <button
                type="button"
                disabled={photosWithGeoCheck.length < 1}
                onClick={() => setStep(2)}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0E4A2E] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#0b3c25] disabled:bg-slate-300 disabled:text-slate-600"
              >
                {photosWithGeoCheck.length < 1
                  ? "Unggah minimal 1 foto untuk melanjutkan"
                  : "Lanjut ke Gambar Lokasi di Peta"}
              </button>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Pilih perkiraan tinggi genangan air
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  Koridor garis &amp; area tampil sebagai blok biru 3D dengan eksagerasi vertikal ×8 agar terbaca jelas di antara bangunan.
                </p>
              </div>

              <div role="radiogroup" aria-label="Tinggi genangan air" className="grid grid-cols-2 gap-2">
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
                      className={`flex min-h-[76px] flex-col items-start justify-between rounded-xl border-2 p-3 text-left transition ${
                        selected
                          ? "border-[#1E3A8A] ring-2 ring-[#F0A818]"
                          : "border-slate-200 hover:border-slate-400"
                      }`}
                      style={{
                        backgroundColor: info.color,
                        color: darkText ? "#0F172A" : "#FFFFFF",
                      }}
                    >
                      <span className="text-sm font-extrabold">{info.label}</span>
                      <span className="text-xs font-semibold opacity-90">
                        ~{Math.round(info.meters * 100)} cm (tinggi 3D: {(info.meters * 8).toFixed(1)} m)
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-100 px-3 text-xs font-bold text-slate-800 hover:bg-slate-200"
                >
                  Ubah Lokasi
                </button>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0E4A2E] px-3 text-xs font-bold text-white hover:bg-[#0b3c25]"
                >
                  Lanjut ke Catatan &amp; Kirim
                </button>
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Ringkasan verifikasi otomatis */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#EAF3FB]/80 p-3 text-xs text-slate-800">
                <span className="inline-flex items-center gap-1 font-bold text-[#1E3A8A]">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {kind === "line"
                      ? `Koridor ±${metrics?.lengthM ?? 0} m`
                      : kind === "polygon"
                        ? `Area ±${(metrics?.areaM2 ?? 0).toLocaleString("id-ID")} m²`
                        : "Titik lokal"}
                  </span>
                </span>
                <span>·</span>
                <span className="font-semibold">
                  {DEPTH_CLASSES[depthClass].label}
                </span>
                <span>·</span>
                <span className="font-semibold">{photosWithGeoCheck.length} foto bebas EXIF</span>
                {anyPhotoGeoMatch ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#0E4A2E] px-2 py-0.5 text-[10px] font-bold text-white">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    <span>Lokasi foto cocok (&le;300 m)</span>
                  </span>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="report-location-input"
                  className="block text-xs font-bold text-slate-900"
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
                  className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-2 focus:outline-[#1E3A8A]"
                />
              </div>

              <div>
                <label
                  htmlFor="report-note-input"
                  className="block text-xs font-bold text-slate-900"
                >
                  Catatan kondisi di lapangan (opsional)
                </label>
                <textarea
                  id="report-note-input"
                  rows={3}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Contoh: Motor tidak bisa melintas, arus cukup deras dari Sungai Deli."
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1E3A8A] focus:outline-2 focus:outline-[#1E3A8A]"
                />
              </div>

              {/* Honeypot anti-bot tersembunyi dari pengguna nyata */}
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
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                >
                  {submitError}
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-100 px-3 text-xs font-bold text-slate-800 hover:bg-slate-200"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#F0A818] px-4 text-xs font-extrabold text-slate-950 shadow-sm transition hover:bg-[#e59b0c] disabled:bg-slate-300 disabled:text-slate-600"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>{submitting ? "Mengirim..." : "Kirim Laporan Banjir"}</span>
                </button>
              </div>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}
