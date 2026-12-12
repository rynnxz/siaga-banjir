"""Bangun GeoJSON 33 Kabupaten/Kota Provinsi Sumatera Utara (GADM 4.1 + cahyadsn/wilayah).

Menghasilkan data/sumut_kabkota.geojson & public/data/sumut_kabkota.geojson dengan:
- 33 poligon resmi Kab/Kota Sumatera Utara (kode Kemendagri 12.01..12.78)
- Centroid [lon, lat] akurat tiap Kab/Kota
- Kode adm4 ibu kota / kelurahan representatif yang terverifikasi untuk API Prakiraan Cuaca BMKG
"""

from __future__ import annotations

import json
import pathlib
import re
import zipfile
from typing import Any

from shapely.geometry import box, mapping, shape
from shapely.ops import unary_union

RAW_DIR = pathlib.Path("data/raw")
OUT_DATA = pathlib.Path("data/sumut_kabkota.geojson")
OUT_PUBLIC = pathlib.Path("public/data/sumut_kabkota.geojson")
OUT_MASK_DATA = pathlib.Path("data/sumut_mask.geojson")
OUT_MASK_PUBLIC = pathlib.Path("public/data/sumut_mask.geojson")

# Pemetaan nama GADM 4.1 -> kode Kemendagri resmi Provinsi Sumatera Utara (33 Kab/Kota).
GADM_TO_KEMENDAGRI: dict[str, str] = {
    "TapanuliTengah": "12.01",
    "TapanuliUtara": "12.02",
    "TapanuliSelatan": "12.03",
    "Nias": "12.04",
    "Langkat": "12.05",
    "Karo": "12.06",
    "DeliSerdang": "12.07",
    "Simalungun": "12.08",
    "Asahan": "12.09",
    "Labuhanbatu": "12.10",
    "Dairi": "12.11",
    "TobaSamosir": "12.12",
    "MandailingNatal": "12.13",
    "NiasSelatan": "12.14",
    "PakpakBarat": "12.15",
    "HumbangHasundutan": "12.16",
    "Samosir": "12.17",
    "SerdangBedagai": "12.18",
    "BatuBara": "12.19",
    "PadangLawasUtara": "12.20",
    "PadangLawas": "12.21",
    "LabuhanbatuSelatan": "12.22",
    "LabuhanbatuUtara": "12.23",
    "NiasUtara": "12.24",
    "NiasBarat": "12.25",
    "KotaMedan": "12.71",
    "Pematangsiantar": "12.72",
    "Sibolga": "12.73",
    "KotaTanjungbalai": "12.74",
    "KotaBinjai": "12.75",
    "Tebingtinggi": "12.76",
    "Padangsidimpuan": "12.77",
    "Gunungsitoli": "12.78",
}

# Prioritas kata kunci kelurahan/desa ibu kota agar titik prakiraan BMKG mewakili pusat Kab/Kota.
PREFERRED_CAPITAL_KEYWORDS: dict[str, str] = {
    "12.01": "Pandan",
    "12.02": "Tarutung",
    "12.03": "Sipirok",
    "12.04": "Gido",
    "12.05": "Stabat",
    "12.06": "Kabanjahe",
    "12.07": "Lubuk Pakam",
    "12.08": "Pamatang Raya",
    "12.09": "Kisaran",
    "12.10": "Rantauprapat",
    "12.11": "Sidikalang",
    "12.12": "Balige",
    "12.13": "Panyabungan",
    "12.14": "Teluk Dalam",
    "12.15": "Salak",
    "12.16": "Doloksanggul",
    "12.17": "Pangururan",
    "12.18": "Sei Rampah",
    "12.19": "Lima Puluh",
    "12.20": "Pasar Gunung Tua",
    "12.21": "Pasar Sibuhuan",
    "12.22": "Kotapinang",
    "12.23": "Aek Kanopan",
    "12.24": "Lotu",
    "12.25": "Lahomi",
    "12.71": "Aur",
    "12.72": "Proklamasi",
    "12.73": "Pasar Baru",
    "12.74": "Tanjungbalai Kota",
    "12.75": "Binjai",
    "12.76": "Pasar Baru",
    "12.77": "Wek II",
    "12.78": "Pasar Gunungsitoli",
}


def round_coords(obj: Any, digits: int = 4) -> Any:
    if isinstance(obj, (list, tuple)):
        if len(obj) == 2 and isinstance(obj[0], (int, float)) and isinstance(obj[1], (int, float)):
            return [round(float(obj[0]), digits), round(float(obj[1]), digits)]
        return [round_coords(x, digits) for x in obj]
    return obj


def main() -> None:
    sql_text = (RAW_DIR / "wilayah_sumut.sql").read_text(encoding="utf-8")
    kab_names = dict(re.findall(r"\('(12\.\d{2})','([^']+)'\)", sql_text))
    all_adm4 = re.findall(r"\('(12\.\d{2}\.\d{2}\.\d{4})','([^']+)'\)", sql_text)

    adm4_by_kab: dict[str, list[tuple[str, str]]] = {}
    for code, name in all_adm4:
        adm4_by_kab.setdefault(code[:5], []).append((code, name))

    def pick_adm4(kab_code: str) -> tuple[str, str]:
        candidates = adm4_by_kab.get(kab_code, [])
        if kab_code == "12.71":
            return ("12.71.15.1001", "Aur")
        kw = PREFERRED_CAPITAL_KEYWORDS.get(kab_code, "").lower()
        if kw:
            for code, name in candidates:
                if kw in name.lower():
                    return (code, name)
        # Utamakan kelurahan (kode desa 1xxx) bila ada
        for code, name in candidates:
            if code.split(".")[-1].startswith("1"):
                return (code, name)
        return candidates[0] if candidates else ("", "")

    with zipfile.ZipFile(RAW_DIR / "gadm41_IDN_2.json.zip") as zf:
        gadm = json.loads(zf.read(zf.namelist()[0]))

    features = []
    seen_codes: set[str] = set()
    sumut_mask_parts = []

    for feat in gadm["features"]:
        props = feat["properties"]
        if props.get("NAME_1") != "SumateraUtara":
            continue
        raw_geom = shape(feat["geometry"])
        if props.get("TYPE_2") == "WaterBody":
            # Pertahankan Danau Toba tetap terbuka (tidak tertutup masker putih) di dalam Sumut.
            sumut_mask_parts.append(raw_geom)
            continue
        gadm_name = props.get("NAME_2", "")
        code = GADM_TO_KEMENDAGRI.get(gadm_name)
        if not code:
            raise ValueError(f"Nama GADM tak terpetakan: {gadm_name}")
        seen_codes.add(code)
        sumut_mask_parts.append(raw_geom)

        geom = raw_geom.simplify(0.004, preserve_topology=True)
        pt = geom.representative_point()
        adm4_code, adm4_name = pick_adm4(code)
        official_name = kab_names.get(code, gadm_name)
        short_name = official_name.replace("Kabupaten ", "Kab. ")

        geom_dict = mapping(geom)
        geom_dict["coordinates"] = round_coords(geom_dict["coordinates"], 4)

        features.append(
            {
                "type": "Feature",
                "properties": {
                    "code": code,
                    "name": official_name,
                    "short_name": short_name,
                    "level": "kabkota",
                    "centroid_lon": round(float(pt.x), 5),
                    "centroid_lat": round(float(pt.y), 5),
                    "adm4": adm4_code,
                    "adm4_name": adm4_name,
                    "has_highres_pilot": code == "12.71",
                },
                "geometry": geom_dict,
            }
        )

    features.sort(key=lambda f: f["properties"]["code"])
    assert len(features) == 33, f"Harus 33 Kab/Kota, ditemukan {len(features)}"
    assert len(seen_codes) == 33, "Ada kode duplikat"

    out_fc = {"type": "FeatureCollection", "features": features}
    serialized = json.dumps(out_fc, ensure_ascii=False, separators=(",", ":"))
    OUT_DATA.write_text(serialized, encoding="utf-8")
    OUT_PUBLIC.write_text(serialized, encoding="utf-8")
    print(f"Wrote {len(features)} Kab/Kota Sumut -> {OUT_PUBLIC} ({len(serialized)/1024:.1f} KB)")

    # Bangun poligon masker inversi: menutupi semua wilayah di luar Provinsi Sumatera Utara (termasuk Nias) dengan putih bersih.
    sumut_union = (
        unary_union(sumut_mask_parts)
        .buffer(0.018)
        .simplify(0.004, preserve_topology=True)
    )
    world_canvas = box(-179.9, -84.9, 179.9, 84.9)
    mask_geom = world_canvas.difference(sumut_union)

    mask_dict = mapping(mask_geom)
    mask_dict["coordinates"] = round_coords(mask_dict["coordinates"], 4)
    outline_dict = mapping(sumut_union)
    outline_dict["coordinates"] = round_coords(outline_dict["coordinates"], 4)

    mask_fc = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"role": "outside-mask"},
                "geometry": mask_dict,
            },
            {
                "type": "Feature",
                "properties": {"role": "province-outline"},
                "geometry": outline_dict,
            },
        ],
    }
    mask_json = json.dumps(mask_fc, ensure_ascii=False, separators=(",", ":"))
    OUT_MASK_DATA.write_text(mask_json, encoding="utf-8")
    OUT_MASK_PUBLIC.write_text(mask_json, encoding="utf-8")
    print(f"Wrote Sumut inverse mask -> {OUT_MASK_PUBLIC} ({len(mask_json)/1024:.1f} KB)")

    for f in features[:5]:
        p = f["properties"]
        print(f"  {p['code']} {p['short_name']} -> adm4={p['adm4']} ({p['adm4_name']})")


if __name__ == "__main__":
    main()
