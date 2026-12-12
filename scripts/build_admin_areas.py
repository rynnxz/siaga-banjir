#!/usr/bin/env python3
"""
build_admin_areas.py — Bangun data/admin_areas.geojson (21 kecamatan + 151 kelurahan Kota Medan)
dengan mencocokkan poligon batas administratif GADM 4.1 (IDN_3 & IDN_4, bebas untuk riset/akademik
non-komersial) ke kode resmi Kemendagri 12.71.* dari cahyadsn/wilayah.
"""

from __future__ import annotations

import json
import re
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "data" / "raw"
DATA_DIR = ROOT / "data"
RAW_DIR.mkdir(parents=True, exist_ok=True)

UA = "PetaBanjirMedan/0.1 (Academic Competition Non-Commercial)"
GADM3_URL = "https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_IDN_3.json.zip"
GADM4_URL = "https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_IDN_4.json.zip"


def download_if_missing(url: str, dest: Path) -> Path:
    if dest.exists() and dest.stat().st_size > 10000:
        return dest
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as resp:
        dest.write_bytes(resp.read())
    return dest


def load_zip_json(zip_path: Path) -> dict:
    with zipfile.ZipFile(zip_path, "r") as zf:
        json_name = next(n for n in zf.namelist() if n.endswith(".json"))
        return json.loads(zf.read(json_name).decode("utf-8"))


def norm_name(s: str) -> str:
    s = (s or "").strip()
    # Pisahkan CamelCase GADM seperti "MedanMaimun", "SeiSikambingB", "HarjosariI"
    s = re.sub(r"([a-z])([A-Z])", r"\1 \2", s)
    s = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1 \2", s)
    s = s.lower()
    s = re.sub(r"^(kecamatan|kec\.|kelurahan|kel\.|desa|kota)\s+", "", s)
    s = re.sub(r"\bsungai\b", "sei", s)
    s = re.sub(r"\bkuala\b", "kwala", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s


def compact(s: str) -> str:
    s = norm_name(s)
    # Normalisasi akhiran angka/romawi
    s = re.sub(r"\biii$", "3", re.sub(r"\bii$", "2", re.sub(r"\bi$", "1", s)))
    return s.replace(" ", "")


def round_coords(obj, ndigits: int = 5):
    if isinstance(obj, list):
        if obj and isinstance(obj[0], (int, float)):
            return [round(obj[0], ndigits), round(obj[1], ndigits)]
        return [round_coords(x, ndigits) for x in obj]
    return obj


def to_multipolygon(geom: dict) -> dict:
    coords = round_coords(geom["coordinates"], 5)
    if geom["type"] == "Polygon":
        return {"type": "MultiPolygon", "coordinates": [coords]}
    return {"type": "MultiPolygon", "coordinates": coords}


def ring_area_abs(ring: list[list[float]]) -> float:
    a = 0.0
    for i in range(len(ring) - 1):
        a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
    return abs(a) * 0.5


def multipolygon_centroid(mp: dict) -> tuple[float, float]:
    largest = max((poly[0] for poly in mp["coordinates"]), key=ring_area_abs)
    area = 0.0
    cx = 0.0
    cy = 0.0
    for i in range(len(largest) - 1):
        x0, y0 = largest[i]
        x1, y1 = largest[i + 1]
        cross = x0 * y1 - x1 * y0
        area += cross
        cx += (x0 + x1) * cross
        cy += (y0 + y1) * cross
    if abs(area) < 1e-12:
        xs = [p[0] for p in largest]
        ys = [p[1] for p in largest]
        return sum(xs) / len(xs), sum(ys) / len(ys)
    area *= 0.5
    return cx / (6.0 * area), cy / (6.0 * area)


def main() -> None:
    wilayah = json.loads((RAW_DIR / "wilayah_medan_codes.json").read_text(encoding="utf-8"))
    kec_map: dict[str, str] = wilayah["kecamatan"]
    kel_map: dict[str, str] = wilayah["kelurahan"]

    z3 = download_if_missing(GADM3_URL, RAW_DIR / "gadm41_IDN_3.json.zip")
    z4 = download_if_missing(GADM4_URL, RAW_DIR / "gadm41_IDN_4.json.zip")

    g3 = load_zip_json(z3)
    g4 = load_zip_json(z4)

    medan_kec_feats = [
        f for f in g3.get("features", [])
        if "sumatera" in (f.get("properties", {}).get("NAME_1") or "").lower()
        and "medan" in (f.get("properties", {}).get("NAME_2") or "").lower()
    ]
    medan_kel_feats = [
        f for f in g4.get("features", [])
        if "sumatera" in (f.get("properties", {}).get("NAME_1") or "").lower()
        and "medan" in (f.get("properties", {}).get("NAME_2") or "").lower()
    ]
    print(f"GADM Medan raw features: {len(medan_kec_feats)} kec, {len(medan_kel_feats)} kel")

    KEC_ALIASES = {
        "medankotabelawan": "medanbelawan",
    }

    def resolve_kec(name3: str) -> str | None:
        c = compact(name3)
        c = KEC_ALIASES.get(c, c)
        return kec_by_compact.get(c) or kec_by_compact.get("medan" + c)

    kec_by_compact = {compact(v): k for k, v in kec_map.items()}
    kel_by_parent_compact: dict[tuple[str, str], str] = {}
    kel_by_compact: dict[str, list[str]] = {}
    for code, name in kel_map.items():
        pcode = code[:8]
        c = compact(name)
        kel_by_parent_compact[(pcode, c)] = code
        kel_by_compact.setdefault(c, []).append(code)

    # Alias GADM -> Kemendagri (termasuk singkatan resmi Kemendagri)
    KEL_ALIASES = {
        "tegalsarimandala1": "tegalsmandala1",
        "tegalsarimandala2": "tegalsmandala2",
        "tegalsarimandala3": "tegalsmandala3",
        "pulobrayankota": "puloberayankota",
        "pulobrayandarat1": "pberayandarat1",
        "pulobrayandarat2": "pberayandarat2",
        "pulobrayanbengkel": "pberayanbengkel",
        "pulobrayanbengkelbaru": "pbbengkelbaru",
        "belawanpulausicanang": "belawansicanang",
        "seirengaspermata": "srengaspermata",
        "pangkalanmansyur": "pangkalanmansur",
        "pangkalanmasyhur": "pangkalanmansur",
        "titirantai": "titirante",
        "padangbulanselayang1": "pbulanselayang1",
        "padangbulanselayang2": "pbulanselayang2",
        "namogajah": "namogajah",
        "namugajah": "namogajah",
        "seikambingb": "seisikambingb",
        "seikambingc2": "seisikambingc2",
        "seikambingd": "seisikambingd",
        "bagandeli": "bagandeli",
        "belawanbagandeli": "bagandeli",
        "kampungaur": "aur",
        "kualabekala": "kwalabekala",
        "baruladangbambu": "baruladangbambu",
        "ladangbambu": "baruladangbambu",
        "tanahenamratus": "tanahenamratus",
        "tanah600": "tanahenamratus",
        "tanjungmulia": "tanjungmulya",
    }
    PARENT_KEL_ALIASES = {
        ("12.71.02", "babura"): "baburasunggal",
    }

    kec_geoms: dict[str, dict] = {}
    kec_centroids: dict[str, tuple[float, float]] = {}
    for f in medan_kec_feats:
        n3 = f["properties"].get("NAME_3", "")
        code = resolve_kec(n3)
        if code:
            mp = to_multipolygon(f["geometry"])
            kec_geoms[code] = mp
            kec_centroids[code] = multipolygon_centroid(mp)

    kel_geoms: dict[str, dict] = {}
    kel_centroids: dict[str, tuple[float, float]] = {}
    unmatched_gadm_kel = []

    for f in medan_kel_feats:
        n3 = f["properties"].get("NAME_3", "")
        n4 = f["properties"].get("NAME_4", "")
        pcode = resolve_kec(n3)
        c4 = compact(n4)
        c4 = PARENT_KEL_ALIASES.get((pcode or "", c4), KEL_ALIASES.get(c4, c4))

        code = kel_by_parent_compact.get((pcode, c4)) if pcode else None
        if not code:
            # Coba dengan roman 4 -> iv atau sebaliknya
            alt = re.sub(r"iv$", "4", c4)
            code = kel_by_parent_compact.get((pcode, alt)) if pcode else None
        if not code:
            cands = kel_by_compact.get(c4, [])
            if len(cands) == 1:
                code = cands[0]
            elif cands and pcode:
                for cand in cands:
                    if cand.startswith(pcode + "."):
                        code = cand
                        break
        if not code and pcode:
            # Fuzzy substring dalam kecamatan yang sama
            for (pc, kc), kcode in kel_by_parent_compact.items():
                if pc == pcode and (c4 in kc or kc in c4) and kcode not in kel_geoms:
                    code = kcode
                    break
        if code and code not in kel_geoms:
            mp = to_multipolygon(f["geometry"])
            kel_geoms[code] = mp
            kel_centroids[code] = multipolygon_centroid(mp)
        elif not code:
            unmatched_gadm_kel.append(f"{n3}/{n4}")

    features = []
    for kcode, kname in sorted(kec_map.items()):
        mp = kec_geoms.get(kcode)
        cxy = kec_centroids.get(kcode)
        features.append({
            "type": "Feature",
            "properties": {
                "code": kcode,
                "name": kname,
                "level": "kecamatan",
                "parent_code": None,
                "centroid": [round(cxy[0], 5), round(cxy[1], 5)] if cxy else None,
                "has_polygon": mp is not None,
            },
            "geometry": mp,
        })

    for lcode, lname in sorted(kel_map.items()):
        pcode = lcode[:8]
        mp = kel_geoms.get(lcode)
        cxy = kel_centroids.get(lcode) or kec_centroids.get(pcode)
        features.append({
            "type": "Feature",
            "properties": {
                "code": lcode,
                "name": lname,
                "level": "kelurahan",
                "parent_code": pcode,
                "centroid": [round(cxy[0], 5), round(cxy[1], 5)] if cxy else None,
                "has_polygon": mp is not None,
            },
            "geometry": mp,
        })

    out = {"type": "FeatureCollection", "features": features}
    out_path = DATA_DIR / "admin_areas.geojson"
    out_path.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")

    missing_kec = [f"{k}:{v}" for k, v in kec_map.items() if k not in kec_geoms]
    missing_kel = [f"{k}:{v}" for k, v in kel_map.items() if k not in kel_geoms]
    print(
        f"admin_areas.geojson OK ({out_path.stat().st_size/1024:.1f} KB): "
        f"{len(kec_geoms)}/{len(kec_map)} kec polygons, "
        f"{len(kel_geoms)}/{len(kel_map)} kel polygons"
    )
    if missing_kec:
        print("Missing kec:", missing_kec)
    if missing_kel:
        print(f"Missing kel ({len(missing_kel)}):", missing_kel[:15])
    if unmatched_gadm_kel:
        print(f"Unmatched GADM kel ({len(unmatched_gadm_kel)}):", unmatched_gadm_kel[:15])


if __name__ == "__main__":
    main()
