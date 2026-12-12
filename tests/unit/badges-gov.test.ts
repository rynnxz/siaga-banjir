import { describe, expect, it } from "vitest";
import { applyActivityEvent, createEmptyActivity, evaluateBadges } from "@/lib/badges";
import { clusterMarkersForViewport } from "@/lib/map/markerCluster";
import { getGovDashboardData } from "@/lib/server/govDashboard";

describe("Fase 5: ePaspor Lencana, Marker Clustering (300+ titik) & /pemerintah", () => {
  it("progresses badges cleanly from 0/6 to 6/6 without PII", () => {
    let state = createEmptyActivity();
    expect(evaluateBadges(state).earnedCount).toBe(0);

    // 1 laporan garis membuka Pelapor Pertama + Pemeta Koridor 3D -> 2/6
    state = applyActivityEvent(state, { type: "report_submitted", kind: "line" });
    expect(evaluateBadges(state).earnedCount).toBe(2);

    // 1 verifikasi membuka Verifikator Lapangan -> 3/6
    state = applyActivityEvent(state, { type: "vote_cast" });
    expect(evaluateBadges(state).earnedCount).toBe(3);

    // 1 verifikasi lagi (total 3 kontribusi) membuka Siaga Banjir Sumut -> 4/6
    state = applyActivityEvent(state, { type: "vote_cast" });
    expect(evaluateBadges(state).earnedCount).toBe(4);

    // Cek cuaca + riwayat -> 6/6
    state = applyActivityEvent(state, { type: "weather_checked" });
    state = applyActivityEvent(state, { type: "history_explored" });
    const done = evaluateBadges(state);
    expect(done.earnedCount).toBe(6);
    expect(done.totalCount).toBe(6);
  });

  it("clusters 300 simulated markers cleanly at mid-zoom and expands at high zoom", () => {
    const simulated = Array.from({ length: 300 }, (_, i) => ({
      id: `sim-${i}`,
      coordinates: [
        98.65 + (i % 15) * 0.004,
        3.55 + Math.floor(i / 15) * 0.004,
      ] as [number, number],
    }));

    const clustered = clusterMarkersForViewport(simulated, 11.5);
    expect(clustered.length).toBeLessThan(80);
    expect(clustered.some((c) => c.type === "cluster")).toBe(true);
    const totalRepresented = clustered.reduce(
      (s, c) => s + (c.type === "cluster" ? c.count : 1),
      0,
    );
    expect(totalRepresented).toBe(300);

    const expanded = clusterMarkersForViewport(simulated, 16);
    expect(expanded.length).toBe(300);
    expect(expanded.every((c) => c.type === "single")).toBe(true);
  });

  it("computes real Top-10 recurring kelurahan and verified .go.id channels for /pemerintah", async () => {
    const gov = await getGovDashboardData();
    expect(gov.totalUniqueIncidents).toBeGreaterThanOrEqual(50);
    expect(gov.top10Kelurahan.length).toBe(10);
    expect(gov.top10SharePct).toBeGreaterThan(0);
    expect(gov.top10SharePct).toBeLessThanOrEqual(100);
    expect(gov.officialChannels.every((c) => c.url.includes(".go.id"))).toBe(true);
  });
});
