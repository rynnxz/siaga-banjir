#!/usr/bin/env node
/**
 * Smoke test alur lapor banjir 10x berulang untuk Peta Banjir Medan (Stage 5).
 *
 * Mode default (aman, tanpa mengotori database live):
 *   node scripts/smoke_report_10x.mjs
 *
 * Mode HTTP langsung (khusus server dev/staging yang mengizinkan submit uji):
 *   node scripts/smoke_report_10x.mjs --url http://localhost:3000
 */

import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const urlFlagIdx = args.indexOf("--url");
const targetUrl =
  urlFlagIdx >= 0 && args[urlFlagIdx + 1]
    ? args[urlFlagIdx + 1].replace(/\/$/, "")
    : null;

if (!targetUrl) {
  console.log(
    "Menjalankan 10x smoke test alur lapor terisolasi (tests/unit/smoke-report-10x.test.ts)..."
  );
  const res = spawnSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["vitest", "run", "tests/unit/smoke-report-10x.test.ts"],
    { stdio: "inherit", shell: process.platform === "win32" }
  );
  process.exit(res.status ?? 1);
}

const CLEAN_WEBP =
  "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";

const POINTS = [
  ["Kel. Aur, Medan Maimun", 98.6806, 3.5819, 2],
  ["Kel. Sei Mati, Medan Maimun", 98.6824, 3.5758, 3],
  ["Kel. Gedung Johor, Medan Johor", 98.6691, 3.5298, 2],
  ["Kel. Belawan I, Medan Belawan", 98.6838, 3.7745, 4],
  ["Kel. Sunggal, Medan Sunggal", 98.6235, 3.5794, 1],
  ["Kel. Tanjung Selamat, Medan Tuntungan", 98.6132, 3.5295, 3],
  ["Kel. Bantan, Medan Tembung", 98.7115, 3.5988, 2],
  ["Kel. Padang Bulan, Medan Baru", 98.6549, 3.5625, 2],
  ["Kel. Polonia, Medan Polonia", 98.6702, 3.5681, 1],
  ["Kel. Kesawan, Medan Barat", 98.6778, 3.5892, 2],
];

async function runHttpSmoke() {
  console.log(`\nMenjalankan 10x HTTP report smoke test ke ${targetUrl}...\n`);
  let passed = 0;

  for (let i = 0; i < POINTS.length; i += 1) {
    const [label, lon, lat, depthClass] = POINTS[i];
    const phash = (0x2000000000000000n + BigInt(i + 1) * 0x1010101010101n)
      .toString(16)
      .padStart(16, "0")
      .slice(0, 16);

    const resp = await fetch(`${targetUrl}/api/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: i % 3 === 1 ? "line" : "point",
        geometry:
          i % 3 === 1
            ? {
                type: "LineString",
                coordinates: [
                  [lon, lat],
                  [lon + 0.001, lat + 0.0005],
                ],
              }
            : { type: "Point", coordinates: [lon, lat] },
        depthClass,
        locationLabel: label,
        note: `Smoke 10x uji #${i + 1}`,
        photos: [
          {
            originalDataUrl: CLEAN_WEBP,
            thumbDataUrl: CLEAN_WEBP,
            phash,
            photoGeoOk: i % 2 === 0 ? true : null,
          },
        ],
        clientDeviceId: `http-smoke-10x-${Date.now()}-${i}`,
        turnstileToken: "",
        honeypot: "",
      }),
    });

    const body = await resp.json().catch(() => ({}));
    const ok =
      resp.status === 201 &&
      Array.isArray(body.report?.centroid) &&
      Array.isArray(body.report?.thumbUrls);

    if (ok) passed += 1;
    console.log(
      `[${ok ? "PASS" : "FAIL"}] #${i + 1} ${label} -> HTTP ${resp.status} ${
        ok ? `(id=${body.report.id})` : `(${body.error ?? "invalid"})`
      }`
    );
  }

  console.log(`\nHasil HTTP 10x smoke test: ${passed}/10 lulus.\n`);
  process.exit(passed === 10 ? 0 : 1);
}

runHttpSmoke().catch((err) => {
  console.error(err);
  process.exit(1);
});
