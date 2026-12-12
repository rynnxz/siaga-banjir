import type { ReportGeometry, ReportKind } from "@/lib/map/geometryPreview";
import type { ProcessedPhoto } from "@/lib/photo";

export const REPORT_DRAFT_STORAGE_KEY = "medan-banjir-report-draft-v1";
export const REPORT_QUOTA_STORAGE_KEY = "medan-banjir-report-quota-v1";
export const HOURLY_REPORT_QUOTA_LIMIT = 5;
const ONE_HOUR_MS = 3600_000;

export interface ReportDraftState {
  kind: ReportKind;
  geometry: ReportGeometry | null;
  depthClass: 1 | 2 | 3 | 4;
  locationLabel: string;
  locationTouched: boolean;
  note: string;
  photos: ProcessedPhoto[];
  savedAt: number;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function getDefaultSessionStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function loadReportDraft(storage: StorageLike | null = getDefaultSessionStorage()): ReportDraftState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(REPORT_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReportDraftState>;
    if (!parsed || typeof parsed !== "object") return null;

    const kind: ReportKind =
      parsed.kind === "line" || parsed.kind === "polygon" || parsed.kind === "point"
        ? parsed.kind
        : "point";
    const depthClass: 1 | 2 | 3 | 4 =
      parsed.depthClass === 1 ||
      parsed.depthClass === 2 ||
      parsed.depthClass === 3 ||
      parsed.depthClass === 4
        ? parsed.depthClass
        : 2;

    const photos = Array.isArray(parsed.photos)
      ? parsed.photos.filter(
          (p): p is ProcessedPhoto =>
            Boolean(p) &&
            typeof p.id === "string" &&
            typeof p.originalDataUrl === "string" &&
            typeof p.thumbDataUrl === "string" &&
            typeof p.phash === "string"
        )
      : [];

    const hasMeaningfulContent =
      photos.length > 0 ||
      Boolean(parsed.geometry) ||
      Boolean(parsed.note && parsed.note.trim().length > 0) ||
      Boolean(parsed.locationTouched && parsed.locationLabel && parsed.locationLabel.trim().length > 0);

    if (!hasMeaningfulContent) return null;

    return {
      kind,
      geometry: (parsed.geometry as ReportGeometry | null) ?? null,
      depthClass,
      locationLabel: typeof parsed.locationLabel === "string" ? parsed.locationLabel : "",
      locationTouched: Boolean(parsed.locationTouched),
      note: typeof parsed.note === "string" ? parsed.note : "",
      photos: photos.slice(0, 3),
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveReportDraft(
  draft: Omit<ReportDraftState, "savedAt">,
  storage: StorageLike | null = getDefaultSessionStorage()
): boolean {
  if (!storage) return false;
  const payload: ReportDraftState = { ...draft, savedAt: Date.now() };
  try {
    storage.setItem(REPORT_DRAFT_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    // Jika kuota sessionStorage penuh karena foto besar, simpan draf tanpa foto agar lokasi & catatan aman.
    try {
      storage.setItem(
        REPORT_DRAFT_STORAGE_KEY,
        JSON.stringify({ ...payload, photos: [] })
      );
      return true;
    } catch {
      return false;
    }
  }
}

export function clearReportDraft(storage: StorageLike | null = getDefaultSessionStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(REPORT_DRAFT_STORAGE_KEY);
  } catch {
    // Abaikan kegagalan storage privat
  }
}

export function getHourlyQuotaState(
  nowMs = Date.now(),
  storage: StorageLike | null = getDefaultSessionStorage()
): { used: number; remaining: number; limit: number } {
  if (!storage) {
    return { used: 0, remaining: HOURLY_REPORT_QUOTA_LIMIT, limit: HOURLY_REPORT_QUOTA_LIMIT };
  }
  try {
    const raw = storage.getItem(REPORT_QUOTA_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const timestamps = Array.isArray(parsed)
      ? parsed.filter((ts): ts is number => typeof ts === "number" && nowMs - ts < ONE_HOUR_MS)
      : [];
    const used = timestamps.length;
    return {
      used,
      remaining: Math.max(0, HOURLY_REPORT_QUOTA_LIMIT - used),
      limit: HOURLY_REPORT_QUOTA_LIMIT,
    };
  } catch {
    return { used: 0, remaining: HOURLY_REPORT_QUOTA_LIMIT, limit: HOURLY_REPORT_QUOTA_LIMIT };
  }
}

export function recordHourlyQuotaSubmission(
  nowMs = Date.now(),
  serverRemaining?: number,
  storage: StorageLike | null = getDefaultSessionStorage()
): { used: number; remaining: number; limit: number } {
  if (!storage) {
    const rem =
      typeof serverRemaining === "number"
        ? Math.max(0, Math.min(HOURLY_REPORT_QUOTA_LIMIT, serverRemaining))
        : HOURLY_REPORT_QUOTA_LIMIT - 1;
    return { used: HOURLY_REPORT_QUOTA_LIMIT - rem, remaining: rem, limit: HOURLY_REPORT_QUOTA_LIMIT };
  }

  let timestamps: number[] = [];
  try {
    const raw = storage.getItem(REPORT_QUOTA_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    timestamps = Array.isArray(parsed)
      ? parsed.filter((ts): ts is number => typeof ts === "number" && nowMs - ts < ONE_HOUR_MS)
      : [];
  } catch {
    timestamps = [];
  }

  timestamps.push(nowMs);

  // Sinkronkan bila server melaporkan sisa kuota lebih kecil (mis. sesi browser baru pada perangkat sama)
  if (typeof serverRemaining === "number" && Number.isFinite(serverRemaining)) {
    const serverUsed = Math.max(
      0,
      Math.min(HOURLY_REPORT_QUOTA_LIMIT, HOURLY_REPORT_QUOTA_LIMIT - serverRemaining)
    );
    while (timestamps.length < serverUsed) {
      timestamps.push(nowMs);
    }
  }

  try {
    storage.setItem(REPORT_QUOTA_STORAGE_KEY, JSON.stringify(timestamps));
  } catch {
    // Abaikan kegagalan storage privat
  }

  const used = timestamps.length;
  return {
    used,
    remaining: Math.max(0, HOURLY_REPORT_QUOTA_LIMIT - used),
    limit: HOURLY_REPORT_QUOTA_LIMIT,
  };
}
