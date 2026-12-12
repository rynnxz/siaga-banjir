import { describe, expect, it } from "vitest";
import { submitReportSchema, voteReportSchema } from "@/lib/validators/report";
import {
  bufferLineToCorridorPolygon,
  buildHexBinGeoJson,
  computeGeometryMetrics,
} from "@/lib/map/geometryPreview";

const VALID_PHOTO = {
  originalDataUrl: "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=",
  thumbDataUrl: "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=",
  phash: "0123456789abcdef",
  photoGeoOk: true,
};

describe("Report Validation & Geometry Metrics", () => {
  it("rejects reports without at least 1 mandatory photo", () => {
    const result = submitReportSchema.safeParse({
      kind: "point",
      geometry: { type: "Point", coordinates: [98.6806, 3.5819] },
      depthClass: 2,
      locationLabel: "Jl. Ahmad Yani",
      photos: [],
      clientDeviceId: "device-test-12345",
    });
    expect(result.success).toBe(false);
  });

  it("rejects coordinates outside Sumatera Utara bounds and accepts Sumut cities", () => {
    const jakarta = submitReportSchema.safeParse({
      kind: "point",
      geometry: { type: "Point", coordinates: [106.827, -6.175] }, // Jakarta
      depthClass: 2,
      locationLabel: "Luar Sumut",
      photos: [VALID_PHOTO],
      clientDeviceId: "device-test-12345",
    });
    expect(jakarta.success).toBe(false);

    const binjai = submitReportSchema.safeParse({
      kind: "point",
      geometry: { type: "Point", coordinates: [98.485, 3.6001] }, // Kota Binjai, Sumut
      depthClass: 2,
      locationLabel: "Jl. Jenderal Sudirman Binjai",
      photos: [VALID_PHOTO],
      clientDeviceId: "device-test-12345",
    });
    expect(binjai.success).toBe(true);
  });

  it("accepts valid line report and computes length + ±4 m corridor polygon", () => {
    const line: GeoJSON.LineString = {
      type: "LineString",
      coordinates: [
        [98.6785, 3.5885],
        [98.6795, 3.5885],
      ],
    };
    const parsed = submitReportSchema.safeParse({
      kind: "line",
      geometry: line,
      depthClass: 3,
      locationLabel: "Jl. Ahmad Yani Kesawan",
      note: "Genangan setinggi paha menutup lajur kiri.",
      photos: [VALID_PHOTO],
      clientDeviceId: "device-test-12345",
    });
    expect(parsed.success).toBe(true);

    const metrics = computeGeometryMetrics(line);
    expect(metrics.lengthM).toBeGreaterThan(95);
    expect(metrics.lengthM).toBeLessThan(125);
    expect(metrics.areaM2).toBeGreaterThan(700);

    const poly = bufferLineToCorridorPolygon(line.coordinates, 4);
    expect(poly.type).toBe("Polygon");
    expect(poly.coordinates[0].length).toBe(5);
  });

  it("validates community votes and builds hex bins from historical points", () => {
    expect(voteReportSchema.safeParse({ voteType: "confirm", clientDeviceId: "device-test-12345" }).success).toBe(true);
    expect(voteReportSchema.safeParse({ voteType: "receded", clientDeviceId: "device-test-12345" }).success).toBe(true);
    expect(voteReportSchema.safeParse({ voteType: "invalid", clientDeviceId: "device-test-12345" }).success).toBe(false);

    const hexes = buildHexBinGeoJson([
      { lon: 98.6806, lat: 3.5819 },
      { lon: 98.6808, lat: 3.5820 },
    ]);
    expect(hexes.features.length).toBeGreaterThanOrEqual(1);
    expect(hexes.features[0].geometry.type).toBe("Polygon");
  });
});
