import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("Stage 3: 3-Tab IA (A-06/K-2), Medan Identity (K-1/A-07/K-3) & Copy Budget (A-11/K-8)", () => {
  it("consolidates main navigation to 3 tabs and redirects legacy routes as deep-links", () => {
    const nav = readSrc("src/components/layout/BottomNav.tsx");
    expect(nav).toContain("grid-cols-3");
    expect(nav).toContain('href: "/"');
    expect(nav).toContain('href: "/riwayat"');
    expect(nav).toContain('href: "/referensi"');
    expect(nav).not.toContain('href: "/cuaca"');
    expect(nav).not.toContain('href: "/lencana"');
    expect(nav).not.toContain('href: "/labs"');
    expect(nav).not.toContain('href: "/pemerintah"');

    expect(readSrc("src/app/cuaca/page.tsx")).toContain('redirect("/?panel=cuaca")');
    expect(readSrc("src/app/lencana/page.tsx")).toContain('redirect("/")');
    expect(readSrc("src/app/labs/page.tsx")).toContain('redirect("/?panel=alat")');
    expect(readSrc("src/app/pemerintah/page.tsx")).toContain('redirect("/riwayat?tab=instansi")');
  });

  it("keeps conditional TornBanner without PassportCard clutter, removes dead ChoroplethMap, and keeps paper grain <= 2 KB", () => {
    expect(
      fs.existsSync(path.join(process.cwd(), "src", "components", "history", "ChoroplethMap.tsx"))
    ).toBe(false);

    const controls = readSrc("src/components/map/MapControls.tsx");
    expect(controls).not.toContain("PassportCard");
    expect(controls).toContain("TornBanner");
    expect(controls).toContain("alertBanner?.isAlert");

    const css = readSrc("src/app/globals.css");
    const svgMatch = css.match(/data:image\/svg\+xml[^")]+/);
    expect(svgMatch).not.toBeNull();
    expect((svgMatch?.[0].length ?? 9999)).toBeLessThanOrEqual(2048);

    // Count active backdrop-blur classes on / always-visible components (<= 2)
    const mapOverlays = [
      "src/components/map/KelurahanQuickJump.tsx",
      "src/components/map/LayerToggle.tsx",
      "src/components/map/BottomCtaBar.tsx",
      "src/components/map/MapControls.tsx",
      "src/components/map/ReportDetailSheet.tsx",
      "src/components/map/WeatherTimelineBar.tsx",
    ];
    let blurCount = 0;
    for (const f of mapOverlays) {
      const matches = readSrc(f).match(/\bbackdrop-blur(?:-[a-z0-9[\]]+)?\b/g);
      blurCount += matches ? matches.length : 0;
    }
    // Subtract comment mention if any; only actual class usage counts
    const nonCommentBlur = mapOverlays.reduce((acc, f) => {
      const noComments = readSrc(f).replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
      const m = noComments.match(/\bbackdrop-blur(?:-[a-z0-9[\]]+)?\b/g);
      return acc + (m ? m.length : 0);
    }, 0);
    expect(nonCommentBlur).toBeLessThanOrEqual(2);
    expect(blurCount).toBeLessThanOrEqual(3);
  });

  it("enforces Peta Banjir Medan primary brand (K-1) and Medan natural microcopy without dev-speak (A-11/K-8)", () => {
    const layout = readSrc("src/app/layout.tsx");
    expect(layout).toContain("Peta Banjir Medan");
    expect(layout).not.toContain("Siaga Banjir Sumut");

    const weather = readSrc("src/components/weather/WeatherDashboard.tsx");
    expect(weather).toContain("Cek dulu sebelum keluar rumah.");
    expect(weather).toContain("Aman, belum ada peringatan hujan lebat BMKG untuk Medan.");
    expect(weather).not.toContain("60 permintaan/menit");

    const layer = readSrc("src/components/map/LayerToggle.tsx");
    expect(layer).toContain("Skor Kerawanan H3");
    expect(layer).not.toContain("Mode Template · Siap DB");

    const passport = readSrc("src/components/badges/PassportDashboard.tsx");
    expect(passport).toContain("Rekap untuk BPBD &amp; Pemko");
    expect(passport).not.toContain("(/pemerintah)");

    const detail = readSrc("src/components/map/ReportDetailSheet.tsx");
    expect(detail).toContain("Mantap, makasih ya! Laporan makin akurat.");

    const badges = readSrc("src/lib/badges.ts");
    expect(badges).toContain("Tahu Medan Luar Dalam");
  });
});
