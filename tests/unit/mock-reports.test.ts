import { describe, expect, it } from "vitest";
import {
  MEDAN_KEY_INSIGHTS,
  MEDAN_RECOMMENDATIONS,
  PHASE1_PREVIEW_MARKERS,
} from "@/lib/mockReports";

describe("Fase 1 Preview Markers & Guidebook Insights", () => {
  it("keeps all markers inside Kota Medan bounds with verified https sources", () => {
    expect(PHASE1_PREVIEW_MARKERS.length).toBeGreaterThanOrEqual(6);
    for (const m of PHASE1_PREVIEW_MARKERS) {
      const [lon, lat] = m.coordinates;
      expect(lon).toBeGreaterThan(98.5);
      expect(lon).toBeLessThan(98.8);
      expect(lat).toBeGreaterThan(3.4);
      expect(lat).toBeLessThan(3.85);
      expect(m.depthClass).toBeGreaterThanOrEqual(1);
      expect(m.depthClass).toBeLessThanOrEqual(4);
      expect(m.sourceUrl).toMatch(/^https:\/\//);
      expect(m.photoDataUri).toMatch(/^data:image\/svg\+xml/);
    }
  });

  it("provides at least 3 insights and 2 recommendations per competition guidebook", () => {
    expect(MEDAN_KEY_INSIGHTS.length).toBeGreaterThanOrEqual(3);
    expect(MEDAN_RECOMMENDATIONS.length).toBeGreaterThanOrEqual(2);
  });
});
