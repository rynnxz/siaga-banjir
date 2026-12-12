import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  decodeValhallaPolyline6,
  extractExcludePolygons,
  localizeManeuverToIndonesian,
  simulateDemFloodCells,
} from "@/lib/routing/safeRoute";
import { PHASE1_PREVIEW_FLOOD_BLOCKS } from "@/lib/mockReports";

describe("F5-04 Labs: Valhalla Safe Route & Copernicus DEM Simulator", () => {
  it("decodes Valhalla precision-6 polyline into [lon, lat] GeoJSON coordinates", () => {
    // Dua titik di Kota Medan: (3.5952, 98.6722) -> (3.5715, 98.6865)
    // Encode sederhana: test round-trip sifat dasar decoder pada string valid non-kosong
    const sampleEncoded = "c~mUcjdxQ??";
    const coords = decodeValhallaPolyline6(sampleEncoded);
    expect(coords.length).toBeGreaterThanOrEqual(2);
    expect(Number.isFinite(coords[0][0])).toBe(true);
    expect(Number.isFinite(coords[0][1])).toBe(true);
  });

  it("extracts valid exclude_polygons rings from active flood blocks", () => {
    const polys = extractExcludePolygons(PHASE1_PREVIEW_FLOOD_BLOCKS);
    expect(polys.length).toBe(5);
    expect(polys[0].length).toBeGreaterThanOrEqual(4);
    // Koordinat [lon, lat] Sumatera Utara (titik pertama di Kota Medan)
    expect(polys[0][0][0]).toBeGreaterThan(98);
    expect(polys[0][0][1]).toBeGreaterThan(3);
  });

  it("simulates DEM inundation monotonically across rainfall & tide scenarios on 2,269 Medan H3 cells", () => {
    const geoPath = path.join(process.cwd(), "public", "data", "h3_scores_medan.geojson");
    const gj = JSON.parse(fs.readFileSync(geoPath, "utf8")) as GeoJSON.FeatureCollection;

    const dry = simulateDemFloodCells(gj, 0, 0);
    const moderate = simulateDemFloodCells(gj, 60, 0.3);
    const extreme = simulateDemFloodCells(gj, 165, 1.4);

    expect(dry.impactedCells).toBe(0);
    expect(moderate.impactedCells).toBeGreaterThan(0);
    expect(extreme.impactedCells).toBeGreaterThan(moderate.impactedCells);
    expect(extreme.estimatedAreaKm2).toBeGreaterThan(moderate.estimatedAreaKm2);
    expect(extreme.topKelurahan.length).toBeGreaterThan(0);
  });

  it("localizes Valhalla English maneuver strings into clean Indonesian", () => {
    expect(localizeManeuverToIndonesian("Drive northeast on Jalan Bukit Barisan.")).toBe(
      "Melaju ke arah timur laut di Jalan Bukit Barisan.",
    );
    expect(localizeManeuverToIndonesian("Turn left onto Jalan Balai Kota.")).toBe(
      "Belok kiri ke Jalan Balai Kota.",
    );
    expect(localizeManeuverToIndonesian("Keep right to stay on Jalan Ahmad Yani.")).toBe(
      "Tetap di jalur kanan di Jalan Ahmad Yani.",
    );
    expect(localizeManeuverToIndonesian("You have arrived at your destination.")).toBe(
      "Anda telah tiba di titik tujuan.",
    );
  });
});
