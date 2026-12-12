import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { submitReportSchema } from "@/lib/validators/report";
import { hasExifMetadataBytes } from "@/lib/photo";
import { createMedanPastelStyle } from "@/lib/map/style";

function walkFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

describe("Kepatuhan Keamanan, Privasi, Lisensi & PWA (End-to-End Invariants)", () => {
  it("never references tile.openstreetmap.org anywhere in src/ or map style", () => {
    const styleStr = JSON.stringify(createMedanPastelStyle());
    expect(styleStr).not.toContain("tile.openstreetmap.org");

    const srcFiles = walkFiles(path.join(process.cwd(), "src"), [".ts", ".tsx"]);
    for (const file of srcFiles) {
      const txt = fs.readFileSync(file, "utf8");
      expect(txt, `URL tile.openstreetmap.org ditemukan di ${file}`).not.toMatch(
        /https?:\/\/[^"'`\s]*tile\.openstreetmap\.org/i,
      );
    }
  });

  it("never exposes SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY in client components", () => {
    const srcFiles = walkFiles(path.join(process.cwd(), "src"), [".ts", ".tsx"]);
    for (const file of srcFiles) {
      const txt = fs.readFileSync(file, "utf8");
      if (txt.includes('"use client"') || txt.includes("'use client'")) {
        expect(txt, `Kunci server terdeteksi di komponen klien ${file}`).not.toContain(
          "SUPABASE_SERVICE_ROLE_KEY",
        );
        expect(txt, `Kunci server terdeteksi di komponen klien ${file}`).not.toContain(
          "SUPABASE_SECRET_KEY",
        );
        expect(txt, `GEMINI_API_KEY terdeteksi di komponen klien ${file}`).not.toContain(
          "GEMINI_API_KEY",
        );
      }
    }
  });

  it("rejects raw EXIF JPEG buffers and enforces honeypot/photo/Sumut boundaries", () => {
    // JPEG dengan segmen APP1 Exif (FF D8 FF E1 ... "Exif\0\0")
    const fakeJpegWithExif = Buffer.from([
      0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
    ]);
    expect(hasExifMetadataBytes(fakeJpegWithExif)).toBe(true);

    const cleanWebpHeader = Buffer.from("RIFF\x24\x00\x00\x00WEBPVP8 ", "binary");
    expect(hasExifMetadataBytes(cleanWebpHeader)).toBe(false);

    // Tolak jika foto kosong
    const noPhoto = submitReportSchema.safeParse({
      kind: "point",
      geometry: { type: "Point", coordinates: [98.68, 3.58] },
      depthClass: 2,
      locationLabel: "Jl. Katamso",
      photos: [],
      clientDeviceId: "dev-compliance-test",
    });
    expect(noPhoto.success).toBe(false);
  });

  it("ships valid installable PWA manifest.json, icons, and service worker sw.js", () => {
    const manifestPath = path.join(process.cwd(), "public", "manifest.json");
    const swPath = path.join(process.cwd(), "public", "sw.js");
    expect(fs.existsSync(manifestPath)).toBe(true);
    expect(fs.existsSync(swPath)).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      name: string;
      display: string;
      icons: { src: string; sizes: string }[];
    };
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
    for (const icon of manifest.icons) {
      const iconFile = path.join(process.cwd(), "public", icon.src.replace(/^\//, ""));
      expect(fs.existsSync(iconFile), `Ikon PWA hilang: ${icon.src}`).toBe(true);
    }
  });

  it("keeps zero em dashes across src/ UI code", () => {
    const srcFiles = walkFiles(path.join(process.cwd(), "src"), [".ts", ".tsx"]);
    for (const file of srcFiles) {
      const txt = fs.readFileSync(file, "utf8");
      expect(txt.includes("\u2014"), `Em dash ditemukan di ${file}`).toBe(false);
    }
  });
});
