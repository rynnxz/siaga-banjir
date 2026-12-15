import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildHistoryCsv } from "@/lib/exportCsv";
import {
  getHistoryAnalytics,
  getSourcesCatalog,
  loadAdminAreas,
  loadSumutKabKota,
} from "@/lib/server/historyData";
import {
  isValidAdm4Code,
  parseBmkgForecast,
  parseBmkgNowcastRss,
  parseOpenMeteoForecast,
} from "@/lib/server/weatherData";

describe("Fase 3: History Analytics, CSV Export, Sources & Weather Parsers", () => {
  it("loads all 33 Kab/Kota Sumatera Utara plus 21 kecamatan and 151 kelurahan Kota Medan", () => {
    const sumutKabs = loadSumutKabKota();
    expect(sumutKabs).toHaveLength(33);
    expect(sumutKabs.every((k) => /^12\.\d{2}$/.test(k.code) && isValidAdm4Code(k.adm4))).toBe(true);

    const areas = loadAdminAreas();
    expect(areas.filter((a) => a.level === "kecamatan").length).toBe(21);
    expect(areas.filter((a) => a.level === "kelurahan").length).toBe(151);
  });

  it("computes history analytics across Sumatera Utara with unique (area, tanggal) definition & >=3 insights", async () => {
    const analytics = await getHistoryAnalytics({});
    expect(analytics.kpis.totalIncidents).toBeGreaterThanOrEqual(250);
    expect(analytics.kpis.coveredKabKotaCount).toBe(33);
    expect(analytics.filterOptions.kabkota).toHaveLength(33);
    expect(analytics.monthlySeries).toHaveLength(12);
    expect(analytics.heatmapMatrix.kecamatanNames.length).toBe(21);
    expect(analytics.heatmapMatrix.monthLabels).toHaveLength(12);
    expect(analytics.insights.length).toBeGreaterThanOrEqual(3);
    expect(analytics.recommendations.length).toBeGreaterThanOrEqual(2);

    const filteredMedan = await getHistoryAnalytics({ kabkota: "12.71" });
    expect(filteredMedan.kpis.totalIncidents).toBeGreaterThanOrEqual(110);
    expect(filteredMedan.kecamatanRank.filter((k) => k.count > 0).length).toBe(21);

    const filtered2024 = await getHistoryAnalytics({ year: "2024" });
    expect(filtered2024.kpis.totalIncidents).toBeGreaterThan(0);
    expect(filtered2024.kpis.totalIncidents).toBeLessThan(analytics.kpis.totalIncidents);
    expect(filtered2024.timeline.every((r) => r.year === 2024)).toBe(true);
    expect(
      filtered2024.timeline.every(
        (r) => typeof r.lon === "number" && typeof r.lat === "number"
      )
    ).toBe(true);
    expect(["supabase", "local-preview"]).toContain(analytics.storageMode);
  });

  it("returns all 19 verified sources (incl. BNPB GIS & Copernicus DEM) and 24 geographic hotspot corridors", async () => {
    const sources = await getSourcesCatalog();
    expect(sources.length).toBe(19);
    expect(sources.some((s) => s.slug === "copernicus-dem")).toBe(true);
    expect(sources.some((s) => s.slug === "bnpb-gis")).toBe(true);
    expect(sources.every((s) => s.recordCount >= 0 && (s.url.startsWith("http") || s.url === "/"))).toBe(true);

    const hotspotsPath = path.join(process.cwd(), "public", "data", "flood_hotspots_geo.geojson");
    const hotspots = JSON.parse(fs.readFileSync(hotspotsPath, "utf8")) as GeoJSON.FeatureCollection;
    expect(hotspots.features.length).toBeGreaterThanOrEqual(20);
    expect(hotspots.features.some((f) => (f.properties as Record<string, unknown>)?.id === "unimed-willem-iskandar")).toBe(true);
    expect(hotspots.features.some((f) => (f.properties as Record<string, unknown>)?.id === "kampung-aur-sei-deli")).toBe(true);
    expect(
      hotspots.features.every(
        (f) =>
          (f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon") &&
          Number((f.properties as Record<string, unknown>)?.area_ha) > 0 &&
          Number((f.properties as Record<string, unknown>)?.event_count) >= 1
      )
    ).toBe(true);
  });

  it("exports RFC-4180 CSV with UTF-8 BOM and proper quoting", () => {
    const csv = buildHistoryCsv([
      {
        id: "test-1",
        eventDate: "2024-11-27",
        year: 2024,
        month: 11,
        kecamatanCode: "12.71.15",
        kecamatanName: "Medan Maimun",
        kelurahanCode: "12.71.15.1001",
        kelurahanName: "Aur",
        locationLabel: 'Kampung Aur, "Bantaran Deli"',
        cause: "luapan sungai",
        housesAffected: 320,
        kkAffected: 400,
        peopleAffected: 1400,
        deaths: 0,
        confidence: 3,
        sourceSlug: "antara-sumut",
        sourceName: "Antara News",
        sourceUrl: "https://www.antaranews.com/berita/4499837",
        notes: "Luapan Sungai Deli",
        origin: "history",
      },
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Kampung Aur, ""Bantaran Deli"""');
    expect(csv).toContain("Medan Maimun");
  });

  it("validates Kemendagri Sumatera Utara adm4 codes and parses real BMKG sample JSON & RSS", () => {
    expect(isValidAdm4Code("12.71.15.1001")).toBe(true);
    expect(isValidAdm4Code("31.71.01.1001")).toBe(false); // DKI Jakarta ditolak
    expect(isValidAdm4Code("invalid")).toBe(false);

    const sampleJsonPath = path.join(process.cwd(), "data", "fixtures", "bmkg_forecast_sample.json");
    const rawJson = JSON.parse(fs.readFileSync(sampleJsonPath, "utf8"));
    const forecast = parseBmkgForecast(rawJson);
    expect(forecast.location.adm4).toBe("12.71.01.1001");
    expect(forecast.days.length).toBe(3);
    expect(forecast.days[0].slots.length).toBeGreaterThan(0);

    const sampleRssPath = path.join(process.cwd(), "data", "fixtures", "bmkg_nowcast_rss.xml");
    const rawXml = fs.readFileSync(sampleRssPath, "utf8");
    const alerts = parseBmkgNowcastRss(rawXml);
    expect(alerts.length).toBeGreaterThan(0);

    const sumutRss = `<rss><channel><item><title>Hujan Lebat di Sumatera Utara</title><description>Khususnya Kota Medan dan Deli Serdang</description><link>https://www.bmkg.go.id/test</link><pubDate>Sat, 12 Dec 2026</pubDate></item></channel></rss>`;
    const parsedSumut = parseBmkgNowcastRss(sumutRss);
    expect(parsedSumut).toHaveLength(1);
    expect(parsedSumut[0].isSumut).toBe(true);

    const rain = parseOpenMeteoForecast({
      hourly: {
        time: ["2026-12-12T12:00", "2026-12-12T13:00"],
        precipitation: [0.4, 5.6],
      },
    });
    expect(rain).toHaveLength(2);
    expect(rain[1].precipitationMm).toBe(5.6);
  });
});
