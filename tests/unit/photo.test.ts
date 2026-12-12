import { describe, expect, it } from "vitest";
import {
  computeDHashFromGrayscale,
  hammingDistanceHex64,
  hasExifMetadataBytes,
  haversineDistanceMeters,
  isLikelyDuplicateHash,
  isPhotoNearLocation,
} from "@/lib/photo";

describe("Photo EXIF, GPS Distance & Perceptual dHash Utils", () => {
  it("computes accurate Haversine distance and 300 m GPS proximity badge", () => {
    const aurA: [number, number] = [98.6806, 3.5819];
    const aurNear: [number, number] = [98.6815, 3.5824]; // ~114 m
    const farPoint: [number, number] = [98.695, 3.595]; // >2 km

    expect(haversineDistanceMeters(aurA, aurNear)).toBeLessThan(200);
    expect(isPhotoNearLocation(aurNear, aurA)).toBe(true);
    expect(isPhotoNearLocation(farPoint, aurA)).toBe(false);
    expect(isPhotoNearLocation(null, aurA)).toBeNull();
  });

  it("detects identical and near-duplicate images via 64-bit dHash", () => {
    const gradientA = Array.from({ length: 72 }, (_, i) => (i % 9) * 28);
    const gradientSlightlyNoisy = gradientA.map((v, i) => (i === 5 ? v + 2 : v));
    const reversed = Array.from({ length: 72 }, (_, i) => (8 - (i % 9)) * 28);

    const hashA = computeDHashFromGrayscale(gradientA);
    const hashB = computeDHashFromGrayscale(gradientSlightlyNoisy);
    const hashC = computeDHashFromGrayscale(reversed);

    expect(hashA).toMatch(/^[0-9a-f]{16}$/);
    expect(hammingDistanceHex64(hashA, hashB)).toBeLessThanOrEqual(2);
    expect(isLikelyDuplicateHash(hashA, hashB)).toBe(true);
    expect(hammingDistanceHex64(hashA, hashC)).toBeGreaterThan(20);
    expect(isLikelyDuplicateHash(hashA, hashC)).toBe(false);
  });

  it("detects presence vs absence of EXIF header bytes", () => {
    const withExif = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00]);
    const strippedWebp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);

    expect(hasExifMetadataBytes(withExif)).toBe(true);
    expect(hasExifMetadataBytes(strippedWebp)).toBe(false);
  });
});
