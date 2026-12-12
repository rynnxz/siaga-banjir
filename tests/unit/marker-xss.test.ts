import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  buildMarkerElement,
  isSafeImageUrl,
  SAFE_FALLBACK_MARKER_IMAGE,
  sanitizeImageUrl,
  type MinimalDomDocument,
} from "@/lib/map/markerDom";
import { PHASE1_PREVIEW_MARKERS } from "@/lib/mockReports";
import type { DetailMarkerItem } from "@/components/map/ReportDetailSheet";

interface MockTextNode {
  nodeType: "text";
  data: string;
}

interface MockElement {
  nodeType: "element";
  tagName: string;
  type?: string;
  className: string;
  src?: string;
  alt?: string;
  textContent: string;
  style: Record<string, string>;
  attributes: Record<string, string>;
  children: (MockElement | MockTextNode)[];
  listeners: Record<string, ((e: { stopPropagation: () => void }) => void)[]>;
  setAttribute: (k: string, v: string) => void;
  appendChild: <T extends MockElement | MockTextNode>(child: T) => T;
  addEventListener: (event: string, fn: (e: { stopPropagation: () => void }) => void) => void;
}

function createStrictMockDocument(): {
  doc: MinimalDomDocument;
  createdTags: string[];
} {
  const createdTags: string[] = [];

  const createElement = (tagName: string): HTMLElement => {
    createdTags.push(tagName.toLowerCase());
    const el: MockElement = {
      nodeType: "element",
      tagName: tagName.toLowerCase(),
      className: "",
      textContent: "",
      style: {},
      attributes: {},
      children: [],
      listeners: {},
      setAttribute(k: string, v: string) {
        this.attributes[k] = v;
      },
      appendChild<T extends MockElement | MockTextNode>(child: T): T {
        this.children.push(child);
        return child;
      },
      addEventListener(event: string, fn: (e: { stopPropagation: () => void }) => void) {
        (this.listeners[event] ??= []).push(fn);
      },
    };

    Object.defineProperty(el, "innerHTML", {
      get() {
        return "";
      },
      set() {
        throw new Error("innerHTML tidak boleh dipakai pada marker peta");
      },
    });

    return el as unknown as HTMLElement;
  };

  const createTextNode = (data: string): Text =>
    ({ nodeType: "text", data }) as unknown as Text;

  return { doc: { createElement, createTextNode }, createdTags };
}

function collectElements(root: MockElement): MockElement[] {
  const out: MockElement[] = [root];
  for (const child of root.children) {
    if (child.nodeType === "element") {
      out.push(...collectElements(child));
    }
  }
  return out;
}

function collectText(root: MockElement): string {
  const parts: string[] = [];
  if (root.textContent) parts.push(root.textContent);
  for (const child of root.children) {
    if (child.nodeType === "text") {
      parts.push(child.data);
    } else {
      parts.push(collectText(child));
    }
  }
  return parts.join("");
}

describe("A-01: Safe Marker DOM & Image URL Sanitization (Anti Stored DOM XSS)", () => {
  it("allows only valid https: and safe data:image/ URLs", () => {
    expect(isSafeImageUrl("https://example.supabase.co/storage/v1/object/public/report-photos-public/thumbs/1/0.webp")).toBe(true);
    expect(isSafeImageUrl("data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=")).toBe(true);
    expect(isSafeImageUrl(PHASE1_PREVIEW_MARKERS[0].photoDataUri)).toBe(true);

    // Reject dangerous schemes, insecure http, quotes/HTML injection, and SVG with script/handler
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeImageUrl("http://evil.example/photo.jpg")).toBe(false);
    expect(isSafeImageUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeImageUrl('https://example.com/a.jpg" onerror="alert(1)')).toBe(false);
    expect(
      isSafeImageUrl(
        `data:image/svg+xml;charset=UTF-8,${encodeURIComponent('<svg onload="alert(1)"></svg>')}`
      )
    ).toBe(false);
    expect(
      isSafeImageUrl(
        `data:image/svg+xml;charset=UTF-8,${encodeURIComponent('<svg><script>alert(1)</script></svg>')}`
      )
    ).toBe(false);
    expect(sanitizeImageUrl("javascript:alert(1)")).toBe(SAFE_FALLBACK_MARKER_IMAGE);
  });

  it("renders hostile XSS payloads strictly via DOM text nodes without touching innerHTML", () => {
    const { doc, createdTags } = createStrictMockDocument();
    const onSelect = vi.fn();
    const hostileItem: DetailMarkerItem = {
      ...PHASE1_PREVIEW_MARKERS[0],
      title: 'Jl. Katamso"><img src=x onerror=alert(1)>',
      subtitleItalic: "<script>window.__pwn=1</script>",
      photoDataUri: 'javascript:alert("xss")',
      isLiveReport: true,
    };

    const btn = buildMarkerElement(hostileItem, true, onSelect, doc) as unknown as MockElement;
    const allEls = collectElements(btn);

    // Only a single safe <img> element exists, using fallback image URL
    const imgs = allEls.filter((e) => e.tagName === "img");
    expect(imgs).toHaveLength(1);
    expect(imgs[0].src).toBe(SAFE_FALLBACK_MARKER_IMAGE);
    expect(imgs[0].alt).toBe(hostileItem.title);

    // No <script> element was created; payload stays inert text
    expect(createdTags).not.toContain("script");
    const renderedText = collectText(btn);
    expect(renderedText).toContain(hostileItem.title);
    expect(renderedText).toContain(hostileItem.subtitleItalic);

    // Click handler works cleanly and stops propagation
    const stopPropagation = vi.fn();
    btn.listeners.click?.[0]?.({ stopPropagation });
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("has zero innerHTML or dangerouslySetInnerHTML usage in map components", () => {
    const mapFile = fs.readFileSync(
      path.join(process.cwd(), "src", "components", "map", "FloodMap.tsx"),
      "utf8"
    );
    expect(mapFile).not.toMatch(/innerHTML|dangerouslySetInnerHTML/);
  });
});
