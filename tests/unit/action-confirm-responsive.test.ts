import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildPendingActionFromHref,
  describeInternalRoute,
} from "@/components/ui/ActionConfirmGuard";

function readRepo(rel: string): string {
  return fs.readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("Mobile Responsiveness, Anti-Overlap & 112 / Page Navigation Confirmation Guard", () => {
  it("prompts confirmation before dialing 112, opening external sites, or leaving current page", () => {
    const tel112 = buildPendingActionFromHref(
      "tel:112",
      "tel:112",
      "http://localhost:3000",
      "/",
      "Panggil 112",
    );
    expect(tel112?.kind).toBe("tel");
    expect(tel112?.title).toContain("112");
    expect(tel112?.confirmButtonLabel).toContain("112");

    const externalSite = buildPendingActionFromHref(
      "https://bpbd.medan.go.id/",
      "https://bpbd.medan.go.id/",
      "http://localhost:3000",
      "/",
      "BPBD Medan",
      "_blank",
    );
    expect(externalSite?.kind).toBe("external");
    expect(externalSite?.destinationSubtext).toContain("bpbd.medan.go.id");

    const switchPage = buildPendingActionFromHref(
      "/riwayat",
      "http://localhost:3000/riwayat",
      "http://localhost:3000",
      "/",
      "Riwayat banjir",
    );
    expect(switchPage?.kind).toBe("internal");
    expect(switchPage?.internalPath).toBe("/riwayat");
    expect(switchPage?.destinationLabel).toContain("Riwayat banjir");

    // Tidak muncul pop-up redundan bila klik tab halaman aktif yang sama atau hash in-page
    const samePage = buildPendingActionFromHref(
      "/",
      "http://localhost:3000/",
      "http://localhost:3000",
      "/",
      "Cek wilayah",
    );
    expect(samePage).toBeNull();

    const hashOnly = buildPendingActionFromHref(
      "#peta-riwayat",
      "http://localhost:3000/riwayat#peta-riwayat",
      "http://localhost:3000",
      "/riwayat",
    );
    expect(hashOnly).toBeNull();

    expect(describeInternalRoute("/", "?panel=ai")).toContain("Tanya AI Analis");
    expect(describeInternalRoute("/", "?lat=3.6&lon=98.7&label=Unimed")).toContain("Unimed");
  });

  it("mounts ActionConfirmGuard globally and enforces safe-area anti-overlap layout rules", () => {
    const layout = readRepo("src/app/layout.tsx");
    expect(layout).toContain("ActionConfirmGuard");
    expect(layout).toContain("overflow-x-hidden");

    const quickJump = readRepo("src/components/map/KelurahanQuickJump.tsx");
    expect(quickJump).not.toContain("calc(100vw-");

    const mapControls = readRepo("src/components/map/MapControls.tsx");
    expect(mapControls).not.toContain("calc(100vw-");
    expect(mapControls).toContain("mobileFilterOpen");

    for (const rel of [
      "src/components/map/FloodMap.tsx",
      "src/components/map/ScoreExplanationSheet.tsx",
      "src/components/map/WhatIfSimulatorDrawer.tsx",
      "src/components/map/AiAnalystPanel.tsx",
      "src/components/history/HistoryDashboard.tsx",
      "src/app/referensi/page.tsx",
    ]) {
      expect(readRepo(rel)).toContain("env(safe-area-inset-bottom)");
    }
  });
});
