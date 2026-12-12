import { DEPTH_CLASSES } from "@/lib/map/style";
import type { DetailMarkerItem } from "@/components/map/ReportDetailSheet";

const FALLBACK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#DCECFB"/><path d="M0 50 Q20 44 40 50 T80 50 V80 H0 Z" fill="#1E6FE0"/></svg>';

export const SAFE_FALLBACK_MARKER_IMAGE = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(FALLBACK_SVG)}`;

const SAFE_RASTER_DATA_URI = /^data:image\/(?:webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_SVG_DATA_URI = /^data:image\/svg\+xml;charset=utf-8,[A-Za-z0-9\-_.!~*'()%]+$/i;
const FORBIDDEN_SVG_PATTERN = /<\s*script\b|<\s*foreignobject\b|javascript:|vbscript:|\bon[a-z]+\s*=/i;

/**
 * Validasi ketat URL gambar untuk marker & kartu detail:
 * hanya izinkan https:// atau data:image/ yang aman (tolak javascript:, http:, HTML, SVG berbahaya).
 */
export function isSafeImageUrl(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001F\u007F"'<>]/.test(trimmed)) return false;

  if (trimmed.toLowerCase().startsWith("data:")) {
    if (SAFE_RASTER_DATA_URI.test(trimmed)) return true;
    if (SAFE_SVG_DATA_URI.test(trimmed)) {
      try {
        const payload = decodeURIComponent(trimmed.slice(trimmed.indexOf(",") + 1));
        return !FORBIDDEN_SVG_PATTERN.test(payload);
      } catch {
        return false;
      }
    }
    return false;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function sanitizeImageUrl(
  raw: string | null | undefined,
  fallback = SAFE_FALLBACK_MARKER_IMAGE
): string {
  return isSafeImageUrl(raw) ? raw!.trim() : fallback;
}

export interface MinimalDomDocument {
  createElement: (tagName: string) => HTMLElement;
  createTextNode: (data: string) => Text;
}

/**
 * Bangun elemen tombol marker peta menggunakan DOM API murni (tanpa innerHTML)
 * agar payload lokasi/foto dari warga kebal terhadap Stored DOM XSS.
 */
export function buildMarkerElement(
  item: DetailMarkerItem,
  isSelected: boolean,
  onSelect: () => void,
  doc: MinimalDomDocument = document
): HTMLButtonElement {
  const depth = DEPTH_CLASSES[item.depthClass] ?? DEPTH_CLASSES[2];
  const btn = doc.createElement("button") as HTMLButtonElement;
  btn.type = "button";
  btn.className = "flood-marker-root group flex flex-col items-center";
  btn.setAttribute(
    "aria-label",
    `Titik ${item.order}: ${item.title}, tinggi air ${depth.label}`
  );

  const sizePx = isSelected ? 74 : 46;
  const ringWidth = isSelected ? 4 : 3;

  const rootCol = doc.createElement("div");
  Object.assign(rootCol.style, {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    transition: "transform 220ms ease",
  });

  // A-10: Pita jelas "CONTOH DATA RIWAYAT" khusus pada marker template (hilang saat ada laporan riil).
  if (item.isPreviewSample) {
    const sampleRibbon = doc.createElement("span");
    sampleRibbon.textContent = isSelected ? "CONTOH DATA RIWAYAT" : "CONTOH";
    Object.assign(sampleRibbon.style, {
      marginBottom: "2px",
      padding: "1px 6px",
      borderRadius: "9999px",
      background: "#FFF8E6",
      color: "#7C2D12",
      border: "1px solid #F0A818",
      fontSize: "8px",
      fontWeight: "800",
      letterSpacing: "0.04em",
      whiteSpace: "nowrap",
      boxShadow: "0 2px 6px rgba(14,34,80,0.2)",
    });
    rootCol.appendChild(sampleRibbon);
  }

  const avatarWrap = doc.createElement("div");
  Object.assign(avatarWrap.style, {
    position: "relative",
    width: `${sizePx}px`,
    height: `${sizePx}px`,
    borderRadius: "9999px",
    background: "#FFFFFF",
    padding: "3px",
    boxShadow: `0 8px 20px rgba(15,40,90,${isSelected ? "0.38" : "0.26"})`,
    border: `${ringWidth}px solid ${depth.color}`,
  });

  const img = doc.createElement("img") as HTMLImageElement;
  img.src = sanitizeImageUrl(item.photoDataUri);
  img.alt = item.title;
  Object.assign(img.style, {
    width: "100%",
    height: "100%",
    borderRadius: "9999px",
    objectFit: "cover",
    display: "block",
  });
  avatarWrap.appendChild(img);

  const badge = doc.createElement("span");
  badge.textContent = String(item.order);
  const badgeSize = isSelected ? 24 : 21;
  Object.assign(badge.style, {
    position: "absolute",
    right: "-4px",
    bottom: "-3px",
    width: `${badgeSize}px`,
    height: `${badgeSize}px`,
    borderRadius: "9999px",
    background: item.isLiveReport ? "#1E6FE0" : "#0E4A2E",
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: `${isSelected ? 12 : 11}px`,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    border: "2px solid #FFFFFF",
    boxShadow: "0 2px 6px rgba(0,0,0,0.28)",
  });
  avatarWrap.appendChild(badge);
  rootCol.appendChild(avatarWrap);

  const pointer = doc.createElement("div");
  Object.assign(pointer.style, {
    width: "0",
    height: "0",
    borderLeft: "6px solid transparent",
    borderRight: "6px solid transparent",
    borderTop: `7px solid ${depth.color}`,
    marginTop: "-1px",
  });
  rootCol.appendChild(pointer);

  if (isSelected) {
    const pill = doc.createElement("div");
    Object.assign(pill.style, {
      marginTop: "3px",
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      background: "#FFFFFF",
      borderRadius: "9999px",
      padding: "4px 11px 4px 5px",
      boxShadow: "0 6px 16px rgba(15,40,90,0.3)",
      border: "1px solid rgba(30,58,138,0.14)",
      whiteSpace: "nowrap",
    });

    const pillOrder = doc.createElement("span");
    pillOrder.textContent = String(item.order);
    Object.assign(pillOrder.style, {
      width: "20px",
      height: "20px",
      borderRadius: "9999px",
      background: "#F0A818",
      color: "#0F172A",
      fontSize: "11px",
      fontWeight: "900",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
    });
    pill.appendChild(pillOrder);

    const titleSpan = doc.createElement("span");
    Object.assign(titleSpan.style, {
      fontSize: "12px",
      fontWeight: "700",
      color: "#0F172A",
    });
    titleSpan.appendChild(doc.createTextNode(item.title));

    if (item.subtitleItalic) {
      titleSpan.appendChild(doc.createTextNode(" "));
      const em = doc.createElement("em");
      em.textContent = item.subtitleItalic;
      Object.assign(em.style, {
        fontFamily: "var(--font-fraunces),Georgia,serif",
        fontStyle: "italic",
        fontWeight: "600",
        color: "#1E3A8A",
        marginLeft: "3px",
      });
      titleSpan.appendChild(em);
    }

    pill.appendChild(titleSpan);
    rootCol.appendChild(pill);
  }

  btn.appendChild(rootCol);
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    onSelect();
  });

  return btn;
}
