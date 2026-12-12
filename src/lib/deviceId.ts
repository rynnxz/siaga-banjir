const DEVICE_STORAGE_KEY = "peta_banjir_medan_anon_device_v1";

/**
 * Menghasilkan token acak anonim di browser (bukan data pribadi, tidak terkait akun).
 * Token ini di-hash dengan HMAC-SHA256 di server menjadi device_hash untuk anti-spam & vote.
 */
export function getOrCreateAnonDeviceId(): string {
  if (typeof window === "undefined") return "ssr-anon-device";
  try {
    const existing = window.localStorage.getItem(DEVICE_STORAGE_KEY);
    if (existing && existing.length >= 16) return existing;
    const fresh =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? `mdn-${crypto.randomUUID()}`
        : `mdn-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(DEVICE_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return `mdn-session-${Date.now()}`;
  }
}
