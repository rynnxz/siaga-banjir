import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseBmkgNowcastRss } from "@/lib/server/weatherData";
import { getGovDashboardData } from "@/lib/server/govDashboard";
import {
  __resetLocalReportsForTests,
  __seedTemplateReportsForPreview,
  createFloodReport,
  getReportsFeed,
} from "@/lib/server/reportsStore";

function readRepoFile(rel: string): string {
  return fs.readFileSync(path.join(process.cwd(), rel), "utf8");
}

const CLEAN_WEBP =
  "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";

describe("Stage 4: Quality, Performance (A-08/A-09), Demo Readiness (A-10) & Attribution (A-12)", () => {
  it("serves compressed WebP logo <15 KB and restricts next.config outputFileTracingIncludes (A-09)", () => {
    const webpPath = path.join(process.cwd(), "public", "brand", "logo-siaga-medan.webp");
    expect(fs.existsSync(webpPath)).toBe(true);
    expect(fs.statSync(webpPath).size).toBeLessThan(15 * 1024);
    expect(readRepoFile("src/components/brand/MascotLogo.tsx")).toContain("logo-siaga-medan.webp");

    const nextCfg = readRepoFile("next.config.ts");
    expect(nextCfg).not.toContain('"/**"');
    expect(nextCfg).not.toContain("./data/*.json");
  });

  it("lazy-fetches H3 geojson, enables manual Valhalla + 10m cache (K-7), and supports auto-2D fallback", () => {
    const floodMap = readRepoFile("src/components/map/FloodMap.tsx");
    expect(floodMap).toContain("if (!layers.hexGrid || h3ScoresGeoJson) return");
    expect(floodMap).toContain("prefers-reduced-motion: reduce");
    expect(floodMap).toContain("selectedAdm4");
    expect(floodMap).toContain("peta_banjir_medan_onboarding_v1");

    const labs = readRepoFile("src/components/labs/LabsDashboard.tsx");
    expect(labs).toContain("Hitung Rute Aman");
    expect(labs).not.toContain("Hitung rute contoh awal sekali saat halaman dibuka");

    const safeRouteApi = readRepoFile("src/app/api/safe-route/route.ts");
    expect(safeRouteApi).toContain("SAFE_ROUTE_CACHE_TTL_MS = 10 * 60 * 1000");
    expect(safeRouteApi).toContain("X-Route-Cache");
  });

  it("filters BMKG nowcast RSS strictly so non-Sumut alerts like Jambi never leak into Medan banner", () => {
    const sampleXml = `
      <rss><channel>
        <item>
          <title>Hujan Lebat disertai Petir di Jambi</title>
          <description>Waspada hujan di Muaro Jambi, Sekaro, dan sekitarnya.</description>
          <link>https://bmkg.go.id/jambi</link>
          <pubDate>Sat, 12 Dec 2026 15:00:00 GMT</pubDate>
        </item>
        <item>
          <title>Hujan Lebat disertai Petir di Sumatera Utara</title>
          <description>Berpotensi terjadi di Kota Medan, Deli Serdang, dan Binjai.</description>
          <link>https://bmkg.go.id/sumut</link>
          <pubDate>Sat, 12 Dec 2026 15:05:00 GMT</pubDate>
        </item>
      </channel></rss>
    `;
    const alerts = parseBmkgNowcastRss(sampleXml);
    expect(alerts).toHaveLength(2);
    expect(alerts[0].title).toContain("Jambi");
    expect(alerts[0].isSumut).toBe(false);
    expect(alerts[1].title).toContain("Sumatera Utara");
    expect(alerts[1].isSumut).toBe(true);
  });

  it("returns Top-10 Medan kelurahan with non-empty kelurahan names and hides templates when real reports exist", async () => {
    const gov = await getGovDashboardData();
    expect(gov.top10Kelurahan.length).toBeGreaterThan(0);
    for (const row of gov.top10Kelurahan) {
      expect(row.kelurahanName.trim().length).toBeGreaterThan(0);
    }

    __resetLocalReportsForTests();
    __seedTemplateReportsForPreview();
    const beforeReal = await getReportsFeed();
    expect(beforeReal.reports.every((r) => r.isTemplate === true)).toBe(true);

    const created = await createFloodReport({
      kind: "point",
      geometry: { type: "Point", coordinates: [98.6806, 3.5819] },
      depthClass: 2,
      locationLabel: "Kel. Aur, Kec. Medan Maimun",
      note: "Laporan nyata uji",
      photos: [
        {
          originalDataUrl: CLEAN_WEBP,
          thumbDataUrl: CLEAN_WEBP,
          phash: "0123456789abcdef",
          photoGeoOk: true,
        },
      ],
      clientDeviceId: "stage4-template-hide-01",
      turnstileToken: "",
      honeypot: "",
    });
    expect(created.status).toBe(201);

    const afterReal = await getReportsFeed();
    expect(afterReal.reports.length).toBe(1);
    expect(afterReal.reports.every((r) => !r.isTemplate)).toBe(true);
  });

  it("includes dynamic Copernicus DEM attribution, WA share, 112 access, photo privacy line, and 0 missing /logos/*.svg", () => {
    expect(readRepoFile("src/components/map/BottomCtaBar.tsx")).toContain(
      "Copernicus DEM (ESA/Airbus)"
    );
    expect(readRepoFile("src/components/map/ReportDetailSheet.tsx")).toContain("Bagikan WA");
    expect(readRepoFile("src/components/map/LayerToggle.tsx")).toContain('href="tel:112"');
    expect(readRepoFile("src/app/referensi/page.tsx")).toContain('href="tel:112"');
    expect(readRepoFile("src/components/report/PhotoUploader.tsx")).toMatch(
      /Hindari memotret wajah & pelat kendaraan/i
    );
    expect(readRepoFile("src/lib/map/markerDom.ts")).toContain("CONTOH DATA RIWAYAT");
    expect(readRepoFile("data/sources.csv")).not.toContain("/logos/");
  });
});
