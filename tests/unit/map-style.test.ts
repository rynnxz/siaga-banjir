import { describe, expect, it } from "vitest";
import {
  createMedanPastelStyle,
  DEPTH_CLASSES,
  DEFAULT_VERTICAL_EXAGGERATION,
  resolveVectorSourceUrl,
} from "@/lib/map/style";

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
});
