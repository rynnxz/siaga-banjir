import type { StyleSpecification } from "maplibre-gl";

/**
 * Konstanta geografis Sumatera Utara & fokus Kota Medan (Kemendagri 12 / 12.71).
 */
export const MEDAN_CENTER: [number, number] = [98.6795, 3.5858]; // Koridor Sungai Deli – Kampung Aur – Lapangan Merdeka
export const MEDAN_BOUNDS: [[number, number], [number, number]] = [
  [98.56, 3.45],
  [98.76, 3.79],
];

// Batas tampilan penuh Provinsi Sumatera Utara termasuk seluruh Kepulauan Nias & Pulau-Pulau Batu.
export const SUMUT_FIT_BOUNDS: [[number, number], [number, number]] = [
  [96.85, -0.75],
  [100.6, 4.45],
];

// Batas geser kamera diberi ruang lega di sekitar Nias & pesisir agar Nias mudah dipusatkan di semua rasio layar,
// sementara wilayah di luar Provinsi Sumatera Utara diredupkan dengan masker semi-transparan penuh dunia (sumut_mask.geojson).
export const SUMUT_MAX_BOUNDS: [[number, number], [number, number]] = [
  [94.8, -2.0],
  [102.6, 5.6],
];

export const MAP_MIN_ZOOM = 5.6;
export const MAP_MAX_ZOOM = 18.5;

export const CAMERA_3D = {
  pitch: 60,
  bearing: -17,
  zoom: 14.9,
} as const;

export const CAMERA_2D = {
  pitch: 0,
  bearing: 0,
  zoom: 12.2,
} as const;

/**
 * Skema kedalaman air (D-03): 4 kelas anatomis + eksagerasi vertikal 3D ×8
 * menggunakan ramp biru monokromatik agar kontras kedalaman seragam secara perseptual.
 */
export const DEPTH_CLASSES = {
  1: { label: "Mata kaki", meters: 0.1, color: "#A6E3FA" },
  2: { label: "Lutut", meters: 0.45, color: "#49ACEF" },
  3: { label: "Paha", meters: 0.75, color: "#1B67D1" },
  4: { label: "Pinggang+", meters: 1.1, color: "#0D2C87" },
} as const;

export const DEFAULT_VERTICAL_EXAGGERATION = 8;

/**
 * Sumber tile vektor 100% gratis (D-01):
 * - Utama: OpenFreeMap (OpenMapTiles OSM + layer `building` dengan `render_height` untuk 3D).
 * - Cadangan opsional: self-hosted `NEXT_PUBLIC_PMTILES_URL` (format `pmtiles://...`).
 * - Tidak pernah menggunakan `tile.openstreetmap.org`.
 */
export function resolveVectorSourceUrl(): string {
  const customPmtiles = process.env.NEXT_PUBLIC_PMTILES_URL?.trim();
  if (customPmtiles) {
    return customPmtiles.startsWith("pmtiles://")
      ? customPmtiles
      : `pmtiles://${customPmtiles}`;
  }
  return "https://tiles.openfreemap.org/planet";
}

/**
 * MapLibre Style JSON kustom bergaya biru pastel sesuai README §2b & screenshot docs/ref/.
 * Memuat layer bangunan 2D (`buildings-2d`) dan 3D (`buildings-3d`) agar toggle 3D↔2D instan tanpa reload style.
 */
export function createMedanPastelStyle(initialMode: "3d" | "2d" = "3d"): StyleSpecification {
  const sourceUrl = resolveVectorSourceUrl();

  return {
    version: 8,
    name: "Peta Banjir Medan (Pastel 3D/2D)",
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    light: {
      anchor: "viewport",
      color: "#FFFFFF",
      intensity: 0.48,
      position: [1.25, 210, 38],
    },
    sources: {
      openmaptiles: {
        type: "vector",
        url: sourceUrl,
        attribution:
          "© OpenStreetMap contributors (ODbL) · OpenFreeMap · BMKG · Open-Meteo",
      },
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: {
          "background-color": "#C4DCF0",
        },
      },
      {
        id: "landcover-grass",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: ["in", "class", "grass", "wood", "wetland"],
        paint: {
          "fill-color": "#7BC47F",
          "fill-opacity": 0.72,
        },
      },
      {
        id: "park",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "park",
        paint: {
          "fill-color": "#5EB264",
          "fill-opacity": 0.9,
        },
      },
      {
        id: "landuse-park",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landuse",
        filter: ["in", "class", "park", "cemetery", "stadium", "pitch", "playground"],
        paint: {
          "fill-color": "#64B86A",
          "fill-opacity": 0.85,
        },
      },
      {
        id: "water-fill",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "water",
        paint: {
          "fill-color": "#9CC3E8",
        },
      },
      {
        id: "waterway-minor",
        type: "line",
        source: "openmaptiles",
        "source-layer": "waterway",
        filter: ["!=", "class", "river"],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#3A64A8",
          "line-width": ["interpolate", ["linear"], ["zoom"], 11, 1.2, 15, 3.2],
          "line-opacity": 0.82,
        },
      },
      {
        id: "waterway-river",
        type: "line",
        source: "openmaptiles",
        "source-layer": "waterway",
        filter: ["==", "class", "river"],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#1F3F86",
          "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2.5, 13, 5.5, 16, 11],
        },
      },
      {
        id: "road-minor",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["in", "class", "minor", "service", "track", "path"],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#E2EFFA",
          "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 12, 0.8, 16, 4.5],
        },
      },
      {
        id: "road-secondary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["in", "class", "tertiary", "secondary"],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#EAF3FB",
          "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 10, 1.4, 15, 7.5],
        },
      },
      {
        id: "road-primary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["in", "class", "primary", "trunk", "motorway"],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#F3F8FE",
          "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 9, 1.8, 15, 10.5],
        },
      },
      {
        id: "railway-line",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["==", "class", "rail"],
        paint: {
          "line-color": "#FFFFFF",
          "line-width": ["interpolate", ["linear"], ["zoom"], 11, 1.4, 15, 3],
          "line-dasharray": [2.2, 2.2],
          "line-opacity": 0.85,
        },
      },
      {
        id: "admin-boundary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "boundary",
        filter: ["<=", "admin_level", 8],
        paint: {
          "line-color": "#123F47",
          "line-width": 1,
          "line-dasharray": [4, 3],
          "line-opacity": 0.25,
        },
      },
      {
        id: "buildings-2d",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 12.5,
        layout: {
          visibility: initialMode === "2d" ? "visible" : "none",
        },
        paint: {
          "fill-color": "#A9CBEB",
          "fill-outline-color": "#94BCE2",
          "fill-opacity": 0.92,
        },
      },
      {
        id: "buildings-3d",
        type: "fill-extrusion",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 12.5,
        layout: {
          visibility: initialMode === "3d" ? "visible" : "none",
        },
        paint: {
          "fill-extrusion-color": [
            "interpolate",
            ["linear"],
            ["coalesce", ["get", "render_height"], 6],
            0,
            "#A9CBEB",
            12,
            "#9BC1E6",
            28,
            "#8FB7DE",
          ],
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.94,
        },
      },
      {
        id: "waterway-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "water_name",
        layout: {
          "symbol-placement": "line",
          "text-field": ["coalesce", ["get", "name:id"], ["get", "name"]],
          "text-font": ["Noto Sans Italic"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 11, 11, 15, 14],
          "text-letter-spacing": 0.05,
        },
        paint: {
          "text-color": "#FFFFFF",
          "text-halo-color": "#1F3F86",
          "text-halo-width": 2.2,
        },
      },
      {
        id: "park-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "park",
        filter: ["has", "name"],
        layout: {
          "text-field": ["coalesce", ["get", "name:id"], ["get", "name"]],
          "text-font": ["Noto Sans Italic"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 12, 12, 16, 16],
          "text-max-width": 8,
        },
        paint: {
          "text-color": "#0F5257",
          "text-halo-color": "#FFFFFF",
          "text-halo-width": 2,
        },
      },
      {
        id: "road-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "transportation_name",
        minzoom: 12.5,
        layout: {
          "symbol-placement": "line",
          "text-field": ["upcase", ["coalesce", ["get", "name:id"], ["get", "name"]]],
          "text-font": ["Noto Sans Bold"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 12.5, 10, 16, 12.5],
          "text-letter-spacing": 0.06,
          "symbol-spacing": 260,
        },
        paint: {
          "text-color": "#123F47",
          "text-halo-color": "#FFFFFF",
          "text-halo-width": 2.2,
        },
      },
      {
        id: "place-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        filter: ["in", "class", "suburb", "quarter", "neighbourhood", "town", "city"],
        layout: {
          "text-field": ["coalesce", ["get", "name:id"], ["get", "name"]],
          "text-font": ["Noto Sans Bold"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 10, 11, 14, 13.5],
          "text-max-width": 9,
        },
        paint: {
          "text-color": "#123F47",
          "text-halo-color": "#EAF3FB",
          "text-halo-width": 2,
        },
      },
    ],
  };
}
