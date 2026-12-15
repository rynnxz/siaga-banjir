#!/usr/bin/env python3
"""
build_sumut_kelurahan_boundaries.py — Mengunduh & menyinkronkan poligon batas
resmi Kelurahan/Desa dari BNPB Geoportal / Kemendagri
(https://gis.bnpb.go.id/server/rest/services/Basemap/Batas_Desa/MapServer/0)
untuk Kota Medan (151 kel), Kab. Deli Serdang (394 desa/kel), dan Kota Binjai
(37 kel) = 582 poligon resmi Mebidang, plus 419 poligon Kecamatan se-Sumatera
Utara (33 Kab/Kota) disinkronkan dengan kode Kemendagri wilayah_sumut.sql.

Output intermediate (data/raw/):
- bnpb_batas_desa_mebidang.geojson (582 poligon resmi Kemendagri/BNPB)
- sumut_kecamatan_boundaries.geojson (419 poligon kecamatan 33 Kab/Kota Sumut)
"""

from __future__ import annotations

import json
import math
import re
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

from shapely.geometry import mapping, shape
from shapely.ops import transform

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
RAW_DIR = DATA_DIR / "raw"
RAW_DIR.mkdir(parents=True, exist_ok=True)

UA = "PetaBanjirMedan/1.0 (Academic Competition Non-Commercial)"
BNPB_BATAS_DESA_URL = "https://gis.bnpb.go.id/server/rest/services/Basemap/Batas_Desa/MapServer/0/query"

GADM_TO_KEMENDAGRI: dict[str, str] = {
    "TapanuliTengah": "12.01", "TapanuliUtara": "12.02", "TapanuliSelatan": "12.03",
    "Nias": "12.04", "Langkat": "12.05", "Karo": "12.06", "DeliSerdang": "12.07",
    "Simalungun": "12.08", "Asahan": "12.09", "Labuhanbatu": "12.10", "Dairi": "12.11",
    "TobaSamosir": "12.12", "MandailingNatal": "12.13", "NiasSelatan": "12.14",
    "PakpakBarat": "12.15", "HumbangHasundutan": "12.16", "Samosir": "12.17",
    "SerdangBedagai": "12.18", "BatuBara": "12.19", "PadangLawasUtara": "12.20",
    "PadangLawas": "12.21", "LabuhanbatuSelatan": "12.22", "LabuhanbatuUtara": "12.23",
    "NiasUtara": "12.24", "NiasBarat": "12.25", "KotaMedan": "12.71",
    "Pematangsiantar": "12.72", "Sibolga": "12.73", "KotaTanjungbalai": "12.74",
    "KotaBinjai": "12.75", "Tebingtinggi": "12.76", "Padangsidimpuan": "12.77",
    "Gunungsitoli": "12.78",
}


def norm_compact(s: str) -> str:
    s = re.sub(r"([a-z])([A-Z])", r"\1 \2", (s or "").strip())
    s = re.sub(r"[^a-z0-9]+", "", s.lower())
    return s


def title_clean(s: str) -> str:
    raw = re.sub(r"\s+", " ", (s or "").strip())
    # Fix spaced single-letter BNPB artifacts like "A U R" -> "Aur"
    if re.fullmatch(r"(?:[A-Za-z]\s+){2,}[A-Za-z]", raw):
        raw = raw.replace(" ", "")
    return raw.title()


def round_coords(obj: Any, digits: int = 5) -> Any:
    if isinstance(obj, (list, tuple)):
        if len(obj) == 2 and isinstance(obj[0], (int, float)) and isinstance(obj[1], (int, float)):
            return [round(float(obj[0]), digits), round(float(obj[1]), digits)]
        return [round_coords(x, digits) for x in obj]
    return obj


def area_km2(geom) -> float:
    pt = geom.representative_point()
    m_lat = 110574.0
    m_lon = 111320.0 * math.cos(math.radians(float(pt.y)))
    g_m = transform(lambda x, y, z=None: (x * m_lon, y * m_lat), geom)
    return round(float(g_m.area) / 1_000_000.0, 4)


def load_wilayah_names() -> tuple[dict[str, str], dict[str, str], dict[str, str]]:
    sql = (RAW_DIR / "wilayah_sumut.sql").read_text(encoding="utf-8")
    kabs = dict(re.findall(r"\('(12\.\d{2})','([^']+)'\)", sql))
    kecs = dict(re.findall(r"\('(12\.\d{2}\.\d{2})','([^']+)'\)", sql))
    kels = dict(re.findall(r"\('(12\.\d{2}\.\d{2}\.\d{4})','([^']+)'\)", sql))
    return kabs, kecs, kels


def format_kemendagri_code(no_prop: int, no_kab: int, no_kec: int, no_kel: int) -> tuple[str, str, str]:
    kab = f"{no_prop:02d}.{no_kab:02d}"
    kec = f"{kab}.{no_kec:02d}"
    kel = f"{kec}.{no_kel:04d}"
    return kab, kec, kel


def fetch_bnpb_kab_desa(no_kab: int, simplify_tol: float) -> list[dict[str, Any]]:
    params = urllib.parse.urlencode(
        {
            "where": f"NO_PROP=12 AND NO_KAB={no_kab}",
            "outFields": "NO_PROP,NO_KAB,NO_KEC,NO_KEL,KODE_DESA_,NAMA_KAB,NAMA_KEC,NAMA_KEL",
            "returnGeometry": "true",
            "geometryPrecision": "5",
            "maxAllowableOffset": str(simplify_tol),
            "outSR": "4326",
            "f": "geojson",
        }
    )
    req = urllib.request.Request(f"{BNPB_BATAS_DESA_URL}?{params}", headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=45) as resp:
        data = json.loads(resp.read().decode("utf-8", errors="ignore"))
    return data.get("features", [])


def build_mebidang_kelurahan(
    kabs: dict[str, str], kecs: dict[str, str], kels: dict[str, str]
) -> dict[str, Any]:
    cache_path = RAW_DIR / "bnpb_batas_desa_mebidang.geojson"
    if cache_path.exists() and cache_path.stat().st_size > 50_000:
        cached = json.loads(cache_path.read_text(encoding="utf-8"))
        if len(cached.get("features", [])) >= 550:
            print(f"Using cached BNPB Mebidang kelurahan boundaries ({len(cached['features'])} polygons)")
            return cached

    # Tarik langsung poligon resmi Kemendagri/BNPB untuk Medan (71), Deli Serdang (7), Binjai (75)
    raw_feats: list[dict[str, Any]] = []
    for no_kab, tol, label in [(71, 0.00012, "Kota Medan"), (7, 0.00025, "Kab. Deli Serdang"), (75, 0.00018, "Kota Binjai")]:
        print(f"Fetching official BNPB Batas_Desa for {label} (NO_KAB={no_kab})...")
        feats = fetch_bnpb_kab_desa(no_kab, tol)
        print(f"  -> fetched {len(feats)} official polygons")
        raw_feats.extend(feats)

    # Fallback lookup by compact name if Kemendagri code shifted slightly
    kel_by_kec_cmp: dict[tuple[str, str], tuple[str, str]] = {}
    for code, name in kels.items():
        kel_by_kec_cmp[(code[:8], norm_compact(name))] = (code, name)
    kec_by_kab_cmp: dict[tuple[str, str], tuple[str, str]] = {}
    for code, name in kecs.items():
        kec_by_kab_cmp[(code[:5], norm_compact(name))] = (code, name)

    out_features: list[dict[str, Any]] = []
    seen_codes: set[str] = set()

    for f in raw_feats:
        p = f.get("properties") or {}
        geom_raw = f.get("geometry")
        if not geom_raw:
            continue
        geom = shape(geom_raw)
        if not geom.is_valid:
            geom = geom.buffer(0)
        if geom.is_empty:
            continue

        no_prop = int(p.get("NO_PROP") or 12)
        no_kab = int(p.get("NO_KAB") or 0)
        no_kec = int(p.get("NO_KEC") or 0)
        no_kel = int(p.get("NO_KEL") or 0)
        kab_code, kec_code, kel_code = format_kemendagri_code(no_prop, no_kab, no_kec, no_kel)

        kab_official = kabs.get(kab_code, title_clean(str(p.get("NAMA_KAB") or "")))
        kab_short = kab_official.replace("Kabupaten ", "Kab. ")

        raw_kec_name = title_clean(str(p.get("NAMA_KEC") or ""))
        kec_name = kecs.get(kec_code)
        if not kec_name:
            hit_k = kec_by_kab_cmp.get((kab_code, norm_compact(raw_kec_name)))
            if hit_k:
                kec_code, kec_name = hit_k
            else:
                kec_name = raw_kec_name

        raw_kel_name = title_clean(str(p.get("NAMA_KEL") or ""))
        kel_name = kels.get(kel_code)
        if not kel_name:
            hit_l = kel_by_kec_cmp.get((kec_code, norm_compact(raw_kel_name)))
            if hit_l:
                kel_code, kel_name = hit_l
            else:
                kel_name = raw_kel_name

        # Deduplicate split multi-part features from ArcGIS if same code occurs twice
        if kel_code in seen_codes:
            continue
        seen_codes.add(kel_code)

        tol = 0.00012 if kab_code == "12.71" else 0.00024
        geom_s = geom.simplify(tol, preserve_topology=True)
        if geom_s.is_empty:
            geom_s = geom
        pt = geom_s.representative_point()
        gdict = mapping(geom_s)
        gdict["coordinates"] = round_coords(gdict["coordinates"], 5)

        out_features.append(
            {
                "type": "Feature",
                "properties": {
                    "unit_id": kel_code,
                    "unit_level": "kelurahan",
                    "kab_code": kab_code,
                    "kab": kab_short,
                    "kec_code": kec_code,
                    "kec": kec_name,
                    "kel_code": kel_code,
                    "kel": kel_name,
                    "adm4": kel_code,
                    "area_km2": area_km2(geom_s),
                    "centroid_lon": round(float(pt.x), 5),
                    "centroid_lat": round(float(pt.y), 5),
                    "boundary_source": "BNPB GIS / Kemendagri Batas_Desa",
                },
                "geometry": gdict,
            }
        )

    out_features.sort(key=lambda x: x["properties"]["unit_id"])
    fc = {"type": "FeatureCollection", "features": out_features}
    cache_path.write_text(json.dumps(fc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(
        f"Saved {len(out_features)} official BNPB/Kemendagri Mebidang kelurahan polygons -> "
        f"{cache_path.name} ({cache_path.stat().st_size / 1024:.1f} KB)"
    )
    return fc


def build_sumut_kecamatan(
    kabs: dict[str, str], kecs: dict[str, str], kels: dict[str, str]
) -> dict[str, Any]:
    out_path = RAW_DIR / "sumut_kecamatan_boundaries.geojson"
    with zipfile.ZipFile(RAW_DIR / "gadm41_IDN_3.json.zip") as zf:
        g3 = json.loads(zf.read(zf.namelist()[0]))

    kec_by_kab_cmp: dict[tuple[str, str], tuple[str, str]] = {}
    for code, name in kecs.items():
        kec_by_kab_cmp[(code[:5], norm_compact(name))] = (code, name)

    first_adm4_by_kec: dict[str, str] = {}
    first_adm4_by_kab: dict[str, str] = {}
    for code in sorted(kels):
        first_adm4_by_kec.setdefault(code[:8], code)
        first_adm4_by_kab.setdefault(code[:5], code)

    features: list[dict[str, Any]] = []
    for idx, feat in enumerate(g3["features"]):
        pr = feat["properties"]
        if pr.get("NAME_1") != "SumateraUtara":
            continue
        if pr.get("TYPE_3") == "WaterBody":
            continue
        kab_code = GADM_TO_KEMENDAGRI.get(pr.get("NAME_2", ""))
        if not kab_code:
            continue

        raw_kec = pr.get("NAME_3", "")
        cmp = norm_compact(raw_kec)
        hit = kec_by_kab_cmp.get((kab_code, cmp))
        if not hit:
            for (kc, nm), val in kec_by_kab_cmp.items():
                if kc == kab_code and (cmp in nm or nm in cmp):
                    hit = val
                    break
        if hit:
            kec_code, kec_name = hit
        else:
            kec_code = f"{kab_code}.{idx:02d}"
            kec_name = title_clean(re.sub(r"([a-z])([A-Z])", r"\1 \2", raw_kec))

        geom = shape(feat["geometry"])
        if not geom.is_valid:
            geom = geom.buffer(0)
        geom_s = geom.simplify(0.0018, preserve_topology=True)
        if geom_s.is_empty:
            continue
        pt = geom_s.representative_point()
        gdict = mapping(geom_s)
        gdict["coordinates"] = round_coords(gdict["coordinates"], 4)

        kab_short = kabs.get(kab_code, pr.get("NAME_2", "")).replace("Kabupaten ", "Kab. ")
        adm4 = first_adm4_by_kec.get(kec_code, first_adm4_by_kab.get(kab_code, "12.71.15.1001"))

        features.append(
            {
                "type": "Feature",
                "properties": {
                    "unit_id": kec_code,
                    "unit_level": "kecamatan",
                    "kab_code": kab_code,
                    "kab": kab_short,
                    "kec_code": kec_code,
                    "kec": kec_name,
                    "kel_code": kec_code,
                    "kel": f"Kec. {kec_name}",
                    "adm4": adm4,
                    "area_km2": area_km2(geom_s),
                    "centroid_lon": round(float(pt.x), 5),
                    "centroid_lat": round(float(pt.y), 5),
                    "boundary_source": "GADM 4.1 + Kemendagri wilayah_sumut",
                },
                "geometry": gdict,
            }
        )

    features.sort(key=lambda x: x["properties"]["unit_id"])
    fc = {"type": "FeatureCollection", "features": features}
    out_path.write_text(json.dumps(fc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(
        f"Saved {len(features)} Sumut kecamatan polygons -> {out_path.name} "
        f"({out_path.stat().st_size / 1024:.1f} KB, kabs={len({f['properties']['kab_code'] for f in features})}/33)"
    )
    return fc


def main() -> None:
    kabs, kecs, kels = load_wilayah_names()
    build_mebidang_kelurahan(kabs, kecs, kels)
    build_sumut_kecamatan(kabs, kecs, kels)


if __name__ == "__main__":
    main()
