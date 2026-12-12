import { addProtocol, setWorkerUrl } from "maplibre-gl";
import { Protocol } from "pmtiles";

let registered = false;

/**
 * Mengonfigurasi MapLibre v6 Web Worker (`public/maplibre-gl-worker.mjs`) untuk Next.js Turbopack
 * serta mendaftarkan protokol `pmtiles://` sekali saat browser memuat peta.
 */
export function ensurePmtilesProtocol(): void {
  if (registered || typeof window === "undefined") return;
  setWorkerUrl("/maplibre-gl-worker.mjs");
  const protocol = new Protocol();
  addProtocol("pmtiles", protocol.tile);
  registered = true;
}
