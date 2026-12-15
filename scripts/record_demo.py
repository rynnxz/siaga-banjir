r"""Automated browser demo recorder & composer for Siaga Banjir Medan.

Runs the local production Next.js server, walks through the core user flows
in Chromium (WebGL hardware accelerated) with smooth cursor & scrolling,
overlays frame-accurate Indonesian explanation captions below the viewport
(zero UI obstruction), and composes the final 16:9 H.264 MP4 at:
    pengumpulan/DEMO.mp4

Usage:
    .\.venv\Scripts\python.exe scripts\record_demo.py
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import tempfile
import textwrap
import time
import urllib.request
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import Page, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_MP4 = ROOT / "pengumpulan" / "DEMO.mp4"
LOGO_PATH = ROOT / "public" / "brand" / "logo-siaga-medan.webp"

PORT = 3099
BASE_URL = f"http://127.0.0.1:{PORT}"

VIEW_W = 1600
VIEW_H = 814
BAR_H = 86
FULL_W = VIEW_W
FULL_H = VIEW_H + BAR_H  # 1600 x 900 exact 16:9
OUT_W = 1440
OUT_H = 810  # exact 16:9 HD+
FPS = 25

INTRO_SEC = 4.5
OUTRO_SEC = 5.0


def find_chromium() -> str:
    candidates = [
        Path(os.environ.get("LOCALAPPDATA", ""))
        / "ms-playwright"
        / "chromium-1248"
        / "chrome-win64"
        / "chrome.exe",
        Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
        Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
    ]
    for p in candidates:
        if p.exists():
            return str(p)
    # Fallback: scan ms-playwright cache
    pw_cache = Path(os.environ.get("LOCALAPPDATA", "")) / "ms-playwright"
    if pw_cache.exists():
        for exe in pw_cache.rglob("chrome.exe"):
            return str(exe)
    raise FileNotFoundError("Chromium/Edge executable not found.")


def find_ffmpeg() -> str:
    in_path = shutil.which("ffmpeg")
    if in_path:
        return in_path
    candidates = [
        Path(r"C:\Program Files\KMPlayer 64X\LAVFilters64\ffmpeg.exe"),
        Path(os.environ.get("LOCALAPPDATA", ""))
        / "ms-playwright"
        / "ffmpeg-1013"
        / "ffmpeg-win64.exe",
    ]
    for p in candidates:
        if p.exists():
            return str(p)
    raise FileNotFoundError("ffmpeg executable not found.")


def load_font(name: str, size: int) -> ImageFont.FreeTypeFont:
    font_dir = Path(r"C:\Windows\Fonts")
    candidates = {
        "bold": ["segoeuib.ttf", "arialbd.ttf"],
        "semibold": ["seguisb.ttf", "segoeuib.ttf", "arialbd.ttf"],
        "regular": ["segoeui.ttf", "arial.ttf"],
        "italic": ["segoeuii.ttf", "ariali.ttf"],
    }[name]
    for fn in candidates:
        fp = font_dir / fn
        if fp.exists():
            return ImageFont.truetype(str(fp), size=size)
    return ImageFont.load_default()


@dataclass
class CaptionSpan:
    idx: int
    start_s: float
    end_s: float
    badge: str
    text: str


# ---------------- VISUAL SLATE & CAPTION RENDERERS (PIL) ----------------
def make_gradient_bg(w: int, h: int, top_rgb: tuple[int, int, int], bot_rgb: tuple[int, int, int]) -> Image.Image:
    img = Image.new("RGB", (w, h), top_rgb)
    draw = ImageDraw.Draw(img)
    for y in range(h):
        t = y / max(1, h - 1)
        r = int(top_rgb[0] + (bot_rgb[0] - top_rgb[0]) * t)
        g = int(top_rgb[1] + (bot_rgb[1] - top_rgb[1]) * t)
        b = int(top_rgb[2] + (bot_rgb[2] - top_rgb[2]) * t)
        draw.line([(0, y), (w, y)], fill=(r, g, b))
    return img


def paste_circular_logo(canvas: Image.Image, center_xy: tuple[int, int], diameter: int) -> None:
    if not LOGO_PATH.exists():
        return
    logo = Image.open(LOGO_PATH).convert("RGBA").resize((diameter - 12, diameter - 12), Image.LANCZOS)
    cx, cy = center_xy
    draw = ImageDraw.Draw(canvas)
    r = diameter // 2
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(255, 255, 255), outline=(242, 107, 29), width=4)
    mask = Image.new("L", logo.size, 0)
    ImageDraw.Draw(mask).ellipse((0, 0, logo.size[0], logo.size[1]), fill=255)
    canvas.paste(logo, (cx - logo.size[0] // 2, cy - logo.size[1] // 2), mask)


def render_intro_slate(path: Path) -> None:
    img = make_gradient_bg(FULL_W, FULL_H, (11, 35, 40), (18, 63, 71))
    draw = ImageDraw.Draw(img)

    # Subtle geometric accent grid lines (clean editorial feel)
    for x in range(120, FULL_W, 160):
        draw.line([(x, 0), (x, FULL_H)], fill=(26, 75, 84), width=1)
    for y in range(110, FULL_H, 160):
        draw.line([(0, y), (FULL_W, y)], fill=(26, 75, 84), width=1)

    # Top accent strip
    draw.rectangle((0, 0, FULL_W, 8), fill=(242, 107, 29))

    # Centered content card
    card = (150, 95, FULL_W - 150, FULL_H - 95)
    draw.rounded_rectangle(card, radius=28, fill=(13, 42, 48), outline=(44, 108, 118), width=2)

    paste_circular_logo(img, (FULL_W // 2, 205), 116)

    f_pill = load_font("bold", 20)
    f_title = load_font("bold", 54)
    f_sub = load_font("regular", 27)
    f_team = load_font("bold", 28)
    f_meta = load_font("regular", 22)
    f_small = load_font("regular", 19)

    # Pill badge
    pill_txt = "AI & CODING DASHBOARD CHALLENGE 2026  |  SUBTEMA LINGKUNGAN"
    bbox = draw.textbbox((0, 0), pill_txt, font=f_pill)
    pw = bbox[2] - bbox[0] + 44
    px = (FULL_W - pw) // 2
    draw.rounded_rectangle((px, 290, px + pw, 332), radius=21, fill=(242, 107, 29))
    draw.text((FULL_W // 2, 311), pill_txt, font=f_pill, fill=(11, 35, 40), anchor="mm")

    # Main title
    draw.text((FULL_W // 2, 396), "SIAGA BANJIR MEDAN", font=f_title, fill=(255, 255, 255), anchor="mm")

    # Subtitle
    sub_lines = [
        "Pemetaan Kerawanan, Riwayat Banjir, dan Simulasi Mitigasi",
        "Berbasis Data Terbuka Kota Medan dan Sumatera Utara",
    ]
    draw.text((FULL_W // 2, 466), sub_lines[0], font=f_sub, fill=(203, 231, 233), anchor="mm")
    draw.text((FULL_W // 2, 504), sub_lines[1], font=f_sub, fill=(203, 231, 233), anchor="mm")

    # Divider
    draw.line([(360, 558), (FULL_W - 360, 558)], fill=(45, 112, 122), width=2)

    # Team info
    draw.text(
        (FULL_W // 2, 604),
        "Tim F2T  ·  Politeknik Wilmar Bisnis Indonesia",
        font=f_team,
        fill=(255, 198, 148),
        anchor="mm",
    )
    draw.text(
        (FULL_W // 2, 654),
        "Ketua: Akbar Riansyah   |   Anggota: Adiyasa Desmon Panjaitan & Hezekiah Adriel Ayal",
        font=f_meta,
        fill=(235, 245, 245),
        anchor="mm",
    )
    draw.text(
        (FULL_W // 2, 694),
        "Dosen Pembimbing: Taufiqurrahman, S.T., M.Kom",
        font=f_meta,
        fill=(186, 218, 222),
        anchor="mm",
    )
    draw.text(
        (FULL_W // 2, 756),
        "Demo Produk Interaktif  ·  Terbuka Tanpa Login  ·  19 Sumber Data Terbuka",
        font=f_small,
        fill=(145, 191, 197),
        anchor="mm",
    )

    img.save(path)


def render_outro_slate(path: Path) -> None:
    img = make_gradient_bg(FULL_W, FULL_H, (11, 35, 40), (18, 63, 71))
    draw = ImageDraw.Draw(img)
    draw.rectangle((0, 0, FULL_W, 8), fill=(242, 107, 29))

    f_title = load_font("bold", 44)
    f_sub = load_font("regular", 24)
    f_num = load_font("bold", 38)
    f_lbl = load_font("regular", 19)
    f_team = load_font("bold", 25)
    f_meta = load_font("regular", 20)
    f_attr = load_font("regular", 17)

    paste_circular_logo(img, (FULL_W // 2, 128), 96)
    draw.text((FULL_W // 2, 218), "SIAGA BANJIR MEDAN", font=f_title, fill=(255, 255, 255), anchor="mm")
    draw.text(
        (FULL_W // 2, 266),
        "Dari Data Terbuka ke Pemahaman Risiko dan Mitigasi Terukur",
        font=f_sub,
        fill=(196, 227, 230),
        anchor="mm",
    )

    # 4 stat cards
    stats = [
        ("296 Kejadian", "2020-2026 lintas 33/33 Kab/Kota\n(113 Kota Medan, 183 Sumut)"),
        ("19 Sumber", "BNPB GIS, BMKG, Open-Meteo,\nCopernicus DEM 30 m & ESA 10 m"),
        ("RF AUC 0,733", "3 Model ML di 2.269 sel Medan\n(audit GroupKFold 0,600)"),
        ("40 Tes Lulus", "Terbuka tanpa login, tanpa data\npribadi, siap akses publik"),
    ]
    cw, ch, gap = 310, 168, 28
    start_x = (FULL_W - (4 * cw + 3 * gap)) // 2
    cy = 330
    for idx, (val, desc) in enumerate(stats):
        x0 = start_x + idx * (cw + gap)
        draw.rounded_rectangle(
            (x0, cy, x0 + cw, cy + ch),
            radius=18,
            fill=(15, 50, 57),
            outline=(56, 125, 136),
            width=2,
        )
        draw.text((x0 + cw // 2, cy + 52), val, font=f_num, fill=(255, 198, 148), anchor="mm")
        lines = desc.split("\n")
        draw.text((x0 + cw // 2, cy + 104), lines[0], font=f_lbl, fill=(230, 242, 243), anchor="mm")
        draw.text((x0 + cw // 2, cy + 132), lines[1], font=f_lbl, fill=(176, 212, 216), anchor="mm")

    draw.line([(200, 558), (FULL_W - 200, 558)], fill=(45, 112, 122), width=2)

    draw.text(
        (FULL_W // 2, 608),
        "Tim F2T  ·  Politeknik Wilmar Bisnis Indonesia",
        font=f_team,
        fill=(255, 255, 255),
        anchor="mm",
    )
    draw.text(
        (FULL_W // 2, 650),
        "Akbar Riansyah (Ketua)  ·  Adiyasa Desmon Panjaitan  ·  Hezekiah Adriel Ayal",
        font=f_meta,
        fill=(210, 232, 235),
        anchor="mm",
    )
    draw.text(
        (FULL_W // 2, 686),
        "Dosen Pembimbing: Taufiqurrahman, S.T., M.Kom",
        font=f_meta,
        fill=(182, 216, 220),
        anchor="mm",
    )

    draw.text(
        (FULL_W // 2, 766),
        "Atribusi Data: © OpenStreetMap contributors (ODbL) · BMKG · BNPB GIS · Open-Meteo (CC BY 4.0) · Copernicus DEM 30 m · ESA WorldCover 10 m",
        font=f_attr,
        fill=(152, 194, 200),
        anchor="mm",
    )
    draw.text(
        (FULL_W // 2, 798),
        "Catatan: Skor kerawanan dan simulasi bersifat indikatif berbasis data terbuka, bukan peringatan dini resmi pemerintah.",
        font=f_attr,
        fill=(140, 180, 186),
        anchor="mm",
    )

    img.save(path)


def render_caption_bar(path: Path, badge: str, text: str, step_idx: int, total_steps: int) -> None:
    img = Image.new("RGB", (FULL_W, BAR_H), (11, 35, 40))
    draw = ImageDraw.Draw(img)

    # Top crisp border line
    draw.rectangle((0, 0, FULL_W, 3), fill=(31, 95, 106))

    # Subtle progress bar along the very top edge
    prog_w = int(FULL_W * ((step_idx + 1) / max(1, total_steps)))
    draw.rectangle((0, 0, prog_w, 3), fill=(242, 107, 29))

    f_badge = load_font("bold", 16)
    f_text = load_font("semibold", 20)
    f_right = load_font("regular", 15)

    # Left badge pill
    b_box = draw.textbbox((0, 0), badge, font=f_badge)
    bw = max(210, (b_box[2] - b_box[0]) + 32)
    bx0, by0, bx1, by1 = 22, 22, 22 + bw, BAR_H - 20
    draw.rounded_rectangle((bx0, by0, bx1, by1), radius=12, fill=(242, 107, 29))
    draw.text(((bx0 + bx1) // 2, (by0 + by1) // 2), badge, font=f_badge, fill=(11, 35, 40), anchor="mm")

    # Right brand stamp
    right_txt = "Tim F2T · Politeknik WBI"
    draw.text((FULL_W - 24, BAR_H // 2), right_txt, font=f_right, fill=(154, 194, 200), anchor="rm")

    # Center explanation text (auto-wrap to max 2 lines cleanly)
    tx0 = bx1 + 22
    wrapped = textwrap.wrap(text, width=96)[:2]
    if len(wrapped) == 1:
        draw.text((tx0, BAR_H // 2 + 1), wrapped[0], font=f_text, fill=(245, 250, 250), anchor="lm")
    else:
        draw.text((tx0, 29), wrapped[0], font=f_text, fill=(245, 250, 250), anchor="lm")
        draw.text((tx0, 58), wrapped[1], font=f_text, fill=(224, 239, 240), anchor="lm")

    img.save(path)


# ---------------- BROWSER INTERACTION HELPERS ----------------
CURSOR_INIT_JS = """
(() => {
  if (window.__demoCursorInstalled) return;
  window.__demoCursorInstalled = true;
  const ensure = () => {
    if (document.getElementById('__demo-cursor')) return;
    const style = document.createElement('style');
    style.textContent = `
      #__demo-cursor {
        position: fixed; left: -40px; top: -40px; z-index: 2147483647;
        width: 18px; height: 18px; border-radius: 9999px;
        background: rgba(242, 107, 29, 0.92);
        border: 2.5px solid #ffffff;
        box-shadow: 0 2px 10px rgba(0,0,0,0.45);
        pointer-events: none; transform: translate(-50%, -50%);
        transition: transform 0.08s ease;
      }
      .__demo-ripple {
        position: fixed; z-index: 2147483646;
        width: 14px; height: 14px; border-radius: 9999px;
        border: 3px solid rgba(242, 107, 29, 0.95);
        pointer-events: none; transform: translate(-50%, -50%) scale(1);
        animation: __demoRipple 0.55s ease-out forwards;
      }
      @keyframes __demoRipple {
        to { transform: translate(-50%, -50%) scale(3.2); opacity: 0; }
      }
    `;
    document.head.appendChild(style);
    const dot = document.createElement('div');
    dot.id = '__demo-cursor';
    document.body.appendChild(dot);
    window.addEventListener('mousemove', (e) => {
      dot.style.left = e.clientX + 'px';
      dot.style.top = e.clientY + 'px';
    }, { passive: true });
    window.addEventListener('mousedown', (e) => {
      dot.style.transform = 'translate(-50%, -50%) scale(0.78)';
      const r = document.createElement('div');
      r.className = '__demo-ripple';
      r.style.left = e.clientX + 'px';
      r.style.top = e.clientY + 'px';
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 600);
    }, { passive: true });
    window.addEventListener('mouseup', () => {
      dot.style.transform = 'translate(-50%, -50%) scale(1)';
    }, { passive: true });
  };
  if (document.body) ensure();
  else window.addEventListener('DOMContentLoaded', ensure);
  setInterval(ensure, 600);
})();
"""


class DemoDriver:
    def __init__(self, page: Page, rec_t0: float):
        self.page = page
        self.rec_t0 = rec_t0
        self.trim_start = 0.0
        self.cur_x = 800.0
        self.cur_y = 400.0
        self.spans: list[CaptionSpan] = []
        self._active: tuple[float, str, str] | None = None

    def mark_trim_start(self) -> None:
        self.trim_start = time.monotonic() - self.rec_t0

    def elapsed(self) -> float:
        return max(0.0, (time.monotonic() - self.rec_t0) - self.trim_start)

    def start_caption(self, badge: str, text: str) -> None:
        now = self.elapsed()
        if self._active is not None:
            s0, b0, t0 = self._active
            self.spans.append(CaptionSpan(len(self.spans), s0, now, b0, t0))
        self._active = (now, badge, text)
        print(f"  [{now:6.1f}s] {badge}: {text[:72]}...")

    def finish_captions(self) -> float:
        now = self.elapsed()
        if self._active is not None:
            s0, b0, t0 = self._active
            self.spans.append(CaptionSpan(len(self.spans), s0, now + 0.5, b0, t0))
            self._active = None
        return now

    def move_to(self, x: float, y: float, duration: float = 0.45) -> None:
        steps = max(10, int(duration * 30))
        sx, sy = self.cur_x, self.cur_y
        for i in range(1, steps + 1):
            t = i / steps
            # smooth cubic ease in-out
            e = 3 * t * t - 2 * t * t * t
            nx = sx + (x - sx) * e
            ny = sy + (y - sy) * e
            self.page.mouse.move(nx, ny)
            time.sleep(duration / steps)
        self.cur_x, self.cur_y = x, y

    def click_locator(self, locator, pause_after: float = 0.6) -> bool:
        try:
            locator.first.wait_for(state="visible", timeout=6000)
            box = locator.first.bounding_box()
            if not box:
                locator.first.click()
                time.sleep(pause_after)
                return True
            cx = box["x"] + box["width"] / 2
            cy = box["y"] + box["height"] / 2
            self.move_to(cx, cy, duration=0.45)
            time.sleep(0.12)
            self.page.mouse.click(cx, cy)
            time.sleep(pause_after)
            return True
        except Exception as exc:
            print(f"  [WARN] click_locator skipped: {exc}")
            return False

    def smooth_scroll_window(self, target_y: int, duration: float = 1.4) -> None:
        start_y = self.page.evaluate("() => window.scrollY")
        steps = max(15, int(duration * 25))
        for i in range(1, steps + 1):
            t = i / steps
            e = 3 * t * t - 2 * t * t * t
            ny = int(start_y + (target_y - start_y) * e)
            self.page.evaluate(f"() => window.scrollTo(0, {ny})")
            time.sleep(duration / steps)

    def smooth_scroll_element(self, selector: str, target_top: int, duration: float = 1.4) -> None:
        start_y = self.page.evaluate(
            f"() => {{ const el = document.querySelector({selector!r}); return el ? el.scrollTop : 0; }}"
        )
        steps = max(15, int(duration * 25))
        for i in range(1, steps + 1):
            t = i / steps
            e = 3 * t * t - 2 * t * t * t
            ny = int(start_y + (target_top - start_y) * e)
            self.page.evaluate(
                f"() => {{ const el = document.querySelector({selector!r}); if (el) el.scrollTop = {ny}; }}"
            )
            time.sleep(duration / steps)

    def drag_map(self, dx: float, dy: float, duration: float = 0.9) -> None:
        cx, cy = 920.0, 420.0
        self.move_to(cx, cy, duration=0.3)
        self.page.mouse.down(button="right")
        steps = max(16, int(duration * 25))
        for i in range(1, steps + 1):
            t = i / steps
            e = 3 * t * t - 2 * t * t * t
            self.page.mouse.move(cx + dx * e, cy + dy * e)
            time.sleep(duration / steps)
        self.page.mouse.up(button="right")
        self.cur_x, self.cur_y = cx + dx, cy + dy


# ---------------- SERVER LIFECYCLE ----------------
def wait_for_server(url: str, timeout_s: float = 30.0) -> bool:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2.0) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            pass
        time.sleep(0.5)
    return False


def start_next_server() -> subprocess.Popen | None:
    if wait_for_server(BASE_URL, timeout_s=1.5):
        print(f"Using already-running server at {BASE_URL}")
        return None
    print(f"Starting Next.js production server on {BASE_URL}...")
    npx_cmd = "npx.cmd" if os.name == "nt" else "npx"
    proc = subprocess.Popen(
        [npx_cmd, "next", "start", "-p", str(PORT), "-H", "127.0.0.1"],
        cwd=str(ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if not wait_for_server(BASE_URL, timeout_s=30.0):
        proc.terminate()
        raise RuntimeError("Next.js server failed to start within 30s.")
    print("Next.js server ready.")
    return proc


# ---------------- RECORDING FLOW ----------------
def run_walkthrough(tmp_dir: Path) -> tuple[Path, float, list[CaptionSpan]]:
    chrome_exe = find_chromium()
    video_dir = tmp_dir / "raw_video"
    video_dir.mkdir(parents=True, exist_ok=True)

    launch_args = [
        "--enable-webgl",
        "--ignore-gpu-blocklist",
        "--use-gl=angle",
        "--use-angle=d3d11",
        "--disable-blink-features=AutomationControlled",
    ]

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=chrome_exe,
            headless=True,
            args=launch_args,
        )

        # Warm up Next.js routes & APIs before starting video capture
        print("Warming up /, /riwayat, /referensi...")
        warm_ctx = browser.new_context(viewport={"width": VIEW_W, "height": VIEW_H}, locale="id-ID")
        warm_page = warm_ctx.new_page()
        for route in ("/", "/riwayat", "/referensi"):
            warm_page.goto(f"{BASE_URL}{route}", wait_until="networkidle", timeout=30000)
            time.sleep(0.8)
        warm_ctx.close()

        # Start recording context
        print("Launching recording browser context...")
        ctx = browser.new_context(
            viewport={"width": VIEW_W, "height": VIEW_H},
            record_video_dir=str(video_dir),
            record_video_size={"width": VIEW_W, "height": VIEW_H},
            locale="id-ID",
            timezone_id="Asia/Jakarta",
        )
        ctx.add_init_script(CURSOR_INIT_JS)
        page = ctx.new_page()
        rec_t0 = time.monotonic()
        drv = DemoDriver(page, rec_t0)

        # Load home page & wait until map tiles + kelurahan 3D polygons settle
        page.goto(f"{BASE_URL}/", wait_until="networkidle", timeout=35000)
        page.wait_for_selector("canvas.maplibregl-canvas", timeout=20000)
        time.sleep(3.5)

        # Mark clean trim start right when 3D map is crisp & loaded
        drv.mark_trim_start()

        # -------- SCENE 1: Peta 3D Per Kelurahan & Cakupan Wilayah --------
        drv.start_caption(
            "01 · PETA 3D KELURAHAN",
            "Tampilan utama (/) menampilkan kerawanan banjir 3D per kelurahan berbasis batas resmi BNPB GIS, penanda sering banjir (>=3x), dan nowcast BMKG.",
        )
        time.sleep(3.2)
        # Subtle right-drag orbit to show genuine interactive 3D extrusions
        drv.drag_map(dx=75, dy=-22, duration=1.1)
        time.sleep(1.5)
        drv.drag_map(dx=-75, dy=22, duration=1.0)
        time.sleep(1.0)

        # Switch briefly to Mebidang (582 kel/desa) to show cross-border coverage
        drv.click_locator(page.get_by_role("button", name="Medan & sekitarnya"), pause_after=3.5)
        # Back to Detail Kota Medan (151 kelurahan)
        drv.click_locator(page.get_by_role("button", name="Detail Kota Medan"), pause_after=2.6)

        # -------- SCENE 2: Pencarian Wilayah & Panel Penjelasan Skor --------
        drv.start_caption(
            "02 · ANALISIS SKOR",
            "Cari kelurahan (mis. Kelurahan Aur, Medan Maimun) untuk membuka rincian skor 0-100, profil hujan Open-Meteo, 7 faktor fisik, dan 3 model ML.",
        )
        search_input = page.locator("#quick-jump-kel-input")
        drv.click_locator(search_input, pause_after=0.5)
        search_input.fill("")
        search_input.type("Aur", delay=110)
        time.sleep(0.9)
        drv.click_locator(page.locator("button", has_text=re.compile(r"Kel\.\s*Aur", re.I)).first, pause_after=2.6)

        # Click center of map (where Aur polygon landed) to open ScoreExplanationSheet
        sheet_loc = page.locator('aside[aria-label="Penjelasan Flood Score sel H3"]')
        if not sheet_loc.is_visible():
            for (ox, oy) in [(908, 407), (908, 428), (890, 395), (928, 415)]:
                drv.move_to(ox, oy, duration=0.35)
                page.mouse.click(ox, oy)
                time.sleep(1.1)
                if sheet_loc.is_visible():
                    break

        time.sleep(3.2)
        if sheet_loc.is_visible():
            drv.smooth_scroll_element('aside[aria-label="Penjelasan Flood Score sel H3"]', 380, duration=1.6)
            time.sleep(3.0)
            drv.smooth_scroll_element('aside[aria-label="Penjelasan Flood Score sel H3"]', 760, duration=1.6)
            time.sleep(2.8)
            # Close sheet
            close_btn = sheet_loc.locator("button").first
            drv.click_locator(close_btn, pause_after=0.6)

        # -------- SCENE 3: Heatmap Geografis & 24 Koridor Jalan --------
        drv.start_caption(
            "03 · KORIDOR RAWAN",
            "Heatmap Geografis memadukan batas kelurahan dan 24 poligon koridor jalan nyata OSM, termasuk Depan Kampus UNIMED (Jl. Willem Iskandar).",
        )
        layer_btn = page.locator('button[aria-label^="Atur lapisan peta"]')
        drv.click_locator(layer_btn, pause_after=0.8)
        drv.click_locator(page.locator("label", has_text="Heatmap Geografis"), pause_after=1.0)
        drv.click_locator(page.locator('button[aria-label="Tutup panel kategori peta"]'), pause_after=0.6)

        drv.click_locator(search_input, pause_after=0.4)
        search_input.fill("")
        search_input.type("UNIMED", delay=95)
        time.sleep(0.9)
        drv.click_locator(page.locator("button", has_text=re.compile(r"unimed", re.I)).first, pause_after=4.8)

        # -------- SCENE 4: Simulator What-If 3D (Badai vs Mitigasi 35%) --------
        drv.start_caption(
            "04 · SIMULATOR WHAT-IF",
            "Simulator What-If 3D memodelkan skenario badai 75 mm/jam dan pasang rob 0,9 m berbasis Copernicus DEM 30 m (skala vertikal dilebihkan).",
        )
        # Turn off heatmap first for a clean blue 3D flood block view
        drv.click_locator(layer_btn, pause_after=0.6)
        drv.click_locator(page.locator("label", has_text="Heatmap Geografis"), pause_after=0.6)
        drv.click_locator(page.locator('button[aria-label="Tutup panel kategori peta"]'), pause_after=0.5)
        drv.click_locator(page.get_by_role("button", name="Detail Kota Medan"), pause_after=2.0)

        drv.click_locator(page.get_by_role("button", name="Simulator What-If"), pause_after=1.2)
        drv.click_locator(page.get_by_role("button", name="Badai Ekstrem Sumut"), pause_after=4.2)

        drv.start_caption(
            "04 · DAMPAK MITIGASI",
            "Dengan intervensi perbaikan drainase dan pompa 35%, simulasi menunjukkan estimasi luasan terdampak berkurang sekitar 47 km2.",
        )
        drv.click_locator(page.get_by_role("button", name="Badai + Mitigasi 35%"), pause_after=4.2)
        drv.smooth_scroll_element('aside[aria-label="Simulator What-If Risiko Banjir Sumatera Utara"]', 260, duration=1.3)
        time.sleep(3.2)
        drv.click_locator(page.locator('button[aria-label="Tutup Simulator What-If"]'), pause_after=0.6)

        # -------- SCENE 5: Tanya AI Berbasis Data Lokal --------
        drv.start_caption(
            "05 · TANYA AI",
            "Panel Tanya AI dikunci ke data JSON terverifikasi proyek (dengan cadangan lokal deterministik) untuk menjawab prioritas mitigasi beserta rujukannya.",
        )
        drv.click_locator(page.locator("button", has_text="Tanya AI"), pause_after=1.1)
        # Dismiss API-key info modal if shown
        dismiss_btn = page.locator("button", has_text=re.compile(r"Lanjut|Mengerti|Tutup", re.I))
        if page.locator('[role="dialog"]').count() > 1 and dismiss_btn.count() > 0:
            drv.click_locator(dismiss_btn.first, pause_after=0.6)
        drv.click_locator(
            page.get_by_role("button", name="Kelurahan mana paling prioritas pra-Oktober?"),
            pause_after=1.2,
        )
        # Wait until AI answer bubble renders (up to 14s for live Gemini or instant local)
        ai_panel = page.locator('aside[aria-label="Panel Tanya AI Analis Risiko Banjir"]')
        deadline = time.monotonic() + 14.0
        while time.monotonic() < deadline:
            txt = ai_panel.inner_text() if ai_panel.is_visible() else ""
            if "Aur" in txt or "Medan Maimun" in txt or "Rujukan" in txt or "18 kelurahan" in txt:
                break
            time.sleep(0.5)
        time.sleep(5.2)
        drv.click_locator(page.locator('button[aria-label="Tutup panel Tanya AI Analis"]'), pause_after=0.6)

        # -------- SCENE 6: Halaman Riwayat Banjir (KPI, Filter & Insight) --------
        drv.start_caption(
            "06 · RIWAYAT & INSIGHT",
            "Halaman Riwayat (/riwayat) merekap 296 kejadian unik 2020-2026 lintas 33/33 Kab/Kota Sumut dengan filter sinkron, 4 KPI, 3 temuan, dan 2 rekomendasi.",
        )
        drv.click_locator(page.locator('aside[aria-label="Sidebar navigasi utama"] a[href="/riwayat"]'), pause_after=2.2)
        page.wait_for_selector("#f-kabkota", timeout=15000)
        time.sleep(2.4)

        # Filter live to Kota Medan (113 events) then restore to all (296 events)
        kab_sel = page.locator("#f-kabkota")
        box = kab_sel.bounding_box()
        if box:
            drv.move_to(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2, duration=0.45)
        kab_sel.select_option("12.71")
        time.sleep(3.2)
        kab_sel.select_option("all")
        time.sleep(2.2)

        # Scroll smoothly to 3 Temuan & 2 Rekomendasi
        drv.smooth_scroll_window(480, duration=1.4)
        time.sleep(4.2)

        # -------- SCENE 7: Evaluasi 3 Model ML, Tren Bulanan & Tab Instansi --------
        drv.start_caption(
            "07 · EVALUASI MODEL ML",
            "Grafik ECharts membandingkan 3 model pada 2.269 sel Medan: Random Forest meraih ROC-AUC 0,733 (GroupKFold 0,600), dengan faktor utama kepadatan OSM & ESA 10 m.",
        )
        # Locate ML section dynamically so framing is exact
        ml_y = page.evaluate("""() => {
            const h = Array.from(document.querySelectorAll('h2, h3, section')).find(
                el => (el.textContent || '').includes('Perbandingan 3 Model') || (el.textContent || '').includes('Evaluasi Model')
            );
            return h ? Math.max(0, h.getBoundingClientRect().top + window.scrollY - 24) : 960;
        }""")
        drv.smooth_scroll_window(int(ml_y), duration=1.6)
        time.sleep(5.8)

        drv.start_caption(
            "07 · TREN & TAB INSTANSI",
            "Tersedia tren musiman (82,4% terjadi Okt-Des; puncak Nov 189 kejadian), matriks panas 21x12, ekspor CSV, dan tab Untuk Instansi.",
        )
        drv.smooth_scroll_window(int(ml_y) + 780, duration=1.8)
        time.sleep(3.8)
        drv.smooth_scroll_window(0, duration=1.3)
        time.sleep(0.7)
        drv.click_locator(page.get_by_role("tab", name="Untuk Instansi"), pause_after=2.2)
        drv.smooth_scroll_window(420, duration=1.3)
        time.sleep(3.6)

        # -------- SCENE 8: Halaman Data & Metode (/referensi) --------
        drv.start_caption(
            "08 · DATA & METODE",
            "Halaman Data & Metode (/referensi) menampilkan rumus skor, keterbatasan DEM 30 m secara terbuka, 19 sumber terbuka, tombol darurat 112, dan kebijakan privasi.",
        )
        drv.click_locator(page.locator('aside[aria-label="Sidebar navigasi utama"] a[href="/referensi"]'), pause_after=2.2)
        time.sleep(2.0)
        drv.smooth_scroll_window(680, duration=1.6)
        time.sleep(3.2)
        drv.smooth_scroll_window(1550, duration=1.8)
        time.sleep(3.6)

        total_walk_s = drv.finish_captions()
        print(f"Browser walkthrough finished: {total_walk_s:.1f}s (trim_start={drv.trim_start:.2f}s)")

        video = page.video
        ctx.close()
        browser.close()
        raw_webm = Path(video.path())
        return raw_webm, drv.trim_start, drv.spans


# ---------------- FFMPEG COMPOSER ----------------
def compose_mp4(raw_webm: Path, trim_start: float, spans: list[CaptionSpan], tmp_dir: Path) -> None:
    ffmpeg = find_ffmpeg()
    intro_png = tmp_dir / "intro.png"
    outro_png = tmp_dir / "outro.png"
    render_intro_slate(intro_png)
    render_outro_slate(outro_png)

    bar_pngs: list[Path] = []
    for sp in spans:
        bp = tmp_dir / f"bar_{sp.idx:02d}.png"
        render_caption_bar(bp, sp.badge, sp.text, sp.idx, len(spans))
        bar_pngs.append(bp)

    # Build FFmpeg inputs:
    #   0: intro.png
    #   1: raw_webm (trimmed at trim_start)
    #   2: outro.png
    #   3..3+N-1: caption bar PNGs
    #   last: silent audio anullsrc
    cmd = [
        ffmpeg,
        "-y",
        "-loop", "1", "-t", f"{INTRO_SEC:.2f}", "-framerate", str(FPS), "-i", str(intro_png),
        "-ss", f"{trim_start:.3f}", "-i", str(raw_webm),
        "-loop", "1", "-t", f"{OUTRO_SEC:.2f}", "-framerate", str(FPS), "-i", str(outro_png),
    ]
    for bp in bar_pngs:
        cmd.extend(["-i", str(bp)])
    cmd.extend(["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100"])

    audio_idx = 3 + len(bar_pngs)

    filters: list[str] = [
        f"[0:v]fps={FPS},format=yuv420p,fade=t=in:st=0:d=0.45,fade=t=out:st={INTRO_SEC - 0.45:.2f}:d=0.45[vintro]",
        f"[1:v]fps={FPS},setpts=PTS-STARTPTS,pad={FULL_W}:{FULL_H}:0:0:color=0x0B2328[b0]",
    ]
    cur = "b0"
    for i, sp in enumerate(spans):
        nxt = f"b{i + 1}"
        inp_idx = 3 + i
        filters.append(
            f"[{cur}][{inp_idx}:v]overlay=0:{VIEW_H}:enable='between(t,{sp.start_s:.3f},{sp.end_s:.3f})'[{nxt}]"
        )
        cur = nxt

    filters.append(f"[{cur}]fade=t=in:st=0:d=0.35,format=yuv420p[vmain]")
    filters.append(
        f"[2:v]fps={FPS},format=yuv420p,fade=t=in:st=0:d=0.45,fade=t=out:st={OUTRO_SEC - 0.55:.2f}:d=0.55[voutro]"
    )
    filters.append(
        f"[vintro][vmain][voutro]concat=n=3:v=1:a=0,scale={OUT_W}:{OUT_H}:flags=lanczos,format=yuv420p[vfinal]"
    )

    filter_complex = ";".join(filters)
    OUT_MP4.parent.mkdir(parents=True, exist_ok=True)

    cmd.extend([
        "-filter_complex", filter_complex,
        "-map", "[vfinal]",
        "-map", f"{audio_idx}:a",
        "-c:v", "libx264",
        "-preset", "medium",
        "-crf", "21",
        "-pix_fmt", "yuv420p",
        "-r", str(FPS),
        "-c:a", "aac",
        "-b:a", "96k",
        "-shortest",
        "-movflags", "+faststart",
        "-metadata", "title=Demo Produk Siaga Banjir Medan - Tim F2T Politeknik Wilmar Bisnis Indonesia",
        "-metadata", "artist=Akbar Riansyah",
        "-metadata", "comment=AI & Coding Dashboard Challenge 2026 - Festival & Expo Sains Data Nasional",
        str(OUT_MP4),
    ])

    print("Composing final H.264 MP4 with ffmpeg...")
    res = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if res.returncode != 0:
        print(res.stderr[-2500:])
        raise RuntimeError(f"ffmpeg exited with code {res.returncode}")

    size_mb = OUT_MP4.stat().st_size / (1024 * 1024)
    print(f"DONE: {OUT_MP4} ({size_mb:.2f} MB)")


def main() -> None:
    server_proc = start_next_server()
    tmp_dir = Path(tempfile.mkdtemp(prefix="siaga_demo_"))
    try:
        raw_webm, trim_start, spans = run_walkthrough(tmp_dir)
        compose_mp4(raw_webm, trim_start, spans, tmp_dir)
    finally:
        if server_proc is not None:
            server_proc.terminate()
            try:
                server_proc.wait(timeout=5)
            except Exception:
                server_proc.kill()
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
