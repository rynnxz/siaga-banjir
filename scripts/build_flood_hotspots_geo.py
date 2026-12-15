#!/usr/bin/env python3
"""
build_flood_hotspots_geo.py — Bangun public/data/flood_hotspots_geo.geojson
berisi poligon koridor jalan & zona patokan banjir geografis nyata (dalam meter,
bukan titik piksel) untuk titik langganan banjir Medan, Deli Serdang (incl.
Depan Kampus UNIMED / Jl. Willem Iskandar), dan koridor Mebidang.

Sumber geometri: OpenStreetMap Nominatim (ODbL 1.0, rate-limit sopan >=1,05 dtk/req,
di-cache lokal di data/raw/nominatim_hotspots_cache.json) + verifikasi jarak ke
titik acuan data banjir terverifikasi.
"""

from __future__ import annotations

import csv
import json
import math
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from shapely.geometry import Point, mapping, shape
from shapely.ops import transform

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
RAW_DIR = DATA_DIR / "raw"
PUBLIC_DATA = ROOT / "public" / "data"
CACHE_PATH = RAW_DIR / "nominatim_hotspots_cache.json"
OUT_PATH = PUBLIC_DATA / "flood_hotspots_geo.geojson"

UA = "PetaBanjirMedan/1.0 (Academic Competition Non-Commercial; https://github.com/rynnxz/siaga-banjir)"

# Definisi 24 koridor/patokan geografis banjir berulang di Medan & Deli Serdang/Mebidang
HOTSPOT_SPECS: list[dict[str, Any]] = [
    {
        "id": "unimed-willem-iskandar",
        "label": "Depan Kampus UNIMED - Jl. Willem Iskandar",
        "kel_code": "12.07.26.2015",
        "kel": "Medan Estate",
        "kec": "Percut Sei Tuan",
        "kab": "Kab. Deli Serdang",
        "anchor": [98.7171, 3.6091],
        "query": "Jalan Willem Iskandar, Medan Estate, Deli Serdang",
        "fallback_query": "Universitas Negeri Medan",
        "buffer_m": 110,
        "clip_radius_m": 620,
        "cause": "drainase/hujan lebat",
        "match_regex": r"unimed|willem iskandar|medan estate",
    },
    {
        "id": "laut-dendang-perhubungan",
        "label": "Jl. Perhubungan - Desa Laut Dendang",
        "kel_code": "12.07.26.2005",
        "kel": "Laut Dendang",
        "kec": "Percut Sei Tuan",
        "kab": "Kab. Deli Serdang",
        "anchor": [98.7267, 3.6207],
        "query": "Jalan Perhubungan, Laut Dendang, Deli Serdang",
        "fallback_query": "Laut Dendang, Percut Sei Tuan",
        "buffer_m": 100,
        "clip_radius_m": 650,
        "cause": "drainase/hujan lebat",
        "match_regex": r"laut dendang|lau dendang|perhubungan",
    },
    {
        "id": "jl-meteorologi-medan-estate",
        "label": "Jl. Meteorologi - Perbatasan Medan Tembung / Sampali",
        "kel_code": "12.71.14.1003",
        "kel": "Indra Kasih",
        "kec": "Medan Tembung",
        "kab": "Kota Medan / Deli Serdang",
        "anchor": [98.7136, 3.6224],
        "query": "Jalan Meteorologi, Medan",
        "fallback_query": "Jalan Meteorologi, Deli Serdang",
        "buffer_m": 95,
        "clip_radius_m": 620,
        "cause": "drainase/hujan lebat",
        "match_regex": r"meteorologi|sampali",
    },
    {
        "id": "kampung-aur-sei-deli",
        "label": "Kampung Aur - Jl. Letjen Suprapto & Bantaran Sei Deli",
        "kel_code": "12.71.15.1001",
        "kel": "Aur",
        "kec": "Medan Maimun",
        "kab": "Kota Medan",
        "anchor": [98.6806, 3.5819],
        "query": "Jalan Letjen Suprapto, Aur, Medan Maimun",
        "fallback_query": "Aur, Medan Maimun",
        "buffer_m": 120,
        "clip_radius_m": 580,
        "cause": "luapan sungai",
        "match_regex": r"\baur\b|kampung aur|suprapto",
    },
    {
        "id": "sei-mati-katamso",
        "label": "Jl. Brigjen Katamso - Kel. Sei Mati & Kampung Baru",
        "kel_code": "12.71.15.1004",
        "kel": "Sei Mati",
        "kec": "Medan Maimun",
        "kab": "Kota Medan",
        "anchor": [98.6845, 3.5706],
        "query": "Jalan Brigjen Katamso, Medan Maimun",
        "fallback_query": "Sei Mati, Medan Maimun",
        "buffer_m": 115,
        "clip_radius_m": 680,
        "cause": "luapan sungai",
        "match_regex": r"sei mati|katamso|kampung baru",
    },
    {
        "id": "gedung-johor-karya-wisata",
        "label": "Kel. Gedung Johor - Jl. Karya Wisata & Bantaran Babura",
        "kel_code": "12.71.11.1001",
        "kel": "Gedung Johor",
        "kec": "Medan Johor",
        "kab": "Kota Medan",
        "anchor": [98.6708, 3.5326],
        "query": "Jalan Karya Wisata, Medan Johor",
        "fallback_query": "Gedung Johor, Medan",
        "buffer_m": 120,
        "clip_radius_m": 720,
        "cause": "luapan sungai",
        "match_regex": r"gedung johor|karya wisata",
    },
    {
        "id": "simpang-pos-jamin-ginting",
        "label": "Simpang Pos - Jl. Jamin Ginting & Kel. Kwala Bekala",
        "kel_code": "12.71.11.1004",
        "kel": "Kwala Bekala",
        "kec": "Medan Johor",
        "kab": "Kota Medan",
        "anchor": [98.6598, 3.5378],
        "query": "Jalan Jamin Ginting, Kwala Bekala, Medan",
        "fallback_query": "Kwala Bekala, Medan Johor",
        "buffer_m": 110,
        "clip_radius_m": 680,
        "cause": "drainase/hujan lebat",
        "match_regex": r"simpang pos|kwala bekala|kuala bekala|jamin ginting|luku",
    },
    {
        "id": "ngumban-surbakti-pengadilan-militer",
        "label": "Depan Pengadilan Militer - Jl. Ngumban Surbakti",
        "kel_code": "12.71.21.1005",
        "kel": "Sempakata",
        "kec": "Medan Selayang",
        "kab": "Kota Medan",
        "anchor": [98.6368, 3.5535],
        "query": "Jalan Ngumban Surbakti, Medan Selayang",
        "fallback_query": "Sempakata, Medan Selayang",
        "buffer_m": 100,
        "clip_radius_m": 680,
        "cause": "drainase/hujan lebat",
        "match_regex": r"ngumban surbakti|pengadilan militer|sempakata",
    },
    {
        "id": "beringin-medan-selayang",
        "label": "Kel. Beringin & Padang Bulan Selayang",
        "kel_code": "12.71.21.1002",
        "kel": "Beringin",
        "kec": "Medan Selayang",
        "kab": "Kota Medan",
        "anchor": [98.6392, 3.5685],
        "query": "Jalan Setia Budi, Beringin, Medan Selayang",
        "fallback_query": "Beringin, Medan Selayang",
        "buffer_m": 120,
        "clip_radius_m": 650,
        "cause": "luapan sungai",
        "match_regex": r"beringin|selayang",
    },
    {
        "id": "dr-mansyur-padang-bulan",
        "label": "Jl. Dr. Mansyur & Jl. Wahid Hasyim - Medan Baru",
        "kel_code": "12.71.17.1004",
        "kel": "Padang Bulan",
        "kec": "Medan Baru",
        "kab": "Kota Medan",
        "anchor": [98.6562, 3.5675],
        "query": "Jalan Dr Mansyur, Medan Baru",
        "fallback_query": "Padang Bulan, Medan Baru",
        "buffer_m": 100,
        "clip_radius_m": 650,
        "cause": "drainase/hujan lebat",
        "match_regex": r"mansyur|padang bulan|wahid hasyim",
    },
    {
        "id": "bhayangkara-indra-kasih",
        "label": "Jl. Bhayangkara - Kel. Indra Kasih, Medan Tembung",
        "kel_code": "12.71.14.1003",
        "kel": "Indra Kasih",
        "kec": "Medan Tembung",
        "kab": "Kota Medan",
        "anchor": [98.7024, 3.6194],
        "query": "Jalan Bhayangkara, Indra Kasih, Medan",
        "fallback_query": "Indra Kasih, Medan Tembung",
        "buffer_m": 95,
        "clip_radius_m": 620,
        "cause": "drainase/hujan lebat",
        "match_regex": r"bhayangkara|indra kasih",
    },
    {
        "id": "letda-sudjono-bandar-selamat",
        "label": "Jl. Letda Sudjono - Kel. Bandar Selamat, Medan Tembung",
        "kel_code": "12.71.14.1001",
        "kel": "Bandar Selamat",
        "kec": "Medan Tembung",
        "kab": "Kota Medan",
        "anchor": [98.7165, 3.5979],
        "query": "Jalan Letda Sujono, Medan Tembung",
        "fallback_query": "Bandar Selamat, Medan Tembung",
        "buffer_m": 100,
        "clip_radius_m": 680,
        "cause": "drainase/hujan lebat",
        "match_regex": r"letda su|bandar selamat|pancing",
    },
    {
        "id": "bilal-ujung-jawa-medan-timur",
        "label": "Jl. Bilal Ujung & Jl. Jawa - Medan Timur",
        "kel_code": "12.71.18.1008",
        "kel": "P Berayan Darat I",
        "kec": "Medan Timur",
        "kab": "Kota Medan",
        "anchor": [98.6852, 3.6152],
        "query": "Jalan Bilal Ujung, Medan Timur",
        "fallback_query": "Jalan Jawa, Medan Timur",
        "buffer_m": 95,
        "clip_radius_m": 620,
        "cause": "drainase/hujan lebat",
        "match_regex": r"bilal|jalan jawa|jl\. jawa|medan timur|gang buntu",
    },
    {
        "id": "sm-raja-simpang-limun",
        "label": "Jl. Sisingamangaraja (SM Raja) - Simpang Limun / Medan Kota",
        "kel_code": "12.71.01.1010",
        "kel": "Sudirejo II",
        "kec": "Medan Kota",
        "kab": "Kota Medan",
        "anchor": [98.6956, 3.5621],
        "query": "Jalan Sisingamangaraja, Medan Kota",
        "fallback_query": "Sudirejo II, Medan Kota",
        "buffer_m": 100,
        "clip_radius_m": 680,
        "cause": "drainase/hujan lebat",
        "match_regex": r"sisingamangaraja|sm raja|simpang limun|medan kota|sudirejo",
    },
    {
        "id": "sudirman-juanda-polonia",
        "label": "Jl. Sudirman & Jl. Ir. H. Juanda - Medan Polonia",
        "kel_code": "12.71.19.1001",
        "kel": "Anggrung",
        "kec": "Medan Polonia",
        "kab": "Kota Medan",
        "anchor": [98.6746, 3.5745],
        "query": "Jalan Jenderal Sudirman, Medan Polonia",
        "fallback_query": "Jalan Ir H Juanda, Medan",
        "buffer_m": 100,
        "clip_radius_m": 650,
        "cause": "luapan sungai",
        "match_regex": r"sudirman|juanda|polonia|anggrung|gubsu",
    },
    {
        "id": "sunggal-perjuangan-sei-batanghari",
        "label": "Jl. Perjuangan, Jl. Abadi & Jl. Sei Batang Hari - Medan Sunggal",
        "kel_code": "12.71.02.1002",
        "kel": "Lalang",
        "kec": "Medan Sunggal",
        "kab": "Kota Medan",
        "anchor": [98.6275, 3.5882],
        "query": "Jalan Sei Batang Hari, Medan Sunggal",
        "fallback_query": "Lalang, Medan Sunggal",
        "buffer_m": 115,
        "clip_radius_m": 720,
        "cause": "luapan sungai",
        "match_regex": r"sunggal|lalang|batang hari|perjuangan|abadi",
    },
    {
        "id": "tanjung-selamat-de-flamboyan",
        "label": "Perumahan De Flamboyan - Tanjung Selamat (Sungai Belawan)",
        "kel_code": "12.71.07.1009",
        "kel": "Tanjung Selamat",
        "kec": "Medan Tuntungan",
        "kab": "Kota Medan / Deli Serdang",
        "anchor": [98.6041, 3.5414],
        "query": "Tanjung Selamat, Medan Tuntungan",
        "fallback_query": "Flamboyan Raya, Medan",
        "buffer_m": 140,
        "clip_radius_m": 750,
        "cause": "luapan sungai",
        "match_regex": r"tanjung selamat|flamboyan|tuntungan",
    },
    {
        "id": "jl-karya-medan-barat",
        "label": "Jl. Karya - Kel. Karang Berombak, Medan Barat",
        "kel_code": "12.71.05.1002",
        "kel": "Karang Berombak",
        "kec": "Medan Barat",
        "kab": "Kota Medan",
        "anchor": [98.6656, 3.6097],
        "query": "Jalan Karya, Karang Berombak, Medan Barat",
        "fallback_query": "Karang Berombak, Medan Barat",
        "buffer_m": 100,
        "clip_radius_m": 620,
        "cause": "luapan sungai",
        "match_regex": r"jalan karya|jl\. karya|karang berombak|medan barat",
    },
    {
        "id": "belawan-rob-pesisir",
        "label": "Kawasan Pesisir Rob Belawan I & Belawan II",
        "kel_code": "12.71.08.1001",
        "kel": "Belawan I",
        "kec": "Medan Belawan",
        "kab": "Kota Medan",
        "anchor": [98.6850, 3.7750],
        "query": "Belawan I, Medan Belawan",
        "fallback_query": "Medan Belawan",
        "buffer_m": 220,
        "clip_radius_m": 950,
        "cause": "rob",
        "match_regex": r"belawan",
    },
    {
        "id": "marelan-siombak-terjun",
        "label": "Danau Siombak, Kel. Paya Pasir & Terjun - Medan Marelan",
        "kel_code": "12.71.12.1002",
        "kel": "Paya Pasir",
        "kec": "Medan Marelan",
        "kab": "Kota Medan",
        "anchor": [98.6615, 3.7195],
        "query": "Danau Siombak, Medan Marelan",
        "fallback_query": "Paya Pasir, Medan Marelan",
        "buffer_m": 180,
        "clip_radius_m": 850,
        "cause": "rob",
        "match_regex": r"siombak|paya pasir|marelan|rengas pulau|terjun",
    },
    {
        "id": "medan-labuhan-sei-mati",
        "label": "Kel. Sei Mati & Pekan Labuhan - Medan Labuhan",
        "kel_code": "12.71.13.1005",
        "kel": "Sei Mati",
        "kec": "Medan Labuhan",
        "kab": "Kota Medan",
        "anchor": [98.6880, 3.7120],
        "query": "Pekan Labuhan, Medan Labuhan",
        "fallback_query": "Medan Labuhan",
        "buffer_m": 170,
        "clip_radius_m": 820,
        "cause": "rob",
        "match_regex": r"medan labuhan|pekan labuhan|martubung",
    },
    {
        "id": "tanjung-morawa-sei-belumai",
        "label": "Koridor Sei Belumai - Tanjung Morawa & Bangun Sari Baru",
        "kel_code": "12.07.02",
        "kel": "Tanjung Morawa",
        "kec": "Tanjung Morawa",
        "kab": "Kab. Deli Serdang",
        "anchor": [98.7860, 3.5240],
        "query": "Tanjung Morawa, Deli Serdang",
        "fallback_query": "Buntu Bedimbar, Tanjung Morawa",
        "buffer_m": 200,
        "clip_radius_m": 950,
        "cause": "luapan sungai",
        "match_regex": r"tanjung morawa|belumai|buntu bedimbar|bangun sari",
    },
    {
        "id": "patumbak-bandar-klippa",
        "label": "Koridor Bandar Khalipah - Patumbak Kampung (Tanggul Sungai)",
        "kel_code": "12.07.26.2011",
        "kel": "Bandar Khalipah",
        "kec": "Percut Sei Tuan / Patumbak",
        "kab": "Kab. Deli Serdang",
        "anchor": [98.7425, 3.5955],
        "query": "Bandar Khalipah, Percut Sei Tuan",
        "fallback_query": "Patumbak Kampung, Deli Serdang",
        "buffer_m": 160,
        "clip_radius_m": 820,
        "cause": "luapan sungai",
        "match_regex": r"bandar k|patumbak|terusan",
    },
    {
        "id": "binjai-sungai-bingai",
        "label": "Koridor Sungai Bingai - Binjai Kota (Setia & Mencirim)",
        "kel_code": "12.75.02",
        "kel": "Setia",
        "kec": "Binjai Kota",
        "kab": "Kota Binjai",
        "anchor": [98.4854, 3.6001],
        "query": "Binjai Kota, Sumatera Utara",
        "fallback_query": "Kota Binjai",
        "buffer_m": 200,
        "clip_radius_m": 900,
        "cause": "luapan sungai",
        "match_regex": r"binjai|bingai|mencirim",
    },
]


def round_coords(obj: Any, digits: int = 5) -> Any:
    if isinstance(obj, (list, tuple)):
        if len(obj) == 2 and isinstance(obj[0], (int, float)) and isinstance(obj[1], (int, float)):
            return [round(float(obj[0]), digits), round(float(obj[1]), digits)]
        return [round_coords(x, digits) for x in obj]
    return obj


def buffer_meters(geom, dist_m: float, ref_lat: float):
    m_per_deg_lat = 110574.0
    m_per_deg_lon = 111320.0 * math.cos(math.radians(ref_lat))
    to_m = lambda x, y, z=None: (x * m_per_deg_lon, y * m_per_deg_lat)
    to_deg = lambda x, y, z=None: (x / m_per_deg_lon, y / m_per_deg_lat)
    g_m = transform(to_m, geom)
    buf_m = g_m.buffer(dist_m, resolution=8)
    return transform(to_deg, buf_m)


def clip_to_anchor_radius(geom, anchor_lon: float, anchor_lat: float, radius_m: float):
    clip_circle = buffer_meters(Point(anchor_lon, anchor_lat), radius_m, anchor_lat)
    inter = geom.intersection(clip_circle)
    if inter.is_empty:
        return None
    return inter


def query_nominatim(query: str, cache: dict[str, Any]) -> dict[str, Any] | None:
    if query in cache:
        return cache[query]
    params = urllib.parse.urlencode(
        {
            "q": query,
            "format": "json",
            "polygon_geojson": "1",
            "countrycodes": "id",
            "limit": "3",
        }
    )
    url = f"https://nominatim.openstreetmap.org/search?{params}"
    time.sleep(1.08)
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=15) as r:
            arr = json.loads(r.read().decode("utf-8", errors="ignore"))
        best = None
        for item in arr:
            lat = float(item.get("lat", 0))
            lon = float(item.get("lon", 0))
            if 2.8 <= lat <= 4.1 and 98.2 <= lon <= 99.1:
                best = item
                # Prefer LineString / Polygon over Point if available
                gtype = (item.get("geojson") or {}).get("type", "")
                if gtype in ("LineString", "MultiLineString", "Polygon", "MultiPolygon"):
                    break
        cache[query] = best
        return best
    except Exception:
        cache[query] = None
        return None


def main() -> None:
    cache: dict[str, Any] = {}
    if CACHE_PATH.exists():
        try:
            cache = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        except Exception:
            cache = {}

    # Load all flood events (Medan + Sumut) to count real occurrences per hotspot corridor
    medan_rows = list(csv.DictReader((DATA_DIR / "flood_events_geocoded.csv").open(encoding="utf-8")))
    sumut_rows = list(csv.DictReader((DATA_DIR / "sumut_flood_events.csv").open(encoding="utf-8")))
    all_events = [
        {
            "date": r["event_date"],
            "text": f"{r.get('location_label','')} {r.get('notes','')}",
            "url": r.get("source_url", ""),
        }
        for r in medan_rows + sumut_rows
    ]

    features: list[dict[str, Any]] = []
    osm_way_hits = 0

    for spec in HOTSPOT_SPECS:
        anchor_lon, anchor_lat = spec["anchor"]
        hit = query_nominatim(spec["query"], cache)
        if not hit and spec.get("fallback_query"):
            hit = query_nominatim(spec["fallback_query"], cache)

        poly = None
        precision = "landmark-anchor-zone"
        osm_source_id = ""
        if hit and hit.get("geojson"):
            try:
                raw_g = shape(hit["geojson"])
                if not raw_g.is_empty:
                    # Verify geometry is actually near anchor (<2.5 km) so ambiguous OSM names don't drift
                    nearest_dist_deg = raw_g.distance(Point(anchor_lon, anchor_lat))
                    if nearest_dist_deg <= 0.025:
                        clipped = clip_to_anchor_radius(raw_g, anchor_lon, anchor_lat, spec["clip_radius_m"])
                        if clipped is not None:
                            if clipped.geom_type in ("LineString", "MultiLineString", "Point", "MultiPoint"):
                                poly = buffer_meters(clipped, spec["buffer_m"], anchor_lat)
                                precision = "osm-road-corridor" if "Line" in clipped.geom_type else "osm-landmark-zone"
                            else:
                                poly = clipped
                                precision = "osm-area-polygon"
                            osm_source_id = f"{hit.get('osm_type','')}/{hit.get('osm_id','')}"
                            osm_way_hits += 1
            except Exception:
                poly = None

        if poly is None or poly.is_empty:
            poly = buffer_meters(Point(anchor_lon, anchor_lat), max(150, spec["buffer_m"] * 1.4), anchor_lat)

        poly = poly.simplify(0.00008, preserve_topology=True)
        # Ensure pure Polygon or MultiPolygon (drop stray points/lines from GeometryCollection)
        if poly.geom_type == "GeometryCollection":
            polys = [g for g in poly.geoms if g.geom_type in ("Polygon", "MultiPolygon")]
            poly = polys[0] if polys else buffer_meters(Point(anchor_lon, anchor_lat), 160, anchor_lat)

        pt = poly.representative_point()
        m_per_deg_lat = 110574.0
        m_per_deg_lon = 111320.0 * math.cos(math.radians(anchor_lat))
        area_ha = round(
            transform(lambda x, y, z=None: (x * m_per_deg_lon, y * m_per_deg_lat), poly).area / 10000.0,
            2,
        )

        rx = re.compile(spec["match_regex"], re.I)
        matched = [e for e in all_events if rx.search(e["text"])]
        unique_dates = sorted({e["date"] for e in matched})
        ev_count = max(1, len(unique_dates))
        latest_date = unique_dates[-1] if unique_dates else "2025-11-27"
        sample_urls = sorted({e["url"] for e in matched if e["url"]})[:3]

        geom_dict = mapping(poly)
        geom_dict["coordinates"] = round_coords(geom_dict["coordinates"], 5)

        features.append(
            {
                "type": "Feature",
                "properties": {
                    "id": spec["id"],
                    "label": spec["label"],
                    "kel_code": spec["kel_code"],
                    "kel": spec["kel"],
                    "kec": spec["kec"],
                    "kab": spec["kab"],
                    "cause": spec["cause"],
                    "event_count": ev_count,
                    "latest_date": latest_date,
                    "area_ha": area_ha,
                    "precision": precision,
                    "osm_ref": osm_source_id,
                    "centroid_lon": round(float(pt.x), 5),
                    "centroid_lat": round(float(pt.y), 5),
                    "source_urls": sample_urls,
                },
                "geometry": geom_dict,
            }
        )

    CACHE_PATH.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")
    fc = {"type": "FeatureCollection", "features": features}
    OUT_PATH.write_text(json.dumps(fc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(
        f"Wrote {len(features)} geographic flood hotspot corridors -> {OUT_PATH.relative_to(ROOT)} "
        f"({OUT_PATH.stat().st_size / 1024:.1f} KB, osm_geom_hits={osm_way_hits}/{len(features)})"
    )
    for f in features[:5]:
        p = f["properties"]
        print(f"  - {p['label']} | events={p['event_count']} | area={p['area_ha']} ha | {p['precision']} ({p['osm_ref']})")


if __name__ == "__main__":
    main()
