#!/usr/bin/env python3
"""
seed_flood_events.py — UPSERT idempoten ke Supabase PostgREST untuk:
  1) sources (data/sources.csv)
  2) admin_areas (data/admin_areas.geojson — kecamatan dulu, lalu kelurahan)
  3) flood_events (data/flood_events_geocoded.csv)
  4) Refresh materialized view flood_incidents

Membaca SUPABASE_URL & SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY dari .env.local
tanpa pernah mencetak nilai rahasia.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"


def load_env_local() -> dict[str, str]:
    env: dict[str, str] = dict(os.environ)
    env_file = ROOT / ".env.local"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.split("#", 1)[0].strip().strip('"').strip("'")
            if k and k not in env:
                env[k] = v
    return env


def build_headers(secret_key: str, prefer: str | None = None) -> dict[str, str]:
    headers = {
        "apikey": secret_key,
        "Content-Type": "application/json",
    }
    # Legacy service_role JWT memakai Authorization: Bearer; kunci baru sb_secret_* cukup header apikey.
    if secret_key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {secret_key}"
    if prefer:
        headers["Prefer"] = prefer
    return headers


def postgrest_request(
    base_url: str,
    secret_key: str,
    path: str,
    method: str = "GET",
    payload: object | None = None,
    prefer: str | None = None,
) -> object:
    url = f"{base_url.rstrip('/')}{path}"
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers=build_headers(secret_key, prefer=prefer),
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            raw = resp.read()
            if not raw:
                return None
            return json.loads(raw.decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")[:300]
        raise RuntimeError(f"HTTP {e.code} on {path}: {err_body}") from e


def to_int_or_none(v: str | None) -> int | None:
    s = (v or "").strip()
    return int(s) if s else None


def chunked(items: list[dict], size: int = 50):
    for i in range(0, len(items), size):
        yield items[i : i + size]


def multipolygon_to_ewkt(geom: dict | None) -> str | None:
    if not geom:
        return None
    gtype = geom.get("type")
    coords = geom.get("coordinates")
    if not coords:
        return None
    if gtype == "Polygon":
        polys = [coords]
    elif gtype == "MultiPolygon":
        polys = coords
    else:
        return None
    poly_strs = []
    for poly in polys:
        ring_strs = []
        for ring in poly:
            pts = ", ".join(f"{p[0]} {p[1]}" for p in ring)
            ring_strs.append(f"({pts})")
        poly_strs.append("(" + ", ".join(ring_strs) + ")")
    return "SRID=4326;MULTIPOLYGON(" + ", ".join(poly_strs) + ")"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="Validasi berkas lokal tanpa mengirim ke Supabase")
    args = parser.parse_args()

    sources_rows = list(csv.DictReader((DATA_DIR / "sources.csv").open("r", encoding="utf-8")))
    admin_gj = json.loads((DATA_DIR / "admin_areas.geojson").read_text(encoding="utf-8"))
    events_path = DATA_DIR / "flood_events_geocoded.csv"
    if not events_path.exists():
        raise FileNotFoundError("data/flood_events_geocoded.csv belum ada. Jalankan scripts/geocode_flood_events.py dulu.")
    events_rows = list(csv.DictReader(events_path.open("r", encoding="utf-8")))

    kec_payload = []
    kel_payload = []
    for feat in admin_gj.get("features", []):
        p = feat["properties"]
        cxy = p.get("centroid")
        row = {
            "code": p["code"],
            "name": p["name"],
            "level": p["level"],
            "parent_code": p.get("parent_code"),
            "geom": multipolygon_to_ewkt(feat.get("geometry")),
            "centroid": f"SRID=4326;POINT({cxy[0]} {cxy[1]})" if cxy else None,
        }
        if p["level"] == "kecamatan":
            kec_payload.append(row)
        else:
            kel_payload.append(row)

    if args.dry_run:
        print(
            f"[DRY-RUN] Siap seed -> sources={len(sources_rows)}, "
            f"admin_areas={len(kec_payload)} kec + {len(kel_payload)} kel, "
            f"flood_events={len(events_rows)}"
        )
        for sample in events_rows[:5]:
            print(
                f"  - {sample['event_date']} | {sample['kelurahan_code'] or sample['kecamatan_code']} "
                f"| {sample['cause']} | conf={sample['confidence']} | {sample['source_slug']}"
            )
        return

    env = load_env_local()
    base_url = env.get("SUPABASE_URL") or env.get("NEXT_PUBLIC_SUPABASE_URL")
    secret_key = env.get("SUPABASE_SECRET_KEY") or env.get("SUPABASE_SERVICE_ROLE_KEY")
    if not base_url or not secret_key:
        raise RuntimeError("SUPABASE_URL atau SUPABASE_SECRET_KEY belum tersedia di .env.local.")

    # 1) UPSERT sources
    postgrest_request(
        base_url,
        secret_key,
        "/rest/v1/sources?on_conflict=slug",
        method="POST",
        payload=sources_rows,
        prefer="resolution=merge-duplicates,return=minimal",
    )
    fetched_sources = postgrest_request(base_url, secret_key, "/rest/v1/sources?select=id,slug")
    slug_to_id = {s["slug"]: s["id"] for s in fetched_sources}

    # 2) UPSERT admin_areas (kecamatan dulu, baru kelurahan agar FK parent_code valid)
    for batch in chunked(kec_payload, 25):
        postgrest_request(
            base_url,
            secret_key,
            "/rest/v1/admin_areas?on_conflict=code",
            method="POST",
            payload=batch,
            prefer="resolution=merge-duplicates,return=minimal",
        )
    for batch in chunked(kel_payload, 25):
        postgrest_request(
            base_url,
            secret_key,
            "/rest/v1/admin_areas?on_conflict=code",
            method="POST",
            payload=batch,
            prefer="resolution=merge-duplicates,return=minimal",
        )

    # 3) UPSERT flood_events
    ev_payload = []
    for r in events_rows:
        lon, lat = r.get("lon", "").strip(), r.get("lat", "").strip()
        ev_payload.append({
            "external_key": r["external_key"],
            "event_date": r["event_date"],
            "kecamatan_code": r["kecamatan_code"] or None,
            "kelurahan_code": r["kelurahan_code"] or None,
            "location_label": r["location_label"] or None,
            "geom": f"SRID=4326;POINT({lon} {lat})" if (lon and lat) else None,
            "cause": r["cause"] or None,
            "houses_affected": to_int_or_none(r.get("houses_affected")),
            "kk_affected": to_int_or_none(r.get("kk_affected")),
            "people_affected": to_int_or_none(r.get("people_affected")),
            "deaths": to_int_or_none(r.get("deaths")),
            "confidence": int(r.get("confidence") or 2),
            "source_id": slug_to_id.get(r.get("source_slug", "")),
            "source_url": r.get("source_url") or None,
            "notes": r.get("notes") or None,
        })

    for batch in chunked(ev_payload, 50):
        postgrest_request(
            base_url,
            secret_key,
            "/rest/v1/flood_events?on_conflict=external_key",
            method="POST",
            payload=batch,
            prefer="resolution=merge-duplicates,return=minimal",
        )

    # 4) Refresh materialized view flood_incidents
    postgrest_request(base_url, secret_key, "/rest/v1/rpc/refresh_flood_incidents", method="POST", payload={})

    # Ringkasan: hanya jumlah baris & 5 contoh
    print(
        f"Seed selesai -> sources={len(slug_to_id)}, "
        f"admin_areas={len(kec_payload) + len(kel_payload)}, "
        f"flood_events={len(ev_payload)}"
    )
    sample_events = postgrest_request(
        base_url,
        secret_key,
        "/rest/v1/flood_events?select=event_date,kecamatan_code,kelurahan_code,cause,confidence&order=event_date.desc&limit=5",
    )
    for row in sample_events:
        print("  -", row)


if __name__ == "__main__":
    main()
