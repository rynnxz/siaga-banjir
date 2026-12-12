import exifr from "exifr";

export const MAX_PHOTO_BYTES = 500 * 1024;
export const MAX_THUMB_BYTES = 180 * 1024;
export const MAX_GPS_MATCH_METERS = 300;
export const DUPLICATE_PHASH_MAX_HAMMING = 5;

export interface ProcessedPhoto {
  id: string;
  originalDataUrl: string;
  thumbDataUrl: string;
  phash: string;
  sizeBytes: number;
  mimeType: "image/webp" | "image/jpeg";
  exifCoords: [number, number] | null; // [lon, lat] dibaca di klien lalu dihapus dari file
  photoGeoOk: boolean | null;
}

const EARTH_RADIUS_M = 6371000;

export function haversineDistanceMeters(
  a: [number, number],
  b: [number, number]
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);

  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function isPhotoNearLocation(
  exifCoords: [number, number] | null,
  targetCoords: [number, number] | null,
  maxMeters = MAX_GPS_MATCH_METERS
): boolean | null {
  if (!exifCoords || !targetCoords) return null;
  return haversineDistanceMeters(exifCoords, targetCoords) <= maxMeters;
}

/**
 * Menghitung 64-bit dHash (16 karakter heksadesimal) dari grid grayscale 9x8 (72 piksel).
 */
export function computeDHashFromGrayscale(
  pixels9x8: ArrayLike<number>
): string {
  if (pixels9x8.length < 72) {
    throw new Error("Grid grayscale dHash membutuhkan minimal 72 piksel (9x8).");
  }
  let hex = "";
  let nibble = 0;
  let bitInNibble = 0;

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const left = pixels9x8[row * 9 + col];
      const right = pixels9x8[row * 9 + col + 1];
      nibble = (nibble << 1) | (left > right ? 1 : 0);
      bitInNibble += 1;
      if (bitInNibble === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bitInNibble = 0;
      }
    }
  }
  return hex;
}

export function hammingDistanceHex64(a: string, b: string): number {
  if (a.length !== 16 || b.length !== 16) return 64;
  let dist = 0;
  for (let i = 0; i < 16; i++) {
    let xor = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (xor > 0) {
      dist += xor & 1;
      xor >>= 1;
    }
  }
  return dist;
}

export function isLikelyDuplicateHash(
  hashA: string,
  hashB: string,
  maxHamming = DUPLICATE_PHASH_MAX_HAMMING
): boolean {
  return hammingDistanceHex64(hashA, hashB) <= maxHamming;
}

/**
 * Mendeteksi penanda segmen EXIF APP1 pada byte JPEG atau chunk EXIF pada WebP.
 */
export function hasExifMetadataBytes(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 65536);
  // Cek ASCII "Exif\0\0" pada header gambar
  for (let i = 0; i < limit - 5; i++) {
    if (
      bytes[i] === 0x45 &&
      bytes[i + 1] === 0x78 &&
      bytes[i + 2] === 0x69 &&
      bytes[i + 3] === 0x66 &&
      bytes[i + 4] === 0x00 &&
      bytes[i + 5] === 0x00
    ) {
      return true;
    }
  }
  return false;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Gagal membaca hasil kompresi foto."));
    reader.readAsDataURL(blob);
  });
}

function loadHtmlImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Berkas gambar rusak atau format tidak didukung."));
    };
    img.src = url;
  });
}

async function encodeCanvasUnderLimit(
  img: HTMLImageElement,
  maxEdge: number,
  maxBytes: number
): Promise<{ blob: Blob; mimeType: "image/webp" | "image/jpeg" }> {
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight, 1));
  let width = Math.max(1, Math.round(img.naturalWidth * scale));
  let height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D tidak tersedia pada browser ini.");

  const qualities = [0.82, 0.7, 0.58, 0.45, 0.34];
  let bestBlob: Blob | null = null;
  let mimeType: "image/webp" | "image/jpeg" = "image/webp";

  // Canvas re-encoding otomatis membuang seluruh metadata EXIF (GPS, kamera, waktu).
  for (let pass = 0; pass < 2; pass++) {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const q of qualities) {
      const blob = await new Promise<Blob | null>((res) =>
        canvas.toBlob(res, mimeType, q)
      );
      if (!blob) {
        mimeType = "image/jpeg";
        continue;
      }
      bestBlob = blob;
      if (blob.size <= maxBytes) {
        return { blob, mimeType };
      }
    }
    width = Math.max(160, Math.round(width * 0.72));
    height = Math.max(160, Math.round(height * 0.72));
  }

  if (!bestBlob) throw new Error("Gagal mengompresi foto laporan.");
  return { blob: bestBlob, mimeType };
}

function computeDHashFromImage(img: HTMLImageElement): string {
  const canvas = document.createElement("canvas");
  canvas.width = 9;
  canvas.height = 8;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "0000000000000000";
  ctx.drawImage(img, 0, 0, 9, 8);
  const data = ctx.getImageData(0, 0, 9, 8).data;
  const gray = new Uint8Array(72);
  for (let i = 0; i < 72; i++) {
    const idx = i * 4;
    gray[i] = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
  }
  return computeDHashFromGrayscale(gray);
}

/**
 * Pipeline foto laporan sisi klien:
 * 1) Baca GPS EXIF sebelum dihapus.
 * 2) Re-encode via Canvas ke WebP <500 KB (bebas EXIF) + thumbnail <180 KB.
 * 3) Hitung dHash 64-bit untuk deteksi duplikat.
 */
export async function processReportPhoto(
  file: File,
  targetCoords: [number, number] | null = null
): Promise<ProcessedPhoto> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Hanya berkas foto (JPG, PNG, WebP) yang diperbolehkan.");
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error("Ukuran foto mentah terlalu besar (maksimal 15 MB).");
  }

  let exifCoords: [number, number] | null = null;
  try {
    const gps = await exifr.gps(file);
    if (
      gps &&
      typeof gps.longitude === "number" &&
      typeof gps.latitude === "number" &&
      Number.isFinite(gps.longitude) &&
      Number.isFinite(gps.latitude)
    ) {
      exifCoords = [gps.longitude, gps.latitude];
    }
  } catch {
    exifCoords = null;
  }

  const img = await loadHtmlImage(file);
  const phash = computeDHashFromImage(img);
  const { blob: originalBlob, mimeType } = await encodeCanvasUnderLimit(
    img,
    1280,
    MAX_PHOTO_BYTES
  );
  const { blob: thumbBlob } = await encodeCanvasUnderLimit(
    img,
    360,
    MAX_THUMB_BYTES
  );

  const [originalDataUrl, thumbDataUrl] = await Promise.all([
    blobToDataUrl(originalBlob),
    blobToDataUrl(thumbBlob),
  ]);

  return {
    id: crypto.randomUUID(),
    originalDataUrl,
    thumbDataUrl,
    phash,
    sizeBytes: originalBlob.size,
    mimeType,
    exifCoords,
    photoGeoOk: isPhotoNearLocation(exifCoords, targetCoords),
  };
}
