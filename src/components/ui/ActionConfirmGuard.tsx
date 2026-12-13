"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightCircle, ExternalLink, PhoneCall, ShieldAlert, X } from "lucide-react";

export type ConfirmActionKind = "tel" | "external" | "internal";

export interface PendingNavigationAction {
  kind: ConfirmActionKind;
  href: string;
  internalPath?: string;
  title: string;
  description: string;
  destinationLabel: string;
  destinationSubtext: string;
  confirmButtonLabel: string;
}

const INTERNAL_ROUTE_LABELS: Record<string, string> = {
  "/": "Peta & AI (Beranda Peta 3D)",
  "/riwayat": "Analitik & ML (Riwayat & Benchmark)",
  "/referensi": "Data & Metode (18 Sumber & UU PDP)",
  "/cuaca": "Cuaca 3 Hari & Nowcast BMKG",
  "/pemerintah": "Ringkasan Untuk Instansi",
  "/offline": "Halaman Mode Offline",
};

export function describeInternalRoute(pathname: string, search: string): string {
  const params = new URLSearchParams(search);
  if (pathname === "/") {
    if (params.get("panel") === "ai") return "Peta & AI (Panel Tanya AI Analis)";
    if (params.get("panel") === "whatif") return "Peta & AI (Simulator What-If 3D)";
    if (params.get("panel") === "cuaca") return "Peta & AI (Cuaca 3 Hari BMKG)";
    if (params.get("lat") && params.get("lon")) {
      const lbl = params.get("label");
      return lbl ? `Peta 3D: ${lbl}` : "Peta 3D (Lokasi Terpilih)";
    }
  }
  if (pathname === "/riwayat" && params.get("tab") === "instansi") {
    return "Analitik & ML (Sub-tab Untuk Instansi)";
  }
  return INTERNAL_ROUTE_LABELS[pathname] ?? `Halaman ${pathname}`;
}

export function buildPendingActionFromHref(
  rawHref: string,
  resolvedHref: string,
  currentOrigin: string,
  currentPathWithSearch: string,
  anchorLabel?: string | null,
  targetAttr?: string | null,
): PendingNavigationAction | null {
  const trimmed = rawHref.trim();
  if (!trimmed || trimmed.startsWith("#") || trimmed.toLowerCase().startsWith("javascript:")) {
    return null;
  }

  // 1. Panggilan telepon / darurat 112
  if (trimmed.toLowerCase().startsWith("tel:")) {
    const phone = trimmed.slice(4).trim() || "112";
    const isEmergency112 = phone.replace(/\s+/g, "") === "112";
    return {
      kind: "tel",
      href: `tel:${phone}`,
      title: isEmergency112
        ? "Konfirmasi Panggilan Darurat 112"
        : `Konfirmasi Panggilan ke ${phone}`,
      description: isEmergency112
        ? "Anda akan membuka aplikasi telepon untuk menghubungi Layanan Darurat Nasional 112 (bebas pulsa 24 jam). Pastikan ini memang kondisi darurat dan bukan salah tekan."
        : `Anda akan membuka aplikasi telepon untuk menghubungi nomor ${phone}. Pastikan nomor tujuan sudah benar sebelum melanjutkan.`,
      destinationLabel: isEmergency112 ? "Layanan Darurat Nasional 112" : `Nomor Telepon ${phone}`,
      destinationSubtext: `tel:${phone}`,
      confirmButtonLabel: `Ya, Hubungi ${phone}`,
    };
  }

  // 2. Analisis URL penuh (eksternal vs halaman internal berbeda)
  let parsed: URL;
  try {
    parsed = new URL(resolvedHref, currentOrigin);
  } catch {
    return null;
  }

  const isHttp = parsed.protocol === "http:" || parsed.protocol === "https:";
  if (!isHttp) return null;

  const isExternal = parsed.origin !== currentOrigin || targetAttr === "_blank";
  const cleanLabel = (anchorLabel ?? "").replace(/\s+/g, " ").trim();

  if (isExternal) {
    return {
      kind: "external",
      href: parsed.toString(),
      title: "Buka Situs Eksternal?",
      description:
        "Anda akan membuka halaman situs luar di tab baru browser. Periksa alamat tujuan berikut agar tidak salah tekan.",
      destinationLabel: cleanLabel || parsed.hostname,
      destinationSubtext: `${parsed.hostname}${parsed.pathname === "/" ? "" : parsed.pathname}`,
      confirmButtonLabel: "Ya, Buka Situs",
    };
  }

  const nextPathWithSearch = `${parsed.pathname}${parsed.search}`;
  if (nextPathWithSearch === currentPathWithSearch) {
    return null;
  }

  const friendlyRoute = describeInternalRoute(parsed.pathname, parsed.search);
  return {
    kind: "internal",
    href: parsed.toString(),
    internalPath: `${parsed.pathname}${parsed.search}${parsed.hash}`,
    title: "Pindah ke Halaman Lain?",
    description:
      "Konfirmasi sebelum berpindah halaman agar tidak salah tekan saat menggeser peta atau membaca analisis.",
    destinationLabel: friendlyRoute,
    destinationSubtext: nextPathWithSearch,
    confirmButtonLabel: "Ya, Buka Halaman",
  };
}

export function ActionConfirmGuard() {
  const router = useRouter();
  const [pending, setPending] = useState<PendingNavigationAction | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  const handleConfirm = useCallback(() => {
    if (!pending) return;
    const action = pending;
    setPending(null);

    if (action.kind === "tel") {
      window.location.href = action.href;
      return;
    }
    if (action.kind === "external") {
      window.open(action.href, "_blank", "noopener,noreferrer");
      return;
    }
    if (action.internalPath) {
      router.push(action.internalPath);
    }
  }, [pending, router]);

  useEffect(() => {
    const onClickCapture = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as Element | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.hasAttribute("download") || anchor.dataset.skipConfirm === "true") {
        return;
      }

      const rawHref = anchor.getAttribute("href") ?? "";
      const label =
        anchor.dataset.confirmLabel ||
        anchor.getAttribute("aria-label") ||
        anchor.textContent ||
        "";
      const currentPathWithSearch = `${window.location.pathname}${window.location.search}`;
      const nextAction = buildPendingActionFromHref(
        rawHref,
        anchor.href,
        window.location.origin,
        currentPathWithSearch,
        label,
        anchor.getAttribute("target"),
      );

      if (!nextAction) return;
      e.preventDefault();
      e.stopPropagation();
      setPending(nextAction);
    };

    document.addEventListener("click", onClickCapture, true);
    return () => document.removeEventListener("click", onClickCapture, true);
  }, []);

  useEffect(() => {
    if (!pending) return;
    cancelBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setPending(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pending]);

  if (!pending) return null;

  const isTel = pending.kind === "tel";
  const isExternal = pending.kind === "external";

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="action-confirm-title"
      aria-describedby="action-confirm-desc"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0E2250]/60 p-4 backdrop-blur-[2px]"
      onClick={() => setPending(null)}
    >
      <div
        className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl bg-[#FAF8F3] p-5 shadow-2xl ring-1 ring-[#16326E]/20"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                isTel
                  ? "bg-red-700 text-white"
                  : isExternal
                    ? "bg-[#1B67D1] text-white"
                    : "bg-[#16326E] text-[#FCD34D]"
              }`}
            >
              {isTel ? (
                <PhoneCall className="h-5 w-5" aria-hidden="true" />
              ) : isExternal ? (
                <ExternalLink className="h-5 w-5" aria-hidden="true" />
              ) : (
                <ArrowRightCircle className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                {isTel
                  ? "Konfirmasi Darurat"
                  : isExternal
                    ? "Konfirmasi Tautan Luar"
                    : "Konfirmasi Navigasi"}
              </p>
              <h2
                id="action-confirm-title"
                className="font-editorial text-lg font-bold leading-snug text-[#16326E]"
              >
                {pending.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPending(null)}
            aria-label="Tutup dialog konfirmasi"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p
          id="action-confirm-desc"
          className="mt-3 text-xs leading-relaxed text-slate-700"
        >
          {pending.description}
        </p>

        <div
          className={`mt-3 rounded-xl p-3 text-xs ring-1 ${
            isTel
              ? "bg-red-50/90 ring-red-200"
              : "bg-white ring-[#16326E]/12"
          }`}
        >
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Tujuan
          </span>
          <p className="mt-0.5 font-extrabold text-[#16326E] break-words">
            {pending.destinationLabel}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-slate-600 break-all">
            {pending.destinationSubtext}
          </p>
        </div>

        {isTel ? (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#FFF8E6] px-3 py-2 text-[11px] font-semibold text-[#7C2D12] ring-1 ring-[#F0A818]/60">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
            <span>
              Gunakan 112 khusus keadaan darurat nyata agar saluran bantuan tidak terhambat.
            </span>
          </div>
        ) : null}

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={() => setPending(null)}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-white px-3 text-xs font-bold text-slate-800 ring-1 ring-slate-300 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#16326E]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold text-white transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0A818] ${
              isTel
                ? "bg-red-700 hover:bg-red-800"
                : isExternal
                  ? "bg-[#1B67D1] hover:bg-[#16326E]"
                  : "bg-[#0E4A2E] hover:bg-[#093520]"
            }`}
          >
            <span>{pending.confirmButtonLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
