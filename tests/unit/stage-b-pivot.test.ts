import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  filterH3ByCategory,
  resolveScopeGeojsonUrl,
  runWhatIfSimulation,
} from "@/lib/map/whatIfSimulator";
import {
  __resetAiRateLimiterForTests,
  AI_ANALYST_DISCLAIMER,
  detectGeminiProvider,
  isFloodDomainQuestion,
  QUICK_ANALYST_PROMPTS,
  runGroundedAiAnalyst,
} from "@/lib/server/aiAnalyst";
import {
  GET as getAiAnalystStatusRoute,
  POST as postAiAnalyst,
} from "@/app/api/ai-analyst/route";

function readRepo(rel: string): string {
  return fs.readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("Stage B Pivot: Default H3, What-If Simulator 3D & Grounded AI Analyst", () => {
  beforeEach(() => {
    __resetAiRateLimiterForTests();
  });

  it("simulates rain mm/h, coastal rob surge, and drainage intervention monotonically on 2.269 H3 cells", () => {
    const geoPath = path.join(process.cwd(), "public", "data", "h3_scores_medan.geojson");
    const h3Fc = JSON.parse(fs.readFileSync(geoPath, "utf8")) as GeoJSON.FeatureCollection;

    const stormBase = runWhatIfSimulation(h3Fc, {
      rainMmHour: 75,
      tideSurgeM: 0.9,
      drainageReductionPct: 0,
    });
    const stormMitigated = runWhatIfSimulation(h3Fc, {
      rainMmHour: 75,
      tideSurgeM: 0.9,
      drainageReductionPct: 35,
    });
    const coastalRob = runWhatIfSimulation(h3Fc, {
      rainMmHour: 20,
      tideSurgeM: 1.8,
      drainageReductionPct: 0,
    });

    expect(stormBase.totalCells).toBe(2269);
    expect(stormBase.impactedCells).toBeGreaterThan(200);
    expect(stormMitigated.impactedCells).toBeLessThan(stormBase.impactedCells);
    expect(stormMitigated.cellsAvoided).toBe(stormBase.impactedCells - stormMitigated.impactedCells);
    expect(stormMitigated.reductionPct).toBeGreaterThan(0);
    expect(stormMitigated.areaSavedKm2).toBeGreaterThan(0);
    expect(coastalRob.coastalCells).toBeGreaterThan(0);
    expect(stormBase.topKelurahan.length).toBeGreaterThan(0);

    for (const f of stormMitigated.geojson.features.slice(0, 20)) {
      const p = f.properties as Record<string, unknown>;
      expect(Number(p.sim_depth_m)).toBeGreaterThanOrEqual(0.1);
      expect([1, 2, 3, 4]).toContain(Number(p.depth_class));
    }
  });

  it("enforces flood-domain topic guardrail and accepts all 4 quick judge prompts", () => {
    for (const q of QUICK_ANALYST_PROMPTS) {
      expect(isFloodDomainQuestion(q)).toBe(true);
    }
    expect(isFloodDomainQuestion("Berikan resep nasi goreng paling enak")).toBe(false);
    expect(isFloodDomainQuestion("Prediksi harga bitcoin dan saham besok")).toBe(false);
    expect(isFloodDomainQuestion("Buatkan kode python game ular")).toBe(false);
  });

  it("serves grounded ML/history/cell answers on POST /api/ai-analyst, refuses off-topic, and rate-limits", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      // 1. Off-topic refusal
      const offRes = await postAiAnalyst(
        new Request("http://localhost/api/ai-analyst", {
          method: "POST",
          headers: { "Content-Type": "application/json", "user-agent": "vitest-offtopic" },
          body: JSON.stringify({ question: "Berikan resep rendang padang" }),
        }),
      );
      expect(offRes.status).toBe(200);
      const offJson = (await offRes.json()) as { mode: string; disclaimer: string };
      expect(offJson.mode).toBe("refused-offtopic");
      expect(offJson.disclaimer).toBe(AI_ANALYST_DISCLAIMER);

      // 2. Grounded ML question cites real benchmark metrics
      const mlRes = await postAiAnalyst(
        new Request("http://localhost/api/ai-analyst", {
          method: "POST",
          headers: { "Content-Type": "application/json", "user-agent": "vitest-ml" },
          body: JSON.stringify({ question: "Jelaskan performa model ML & batasannya" }),
        }),
      );
      expect(mlRes.status).toBe(200);
      const mlJson = (await mlRes.json()) as {
        mode: string;
        answer: string;
        citations: string[];
      };
      expect(mlJson.mode).toBe("deterministic-grounded");
      expect(mlJson.answer).toContain("Random Forest");
      expect(mlJson.answer).toContain("0.733");
      expect(mlJson.answer).toMatch(/DEM 30 m/i);
      expect(mlJson.answer).toMatch(/centroid kelurahan/i);
      expect(mlJson.citations.length).toBeGreaterThanOrEqual(3);

      // 3. Selected H3 cell context
      const cellRes = await postAiAnalyst(
        new Request("http://localhost/api/ai-analyst", {
          method: "POST",
          headers: { "Content-Type": "application/json", "user-agent": "vitest-cell" },
          body: JSON.stringify({
            question: "Jelaskan skor sel ini",
            selectedCell: {
              h3: "89650d4e153ffff",
              kel: "Aur",
              kec: "Medan Maimun",
              score: 85.0,
              staticScore: 0.776,
              historyScore: 0.96,
              mlLrScore: 50.7,
              mlRfScore: 39.5,
              elevationM: 27.7,
              handM: 1.1,
              distRiverM: 349,
              kelEventsTotal: 8,
            },
          }),
        }),
      );
      expect(cellRes.status).toBe(200);
      const cellJson = (await cellRes.json()) as { answer: string };
      expect(cellJson.answer).toContain("Kel. Aur");
      expect(cellJson.answer).toContain("50.7%");
      expect(cellJson.answer).toContain("39.5%");

      // 4. Rate limit after 12 calls from same client key
      let lastStatus = 200;
      for (let i = 0; i < 13; i++) {
        const r = await postAiAnalyst(
          new Request("http://localhost/api/ai-analyst", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-forwarded-for": "203.0.113.9",
              "user-agent": "vitest-ratelimit",
            },
            body: JSON.stringify({ question: "Kelurahan mana paling prioritas pra-Oktober?" }),
          }),
        );
        lastStatus = r.status;
      }
      expect(lastStatus).toBe(429);
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }
  }, 15000);

  it("removes Lapor Banjir & Paspor 0/6 from / and ships default H3, What-If, AI panel & clean 3-tab nav", () => {
    const floodMap = readRepo("src/components/map/FloodMap.tsx");
    expect(floodMap).toContain("hexGrid: true");
    expect(floodMap).toContain("WhatIfSimulatorDrawer");
    expect(floodMap).toContain("AiAnalystPanel");
    expect(floodMap).not.toContain("ReportWizard");
    expect(floodMap).not.toContain("PassportCard");
    expect(floodMap).not.toContain("ReportDetailSheet");
    expect(fs.existsSync(path.join(process.cwd(), "src", "app", "labs"))).toBe(false);
    expect(fs.existsSync(path.join(process.cwd(), "src", "app", "api", "safe-route"))).toBe(false);
    expect(fs.existsSync(path.join(process.cwd(), "src", "app", "api", "reports"))).toBe(false);

    const dock = readRepo("src/components/map/BottomCtaBar.tsx");
    expect(dock).toContain("Simulator What-If");
    expect(dock).toContain("Tanya AI");
    expect(dock).not.toContain("Lapor Banjir");

    const nav = readRepo("src/components/layout/BottomNav.tsx");
    expect(nav).toContain("Cek wilayah");
    expect(nav).toContain("Riwayat banjir");
    expect(nav).toContain("Data & metode");

    const aiPanel = readRepo("src/components/map/AiAnalystPanel.tsx");
    expect(aiPanel).toContain(AI_ANALYST_DISCLAIMER);
    expect(aiPanel).toContain("API Key Gemini Belum Terpasang");
    expect(aiPanel).toContain("API Key Gemini Sudah Terpasang");
    for (const q of QUICK_ANALYST_PROMPTS) {
      expect(aiPanel).toContain(q);
    }
  });

  it("removes Medan-only region lock with Sumut res-6 (33 Kab/Kota), Mebidang res-8 (incl. Unimed), category filters & Gemini status endpoint", async () => {
    const sumutFc = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "public", "data", "h3_scores_sumut.geojson"), "utf8"),
    ) as GeoJSON.FeatureCollection;
    const mebFc = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "public", "data", "h3_scores_mebidang.geojson"), "utf8"),
    ) as GeoJSON.FeatureCollection;

    const sumutKabs = new Set(sumutFc.features.map((f) => String((f.properties as Record<string, unknown>)?.kab_code)));
    expect(sumutKabs.size).toBe(33);

    const hasUnimed = mebFc.features.some((f) =>
      String((f.properties as Record<string, unknown>)?.kel ?? "").includes("Unimed"),
    );
    expect(hasUnimed).toBe(true);

    const sumutSim = runWhatIfSimulation(
      sumutFc,
      { rainMmHour: 70, tideSurgeM: 1.0, drainageReductionPct: 0 },
      { scope: "sumut", category: "all" },
    );
    expect(sumutSim.impactedCells).toBeGreaterThan(100);
    expect(sumutSim.estimatedAreaKm2).toBeGreaterThan(1000);

    const mebUrban = filterH3ByCategory(mebFc, "urban");
    expect(mebUrban.features.length).toBeGreaterThan(100);
    expect(mebUrban.features.length).toBeLessThan(mebFc.features.length);

    // Status GET /api/ai-analyst membedakan sebelum vs sesudah GEMINI_API_KEY terpasang
    const prevKey = process.env.GEMINI_API_KEY;
    try {
      delete process.env.GEMINI_API_KEY;
      const beforeRes = await getAiAnalystStatusRoute();
      const beforeJson = (await beforeRes.json()) as { geminiConfigured: boolean };
      expect(beforeJson.geminiConfigured).toBe(false);

      process.env.GEMINI_API_KEY = "test-placeholder-only-unit";
      const afterRes = await getAiAnalystStatusRoute();
      const afterJson = (await afterRes.json()) as { geminiConfigured: boolean };
      expect(afterJson.geminiConfigured).toBe(true);
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
      else delete process.env.GEMINI_API_KEY;
    }

    // Pertanyaan tentang Depan Unimed & Deli Serdang dijawab grounded
    const unimedRes = await postAiAnalyst(
      new Request("http://localhost/api/ai-analyst", {
        method: "POST",
        headers: { "Content-Type": "application/json", "user-agent": "vitest-unimed" },
        body: JSON.stringify({
          question: "Analisis titik banjir Depan Unimed & Deli Serdang",
          regionScope: "mebidang",
          floodCategory: "urban",
          forceLocalMode: true,
        }),
      }),
    );
    expect(unimedRes.status).toBe(200);
    const unimedJson = (await unimedRes.json()) as { answer: string; apiKeyConfigured: boolean };
    expect(unimedJson.answer).toMatch(/Unimed/i);
    expect(unimedJson.answer).toMatch(/Deli Serdang/i);

    // Auto-deteksi provider: AQ.* default ke "auto" (prioritas Gemini Interactions API v1, fallback Vertex jika 401/403)
    expect(detectGeminiProvider("AQ.demo")).toBe("auto");
    expect(detectGeminiProvider("AIzaDemo")).toBe("ai-studio");
    expect(detectGeminiProvider("AQ.demo", "vertex-express")).toBe("vertex-express");
    const aiAnalystCode = readRepo("src/lib/server/aiAnalyst.ts");
    expect(aiAnalystCode).toContain("gemini-4-hydrogen");
    expect(aiAnalystCode).toContain("gemini-3.5-flash-lite");
    expect(aiAnalystCode).toContain("aiplatform.googleapis.com/");
    expect(aiAnalystCode).toContain("/publishers/google/models/");
    expect(aiAnalystCode).not.toContain("gemini-2.5-flash");
    expect(isFloodDomainQuestion("nanti hujan ga ya?")).toBe(true);
  });

  it("routes AQ.* keys through Gemini Interactions API v1 first, fails over 503 to gemini-3.5-flash-lite, and falls back to Vertex only on 401/403", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevModel = process.env.GEMINI_MODEL;
    const prevProvider = process.env.GEMINI_PROVIDER;
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    try {
      process.env.GEMINI_API_KEY = "AQ.mock-unit-test-key";
      process.env.GEMINI_MODEL = "gemini-4-hydrogen";
      delete process.env.GEMINI_PROVIDER;

      // 1. Kunci AQ.* langsung memanggil generativelanguage.googleapis.com/v1/interactions & sukses 200
      const calledUrls1: string[] = [];
      fetchSpy.mockImplementation(async (input) => {
        const url = String(input);
        calledUrls1.push(url);
        if (url.includes("generativelanguage.googleapis.com/v1/interactions")) {
          return new Response(
            JSON.stringify({
              status: "completed",
              steps: [
                {
                  type: "model_output",
                  content: [{ type: "text", text: "Analisis live Medan Maimun terverifikasi." }],
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response("unexpected", { status: 500 });
      });

      const liveRes = await runGroundedAiAnalyst({
        question: "Kelurahan mana paling prioritas pra-Oktober?",
      });
      expect(liveRes.mode).toBe("gemini");
      expect(liveRes.model).toBe("gemini-4-hydrogen");
      expect(liveRes.fallbackReason).toBeNull();
      expect(liveRes.answer).toContain("Medan Maimun");
      expect(calledUrls1.some((u) => u.includes("generativelanguage.googleapis.com/v1/interactions"))).toBe(true);
      expect(calledUrls1.some((u) => u.includes("aiplatform.googleapis.com"))).toBe(false);

      // 2. Saat gemini-4-hydrogen mengalami 503 high demand, otomatis failover ke gemini-3.5-flash-lite
      fetchSpy.mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.includes("generativelanguage.googleapis.com/v1/interactions")) {
          const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string };
          if (body.model === "gemini-4-hydrogen") {
            return new Response(JSON.stringify({ error: { code: "service_unavailable" } }), {
              status: 503,
            });
          }
          if (body.model === "gemini-3.5-flash-lite") {
            return new Response(
              JSON.stringify({
                status: "completed",
                outputs: [{ type: "text", text: "Failover 3.5 Flash-Lite aktif." }],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } },
            );
          }
        }
        return new Response("unexpected", { status: 500 });
      });

      const failoverRes = await runGroundedAiAnalyst({
        question: "Analisis titik banjir Depan Unimed & Deli Serdang",
      });
      expect(failoverRes.mode).toBe("gemini");
      expect(failoverRes.model).toBe("gemini-3.5-flash-lite");
      expect(failoverRes.answer).toContain("3.5 Flash-Lite");

      // 3. Jika generativelanguage.googleapis.com mengembalikan 403 untuk key AQ.*, baru fallback ke Vertex AI Express
      fetchSpy.mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes("generativelanguage.googleapis.com")) {
          return new Response(JSON.stringify({ error: { code: 403 } }), { status: 403 });
        }
        if (url.includes("aiplatform.googleapis.com")) {
          return new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: "Respons Vertex Express fallback." }] } }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response("unexpected", { status: 500 });
      });

      const vertexFallbackRes = await runGroundedAiAnalyst({
        question: "Bandingkan risiko DAS Deli vs rob Belawan",
      });
      expect(vertexFallbackRes.mode).toBe("gemini");
      expect(vertexFallbackRes.answer).toContain("Vertex Express");
    } finally {
      fetchSpy.mockRestore();
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
      else delete process.env.GEMINI_API_KEY;
      if (prevModel !== undefined) process.env.GEMINI_MODEL = prevModel;
      else delete process.env.GEMINI_MODEL;
      if (prevProvider !== undefined) process.env.GEMINI_PROVIDER = prevProvider;
      else delete process.env.GEMINI_PROVIDER;
    }
  }, 15000);

  it("runs What-If simulation directly on official kelurahan polygons using real area_km2 and defaults FloodMap to kelurahan 3D", () => {
    expect(resolveScopeGeojsonUrl("medan", "kelurahan")).toBe("/data/kelurahan_risk_medan.geojson");
    expect(resolveScopeGeojsonUrl("mebidang", "kelurahan")).toBe("/data/kelurahan_risk_mebidang.geojson");
    expect(resolveScopeGeojsonUrl("sumut", "kelurahan")).toBe("/data/kecamatan_risk_sumut.geojson");
    expect(resolveScopeGeojsonUrl("medan", "h3")).toBe("/data/h3_scores_medan.geojson");

    const kelFc = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "public", "data", "kelurahan_risk_medan.geojson"), "utf8"),
    ) as GeoJSON.FeatureCollection;

    const base = runWhatIfSimulation(
      kelFc,
      { rainMmHour: 75, tideSurgeM: 0.9, drainageReductionPct: 0 },
      { scope: "medan", unitMode: "kelurahan" },
    );
    const mit = runWhatIfSimulation(
      kelFc,
      { rainMmHour: 75, tideSurgeM: 0.9, drainageReductionPct: 35 },
      { scope: "medan", unitMode: "kelurahan" },
    );
    expect(base.unitMode).toBe("kelurahan");
    expect(base.totalCells).toBe(151);
    expect(base.impactedCells).toBeGreaterThan(20);
    expect(mit.impactedCells).toBeLessThanOrEqual(base.impactedCells);
    expect(base.estimatedAreaKm2).toBeGreaterThan(10);

    const floodMapCode = readRepo("src/components/map/FloodMap.tsx");
    expect(floodMapCode).toContain('useState<SpatialUnitMode>("kelurahan")');
    expect(floodMapCode).toContain("kelurahan-hotspot-border");
    expect(floodMapCode).toContain("kelurahan-risk-3d");
    expect(floodMapCode).toContain("kelurahan-hotspot-labels");
  });
});
