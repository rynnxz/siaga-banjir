#!/usr/bin/env node
/**
 * Post-deploy smoke test untuk Peta Banjir Medan.
 * Pemakaian:
 *   node scripts/smoke_post_deploy.mjs https://your-app.vercel.app
 *   node scripts/smoke_post_deploy.mjs http://localhost:3000 --allow-local-preview
 */

const args = process.argv.slice(2);
const baseUrlRaw = args.find((a) => !a.startsWith("--"));
const allowLocalPreview = args.includes("--allow-local-preview");

if (!baseUrlRaw) {
  console.error("Pemakaian: node scripts/smoke_post_deploy.mjs <BASE_URL> [--allow-local-preview]");
  process.exit(1);
}

const baseUrl = baseUrlRaw.replace(/\/$/, "");
const results = [];

async function check(name, fn) {
  const start = Date.now();
  try {
    const detail = await fn();
    results.push({ name, ok: true, ms: Date.now() - start, detail });
  } catch (err) {
    results.push({
      name,
      ok: false,
      ms: Date.now() - start,
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

const CLEAN_WEBP =
  "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";

async function main() {
  console.log(`\nSmoke test target: ${baseUrl}\n`);

  // 1. Halaman utama & nol tile.openstreetmap.org
  await check("GET / (200 & 0 tile.openstreetmap.org)", async () => {
    const resp = await fetchWithTimeout(`${baseUrl}/`);
    if (resp.status !== 200) throw new Error(`HTTP ${resp.status}`);
    const html = await resp.text();
    if (/tile\.openstreetmap\.org/i.test(html)) {
      throw new Error("Terdeteksi referensi tile.openstreetmap.org di HTML /");
    }
    return `200 OK (${Math.round(html.length / 1024)} KB HTML)`;
  });

  // 2. Rute inti lain
  for (const route of ["/riwayat", "/referensi", "/cuaca", "/pemerintah"]) {
    await check(`GET ${route}`, async () => {
      const resp = await fetchWithTimeout(`${baseUrl}${route}`);
      if (resp.status !== 200) throw new Error(`HTTP ${resp.status}`);
      return "200 OK";
    });
  }

  // 3. API reports (A-02 shape + storageMode)
  await check("GET /api/reports (shape PublicFloodReport & storageMode)", async () => {
    const resp = await fetchWithTimeout(`${baseUrl}/api/reports`);
    if (resp.status !== 200) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    if (!Array.isArray(data.reports)) throw new Error("reports bukan array");
    if (!allowLocalPreview && data.storageMode !== "supabase") {
      throw new Error(
        `storageMode=${data.storageMode} (harus 'supabase' di produksi; jalankan migrasi & cek env)`
      );
    }
    for (const r of data.reports.slice(0, 10)) {
      if (!Array.isArray(r.centroid) || r.centroid.length !== 2) {
        throw new Error(`Laporan ${r.id} tidak punya centroid [lon, lat]`);
      }
      if (!Array.isArray(r.thumbUrls)) {
        throw new Error(`Laporan ${r.id} tidak punya thumbUrls[]`);
      }
    }
    return `storageMode=${data.storageMode}, reports=${data.reports.length}`;
  });

  // 4. API scores (A-05 ROC-AUC completeness)
  await check("GET /api/scores (AUC hipotesis, CV, temporal)", async () => {
    const resp = await fetchWithTimeout(`${baseUrl}/api/scores`);
    if (resp.status !== 200) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const m = data.metrics;
    if (
      !m ||
      typeof m.roc_auc_static_hypothesis !== "number" ||
      typeof m.roc_auc_static_cv_mean !== "number"
    ) {
      throw new Error("Metrik ROC-AUC tidak lengkap");
    }
    return `hyp=${m.roc_auc_static_hypothesis}, cv=${m.roc_auc_static_cv_mean}, temp=${m.roc_auc_temporal_2025_2026}`;
  });

  // 5. API history, sources, weather
  await check("GET /api/history", async () => {
    const resp = await fetchWithTimeout(`${baseUrl}/api/history`);
    if (resp.status !== 200) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const count =
      data.timeline?.length ??
      data.kpis?.totalIncidents ??
      data.events?.length ??
      data.totalEvents ??
      0;
    if (count < 1) throw new Error("Data riwayat kosong");
    return `incidents=${data.kpis?.totalIncidents ?? count}, timeline=${count}`;
  });

  await check("GET /api/sources", async () => {
    const resp = await fetchWithTimeout(`${baseUrl}/api/sources`);
    if (resp.status !== 200) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const list = Array.isArray(data) ? data : data.sources;
    if (!Array.isArray(list) || list.length < 15) {
      throw new Error(`Jumlah sumber terlalu sedikit (${list?.length ?? 0})`);
    }
    return `sources=${list.length}`;
  });

  await check("GET /api/weather?summary=1", async () => {
    const resp = await fetchWithTimeout(`${baseUrl}/api/weather?summary=1`);
    if (resp.status !== 200) throw new Error(`HTTP ${resp.status}`);
    return "200 OK";
  });

  // 6. POST /api/reports validation (400) & Turnstile fail-closed (403/503)
  await check("POST /api/reports empty payload -> 400", async () => {
    const resp = await fetchWithTimeout(`${baseUrl}/api/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (resp.status !== 400) throw new Error(`Harusnya 400, dapat ${resp.status}`);
    return "400 Validation Active";
  });

  await check("POST /api/reports tanpa Turnstile token -> 403/503 di produksi (A-04)", async () => {
    const resp = await fetchWithTimeout(`${baseUrl}/api/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "point",
        geometry: { type: "Point", coordinates: [98.6806, 3.5819] },
        depthClass: 2,
        locationLabel: "Smoke Test Turnstile Guard",
        note: "Smoke test",
        photos: [
          {
            originalDataUrl: CLEAN_WEBP,
            thumbDataUrl: CLEAN_WEBP,
            phash: "0123456789abcdef",
            photoGeoOk: true,
          },
        ],
        clientDeviceId: "smoke-test-device-0001",
        turnstileToken: "",
        honeypot: "",
      }),
    });
    if (allowLocalPreview && resp.status === 201) {
      return "201 (mode dev lokal diizinkan dengan --allow-local-preview)";
    }
    if (resp.status !== 403 && resp.status !== 503) {
      throw new Error(`Harusnya ditolak 403/503 tanpa Turnstile, dapat HTTP ${resp.status}`);
    }
    return `HTTP ${resp.status} (fail-closed aktif)`;
  });

  // 7. PWA assets
  for (const asset of ["/manifest.json", "/sw.js"]) {
    await check(`GET ${asset}`, async () => {
      const resp = await fetchWithTimeout(`${baseUrl}${asset}`);
      if (resp.status !== 200) throw new Error(`HTTP ${resp.status}`);
      return "200 OK";
    });
  }

  let passed = 0;
  for (const r of results) {
    const icon = r.ok ? "PASS" : "FAIL";
    if (r.ok) passed += 1;
    console.log(`[${icon}] ${r.name} (${r.ms} ms) - ${r.detail}`);
  }
  console.log(`\nRingkasan: ${passed}/${results.length} lulus.\n`);
  process.exit(passed === results.length ? 0 : 1);
}

main();
