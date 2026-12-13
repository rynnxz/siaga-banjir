import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseBmkgNowcastRss } from "@/lib/server/weatherData";
import { getGovDashboardData } from "@/lib/server/govDashboard";

function readRepoFile(rel: string): string {
  return fs.readFileSync(path.join(process.cwd(), rel), "utf8");
}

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

  it("enables default H3 risk layer with non-blocking fetch, auto-2D fallback & zero safe-route/report UI", () => {
    const floodMap = readRepoFile("src/components/map/FloodMap.tsx");
    expect(floodMap).toContain("hexGrid: true");
    expect(floodMap).toContain("prefers-reduced-motion: reduce");
    expect(floodMap).toContain("selectedAdm4");
    expect(floodMap).toContain("peta_banjir_medan_onboarding_v1");
    expect(floodMap).not.toContain("LabsDashboard");
    expect(floodMap).not.toContain("ReportWizard");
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

  it("returns Top-10 Medan kelurahan with non-empty kelurahan names from open data", async () => {
    const gov = await getGovDashboardData();
    expect(gov.top10Kelurahan.length).toBeGreaterThan(0);
    for (const row of gov.top10Kelurahan) {
      expect(row.kelurahanName.trim().length).toBeGreaterThan(0);
    }
  });

  it("includes dynamic Copernicus DEM attribution, 112 access, ESA WorldCover source, and 0 missing /logos/*.svg", () => {
    expect(readRepoFile("src/components/map/BottomCtaBar.tsx")).toContain(
      "Copernicus DEM (ESA/Airbus)"
    );
    expect(readRepoFile("src/components/map/LayerToggle.tsx")).toContain('href="tel:112"');
    expect(readRepoFile("src/app/referensi/page.tsx")).toContain('href="tel:112"');
    const sourcesCsv = readRepoFile("data/sources.csv");
    expect(sourcesCsv).not.toContain("/logos/");
    expect(sourcesCsv).toContain("esa-worldcover");
    expect(sourcesCsv).not.toContain("laporan-warga");
  });
});
