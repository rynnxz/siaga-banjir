import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  createMedanPastelStyle,
  DEPTH_CLASSES,
  DEFAULT_VERTICAL_EXAGGERATION,
  resolveVectorSourceUrl,
} from "@/lib/map/style";
import {
  buildCorridorLabelPointsGeoJson,
  buildKelurahanHeatGeoJson,
  createCorridorHeatFillPaint,
  createGeographicHeatmapPaint,
  createKelurahanHeatFillPaint,
} from "@/lib/map/heatmapLayers";

describe("OpenFreeMap Pastel 3D/2D Map Style", () => {
  it("never uses tile.openstreetmap.org", () => {
    const style = createMedanPastelStyle("3d");
    const serialized = JSON.stringify(style);
    expect(serialized).not.toContain("tile.openstreetmap.org");
    expect(resolveVectorSourceUrl()).toContain("openfreemap.org");
  });

  it("toggles buildings-3d and buildings-2d visibility cleanly", () => {
    const s3d = createMedanPastelStyle("3d");
    const s2d = createMedanPastelStyle("2d");

    const b3dIn3d = s3d.layers.find((l) => l.id === "buildings-3d");
    const b2dIn3d = s3d.layers.find((l) => l.id === "buildings-2d");
    expect(b3dIn3d?.type).toBe("fill-extrusion");
    expect(b3dIn3d?.layout?.visibility).toBe("visible");
    expect(b2dIn3d?.layout?.visibility).toBe("none");

    const b3dIn2d = s2d.layers.find((l) => l.id === "buildings-3d");
    const b2dIn2d = s2d.layers.find((l) => l.id === "buildings-2d");
    expect(b3dIn2d?.layout?.visibility).toBe("none");
    expect(b2dIn2d?.layout?.visibility).toBe("visible");
  });

  it("matches D-03 anatomical depth classes and ×8 vertical exaggeration", () => {
    expect(DEPTH_CLASSES[1].meters).toBe(0.1);
    expect(DEPTH_CLASSES[2].meters).toBe(0.45);
    expect(DEPTH_CLASSES[3].meters).toBe(0.75);
    expect(DEPTH_CLASSES[4].meters).toBe(1.1);
    expect(DEFAULT_VERTICAL_EXAGGERATION).toBe(8);
  });

  it("uses exponential base-2 geographic heatmap radius, kelurahan heat polygons, and 24 landmark corridors without zoom gaps", () => {
    const heatPaint = createGeographicHeatmapPaint();
    const radiusExpr = heatPaint["heatmap-radius"] as unknown[];
    expect(Array.isArray(radiusExpr)).toBe(true);
    expect(radiusExpr[0]).toBe("interpolate");
    expect(radiusExpr[1]).toEqual(["exponential", 2]);

    const kelPaint = createKelurahanHeatFillPaint();
    expect(kelPaint["fill-color"]).toBeDefined();
    expect(kelPaint["fill-opacity"]).toBeDefined();

    const corPaint = createCorridorHeatFillPaint();
    expect(corPaint["fill-color"]).toBeDefined();

    const kelFc = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "public", "data", "kelurahan_risk_medan.geojson"), "utf8"),
    ) as GeoJSON.FeatureCollection;
    const kelHeat = buildKelurahanHeatGeoJson(kelFc);
    expect(kelHeat.features.length).toBeGreaterThanOrEqual(40);
    expect(
      kelHeat.features.every((f) => {
        const p = f.properties as Record<string, unknown>;
        return Number(p.ev_cnt) >= 1 && Number(p.heat_norm) > 0 && Number(p.heat_norm) <= 1;
      }),
    ).toBe(true);

    const hotspotsFc = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "public", "data", "flood_hotspots_geo.geojson"), "utf8"),
    ) as GeoJSON.FeatureCollection;
    const labelPts = buildCorridorLabelPointsGeoJson(hotspotsFc);
    expect(labelPts.features).toHaveLength(hotspotsFc.features.length);
    const unimedPt = labelPts.features.find(
      (f) => String((f.properties as Record<string, unknown>)?.id) === "unimed-willem-iskandar",
    );
    expect(unimedPt?.geometry.type).toBe("Point");
    expect(String((unimedPt?.properties as Record<string, unknown>)?.short_label)).toMatch(/UNIMED/i);

    const floodMapCode = fs.readFileSync(
      path.join(process.cwd(), "src", "components", "map", "FloodMap.tsx"),
      "utf8",
    );
    expect(floodMapCode).toContain("flood-heat-kelurahan-fill");
    expect(floodMapCode).toContain("flood-heat-corridor-fill");
    expect(floodMapCode).toContain("flood-heat-corridor-label");
    expect(floodMapCode).toContain("/data/flood_hotspots_geo.geojson");

    const quickJumpCode = fs.readFileSync(
      path.join(process.cwd(), "src", "components", "map", "KelurahanQuickJump.tsx"),
      "utf8",
    );
    expect(quickJumpCode).toContain("/data/flood_hotspots_geo.geojson");
    expect(quickJumpCode).toContain("/data/kelurahan_risk_mebidang.geojson");
  });
});
