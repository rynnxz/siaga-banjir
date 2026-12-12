import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  findKelurahanFromGeoJson,
  formatFallbackCoordsLabel,
  isWithinSumutBounds,
} from "@/lib/map/kelurahanLookup";
import {
  clearReportDraft,
  getHourlyQuotaState,
  loadReportDraft,
  recordHourlyQuotaSubmission,
  saveReportDraft,
  type StorageLike,
} from "@/lib/reportDraft";

function createMemoryStorage(failFirstSet = false): StorageLike {
  const map = new Map<string, string>();
  let failedOnce = false;
  return {
    getItem(k) {
      return map.get(k) ?? null;
    },
    setItem(k, v) {
      if (failFirstSet && !failedOnce) {
        failedOnce = true;
        throw new Error("QuotaExceededError");
      }
      map.set(k, v);
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

describe("A-03 / K-4: Fast <=4-Tap Report Flow Helpers (Kelurahan Lookup, Draft, Quota)", () => {
  it("reverse-geocodes real Medan coordinates to exact kelurahan & kecamatan from admin_areas.geojson", () => {
    const fc = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "public", "data", "admin_areas.geojson"), "utf8")
    ) as GeoJSON.FeatureCollection;

    // Kampung Aur (Medan Maimun)
    const aur = findKelurahanFromGeoJson([98.6806, 3.5819], fc);
    expect(aur).not.toBeNull();
    expect(aur?.kelurahanName).toBe("Aur");
    expect(aur?.kecamatanName).toBe("Medan Maimun");
    expect(aur?.suggestedLabel).toBe("Kel. Aur, Kec. Medan Maimun");
    expect(aur?.isExactPolygon).toBe(true);

    // Kesawan (Medan Barat)
    const kesawan = findKelurahanFromGeoJson([98.6785, 3.5885], fc);
    expect(kesawan).not.toBeNull();
    expect(kesawan?.suggestedLabel).toContain("Kel.");
    expect(kesawan?.suggestedLabel).toContain("Kec.");

    // Binjai (dalam Sumut, di luar batas Kota Medan)
    expect(isWithinSumutBounds([98.4854, 3.6001])).toBe(true);
    expect(findKelurahanFromGeoJson([98.4854, 3.6001], fc)).toBeNull();
    expect(formatFallbackCoordsLabel([98.4854, 3.6001])).toContain("3.6001");

    // Jakarta (di luar Sumut)
    expect(isWithinSumutBounds([106.827, -6.175])).toBe(false);
  });

  it("persists and restores report draft in sessionStorage and falls back gracefully on quota error", () => {
    const storage = createMemoryStorage();
    const ok = saveReportDraft(
      {
        kind: "point",
        geometry: { type: "Point", coordinates: [98.6806, 3.5819] },
        depthClass: 3,
        locationLabel: "Kel. Aur, Kec. Medan Maimun",
        locationTouched: true,
        note: "Air masuk ke teras rumah",
        photos: [
          {
            id: "p1",
            originalDataUrl: "data:image/webp;base64,AAAA",
            thumbDataUrl: "data:image/webp;base64,AAAA",
            phash: "0123456789abcdef",
            sizeBytes: 12000,
            mimeType: "image/webp",
            exifCoords: [98.6806, 3.5819],
            photoGeoOk: true,
          },
        ],
      },
      storage
    );
    expect(ok).toBe(true);

    const restored = loadReportDraft(storage);
    expect(restored).not.toBeNull();
    expect(restored?.kind).toBe("point");
    expect(restored?.depthClass).toBe(3);
    expect(restored?.locationLabel).toBe("Kel. Aur, Kec. Medan Maimun");
    expect(restored?.photos).toHaveLength(1);

    clearReportDraft(storage);
    expect(loadReportDraft(storage)).toBeNull();

    // Simulate sessionStorage QuotaExceededError on first write -> saves metadata without photos
    const tightStorage = createMemoryStorage(true);
    const savedFallback = saveReportDraft(
      {
        kind: "line",
        geometry: {
          type: "LineString",
          coordinates: [
            [98.678, 3.588],
            [98.679, 3.588],
          ],
        },
        depthClass: 2,
        locationLabel: "Jl. Ahmad Yani",
        locationTouched: true,
        note: "Genangan di jalur kiri",
        photos: [],
      },
      tightStorage
    );
    expect(savedFallback).toBe(true);
    const restoredFallback = loadReportDraft(tightStorage);
    expect(restoredFallback?.locationLabel).toBe("Jl. Ahmad Yani");
    expect(restoredFallback?.kind).toBe("line");
  });

  it("tracks hourly report quota accurately including remaining=1 warning state and 1h rollover", () => {
    const storage = createMemoryStorage();
    const baseMs = Date.UTC(2026, 11, 12, 12, 0, 0);

    expect(getHourlyQuotaState(baseMs, storage)).toEqual({ used: 0, remaining: 5, limit: 5 });

    for (let i = 0; i < 4; i++) {
      recordHourlyQuotaSubmission(baseMs + i * 60_000, undefined, storage);
    }
    expect(getHourlyQuotaState(baseMs + 5 * 60_000, storage).remaining).toBe(1);

    // 5th report exhausts quota
    const after5 = recordHourlyQuotaSubmission(baseMs + 6 * 60_000, 0, storage);
    expect(after5.remaining).toBe(0);

    // After 61 minutes, old timestamps expire and quota recovers
    expect(getHourlyQuotaState(baseMs + 70 * 60_000, storage).remaining).toBe(5);
  });

  it("enforces default point kind, visible center preview, exit confirmation, and empty receded filter UI", () => {
    const wizardSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "components", "report", "ReportWizard.tsx"),
      "utf8"
    );
    const drawerSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "components", "report", "GeometryDrawer.tsx"),
      "utf8"
    );
    const mapSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "components", "map", "FloodMap.tsx"),
      "utf8"
    );

    expect(wizardSrc).toContain('DEFAULT_REPORT_KIND: ReportKind = "point"');
    expect(wizardSrc).toContain("loadReportDraft");
    expect(wizardSrc).toContain("saveReportDraft");
    expect(wizardSrc).toContain("confirmExitOpen");
    expect(wizardSrc).toContain("quota.remaining === 1");
    expect(drawerSrc).toContain("report-draft-preview-src");
    expect(drawerSrc).toContain("Pakai Pusat Peta");
    expect(mapSrc).toContain("Belum ada titik berstatus Surut saat ini.");
  });
});
