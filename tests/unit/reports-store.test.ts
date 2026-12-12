import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetLocalReportsForTests,
  __seedTemplateReportsForPreview,
  createFloodReport,
  expireLocalReports,
  getReportsFeed,
  verifyTurnstileToken,
  voteOnFloodReport,
} from "@/lib/server/reportsStore";
import type { SubmitReportPayload } from "@/lib/validators/report";

const CLEAN_WEBP =
  "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";
// JPEG bytes containing "Exif\0\0" header
const EXIF_JPEG =
  "data:image/jpeg;base64," +
  Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00]).toString("base64");

function makePayload(overrides: Partial<SubmitReportPayload> = {}): SubmitReportPayload {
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
    locationLabel: "Jl. Ahmad Yani",
    note: "Air setinggi lutut di jalur utama.",
    photos: [
      {
        originalDataUrl: CLEAN_WEBP,
        thumbDataUrl: CLEAN_WEBP,
        phash: "0123456789abcdef",
        photoGeoOk: true,
      },
    ],
    clientDeviceId: "test-device-0001",
    turnstileToken: "",
    honeypot: "",
    ...overrides,
  };
}

describe("Reports Store Security, Buffer, Votes & 24h Expire", () => {
  beforeEach(() => {
    __resetLocalReportsForTests();
  });

  it("rejects images that still contain EXIF metadata bytes", async () => {
    const res = await createFloodReport(
      makePayload({
        photos: [
          {
            originalDataUrl: EXIF_JPEG,
            thumbDataUrl: CLEAN_WEBP,
            phash: "aaaaaaaaaaaaaaaa",
            photoGeoOk: true,
          },
        ],
      })
    );
    expect(res.status).toBe(400);
    expect(String(res.body.error)).toContain("EXIF");
  });

  it("creates buffered 3D line corridor, rejects duplicate pHash, and enforces rate limit", async () => {
    const created = await createFloodReport(makePayload());
    expect(created.status).toBe(201);
    const report = created.body.report as { lengthM: number; floodPolygon: GeoJSON.Polygon; status: string };
    expect(report.status).toBe("active");
    expect(report.lengthM).toBeGreaterThan(100);
    expect(report.floodPolygon.type).toBe("Polygon");

    // Duplicate pHash rejected (409)
    const dup = await createFloodReport(
      makePayload({ clientDeviceId: "other-device-0002" })
    );
    expect(dup.status).toBe(409);

    // Rate limit after 5 reports from same device
    const distinctHashes = [
      "ffffffffffffffff",
      "0000000000000000",
      "f0f0f0f0f0f0f0f0",
      "0f0f0f0f0f0f0f0f",
      "3333333333333333",
    ];
    for (let i = 0; i < 4; i++) {
      const ok = await createFloodReport(
        makePayload({
          photos: [{ originalDataUrl: CLEAN_WEBP, thumbDataUrl: CLEAN_WEBP, phash: distinctHashes[i], photoGeoOk: true }],
        })
      );
      expect(ok.status).toBe(201);
    }
    const blocked = await createFloodReport(
      makePayload({
        photos: [{ originalDataUrl: CLEAN_WEBP, thumbDataUrl: CLEAN_WEBP, phash: distinctHashes[4], photoGeoOk: true }],
      })
    );
    expect(blocked.status).toBe(429);
  });

  it("handles confirm, receded, duplicate vote rejection, and 24h auto-expire", async () => {
    const created = await createFloodReport(
      makePayload({
        photos: [{ originalDataUrl: CLEAN_WEBP, thumbDataUrl: CLEAN_WEBP, phash: "1111222233334444", photoGeoOk: false }],
      })
    );
    const rep = created.body.report as { id: string; status: string };
    expect(rep.status).toBe("pending");

    const v1 = await voteOnFloodReport(rep.id, { voteType: "confirm", clientDeviceId: "voter-device-001" });
    expect(v1.status).toBe(200);
    expect((v1.body.report as { status: string; confirms: number }).status).toBe("active");
    expect((v1.body.report as { confirms: number }).confirms).toBe(1);

    // Duplicate vote from same device -> 409
    const vDup = await voteOnFloodReport(rep.id, { voteType: "confirm", clientDeviceId: "voter-device-001" });
    expect(vDup.status).toBe(409);

    // Receded vote (K-6): 1st vote without proof photo must NOT immediately flip active -> receded
    const vRec1 = await voteOnFloodReport(rep.id, { voteType: "receded", clientDeviceId: "voter-device-002" });
    expect(vRec1.status).toBe(200);
    expect((vRec1.body.report as { status: string; recededVotes: number }).status).toBe("active");
    expect((vRec1.body.report as { recededVotes: number }).recededVotes).toBe(1);

    // 2nd distinct voter flips status to receded
    const vRec2 = await voteOnFloodReport(rep.id, { voteType: "receded", clientDeviceId: "voter-device-003" });
    expect(vRec2.status).toBe(200);
    expect((vRec2.body.report as { status: string; recededVotes: number }).status).toBe("receded");
    expect((vRec2.body.report as { recededVotes: number }).recededVotes).toBe(2);

    // Create another active report and verify 1 receded vote WITH clean evidence photo flips immediately
    const withPhotoRes = await createFloodReport(
      makePayload({
        clientDeviceId: "photo-recede-owner-001",
        photos: [{ originalDataUrl: CLEAN_WEBP, thumbDataUrl: CLEAN_WEBP, phash: "5555666677778888", photoGeoOk: null }],
      })
    );
    expect(withPhotoRes.status).toBe(201);
    const withPhotoRep = withPhotoRes.body.report as { id: string; status: string };

    // Evidence photo containing EXIF must be rejected with 400
    const badProof = await voteOnFloodReport(withPhotoRep.id, {
      voteType: "receded",
      clientDeviceId: "voter-photo-001",
      evidencePhoto: {
        originalDataUrl: EXIF_JPEG,
        thumbDataUrl: CLEAN_WEBP,
        phash: "1234567890abcdef",
      },
    });
    expect(badProof.status).toBe(400);

    // Clean evidence photo flips immediately on 1 vote
    const goodProof = await voteOnFloodReport(withPhotoRep.id, {
      voteType: "receded",
      clientDeviceId: "voter-photo-001",
      evidencePhoto: {
        originalDataUrl: CLEAN_WEBP,
        thumbDataUrl: CLEAN_WEBP,
        phash: "1234567890abcdef",
      },
    });
    expect(goodProof.status).toBe(200);
    expect((goodProof.body.report as { status: string }).status).toBe("receded");

    // Create another active report and verify >24h auto-expire removes it from active feed
    const activeRes = await createFloodReport(
      makePayload({
        clientDeviceId: "another-device-003",
        photos: [{ originalDataUrl: CLEAN_WEBP, thumbDataUrl: CLEAN_WEBP, phash: "9999888877776666", photoGeoOk: true }],
      })
    );
    expect(activeRes.status).toBe(201);
    const expiredCount = expireLocalReports(Date.now() + 25 * 3600_000);
    expect(expiredCount).toBe(1);

    const feed = await getReportsFeed();
    expect(feed.reports.every((r) => r.status !== "expired")).toBe(true);
    expect(feed.heatmapPoints.features.length).toBeGreaterThanOrEqual(67);
  });

  it("seeds interactive template reports for pre-migration preview without inflating heatmap counts", async () => {
    const seededCount = __seedTemplateReportsForPreview();
    expect(seededCount).toBe(10);

    const feed = await getReportsFeed();
    expect(feed.storageMode).toBe("local-preview");
    expect(feed.reports).toHaveLength(10);
    expect(feed.reports.every((r) => r.isTemplate === true)).toBe(true);
    expect(feed.heatmapPoints.features.length).toBe(134);

    // Voting works directly on template reports so UI can be tested before SQL migration
    const first = feed.reports[0];
    const voted = await voteOnFloodReport(first.id, {
      voteType: "confirm",
      clientDeviceId: "preview-voter-001",
    });
    expect(voted.status).toBe(200);
    expect((voted.body.report as { confirms: number }).confirms).toBe(first.confirms + 1);
  });

  it("fails closed when Turnstile secret is missing in production environment (A-04)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    try {
      expect(await verifyTurnstileToken("")).toBe(false);
      const blocked = await createFloodReport(
        makePayload({
          photos: [{ originalDataUrl: CLEAN_WEBP, thumbDataUrl: CLEAN_WEBP, phash: "abcdef0123456789", photoGeoOk: true }],
        })
      );
      expect(blocked.status).toBe(503);
      expect(String(blocked.body.error)).toContain("Turnstile");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
