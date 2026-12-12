import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  // A-09: Batasi tracing berkas data per rute agar data/h3_features.json (1,26 MB) tidak ikut ke semua serverless function.
  outputFileTracingIncludes: {
    "/api/history": [
      "./data/flood_events_geocoded.csv",
      "./data/sumut_flood_events.csv",
      "./data/sources.csv",
      "./data/admin_areas.geojson",
      "./data/sumut_kabkota.geojson",
    ],
    "/riwayat": [
      "./data/flood_events_geocoded.csv",
      "./data/sumut_flood_events.csv",
      "./data/sources.csv",
      "./data/admin_areas.geojson",
      "./data/sumut_kabkota.geojson",
      "./data/calibration_metrics.json",
    ],
    "/api/sources": [
      "./data/sources.csv",
      "./data/flood_events_geocoded.csv",
      "./data/sumut_flood_events.csv",
      "./data/sumut_kabkota.geojson",
    ],
    "/referensi": [
      "./data/sources.csv",
      "./data/flood_events_geocoded.csv",
      "./data/sumut_flood_events.csv",
      "./data/sumut_kabkota.geojson",
      "./data/calibration_metrics.json",
    ],
    "/api/reports": [
      "./data/flood_events_geocoded.csv",
      "./data/sumut_flood_events.csv",
    ],
    "/api/scores": [
      "./data/calibration_metrics.json",
      "./data/sumut_ml_summary.json",
      "./data/flood_events_geocoded.csv",
      "./data/sumut_flood_events.csv",
    ],
    "/api/weather": [
      "./data/admin_areas.geojson",
      "./data/sumut_kabkota.geojson",
    ],
    "/api/safe-route": [
      "./data/flood_events_geocoded.csv",
      "./data/sumut_flood_events.csv",
    ],
    "/api/ai-analyst": [
      "./data/calibration_metrics.json",
      "./data/sumut_ml_summary.json",
      "./data/flood_events_geocoded.csv",
      "./data/sumut_flood_events.csv",
      "./data/sources.csv",
      "./data/admin_areas.geojson",
      "./data/sumut_kabkota.geojson",
    ],
  },
};

export default nextConfig;
