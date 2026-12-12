#!/usr/bin/env python3
"""
geocode_flood_events.py — Mencocokkan data/flood_events.csv ke kode wilayah
Kemendagri & centroid dari data/admin_areas.geojson, lalu menulis
data/flood_events_geocoded.csv secara deterministik (idempoten).
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"


def norm_name(s: str) -> str:
    s = (s or "").lower().strip()
    s = re.sub(r"^(kecamatan|kec\.|kelurahan|kel\.|desa)\s+", "", s)
    s = re.sub(r"\bsungai\b", "sei", s)
    s = re.sub(r"\bkuala\b", "kwala", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    aliases = {
        "pangkalan mansyur": "pangkalan mansur",
        "titi rantai": "titi rante",
        "kampung aur": "aur",
        "sei kambing b": "sei sikambing b",
    }
    return aliases.get(s, s)


def make_external_key(event_date: str, kel_code: str, kec_code: str, source_url: str) -> str:
    raw = f"{event_date}|{kel_code}|{kec_code}|{source_url.strip()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def main() -> None:
    admin_path = DATA_DIR / "admin_areas.geojson"
    events_path = DATA_DIR / "flood_events.csv"
    out_path = DATA_DIR / "flood_events_geocoded.csv"

    if not admin_path.exists():
        raise FileNotFoundError(f"Tidak ditemukan: {admin_path}. Jalankan fetch_medan_osm.py dulu.")

    gj = json.loads(admin_path.read_text(encoding="utf-8"))
    kec_by_norm: dict[str, dict] = {}
    kel_by_parent_norm: dict[tuple[str, str], dict] = {}
    kel_by_norm: dict[str, list[dict]] = {}

    for feat in gj.get("features", []):
        props = feat.get("properties", {})
        lvl = props.get("level")
        nn = norm_name(props.get("name", ""))
        if lvl == "kecamatan":
            kec_by_norm[nn] = props
        elif lvl == "kelurahan":
            pcode = props.get("parent_code") or ""
            kel_by_parent_norm[(pcode, nn)] = props
            kel_by_norm.setdefault(nn, []).append(props)

    rows_out: list[dict] = []
    unmatched = 0

    with events_path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            kec_nn = norm_name(row.get("kecamatan_name", ""))
            if not kec_nn.startswith("medan ") and ("medan " + kec_nn) in kec_by_norm:
                kec_nn = "medan " + kec_nn
            kec = kec_by_norm.get(kec_nn)
            kec_code = kec["code"] if kec else ""

            kel_nn = norm_name(row.get("kelurahan_name", ""))
            kel = kel_by_parent_norm.get((kec_code, kel_nn)) if (kec_code and kel_nn) else None
            if not kel and kel_nn:
                cands = kel_by_norm.get(kel_nn, [])
                if len(cands) == 1:
                    kel = cands[0]
                    if not kec_code:
                        kec_code = kel.get("parent_code") or ""
                elif kec_code:
                    # Fuzzy compact match dalam kecamatan yang sama
                    compact = kel_nn.replace(" ", "")
                    for (pc, kn), val in kel_by_parent_norm.items():
                        if pc == kec_code and kn.replace(" ", "") == compact:
                            kel = val
                            break

            kel_code = kel["code"] if kel else ""
            centroid = (kel or kec or {}).get("centroid")
            if not kec_code:
                unmatched += 1

            lon = f"{centroid[0]:.6f}" if centroid else ""
            lat = f"{centroid[1]:.6f}" if centroid else ""
            ext_key = make_external_key(
                row["event_date"].strip(),
                kel_code,
                kec_code,
                row.get("source_url", ""),
            )

            out_row = {
                "external_key": ext_key,
                "event_date": row["event_date"].strip(),
                "kecamatan_code": kec_code,
                "kelurahan_code": kel_code,
                "location_label": row.get("location_label", "").strip(),
                "lon": lon,
                "lat": lat,
                "cause": row.get("cause", "").strip(),
                "houses_affected": row.get("houses_affected", "").strip(),
                "kk_affected": row.get("kk_affected", "").strip(),
                "people_affected": row.get("people_affected", "").strip(),
                "deaths": row.get("deaths", "").strip(),
                "confidence": row.get("confidence", "2").strip(),
                "source_slug": row.get("source_slug", "").strip(),
                "source_url": row.get("source_url", "").strip(),
                "notes": row.get("notes", "").strip(),
            }
            rows_out.append(out_row)

    fieldnames = list(rows_out[0].keys()) if rows_out else []
    with out_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows_out)

    unique_incidents = {
        (r["kelurahan_code"] or r["kecamatan_code"], r["event_date"]) for r in rows_out
    }
    print(
        f"Geocoded {len(rows_out)} rows -> {out_path.name} "
        f"(unmatched={unmatched}, unique_incidents={len(unique_incidents)})"
    )
    for sample in rows_out[:5]:
        print(
            f"  - {sample['event_date']} | {sample['kecamatan_code']} / {sample['kelurahan_code']} "
            f"| ({sample['lon']}, {sample['lat']}) | {sample['location_label']}"
        )


if __name__ == "__main__":
    main()
