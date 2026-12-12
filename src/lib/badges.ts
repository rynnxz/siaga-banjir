export type BadgeId =
  | "pelapor-pertama"
  | "verifikator-warga"
  | "penjaga-koridor"
  | "pemantau-cuaca"
  | "analis-riwayat"
  | "siaga-medan";

export interface BadgeDefinition {
  id: BadgeId;
  title: string;
  subtitle: string;
  criteria: string;
  stampCode: string;
  actionHref: string;
  actionLabel: string;
  accentHex: string;
}

export interface PassportActivityState {
  reportsCount: number;
  geometryReportsCount: number; // line or polygon
  votesCount: number;
  weatherChecks: number;
  historyChecks: number;
  scoreChecks: number;
  unlockedAt: Partial<Record<BadgeId, string>>;
}

export interface EvaluatedBadge extends BadgeDefinition {
  unlocked: boolean;
  unlockedAt: string | null;
}

export const PASSPORT_COUNT_KEY = "peta_banjir_passport_badges_v1";
export const PASSPORT_ACTIVITY_KEY = "peta_banjir_passport_activity_v1";

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    id: "pelapor-pertama",
    title: "Pelapor Pertama",
    subtitle: "Kontribusi lapangan berfoto",
    criteria: "Kirim minimal 1 laporan banjir berfoto (bebas EXIF) di Peta.",
    stampCode: "MDN-01",
    actionHref: "/",
    actionLabel: "Buka Peta & Lapor",
    accentHex: "#16326E",
  },
  {
    id: "verifikator-warga",
    title: "Verifikator Lapangan",
    subtitle: "Validasi sesama warga",
    criteria: "Konfirmasi laporan ('Saya juga lihat') atau tandai 'Surut'.",
    stampCode: "MDN-02",
    actionHref: "/",
    actionLabel: "Verifikasi Laporan",
    accentHex: "#0E4A2E",
  },
  {
    id: "penjaga-koridor",
    title: "Pemeta Koridor 3D",
    subtitle: "Peta ruas jalan & area",
    criteria: "Gambar genangan berbentuk garis jalan atau poligon area 3D.",
    stampCode: "MDN-03",
    actionHref: "/",
    actionLabel: "Gambar Garis/Area",
    accentHex: "#1B67D1",
  },
  {
    id: "pemantau-cuaca",
    title: "Pemantau Cuaca BMKG",
    subtitle: "Kesiapsiagaan hujan",
    criteria: "Pantau prakiraan 3 hari BMKG atau aktifkan pengingat kelurahan.",
    stampCode: "MDN-04",
    actionHref: "/cuaca",
    actionLabel: "Cek Cuaca BMKG",
    accentHex: "#0D2C87",
  },
  {
    id: "analis-riwayat",
    title: "Penjelajah Data Riwayat",
    subtitle: "Literasi pola banjir",
    criteria: "Buka analitik /riwayat atau panel 'Kenapa Skor Ini?' di peta H3.",
    stampCode: "MDN-05",
    actionHref: "/riwayat",
    actionLabel: "Lihat Riwayat",
    accentHex: "#B45309",
  },
  {
    id: "siaga-medan",
    title: "Siaga Banjir Sumut",
    subtitle: "Kontributor aktif komunitas",
    criteria: "Kumpulkan minimal 3 aksi kontribusi gabungan (laporan + verifikasi).",
    stampCode: "MDN-06",
    actionHref: "/",
    actionLabel: "Terus Berkontribusi",
    accentHex: "#0E4A2E",
  },
];

export function createEmptyActivity(): PassportActivityState {
  return {
    reportsCount: 0,
    geometryReportsCount: 0,
    votesCount: 0,
    weatherChecks: 0,
    historyChecks: 0,
    scoreChecks: 0,
    unlockedAt: {},
  };
}

export function evaluateBadges(state: PassportActivityState): {
  badges: EvaluatedBadge[];
  earnedCount: number;
  totalCount: number;
} {
  const checks: Record<BadgeId, boolean> = {
    "pelapor-pertama": state.reportsCount >= 1,
    "verifikator-warga": state.votesCount >= 1,
    "penjaga-koridor": state.geometryReportsCount >= 1,
    "pemantau-cuaca": state.weatherChecks >= 1,
    "analis-riwayat": state.historyChecks >= 1 || state.scoreChecks >= 1,
    "siaga-medan": state.reportsCount + state.votesCount >= 3,
  };

  const badges: EvaluatedBadge[] = BADGE_DEFINITIONS.map((def) => {
    const unlocked = checks[def.id] || Boolean(state.unlockedAt[def.id]);
    return {
      ...def,
      unlocked,
      unlockedAt: state.unlockedAt[def.id] ?? null,
    };
  });

  return {
    badges,
    earnedCount: badges.filter((b) => b.unlocked).length,
    totalCount: BADGE_DEFINITIONS.length,
  };
}

export function readPassportActivity(): PassportActivityState {
  if (typeof window === "undefined") return createEmptyActivity();
  try {
    const raw = window.localStorage.getItem(PASSPORT_ACTIVITY_KEY);
    if (!raw) {
      // Migrasi mulus dari hitungan Fase 2 bila pengguna sudah sempat melapor
      const legacyCount = Number(
        window.localStorage.getItem(PASSPORT_COUNT_KEY) ||
          window.localStorage.getItem("peta_banjir_medan_passport_count_v1") ||
          "0",
      );
      const base = createEmptyActivity();
      if (Number.isFinite(legacyCount) && legacyCount >= 1) {
        base.reportsCount = 1;
        base.unlockedAt["pelapor-pertama"] = new Date().toISOString();
      }
      return base;
    }
    const parsed = JSON.parse(raw) as Partial<PassportActivityState>;
    return {
      ...createEmptyActivity(),
      ...parsed,
      unlockedAt: { ...(parsed.unlockedAt ?? {}) },
    };
  } catch {
    return createEmptyActivity();
  }
}

export type PassportActivityEvent =
  | { type: "report_submitted"; kind: "point" | "line" | "polygon" }
  | { type: "vote_cast" }
  | { type: "weather_checked" }
  | { type: "history_explored" }
  | { type: "score_inspected" };

export function applyActivityEvent(
  prev: PassportActivityState,
  event: PassportActivityEvent,
  nowIso: string = new Date().toISOString(),
): PassportActivityState {
  const next: PassportActivityState = {
    ...prev,
    unlockedAt: { ...prev.unlockedAt },
  };

  if (event.type === "report_submitted") {
    next.reportsCount += 1;
    if (event.kind === "line" || event.kind === "polygon") {
      next.geometryReportsCount += 1;
    }
  } else if (event.type === "vote_cast") {
    next.votesCount += 1;
  } else if (event.type === "weather_checked") {
    next.weatherChecks += 1;
  } else if (event.type === "history_explored") {
    next.historyChecks += 1;
  } else if (event.type === "score_inspected") {
    next.scoreChecks += 1;
  }

  const evaluated = evaluateBadges(next);
  for (const b of evaluated.badges) {
    if (b.unlocked && !next.unlockedAt[b.id]) {
      next.unlockedAt[b.id] = nowIso;
    }
  }
  return next;
}

export function recordBadgeActivity(event: PassportActivityEvent): {
  state: PassportActivityState;
  earnedCount: number;
} {
  const current = readPassportActivity();
  const next = applyActivityEvent(current, event);
  const { earnedCount } = evaluateBadges(next);

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PASSPORT_ACTIVITY_KEY, JSON.stringify(next));
      window.localStorage.setItem(PASSPORT_COUNT_KEY, String(earnedCount));
    } catch {
      // Abaikan jika localStorage dibatasi mode privat browser
    }
  }

  return { state: next, earnedCount };
}
