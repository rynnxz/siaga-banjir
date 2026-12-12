#!/usr/bin/env python3
"""
fetch_sources.py — Unduh sumber data Fase 0 (DATA_SOURCES.md §F) & audit endpoint berstatus 🔶.
Menggunakan pustaka standar Python agar langsung jalan tanpa dependensi tambahan.
"""

from __future__ import annotations

import json
import os
import re
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "data" / "raw"
RAW_DIR.mkdir(parents=True, exist_ok=True)

UA = "PetaBanjirMedan/0.1 (Academic Competition Non-Commercial; OpenData)"


def http_get(
    url: str,
    timeout: int = 30,
    data: bytes | None = None,
    verify_ssl: bool = True,
) -> tuple[int, str, bytes]:
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA})
    ctx = ssl.create_default_context() if verify_ssl else ssl._create_unverified_context()
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            return resp.status, resp.headers.get("Content-Type", ""), resp.read()
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("Content-Type", "") if e.headers else "", e.read()
    except Exception as e:
        return 0, str(e), b""


def save_bytes(path: Path, body: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(body)


def main() -> None:
    report: dict[str, dict] = {}
    now_iso = datetime.now(timezone.utc).isoformat()

    # 1) OpenFreeMap TileJSON (verifikasi D-01: 3D OSM buildings + 2D OSM gratis)
    code, ctype, body = http_get("https://tiles.openfreemap.org/planet", timeout=20)
    if code == 200:
        tj = json.loads(body.decode("utf-8", errors="replace"))
        layers = [vl.get("id") for vl in tj.get("vector_layers", [])]
        save_bytes(RAW_DIR / "openfreemap_tilejson.json", body)
        report["openfreemap"] = {
            "status": "OK",
            "http": code,
            "layers_count": len(layers),
            "has_building": "building" in layers,
            "sample_layers": layers[:12],
        }
    else:
        report["openfreemap"] = {"status": "FAIL", "http": code, "detail": ctype}

    # 2) Open-Meteo Historical Archive (2015-01-01 s.d. 2026-12-10, pusat Medan)
    om_rain_url = (
        "https://archive-api.open-meteo.com/v1/archive"
        "?latitude=3.595&longitude=98.672"
        "&start_date=2015-01-01&end_date=2026-12-10"
        "&daily=precipitation_sum,rain_sum&timezone=Asia%2FBangkok"
    )
    code, ctype, body = http_get(om_rain_url, timeout=30)
    if code == 200:
        save_bytes(RAW_DIR / "openmeteo_rain_medan.json", body)
        d = json.loads(body.decode("utf-8"))
        days = len(d.get("daily", {}).get("time", []))
        report["openmeteo_archive"] = {"status": "OK", "http": code, "days": days}
    else:
        report["openmeteo_archive"] = {"status": "FAIL", "http": code, "detail": ctype}

    # 3) Open-Meteo Flood API (GloFAS — konteks debit sungai)
    om_flood_url = (
        "https://flood-api.open-meteo.com/v1/flood"
        "?latitude=3.595&longitude=98.672&daily=river_discharge&past_days=30&forecast_days=7"
    )
    code, ctype, body = http_get(om_flood_url, timeout=25)
    if code == 200:
        save_bytes(RAW_DIR / "openmeteo_flood_medan.json", body)
        d = json.loads(body.decode("utf-8"))
        days = len(d.get("daily", {}).get("time", []))
        report["openmeteo_flood"] = {"status": "OK", "http": code, "days": days}
    else:
        report["openmeteo_flood"] = {"status": "FAIL", "http": code, "detail": ctype}

    # 4) cahyadsn/wilayah — kode Kemendagri Kota Medan (12.71.*)
    wilayah_urls = [
        "https://raw.githubusercontent.com/cahyadsn/wilayah/master/db/wilayah.sql",
        "https://raw.githubusercontent.com/cahyadsn/wilayah/main/db/wilayah.sql",
    ]
    medan_codes: dict[str, str] = {}
    wilayah_used = None
    for wurl in wilayah_urls:
        code, ctype, body = http_get(wurl, timeout=30)
        if code == 200 and len(body) > 10000:
            wilayah_used = wurl
            text = body.decode("utf-8", errors="replace")
            for m in re.finditer(r"\('(12\.71(?:\.\d{2}(?:\.\d{4})?)?)'\s*,\s*'([^']+)'\)", text):
                medan_codes[m.group(1)] = m.group(2)
            break
    if medan_codes:
        kec = {k: v for k, v in medan_codes.items() if len(k) == 8}
        kel = {k: v for k, v in medan_codes.items() if len(k) == 13}
        save_bytes(
            RAW_DIR / "wilayah_medan_codes.json",
            json.dumps({"source": wilayah_used, "kecamatan": kec, "kelurahan": kel}, ensure_ascii=False, indent=2).encode("utf-8"),
        )
        report["cahyadsn_wilayah"] = {
            "status": "OK",
            "http": 200,
            "kecamatan_count": len(kec),
            "kelurahan_count": len(kel),
            "sample_kel": list(kel.items())[:3],
        }
    else:
        report["cahyadsn_wilayah"] = {"status": "FAIL", "http": code, "detail": ctype}

    # 5) BMKG Prakiraan Cuaca (sampel 1 kelurahan Medan, pakai kode pertama dari wilayah)
    sample_adm4 = next(iter([k for k in medan_codes if len(k) == 13]), "12.71.01.1001")
    bmkg_url = f"https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4={sample_adm4}"
    code, ctype, body = http_get(bmkg_url, timeout=20)
    if code == 200:
        save_bytes(RAW_DIR / "bmkg_forecast_sample.json", body)
        report["bmkg_forecast"] = {"status": "OK", "http": code, "sample_adm4": sample_adm4, "bytes": len(body)}
    else:
        report["bmkg_forecast"] = {"status": "FAIL", "http": code, "sample_adm4": sample_adm4, "detail": ctype}

    # 6) BMKG Nowcast / CAP RSS (audit 🔶)
    nowcast_candidates = [
        "https://www.bmkg.go.id/alerts/nowcast/id/rss.xml",
        "https://www.bmkg.go.id/alerts/nowcast/id",
        "https://www.bmkg.go.id/cuaca/peringatan-dini-cuaca/12",
    ]
    nc_results = []
    for nu in nowcast_candidates:
        c, ct, b = http_get(nu, timeout=15)
        nc_results.append({"url": nu, "http": c, "bytes": len(b), "ctype": ct[:40]})
        if c == 200 and nu.endswith("rss.xml"):
            save_bytes(RAW_DIR / "bmkg_nowcast_rss.xml", b)
    report["bmkg_nowcast"] = {"candidates": nc_results}

    # 7) Audit sumber 🔶: DIBI BNPB & InaRISK ArcGIS REST
    for name, url, vssl, to in [
        ("dibi_bnpb", "https://dibi.bnpb.go.id/", True, 12),
        ("inarisk_6443", "https://inarisk.bnpb.go.id:6443/arcgis/rest/services/inaRISK?f=pjson", False, 6),
        ("inarisk_web", "https://inarisk.bnpb.go.id/", True, 10),
        ("petabencana_medan", "https://data.petabencana.id/floods?admin=ID-SU", True, 10),
    ]:
        c, ct, b = http_get(url, timeout=to, verify_ssl=vssl)
        report[name] = {"http": c, "bytes": len(b), "ctype": ct[:50]}

    # 8) OSM Overpass — sungai & drainase Medan (pakai overpass.openstreetmap.fr -> fallback)
    overpass_q = (
        '[out:json][timeout:45];'
        '(way["waterway"="river"](3.45,98.56,3.79,98.76);'
        'way["waterway"="canal"](3.45,98.56,3.79,98.76);'
        'way["waterway"="stream"](3.45,98.56,3.79,98.76););'
        'out geom;'
    )
    overpass_data = urllib.parse.urlencode({"data": overpass_q}).encode("utf-8")
    code, ctype, body = 0, "", b""
    for ov_host in (
        "https://overpass.openstreetmap.fr/api/interpreter",
        "https://overpass-api.de/api/interpreter",
    ):
        code, ctype, body = http_get(ov_host, timeout=55, data=overpass_data)
        if code == 200 and body.lstrip().startswith(b"{"):
            break
    if code == 200:
        save_bytes(RAW_DIR / "osm_waterways_medan.json", body)
        d = json.loads(body.decode("utf-8"))
        elems = d.get("elements", [])
        named = sorted({e.get("tags", {}).get("name") for e in elems if e.get("tags", {}).get("name")})
        report["osm_waterways"] = {
            "status": "OK",
            "http": code,
            "elements": len(elems),
            "named_count": len(named),
            "sample_names": [n for n in named if any(k in n.lower() for k in ("deli", "babura", "belawan", "percut", "mati", "sikambing", "putih"))][:10],
        }
    else:
        report["osm_waterways"] = {"status": "FAIL", "http": code, "detail": ctype}

    summary = {"retrieved_at": now_iso, "results": report}
    save_bytes(RAW_DIR / "source_audit.json", json.dumps(summary, ensure_ascii=False, indent=2).encode("utf-8"))
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
