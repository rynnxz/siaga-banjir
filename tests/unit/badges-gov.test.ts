import { describe, expect, it } from "vitest";
import { getGovDashboardData } from "@/lib/server/govDashboard";

describe("Fase 5: Ringkasan Untuk Instansi (/riwayat?tab=instansi) Berbasis Open Data", () => {
  it("computes real Top-10 recurring kelurahan, Sumut coverage & verified .go.id channels", async () => {
    const gov = await getGovDashboardData();
    expect(gov.totalUniqueIncidents).toBeGreaterThanOrEqual(120);
    expect(gov.coveredKabKotaCount).toBeGreaterThanOrEqual(25);
    expect(gov.top10Kelurahan.length).toBe(10);
    expect(gov.top10SharePct).toBeGreaterThan(0);
    expect(gov.top10SharePct).toBeLessThanOrEqual(100);
    expect(gov.officialChannels.every((c) => c.url.includes(".go.id"))).toBe(true);
  });
});
