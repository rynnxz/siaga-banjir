import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getReportsRoute, POST as postReportRoute } from "@/app/api/reports/route";
import { POST as postVoteRoute } from "@/app/api/reports/[id]/vote/route";

const CLEAN_WEBP =
  "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";

interface Scenario {
  label: string;
  kind: "point" | "line" | "polygon";
  geometry:
    | { type: "Point"; coordinates: [number, number] }
    | { type: "LineString"; coordinates: [number, number][] }
    | { type: "Polygon"; coordinates: [number, number][][] };
  depthClass: 1 | 2 | 3 | 4;
  photoGeoOk: boolean | null;
  note: string;
}

const TEN_MEDAN_SCENARIOS: Scenario[] = [
  {
    label: "Kel. Aur, Medan Maimun",
    kind: "point",
    geometry: { type: "Point", coordinates: [98.6806, 3.5819] },
    depthClass: 2,
    photoGeoOk: true,
    note: "Genangan di sekitar bantaran Sungai Deli",
  },
  {
    label: "Kel. Sei Mati, Medan Maimun",
    kind: "line",
    geometry: {
      type: "LineString",
      coordinates: [
        [98.6821, 3.5754],
        [98.6834, 3.5761],
      ],
    },
    depthClass: 3,
    photoGeoOk: true,
    note: "Koridor jalan tergenang setinggi paha",
  },
  {
    label: "Kel. Gedung Johor, Medan Johor",
    kind: "polygon",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [98.6685, 3.5292],
          [98.6701, 3.5292],
          [98.6701, 3.5305],
          [98.6685, 3.5305],
          [98.6685, 3.5292],
        ],
      ],
    },
    depthClass: 2,
    photoGeoOk: null,
    note: "Area perumahan tergenang pascahujan deras",
  },
  {
    label: "Kel. Belawan I, Medan Belawan",
    kind: "point",
    geometry: { type: "Point", coordinates: [98.6838, 3.7745] },
    depthClass: 4,
    photoGeoOk: true,
    note: "Rob pesisir pasang tinggi",
  },
  {
    label: "Kel. Sunggal, Medan Sunggal",
    kind: "line",
    geometry: {
      type: "LineString",
      coordinates: [
        [98.6228, 3.5791],
        [98.6242, 3.5798],
        [98.6251, 3.5802],
      ],
    },
    depthClass: 1,
    photoGeoOk: true,
    note: "Air mata kaki sepanjang bahu jalan",
  },
  {
    label: "Kel. Tanjung Selamat, Medan Tuntungan",
    kind: "point",
    geometry: { type: "Point", coordinates: [98.6132, 3.5295] },
    depthClass: 3,
    photoGeoOk: null,
    note: "Luapan drainase dekat jembatan",
  },
  {
    label: "Kel. Bantan, Medan Tembung",
    kind: "point",
    geometry: { type: "Point", coordinates: [98.7115, 3.5988] },
    depthClass: 2,
    photoGeoOk: true,
    note: "Air naik cepat saat hujan 1 jam",
  },
  {
    label: "Kel. Padang Bulan, Medan Baru",
    kind: "line",
    geometry: {
      type: "LineString",
      coordinates: [
        [98.6542, 3.5621],
        [98.6556, 3.5632],
      ],
    },
    depthClass: 2,
    photoGeoOk: true,
    note: "Arus lambat di jalan utama",
  },
  {
    label: "Kel. Polonia, Medan Polonia",
    kind: "polygon",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [98.6695, 3.5675],
          [98.6708, 3.5675],
          [98.6708, 3.5686],
          [98.6695, 3.5686],
          [98.6695, 3.5675],
        ],
      ],
    },
    depthClass: 1,
    photoGeoOk: true,
    note: "Genangan lapangan dan gang sekitar",
  },
  {
    label: "Kel. Kesawan, Medan Barat",
    kind: "point",
    geometry: { type: "Point", coordinates: [98.6778, 3.5892] },
    depthClass: 2,
    photoGeoOk: false,
    note: "Genangan di persimpangan heritage",
  },
];

describe("Stage 5: 10x end-to-end report flow smoke test", () => {
  const prevEnv = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
  };

  beforeAll(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.TURNSTILE_SECRET_KEY;
  });

  afterAll(() => {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  it("processes 10 diverse reports (point/line/polygon, depth 1-4), votes, and feed invariants without failure", async () => {
    const createdIds: string[] = [];

    for (let i = 0; i < TEN_MEDAN_SCENARIOS.length; i += 1) {
      const s = TEN_MEDAN_SCENARIOS[i];
      const uniquePhash = (0x1000000000000000n + BigInt(i + 1) * 0x1111111111111n)
        .toString(16)
        .padStart(16, "0")
        .slice(0, 16);

      const req = new Request("http://localhost:3000/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: s.kind,
          geometry: s.geometry,
          depthClass: s.depthClass,
          locationLabel: s.label,
          note: s.note,
          photos: [
            {
              originalDataUrl: CLEAN_WEBP,
              thumbDataUrl: CLEAN_WEBP,
              phash: uniquePhash,
              photoGeoOk: s.photoGeoOk,
            },
          ],
          clientDeviceId: `smoke10x-device-${i + 1}-abcde`,
          turnstileToken: "",
          honeypot: "",
        }),
      });

      const res = await postReportRoute(req);
      expect(res.status).toBe(201);
      const data = await res.json();

      expect(data.report?.id).toBeTruthy();
      expect(Array.isArray(data.report?.centroid)).toBe(true);
      expect(data.report.centroid).toHaveLength(2);
      expect(Array.isArray(data.report?.thumbUrls)).toBe(true);
      expect(data.report.thumbUrls.length).toBeGreaterThanOrEqual(1);
      expect(Boolean(data.report.isTemplate)).toBe(false);
      expect(data.quotaRemaining).toBeTypeOf("number");

      if (s.kind === "line") {
        expect(data.report.lengthM).toBeGreaterThan(20);
        expect(data.report.floodPolygon?.type).toBe("Polygon");
      } else if (s.kind === "polygon") {
        expect(data.report.areaM2).toBeGreaterThan(500);
        expect(data.report.floodPolygon?.type).toBe("Polygon");
      }

      createdIds.push(data.report.id);
    }

    expect(createdIds).toHaveLength(10);

    // Community confirm vote on report #1
    const confirmRes = await postVoteRoute(
      new Request(`http://localhost:3000/api/reports/${createdIds[0]}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voteType: "confirm",
          clientDeviceId: "smoke10x-voter-confirm-01",
        }),
      }),
      { params: Promise.resolve({ id: createdIds[0] }) }
    );
    expect(confirmRes.status).toBe(200);
    const confirmJson = await confirmRes.json();
    expect(confirmJson.report.confirms).toBeGreaterThanOrEqual(1);

    // Receded consensus check (K-6): 1 vote without proof photo stays active; 2nd vote turns receded
    const rec1 = await postVoteRoute(
      new Request(`http://localhost:3000/api/reports/${createdIds[1]}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voteType: "receded",
          clientDeviceId: "smoke10x-voter-recede-01",
        }),
      }),
      { params: Promise.resolve({ id: createdIds[1] }) }
    );
    expect(rec1.status).toBe(200);
    const rec1Json = await rec1.json();
    expect(rec1Json.report.status).toBe("active");

    const rec2 = await postVoteRoute(
      new Request(`http://localhost:3000/api/reports/${createdIds[1]}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voteType: "receded",
          clientDeviceId: "smoke10x-voter-recede-02",
        }),
      }),
      { params: Promise.resolve({ id: createdIds[1] }) }
    );
    expect(rec2.status).toBe(200);
    const rec2Json = await rec2.json();
    expect(rec2Json.report.status).toBe("receded");

    // Receded with proof photo on report #3: 1 vote + proof photo turns receded immediately
    const recProof = await postVoteRoute(
      new Request(`http://localhost:3000/api/reports/${createdIds[2]}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voteType: "receded",
          clientDeviceId: "smoke10x-voter-proof-01",
          evidencePhoto: {
            originalDataUrl: CLEAN_WEBP,
            thumbDataUrl: CLEAN_WEBP,
            phash: "fedcba9876543210",
          },
        }),
      }),
      { params: Promise.resolve({ id: createdIds[2] }) }
    );
    expect(recProof.status).toBe(200);
    const recProofJson = await recProof.json();
    expect(recProofJson.report.status).toBe("receded");

    // Report #10 had photoGeoOk=false (GPS mismatch >300m -> pending); confirm promotes it to active
    const promotePending = await postVoteRoute(
      new Request(`http://localhost:3000/api/reports/${createdIds[9]}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voteType: "confirm",
          clientDeviceId: "smoke10x-voter-promote-10",
        }),
      }),
      { params: Promise.resolve({ id: createdIds[9] }) }
    );
    expect(promotePending.status).toBe(200);
    const promoteJson = await promotePending.json();
    expect(promoteJson.report.status).toBe("active");

    // GET /api/reports must return all 10 real reports and hide templates (A-10)
    const feedRes = await getReportsRoute();
    expect(feedRes.status).toBe(200);
    const feed = await feedRes.json();
    const returnedIds = new Set(feed.reports.map((r: { id: string }) => r.id));
    for (const id of createdIds) {
      expect(returnedIds.has(id)).toBe(true);
    }
    expect(feed.reports.every((r: { isTemplate: boolean }) => !r.isTemplate)).toBe(true);
  });
});
