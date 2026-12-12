import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicFloodReport } from "@/lib/server/reportsStore";
import type { SubmitReportPayload } from "@/lib/validators/report";

const mockUpload = vi.fn();
const mockRpc = vi.fn();
const mockFrom = vi.fn();

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    from: mockFrom,
    rpc: mockRpc,
    storage: {
      from: () => ({
        upload: mockUpload,
      }),
    },
  })),
}));

import { createFloodReport, getReportsFeed, voteOnFloodReport } from "@/lib/server/reportsStore";

const CLEAN_WEBP =
  "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";

function makeLinePayload(): SubmitReportPayload {
  return {
    kind: "line",
    geometry: {
      type: "LineString",
      coordinates: [
        [98.6785, 3.5885],
        [98.6798, 3.5885],
      ],
    },
    depthClass: 2,
    locationLabel: "Jl. Brigjend Katamso",
    note: "Genangan setinggi lutut.",
    photos: [
      {
        originalDataUrl: CLEAN_WEBP,
        thumbDataUrl: CLEAN_WEBP,
        phash: "0123456789abcdef",
        photoGeoOk: true,
      },
    ],
    clientDeviceId: "supabase-mock-device-001",
    turnstileToken: "",
    honeypot: "",
  };
}

describe("A-02: Supabase Live Path Response Shape (Mocked Client)", () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SUPABASE_URL = "https://mockproj.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "mock-service-role-key";
    mockUpload.mockResolvedValue({ data: { path: "ok" }, error: null });
    mockRpc.mockResolvedValue({ data: null, error: null });
  });

  afterEach(() => {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  });

  it("maps Supabase INSERT row into PublicFloodReport with centroid, geometry, floodPolygon, and public thumbUrls", async () => {
    let floodReportsSelectCall = 0;

    mockFrom.mockImplementation((table: string) => {
      if (table === "flood_reports") {
        return {
          select: (_cols: string, opts?: { count?: string; head?: boolean }) => {
            floodReportsSelectCall += 1;
            if (opts?.head) {
              return {
                eq: () => ({
                  gte: () => Promise.resolve({ count: 0, error: null }),
                }),
              };
            }
            // Schema probe
            if (floodReportsSelectCall === 1) {
              return {
                limit: () => Promise.resolve({ data: [{ id: "existing" }], error: null }),
              };
            }
            return { limit: () => Promise.resolve({ data: [], error: null }) };
          },
          insert: () => ({
            select: () => ({
              single: () =>
                Promise.resolve({
                  data: {
                    id: "rep-supa-001",
                    created_at: "2026-12-12T10:00:00.000Z",
                    expires_at: "2026-12-13T10:00:00.000Z",
                    kind: "line",
                    // Simulate PostgREST returning null/omitted geom to prove fallback works too
                    geom: null,
                    flood_geom: null,
                    length_m: 144.2,
                    area_m2: 1153.6,
                    depth_class: 2,
                    depth_m: 0.45,
                    kelurahan_code: "12.71.15.1001",
                    location_label: "Jl. Brigjend Katamso",
                    note: "Genangan setinggi lutut.",
                    status: "active",
                    confirms: 0,
                    denies: 0,
                    abuse_flags: 0,
                    photo_geo_ok: true,
                  },
                  error: null,
                }),
            }),
          }),
        };
      }
      if (table === "report_photos") {
        return {
          select: () => ({
            gte: () => ({
              not: () => ({
                limit: () => Promise.resolve({ data: [], error: null }),
              }),
            }),
          }),
          insert: () => Promise.resolve({ error: null }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const res = await createFloodReport(makeLinePayload());
    expect(res.status).toBe(201);
    expect(res.body.storageMode).toBe("supabase");

    const report = res.body.report as PublicFloodReport;
    expect(report.id).toBe("rep-supa-001");
    expect(report.createdAt).toBe("2026-12-12T10:00:00.000Z");
    expect(report.locationLabel).toBe("Jl. Brigjend Katamso");
    expect(report.depthClass).toBe(2);
    expect(report.depthM).toBe(0.45);
    expect(report.kelurahanCode).toBe("12.71.15.1001");
    expect(report.isLocalPreview).toBe(false);

    // Crucial fields consumed by FloodMap.tsx handleReportSubmitted (map.easeTo)
    expect(Array.isArray(report.centroid)).toBe(true);
    expect(report.centroid).toHaveLength(2);
    expect(report.centroid[0]).toBeCloseTo(98.6798, 4);
    expect(report.centroid[1]).toBeCloseTo(3.5885, 4);

    expect(report.geometry.type).toBe("LineString");
    expect(report.floodPolygon?.type).toBe("Polygon");
    expect(report.thumbUrls).toEqual([
      "https://mockproj.supabase.co/storage/v1/object/public/report-photos-public/thumbs/rep-supa-001/0.webp",
    ]);
  });

  it("maps Supabase feed rows cleanly and stays resilient if geom is malformed", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "flood_reports") {
        return {
          select: () => ({
            in: () => ({
              gt: () => ({
                order: () => ({
                  limit: () =>
                    Promise.resolve({
                      data: [
                        {
                          id: "rep-feed-1",
                          created_at: "2026-12-12T11:00:00.000Z",
                          expires_at: "2026-12-13T11:00:00.000Z",
                          kind: "point",
                          geom: { type: "Point", coordinates: [98.6806, 3.5819] },
                          flood_geom: null,
                          length_m: null,
                          area_m2: null,
                          depth_class: 3,
                          depth_m: 0.75,
                          kelurahan_code: "12.71.15.1001",
                          location_label: "Kampung Aur",
                          note: "Air naik cepat",
                          status: "active",
                          confirms: 2,
                          denies: 0,
                          abuse_flags: 0,
                          photo_geo_ok: null,
                          report_photos: [{ thumb_path: "thumbs/rep-feed-1/0.webp" }],
                        },
                        {
                          id: "rep-feed-malformed",
                          created_at: "2026-12-12T11:05:00.000Z",
                          expires_at: "2026-12-13T11:05:00.000Z",
                          kind: "point",
                          geom: "0101000020E6100000INVALID_WKB",
                          flood_geom: null,
                          length_m: null,
                          area_m2: null,
                          depth_class: 2,
                          depth_m: 0.45,
                          kelurahan_code: null,
                          location_label: "Fallback Malformed Geom",
                          note: null,
                          status: "active",
                          confirms: 0,
                          denies: 0,
                          abuse_flags: 0,
                          photo_geo_ok: null,
                          report_photos: [],
                        },
                      ],
                      error: null,
                    }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "report_votes") {
        return {
          select: () => ({
            in: () => ({
              eq: () => Promise.resolve({ data: [], error: null }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    mockRpc.mockResolvedValue({ data: [], error: null });

    const feed = await getReportsFeed();
    expect(feed.storageMode).toBe("supabase");
    expect(feed.realtimeAvailable).toBe(true);
    expect(feed.reports).toHaveLength(2);
    expect(feed.reports[0].centroid).toEqual([98.6806, 3.5819]);
    expect(feed.reports[0].thumbUrls).toEqual([
      "https://mockproj.supabase.co/storage/v1/object/public/report-photos-public/thumbs/rep-feed-1/0.webp",
    ]);
    expect(feed.reports[1].centroid).toHaveLength(2);
    expect(Number.isFinite(feed.reports[1].centroid[0])).toBe(true);
  });

  it("requires >=2 receded votes on Supabase path before flipping active to receded (A-04/K-6)", async () => {
    let recededVotesInDb = 0;
    const mockUpdate = vi.fn(() => ({
      eq: () => ({
        select: () => ({
          single: () =>
            Promise.resolve({
              data: { id: "rep-supa-vote", status: "receded", confirms: 1, denies: 0 },
              error: null,
            }),
        }),
      }),
    }));

    mockFrom.mockImplementation((table: string) => {
      if (table === "report_votes") {
        return {
          insert: () => {
            recededVotesInDb += 1;
            return Promise.resolve({ error: null });
          },
          select: () => ({
            eq: () => ({
              eq: () => Promise.resolve({ count: recededVotesInDb, error: null }),
            }),
          }),
        };
      }
      if (table === "flood_reports") {
        return {
          select: () => ({
            eq: () => ({
              single: () =>
                Promise.resolve({
                  data: {
                    id: "rep-supa-vote",
                    status: "active",
                    confirms: 1,
                    denies: 0,
                    abuse_flags: 0,
                  },
                  error: null,
                }),
            }),
          }),
          update: mockUpdate,
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const v1 = await voteOnFloodReport("rep-supa-vote", {
      voteType: "receded",
      clientDeviceId: "supa-voter-0001",
    });
    expect(v1.status).toBe(200);
    expect((v1.body.report as { status: string; recededVotes: number }).status).toBe("active");
    expect((v1.body.report as { recededVotes: number }).recededVotes).toBe(1);
    expect(mockUpdate).not.toHaveBeenCalled();

    const v2 = await voteOnFloodReport("rep-supa-vote", {
      voteType: "receded",
      clientDeviceId: "supa-voter-0002",
    });
    expect(v2.status).toBe(200);
    expect((v2.body.report as { status: string; recededVotes: number }).status).toBe("receded");
    expect((v2.body.report as { recededVotes: number }).recededVotes).toBe(2);
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });
});
