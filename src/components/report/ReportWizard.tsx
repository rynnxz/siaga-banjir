"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { Turnstile } from "@marsidev/react-turnstile";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Crosshair,
  Droplets,
  LocateFixed,
  MapPin,
  Minus,
  Pentagon,
  RotateCcw,
  Send,
  X,
} from "lucide-react";
import { DEPTH_CLASSES, MEDAN_CENTER } from "@/lib/map/style";
import {
  computeGeometryMetrics,
  type ReportGeometry,
  type ReportKind,
} from "@/lib/map/geometryPreview";
import {
  findKelurahanFromGeoJson,
  formatFallbackCoordsLabel,
  isWithinSumutBounds,
  loadAdminAreasGeoJson,
} from "@/lib/map/kelurahanLookup";
import { isPhotoNearLocation, type ProcessedPhoto } from "@/lib/photo";
import { getOrCreateAnonDeviceId } from "@/lib/deviceId";
import {
  clearReportDraft,
  getHourlyQuotaState,
  loadReportDraft,
  recordHourlyQuotaSubmission,
  saveReportDraft,
  type ReportDraftState,
} from "@/lib/reportDraft";
import { PhotoUploader } from "@/components/report/PhotoUploader";
import { GeometryDrawer } from "@/components/report/GeometryDrawer";
import type { PublicFloodReport } from "@/lib/server/reportsStore";

export const DEFAULT_REPORT_KIND: ReportKind = "point";

interface ReportWizardProps {
  open: boolean;
  map: MapLibreMap | null;
  onClose: () => void;
  onSubmitted: (report: PublicFloodReport, storageMode: "supabase" | "local-preview") => void;
}

type PinSource = "exif" | "gps" | "center" | "manual";

function resolveMapCenterFallback(map: MapLibreMap | null): [number, number] {
  if (map) {
    const c = map.getCenter();
    if (isWithinSumutBounds([c.lng, c.lat])) {
      return [Number(c.lng.toFixed(6)), Number(c.lat.toFixed(6))];
    }
  }
  return [MEDAN_CENTER[0], MEDAN_CENTER[1]];
}

export function ReportWizard({
  open,
  map,
  onClose,
  onSubmitted,
}: ReportWizardProps) {
  if (!open) return null;
  return (
    <ReportWizardSheet
      map={map}
      onClose={onClose}
      onSubmitted={onSubmitted}
    />
  );
}

interface ReportWizardSheetProps {
  map: MapLibreMap | null;
  onClose: () => void;
  onSubmitted: (report: PublicFloodReport, storageMode: "supabase" | "local-preview") => void;
}

function ReportWizardSheet({
  map,
  onClose,
  onSubmitted,
}: ReportWizardSheetProps) {
  const [initialBoot] = useState<{
    draft: ReportDraftState | null;
    fallbackCenter: [number, number];
  }>(() => ({
    draft: loadReportDraft(),
    fallbackCenter: resolveMapCenterFallback(map),
  }));

  const [drawingMode, setDrawingMode] = useState(false);
  const [photos, setPhotos] = useState<ProcessedPhoto[]>(
    () => initialBoot.draft?.photos ?? []
  );
  // K-4: default Titik agar alur lapor <= 4 ketukan (Garis/Area 3D tetap opsi 1-tap).
  const [kind, setKind] = useState<ReportKind>(
    () => initialBoot.draft?.kind ?? DEFAULT_REPORT_KIND
  );
  const [geometry, setGeometry] = useState<ReportGeometry | null>(
    () =>
      initialBoot.draft?.geometry ?? {
        type: "Point",
        coordinates: initialBoot.fallbackCenter,
      }
  );
  const [pinSource, setPinSource] = useState<PinSource>(() =>
    initialBoot.draft?.geometry ? "manual" : "center"
  );
  const [depthClass, setDepthClass] = useState<1 | 2 | 3 | 4>(
    () => initialBoot.draft?.depthClass ?? 2
  );
  const [locationLabel, setLocationLabel] = useState(
    () => initialBoot.draft?.locationLabel ?? ""
  );
  const [locationTouched, setLocationTouched] = useState(
    () => initialBoot.draft?.locationTouched ?? false
  );
  const [note, setNote] = useState(() => initialBoot.draft?.note ?? "");
  const [honeypot, setHoneypot] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<"idle" | "locating" | "ok" | "error">("idle");
  const [gpsErrorMsg, setGpsErrorMsg] = useState<string | null>(null);
  const [draftRestored, setDraftRestored] = useState(() => Boolean(initialBoot.draft));
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [quota, setQuota] = useState(() => getHourlyQuotaState());

  const adminAreasRef = useRef<GeoJSON.FeatureCollection | null>(null);
  const locationTouchedRef = useRef(locationTouched);
  const pinSourceRef = useRef(pinSource);

  useEffect(() => {
    locationTouchedRef.current = locationTouched;
  }, [locationTouched]);

  useEffect(() => {
    pinSourceRef.current = pinSource;
  }, [pinSource]);

  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || "";

  const metrics = useMemo(
    () => (geometry ? computeGeometryMetrics(geometry) : null),
    [geometry]
  );

  const autoFillKelurahan = useCallback(
    async (coords: [number, number], force = false) => {
      if (!force && locationTouchedRef.current) return;
      if (!adminAreasRef.current) {
        adminAreasRef.current = await loadAdminAreasGeoJson();
      }
      if (!force && locationTouchedRef.current) return;
      const match = findKelurahanFromGeoJson(coords, adminAreasRef.current);
      setLocationLabel(match ? match.suggestedLabel : formatFallbackCoordsLabel(coords));
    },
    []
  );

  const applyAutoPin = useCallback(
    (coords: [number, number], source: PinSource, forceLabel = false) => {
      const cleanCoords: [number, number] = [
        Number(coords[0].toFixed(6)),
        Number(coords[1].toFixed(6)),
      ];
      setKind("point");
      setGeometry({ type: "Point", coordinates: cleanCoords });
      setPinSource(source);
      void autoFillKelurahan(cleanCoords, forceLabel);
    },
    [autoFillKelurahan]
  );

  const requestBrowserGps = useCallback(
    (forceOverwrite = false) => {
      if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
        setGpsStatus("error");
        setGpsErrorMsg("GPS tidak didukung browser ini. Lokasi memakai pusat peta.");
        return;
      }
      setGpsStatus("locating");
      setGpsErrorMsg(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords: [number, number] = [pos.coords.longitude, pos.coords.latitude];
          if (!isWithinSumutBounds(coords)) {
            setGpsStatus("error");
            setGpsErrorMsg("GPS berada di luar wilayah Sumatera Utara. Lokasi memakai pusat peta.");
            return;
          }
          setGpsStatus("ok");
          setGpsErrorMsg(null);
          if (forceOverwrite || pinSourceRef.current === "center") {
            applyAutoPin(coords, "gps", forceOverwrite);
            map?.easeTo({ center: coords, zoom: Math.max(map.getZoom(), 15), duration: 450 });
          }
        },
        (err) => {
          setGpsStatus("error");
          const msg =
            err.code === err.PERMISSION_DENIED
              ? "Izin GPS ditolak. Lokasi memakai titik pusat peta."
              : err.code === err.TIMEOUT
                ? "GPS terlalu lama merespons. Lokasi memakai titik pusat peta."
                : "Sinyal GPS gagal didapat. Lokasi memakai titik pusat peta.";
          setGpsErrorMsg(msg);
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    },
    [applyAutoPin, map]
  );

  // Efek asinkron awal: isi kelurahan otomatis dari admin_areas.geojson & cari GPS perangkat jika belum ada draf manual.
  useEffect(() => {
    let cancelled = false;

    const bootCoords = initialBoot.draft?.geometry
      ? computeGeometryMetrics(initialBoot.draft.geometry).centroid
      : initialBoot.fallbackCenter;

    if (!initialBoot.draft?.locationLabel?.trim()) {
      void loadAdminAreasGeoJson().then((fc) => {
        if (cancelled) return;
        adminAreasRef.current = fc;
        if (!locationTouchedRef.current) {
          const match = findKelurahanFromGeoJson(bootCoords, fc);
          setLocationLabel(match ? match.suggestedLabel : formatFallbackCoordsLabel(bootCoords));
        }
      });
    }

    if (!initialBoot.draft && typeof navigator !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (cancelled) return;
          const coords: [number, number] = [pos.coords.longitude, pos.coords.latitude];
          if (!isWithinSumutBounds(coords)) {
            setGpsStatus("error");
            setGpsErrorMsg("GPS berada di luar wilayah Sumatera Utara. Lokasi memakai pusat peta.");
            return;
          }
          setGpsStatus("ok");
          setGpsErrorMsg(null);
          if (pinSourceRef.current === "center") {
            applyAutoPin(coords, "gps", false);
            map?.easeTo({ center: coords, zoom: Math.max(map.getZoom(), 15), duration: 450 });
          }
        },
        (err) => {
          if (cancelled) return;
          setGpsStatus("error");
          const msg =
            err.code === err.PERMISSION_DENIED
              ? "Izin GPS ditolak. Lokasi memakai titik pusat peta."
              : err.code === err.TIMEOUT
                ? "GPS terlalu lama merespons. Lokasi memakai titik pusat peta."
                : "Sinyal GPS gagal didapat. Lokasi memakai titik pusat peta.";
          setGpsErrorMsg(msg);
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    }

    return () => {
      cancelled = true;
    };
  }, [initialBoot, applyAutoPin, map]);

  // Simpan draf otomatis ke sessionStorage setiap ada perubahan.
  useEffect(() => {
    saveReportDraft({
      kind,
      geometry,
      depthClass,
      locationLabel,
      locationTouched,
      note,
      photos,
    });
  }, [kind, geometry, depthClass, locationLabel, locationTouched, note, photos]);

  const hasUnsavedWork =
    photos.length > 0 ||
    note.trim().length > 0 ||
    locationTouched ||
    pinSource === "manual";

  const requestClose = useCallback(() => {
    if (hasUnsavedWork && !submitting) {
      setConfirmExitOpen(true);
      return;
    }
    clearReportDraft();
    onClose();
  }, [hasUnsavedWork, submitting, onClose]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (confirmExitOpen) {
          setConfirmExitOpen(false);
        } else if (drawingMode) {
          setDrawingMode(false);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmExitOpen, drawingMode, requestClose]);

  const photosWithGeoCheck = useMemo(() => {
    const centroid = metrics?.centroid ?? null;
    return photos.map((p) => ({
      ...p,
      photoGeoOk: isPhotoNearLocation(p.exifCoords, centroid),
    }));
  }, [photos, metrics]);

  const anyPhotoGeoMatch = photosWithGeoCheck.some((p) => p.photoGeoOk === true);

  function handlePhotosChange(nextPhotos: ProcessedPhoto[]) {
    setPhotos(nextPhotos);
    setSubmitError(null);

    // K-4: Jika foto baru memiliki GPS EXIF valid di Sumut & pengguna belum menggambar manual, auto-pin + auto-isi kelurahan.
    const photoWithExif = nextPhotos.find(
      (p) => p.exifCoords && isWithinSumutBounds(p.exifCoords)
    );
    if (photoWithExif?.exifCoords && pinSourceRef.current !== "manual") {
      applyAutoPin(photoWithExif.exifCoords, "exif", false);
      setGpsStatus("ok");
      setGpsErrorMsg(null);
      map?.easeTo({
        center: photoWithExif.exifCoords,
        zoom: Math.max(map.getZoom(), 15.5),
        duration: 450,
      });
    }
  }

  function handleManualGeometryChange(nextGeom: ReportGeometry | null) {
    setGeometry(nextGeom);
    if (nextGeom) {
      setPinSource("manual");
      const m = computeGeometryMetrics(nextGeom);
      void autoFillKelurahan(m.centroid, false);
    }
  }

  function discardDraftAndClose() {
    clearReportDraft();
    onClose();
  }

  function keepDraftAndClose() {
    saveReportDraft({
      kind,
      geometry,
      depthClass,
      locationLabel,
      locationTouched,
      note,
      photos,
    });
    onClose();
  }

  function handleResetFreshDraft() {
    clearReportDraft();
    setPhotos([]);
    setNote("");
    setLocationTouched(false);
    setDraftRestored(false);
    const center = resolveMapCenterFallback(map);
    applyAutoPin(center, "center", true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (photosWithGeoCheck.length < 1 || !geometry || quota.remaining <= 0) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const finalLabel =
        locationLabel.trim().length >= 2
          ? locationLabel.trim()
          : formatFallbackCoordsLabel(computeGeometryMetrics(geometry).centroid);

      const resp = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          geometry,
          depthClass,
          locationLabel: finalLabel,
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
        quotaRemaining?: number;
      };

      if (resp.status === 429) {
        setQuota(recordHourlyQuotaSubmission(Date.now(), 0));
        setSubmitError(
          data.error ?? "Kuota 5 laporan per jam tercapai. Coba lagi nanti."
        );
        return;
      }

      if (!resp.ok || !data.report) {
        setSubmitError(data.error ?? "Gagal mengirim laporan. Coba lagi.");
        return;
      }

      setQuota(recordHourlyQuotaSubmission(Date.now(), data.quotaRemaining));
      onSubmitted(data.report, data.storageMode ?? "local-preview");
      discardDraftAndClose();
    } catch {
      setSubmitError("Koneksi gagal saat mengirim laporan banjir.");
    } finally {
      setSubmitting(false);
    }
  }

  if (drawingMode) {
    return (
      <GeometryDrawer
        map={map}
        active
        kind={kind}
        geometry={geometry}
        onChangeKind={(nextKind) => {
          setKind(nextKind);
          if (nextKind !== "point") {
            setGeometry(null);
          }
        }}
        onChangeGeometry={handleManualGeometryChange}
        onConfirmStep={() => setDrawingMode(false)}
        onBackStep={() => setDrawingMode(false)}
        onCancel={() => setDrawingMode(false)}
      />
    );
  }

  const photoDone = photosWithGeoCheck.length >= 1;
  const geomDone = Boolean(geometry);
  const canSubmit =
    photoDone &&
    geomDone &&
    locationLabel.trim().length >= 2 &&
    quota.remaining > 0 &&
    (!turnstileSiteKey || Boolean(turnstileToken)) &&
    !submitting;

  const pinSourceLabel =
    pinSource === "exif"
      ? "Auto-pin dari GPS foto"
      : pinSource === "gps"
        ? "Auto-pin dari GPS perangkat"
        : pinSource === "manual"
          ? kind === "line"
            ? `Garis 3D (±${metrics?.lengthM ?? 0} m)`
            : kind === "polygon"
              ? `Area 3D (±${(metrics?.areaM2 ?? 0).toLocaleString("id-ID")} m²)`
              : "Pin manual di peta"
          : "Pin dari pusat peta";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-wizard-title"
      className="fixed inset-0 z-50 flex items-end justify-end bg-[#0E2250]/45 backdrop-blur-[2px] md:items-stretch"
      onClick={requestClose}
    >
      <div
        className="relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-[#FAF8F3] shadow-2xl ring-1 ring-[#16326E]/15 md:h-full md:max-h-none md:max-w-[480px] md:rounded-l-3xl md:rounded-tr-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Ringkas */}
        <div className="flex items-center justify-between gap-3 bg-[#16326E] px-4 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0A818] text-[#0E2250]">
              <Camera className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="report-wizard-title"
                className="font-editorial text-lg font-bold leading-tight text-white"
              >
                Lapor Genangan Cepat
              </h2>
              <p className="text-[11px] text-blue-100">
                Anonim · foto wajib · lokasi terisi otomatis
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={requestClose}
            aria-label="Tutup form laporan"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/12 text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-[#F0A818]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Form 1-Layar (Foto -> Lokasi Otomatis / 1-tap Garis-Area -> Tinggi Air -> Kirim) */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5">
          {/* Status Draf Dipulihkan */}
          {draftRestored ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#EEF4FB] px-3 py-2 text-[11px] text-[#16326E] ring-1 ring-[#16326E]/15">
              <span className="font-semibold">Draf sesi sebelumnya dipulihkan.</span>
              <button
                type="button"
                onClick={handleResetFreshDraft}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-white px-2.5 font-bold text-[#16326E] ring-1 ring-[#16326E]/20 hover:bg-slate-50"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Mulai baru</span>
              </button>
            </div>
          ) : null}

          {/* Peringatan Kuota Tersisa 1 atau Habis */}
          {quota.remaining === 1 ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>
                Sisa <strong>1 kuota laporan</strong> jam ini (batas {quota.limit} laporan/jam). Pastikan foto &amp; lokasi sudah tepat.
              </span>
            </div>
          ) : quota.remaining === 0 ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
              <span>
                Kuota {quota.limit} laporan per jam sudah terpakai. Tunggu hingga kuota pulih sebelum mengirim lagi.
              </span>
            </div>
          ) : null}

          {/* 1. FOTO WAJIB */}
          <section className="rounded-2xl bg-white p-3 shadow-xs ring-1 ring-[#16326E]/12">
            <PhotoUploader
              photos={photosWithGeoCheck}
              onChange={handlePhotosChange}
              targetCoords={metrics?.centroid ?? null}
            />
          </section>

          {/* 2. LOKASI OTOMATIS (DEFAULT TITIK) + 1-TAP GARIS/AREA 3D */}
          <section className="space-y-2.5 rounded-2xl bg-white p-3 shadow-xs ring-1 ring-[#16326E]/12">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#16326E]">
                <MapPin className="h-3.5 w-3.5 text-[#0E4A2E]" aria-hidden="true" />
                Lokasi &amp; Bentuk Genangan
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  pinSource === "exif" || anyPhotoGeoMatch
                    ? "bg-[#0E4A2E] text-white"
                    : "bg-[#EEF4FB] text-[#16326E]"
                }`}
              >
                {pinSource === "exif" || anyPhotoGeoMatch ? (
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                ) : null}
                <span>{pinSourceLabel}</span>
              </span>
            </div>

            {gpsStatus === "error" && gpsErrorMsg ? (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] font-medium text-amber-950"
              >
                <span>{gpsErrorMsg}</span>
                <button
                  type="button"
                  onClick={() => requestBrowserGps(true)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-white px-2.5 font-bold text-[#16326E] ring-1 ring-amber-400 hover:bg-amber-100"
                >
                  <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Coba GPS</span>
                </button>
              </div>
            ) : null}

            {/* Nama Lokasi Auto-isi Kelurahan (bisa diedit opsional) */}
            <div>
              <label
                htmlFor="report-location-input"
                className="block text-[11px] font-bold text-[#16326E]"
              >
                Kelurahan / patokan jalan (otomatis terisi)
              </label>
              <input
                id="report-location-input"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={locationLabel}
                onChange={(e) => {
                  setLocationLabel(e.target.value);
                  setLocationTouched(true);
                }}
                placeholder="Contoh: Kel. Aur, Kec. Medan Maimun"
                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 py-2 text-sm text-slate-900 focus:border-[#16326E] focus:outline-2 focus:outline-[#16326E]"
              />
            </div>

            {/* Opsi 1-Tap Bentuk (Default Titik; Garis/Area 3D opsional) */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setKind("point");
                  setDrawingMode(true);
                }}
                className={`flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-bold transition ${
                  kind === "point"
                    ? "bg-[#16326E] text-white"
                    : "bg-[#EEF4FB] text-[#16326E] hover:bg-[#dcebfa]"
                }`}
              >
                <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Geser Titik</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setKind("line");
                  setGeometry(null);
                  setDrawingMode(true);
                }}
                className={`flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-bold transition ${
                  kind === "line"
                    ? "bg-[#16326E] text-white"
                    : "bg-[#EEF4FB] text-[#16326E] hover:bg-[#dcebfa]"
                }`}
              >
                <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Garis 3D</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setKind("polygon");
                  setGeometry(null);
                  setDrawingMode(true);
                }}
                className={`flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-bold transition ${
                  kind === "polygon"
                    ? "bg-[#16326E] text-white"
                    : "bg-[#EEF4FB] text-[#16326E] hover:bg-[#dcebfa]"
                }`}
              >
                <Pentagon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Area 3D</span>
              </button>
            </div>
          </section>

          {/* 3. TINGGI GENANGAN AIR (DI SHEET YANG SAMA) */}
          <section className="space-y-2 rounded-2xl bg-white p-3 shadow-xs ring-1 ring-[#16326E]/12">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#16326E]">
                Tinggi Genangan Air
              </span>
              <span className="text-[10px] font-semibold text-slate-600">
                Skala 3D ×8 (dilebihkan)
              </span>
            </div>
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
                    className={`flex min-h-[60px] flex-col items-start justify-between rounded-xl border-2 p-2.5 text-left transition ${
                      selected
                        ? "border-[#16326E] ring-2 ring-[#F0A818]"
                        : "border-slate-200 hover:border-slate-400"
                    }`}
                    style={{
                      backgroundColor: info.color,
                      color: darkText ? "#0E2250" : "#FFFFFF",
                    }}
                  >
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold">
                      <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
                      {info.label}
                    </span>
                    <span className="text-[11px] font-semibold opacity-95 tabular-nums">
                      ~{Math.round(info.meters * 100)} cm
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Catatan opsional ringkas */}
            <div>
              <label
                htmlFor="report-note-input"
                className="block text-[11px] font-bold text-slate-700"
              >
                Catatan singkat (opsional)
              </label>
              <input
                id="report-note-input"
                type="text"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: Motor tidak bisa melintas, arus deras"
                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-[#FAF8F3] px-3 py-2 text-xs text-slate-900 focus:border-[#16326E] focus:outline-2 focus:outline-[#16326E]"
              />
            </div>
          </section>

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

          {/* 4. KIRIM KE PETA */}
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F0A818] px-4 text-sm font-extrabold text-[#0E2250] shadow-xs transition hover:bg-[#e39b0e] disabled:bg-slate-300 disabled:text-slate-600"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>
              {submitting
                ? "Mengirim laporan..."
                : !photoDone
                  ? "Unggah 1 Foto untuk Mengirim"
                  : quota.remaining <= 0
                    ? "Kuota Jam Ini Habis"
                    : "Kirim ke Peta"}
            </span>
          </button>
        </form>

        {/* Dialog Konfirmasi Keluar (cegah kehilangan foto & draf tak sengaja) */}
        {confirmExitOpen ? (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-exit-title"
            className="absolute inset-0 z-20 flex items-center justify-center bg-[#0E2250]/55 p-4"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-[#16326E]/15">
              <h3
                id="confirm-exit-title"
                className="font-editorial text-base font-bold text-[#16326E]"
              >
                Keluar dari form laporan?
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Foto dan lokasi yang sudah diisi bisa disimpan sementara di sesi browser ini atau dibuang.
              </p>
              <div className="mt-3.5 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmExitOpen(false)}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#16326E] px-3 text-xs font-bold text-white hover:bg-[#0f2454]"
                >
                  Lanjut Mengisi
                </button>
                <button
                  type="button"
                  onClick={keepDraftAndClose}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#EEF4FB] px-3 text-xs font-bold text-[#16326E] hover:bg-[#dcebfa]"
                >
                  Simpan Draf &amp; Tutup
                </button>
                <button
                  type="button"
                  onClick={discardDraftAndClose}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-red-50 px-3 text-xs font-bold text-red-800 hover:bg-red-100"
                >
                  Buang Draf &amp; Keluar
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
