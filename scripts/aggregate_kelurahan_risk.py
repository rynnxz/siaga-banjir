#!/usr/bin/env python3
"""
aggregate_kelurahan_risk.py — Mengagregasi seluruh 6 fitur hidrologi/satelit
(Copernicus DEM 30 m HAND/TWI/sink + ESA WorldCover 10 m + OSM), prediksi
3 model ML (Hipotesis, LogReg OOF, Random Forest OOF), 296 kejadian banjir
historis terverifikasi, serta statistik curah hujan & hari hujan lebat riil
Open-Meteo (2020-2026) ke unit poligon resmi Kelurahan/Desa & Kecamatan.

Output (public/data/):
- kelurahan_risk_medan.geojson      (151 poligon kelurahan resmi BNPB/Kemendagri)
- kelurahan_risk_mebidang.geojson   (582 poligon kel/desa resmi Medan+Deli Serdang+Binjai)
- kecamatan_risk_sumut.geojson      (419 poligon kecamatan 33/33 Kab/Kota Sumut)
"""

from __future__ import annotations

import csv
import json
import math
import re
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path
from typing import Any

from shapely.geometry import Point, shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
RAW_DIR = DATA_DIR / "raw"
PUBLIC_DATA = ROOT / "public" / "data"

UA = "PetaBanjirMedan/1.0 (Academic Competition Non-Commercial)"
RAIN_CACHE = RAW_DIR / "openmeteo_sumut_rain_stats_2020_2026.json"


def compact(s: str) -> str:
    s = re.sub(r"([a-z])([A-Z])", r"\1 \2", (s or "").strip())
    s = re.sub(r"^(kecamatan|kec\.|kelurahan|kel\.|desa|ds\.)\s+", "", s.lower())
    s = re.sub(r"\bsungai\b", "sei", s)
    s = re.sub(r"\bkuala\b", "kwala", s)
    return re.sub(r"[^a-z0-9]+", "", s)


def fetch_openmeteo_sumut_rain_stats() -> list[dict[str, float]]:
    """Tarik statistik curah hujan riil 2020-2026 (CC BY 4.0) dari Open-Meteo Archive
    untuk 33 centroid Kab/Kota Sumut + 6 titik sub-koridor Mebidang dalam 1 batch."""
    if RAIN_CACHE.exists() and RAIN_CACHE.stat().st_size > 500:
        return json.loads(RAIN_CACHE.read_text(encoding="utf-8"))

    kabs = json.loads((DATA_DIR / "sumut_kabkota.geojson").read_text(encoding="utf-8"))["features"]
    stations: list[tuple[str, float, float]] = [
        (f["properties"]["code"], float(f["properties"]["centroid_lat"]), float(f["properties"]["centroid_lon"]))
        for f in kabs
    ]
    # Tambah titik gradien hujan Mebidang (pesisir Belawan -> pusat Medan -> Unimed -> hulu Sibolangit)
    stations.extend(
        [
            ("meb-belawan", 3.775, 98.685),
            ("meb-unimed", 3.609, 98.717),
            ("meb-aur", 3.582, 98.681),
            ("meb-johor", 3.525, 98.670),
            ("meb-tanjungmorawa", 3.524, 98.786),
            ("meb-sibolangit", 3.310, 98.580),
        ]
    )

    lats = ",".join(f"{lat:.4f}" for _, lat, _ in stations)
    lons = ",".join(f"{lon:.4f}" for _, _, lon in stations)
    params = urllib.parse.urlencode(
        {
            "latitude": lats,
            "longitude": lons,
            "start_date": "2020-01-01",
            "end_date": "2026-12-01",
            "daily": "precipitation_sum",
            "timezone": "Asia/Jakarta",
        }
    )
    url = f"https://archive-api.open-meteo.com/v1/archive?{params}"
    print(f"Fetching Open-Meteo 2020-2026 daily rain archive for {len(stations)} Sumut stations...")
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=45) as resp:
        payload = json.loads(resp.read().decode("utf-8"))

    items = payload if isinstance(payload, list) else [payload]
    stats: list[dict[str, float]] = []
    years_span = 6.92  # 2020-01-01 .. 2026-12-01

    for (sid, lat, lon), entry in zip(stations, items):
        vals = [float(v) for v in (entry.get("daily", {}).get("precipitation_sum") or []) if v is not None]
        if not vals:
            continue
        vals_sorted = sorted(vals)
        p95 = vals_sorted[min(len(vals_sorted) - 1, int(len(vals_sorted) * 0.95))]
        annual_mm = sum(vals) / years_span
        heavy_days_yr = sum(1 for v in vals if v >= 20.0) / years_span
        extreme_days_yr = sum(1 for v in vals if v >= 50.0) / years_span
        stats.append(
            {
                "id": sid,
                "lat": round(lat, 4),
                "lon": round(lon, 4),
                "rain_annual_mm": round(annual_mm, 1),
                "rain_p95_mm": round(p95, 1),
                "heavy_rain_days_yr": round(heavy_days_yr, 1),
                "extreme_rain_days_yr": round(extreme_days_yr, 1),
            }
        )

    RAIN_CACHE.write_text(json.dumps(stats, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Cached {len(stats)} Open-Meteo Sumut rain stations -> {RAIN_CACHE.name}")
    return stats


def interpolate_rain(lon: float, lat: float, stations: list[dict[str, float]]) -> dict[str, float]:
    # Inverse-distance weighting (k=4 terdekat)
    dists = []
    for st in stations:
        d2 = (lon - st["lon"]) ** 2 + (lat - st["lat"]) ** 2
        dists.append((d2, st))
    dists.sort(key=lambda x: x[0])
    top = dists[:4]
    if top[0][0] < 1e-8:
        st = top[0][1]
        return {
            "rain_annual_mm": st["rain_annual_mm"],
            "rain_p95_mm": st["rain_p95_mm"],
            "heavy_rain_days_yr": st["heavy_rain_days_yr"],
            "extreme_rain_days_yr": st["extreme_rain_days_yr"],
        }
    wsum = 0.0
    acc = {"rain_annual_mm": 0.0, "rain_p95_mm": 0.0, "heavy_rain_days_yr": 0.0, "extreme_rain_days_yr": 0.0}
    for d2, st in top:
        w = 1.0 / (d2 + 1e-6)
        wsum += w
        for k in acc:
            acc[k] += w * st[k]
    return {k: round(v / wsum, 1) for k, v in acc.items()}


def load_event_counts() -> tuple[Counter, Counter, Counter, list[tuple[Point, str]]]:
    medan_rows = list(csv.DictReader((DATA_DIR / "flood_events_geocoded.csv").open(encoding="utf-8")))
    sumut_rows = list(csv.DictReader((DATA_DIR / "sumut_flood_events.csv").open(encoding="utf-8")))

    by_kel_code: Counter = Counter()
    by_kec_code: Counter = Counter()
    by_kab_kec_name: Counter = Counter()
    event_pts: list[tuple[Point, str]] = []

    for r in medan_rows:
        kc = r.get("kelurahan_code", "").strip()
        kcc = r.get("kecamatan_code", "").strip()
        if kc:
            by_kel_code[kc] += 1
        if kcc:
            by_kec_code[kcc] += 1
        if r.get("lon") and r.get("lat"):
            event_pts.append((Point(float(r["lon"]), float(r["lat"])), r["event_date"]))

    for r in sumut_rows:
        area_code = r.get("kecamatan_code", "").strip()
        kab_c = r.get("kabkota_code", "").strip()
        if len(area_code) == 13:
            by_kel_code[area_code] += 1
            by_kec_code[area_code[:8]] += 1
        elif len(area_code) == 8:
            by_kec_code[area_code] += 1
        kec_raw = r.get("kecamatan_name", "").split("(")[0].strip()
        if kab_c and kec_raw:
            by_kab_kec_name[(kab_c, compact(kec_raw))] += 1
        if r.get("lon") and r.get("lat"):
            event_pts.append((Point(float(r["lon"]), float(r["lat"])), r["event_date"]))

    return by_kel_code, by_kec_code, by_kab_kec_name, event_pts


def freq_tier(ev_cnt: int) -> str:
    if ev_cnt >= 3:
        return "sering"
    if ev_cnt == 2:
        return "berulang"
    if ev_cnt == 1:
        return "pernah"
    return "nihil"


def aggregate_scope(
    boundaries: list[dict[str, Any]],
    h3_geojson_path: Path,
    stations: list[dict[str, float]],
    by_kel_code: Counter,
    by_kec_code: Counter,
    by_kab_kec_name: Counter,
    event_pts: list[tuple[Point, str]],
    out_path: Path,
    scope_name: str,
) -> None:
    h3_fc = json.loads(h3_geojson_path.read_text(encoding="utf-8"))
    h3_props: list[dict[str, Any]] = []
    h3_pts: list[Point] = []
    for f in h3_fc["features"]:
        g = shape(f["geometry"])
        h3_pts.append(g.representative_point())
        h3_props.append(f["properties"])

    tree = STRtree(h3_pts)
    ev_tree = STRtree([pt for pt, _ in event_pts])

    out_features: list[dict[str, Any]] = []
    sering_count = 0

    for bf in boundaries:
        bp = dict(bf["properties"])
        poly = shape(bf["geometry"])
        if not poly.is_valid:
            poly = poly.buffer(0)

        # Cari seluruh sel H3 di dalam poligon; jika kelurahan sangat kecil, pakai 1-3 H3 terdekat
        cand_idxs = tree.query(poly)
        inside = [h3_props[i] for i in cand_idxs if poly.covers(h3_pts[i])]
        if not inside:
            nearest_idx = int(tree.nearest(poly.representative_point()))
            inside = [h3_props[nearest_idx]]

        def avg(key: str, default: float = 0.0) -> float:
            vals = [float(c[key]) for c in inside if c.get(key) is not None]
            return sum(vals) / len(vals) if vals else default

        def p85(key: str, default: float = 0.0) -> float:
            vals = sorted(float(c[key]) for c in inside if c.get(key) is not None)
            if not vals:
                return default
            return vals[min(len(vals) - 1, int(len(vals) * 0.85))]

        # Hitung kejadian banjir riil pada poligon ini (prioritas kode Kemendagri -> point-in-polygon)
        unit_id = bp["unit_id"]
        if bp["unit_level"] == "kelurahan":
            ev_cnt = int(by_kel_code.get(unit_id, 0))
            if ev_cnt == 0:
                pt_idxs = ev_tree.query(poly)
                ev_dates = {event_pts[i][1] for i in pt_idxs if poly.covers(event_pts[i][0])}
                ev_cnt = len(ev_dates)
        else:
            ev_cnt = int(by_kec_code.get(unit_id, 0))
            if ev_cnt == 0:
                ev_cnt = int(by_kab_kec_name.get((bp["kab_code"], compact(bp["kec"])), 0))
            if ev_cnt == 0:
                pt_idxs = ev_tree.query(poly)
                ev_dates = {event_pts[i][1] for i in pt_idxs if poly.covers(event_pts[i][0])}
                ev_cnt = len(ev_dates)

        # Gabungkan skor agregasi (65% rata-rata + 35% persentil-85 puncak rawan) + dorongan riwayat baru
        mean_score = avg("score", 25.0)
        peak_score = p85("score", mean_score)
        base_score = 0.65 * mean_score + 0.35 * peak_score
        # Sinkronkan riwayat 296 kejadian terbaru ke skor kelurahan secara transparan
        hist_boost = min(1.0, math.log1p(ev_cnt) / math.log1p(8))
        f_hst = max(avg("f_hst", 0.0), hist_boost)
        static_01 = avg("static", 0.4)
        score_100 = round(min(100.0, max(5.0, 0.6 * (static_01 * 100.0) + 0.4 * (f_hst * 100.0) * 0.55 + base_score * 0.45)), 1)
        # Jaga agar kelurahan rawan historis >=3 kejadian tetap terbaca tinggi
        if ev_cnt >= 3:
            score_100 = round(max(score_100, min(96.0, 58.0 + ev_cnt * 4.5)), 1)

        # Kategori dominan dari sel H3 di dalam poligon
        cats = Counter(str(c.get("cat") or "sungai") for c in inside)
        dom_cat = cats.most_common(1)[0][0]
        # Khusus koridor Unimed / Medan Estate & Laut Dendang -> urban drainase
        if unit_id in ("12.07.26.2015", "12.07.26.2005"):
            dom_cat = "urban"

        rain = interpolate_rain(bp["centroid_lon"], bp["centroid_lat"], stations)
        tier = freq_tier(ev_cnt)
        is_hotspot = ev_cnt >= 3 or (ev_cnt >= 2 and score_100 >= 65.0)
        if tier == "sering":
            sering_count += 1

        # Kontribusi 7 faktor konsisten terhadap score_100 (dijumlahkan tepat di ScoreExplanationSheet)
        f_low = round(avg("f_low", 0.4), 3)
        f_riv = round(avg("f_riv", 0.4), 3)
        f_twi = round(avg("f_twi", 0.4), 3)
        f_imp = round(avg("f_imp", 0.4), 3)
        f_urb = round(avg("f_urb", 0.4), 3)
        f_flt = round(avg("f_flt", 0.4), 3)
        f_hst_r = round(f_hst, 3)

        raw_w = [
            f_low * 18.9,
            f_riv * 13.7,
            f_twi * 10.3,
            f_imp * 8.6,
            f_urb * 4.3,
            f_flt * 4.3,
            f_hst_r * 40.0,
        ]
        raw_sum = sum(raw_w) or 1.0
        scale_c = score_100 / raw_sum
        contribs = [round(v * scale_c, 1) for v in raw_w]

        # Normalisasi indeks intensitas hujan 0..1 untuk visual blok 3D curah hujan
        rain_idx = round(min(1.0, max(0.1, (rain["heavy_rain_days_yr"] - 18.0) / 55.0)), 3)

        props = {
            "h3": unit_id,  # kompatibel penuh dengan filter/seleksi map & AI Analis
            "unit_id": unit_id,
            "unit_level": bp["unit_level"],
            "kab_code": bp["kab_code"],
            "kab": bp["kab"],
            "kec_code": bp["kec_code"],
            "kec": bp["kec"],
            "kel_code": bp["kel_code"],
            "kel": bp["kel"],
            "adm4": bp["adm4"],
            "area_km2": bp["area_km2"],
            "centroid_lon": bp["centroid_lon"],
            "centroid_lat": bp["centroid_lat"],
            "h3_count": len(inside),
            "cat": dom_cat,
            "score": score_100,
            "static": round(static_01, 3),
            "history": f_hst_r,
            "s_lr": round(avg("s_lr", score_100), 1),
            "s_rf": round(avg("s_rf", score_100), 1),
            "elev_m": round(avg("elev_m", 20.0), 1),
            "hand_m": round(avg("hand_m", 4.0), 1),
            "dist_m": int(round(avg("dist_m", 1000.0))),
            "slope": round(avg("slope", 1.5), 1),
            "twi": round(avg("twi", 7.8), 1),
            "sink_m": round(avg("sink_m", 0.2), 2),
            "built_pct": round(avg("built_pct", 35.0), 1),
            "green_pct": round(avg("green_pct", 30.0), 1),
            "f_low": f_low,
            "f_riv": f_riv,
            "f_twi": f_twi,
            "f_imp": f_imp,
            "f_urb": f_urb,
            "f_flt": f_flt,
            "f_hst": f_hst_r,
            "c_low": contribs[0],
            "c_riv": contribs[1],
            "c_twi": contribs[2],
            "c_imp": contribs[3],
            "c_urb": contribs[4],
            "c_flt": contribs[5],
            "c_hst": contribs[6],
            "ev_cnt": ev_cnt,
            "freq_tier": tier,
            "is_hotspot": is_hotspot,
            "rain_annual_mm": rain["rain_annual_mm"],
            "rain_p95_mm": rain["rain_p95_mm"],
            "heavy_rain_days_yr": rain["heavy_rain_days_yr"],
            "extreme_rain_days_yr": rain["extreme_rain_days_yr"],
            "rain_idx": rain_idx,
            # Kedalaman dasar proporsional curah hujan & risiko untuk mode 3D "Curah Hujan & Risiko"
            "rain_block_m": round(0.15 + 0.95 * (0.55 * (score_100 / 100.0) + 0.45 * rain_idx), 2),
            "freq_block_m": round(min(2.2, 0.1 + ev_cnt * 0.24), 2) if ev_cnt > 0 else 0.06,
        }

        out_features.append({"type": "Feature", "properties": props, "geometry": bf["geometry"]})

    fc = {"type": "FeatureCollection", "features": out_features}
    out_path.write_text(json.dumps(fc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    top5 = sorted(out_features, key=lambda x: (-x["properties"]["ev_cnt"], -x["properties"]["score"]))[:5]
    print(
        f"[{scope_name}] Wrote {len(out_features)} polygons -> {out_path.relative_to(ROOT)} "
        f"({out_path.stat().st_size / 1024:.1f} KB | sering>=3: {sering_count})"
    )
    for t in top5:
        p = t["properties"]
        print(
            f"  - {p['kel']} ({p['kec']}, {p['kab']}): score={p['score']} | ev={p['ev_cnt']} ({p['freq_tier']}) "
            f"| rain={p['rain_annual_mm']}mm/thn ({p['heavy_rain_days_yr']} hr lebat) | area={p['area_km2']}km2"
        )


def main() -> None:
    meb_all = json.loads((RAW_DIR / "bnpb_batas_desa_mebidang.geojson").read_text(encoding="utf-8"))["features"]
    medan_only = [f for f in meb_all if f["properties"]["kab_code"] == "12.71"]
    sumut_kec = json.loads((RAW_DIR / "sumut_kecamatan_boundaries.geojson").read_text(encoding="utf-8"))["features"]

    stations = fetch_openmeteo_sumut_rain_stats()
    by_kel_code, by_kec_code, by_kab_kec_name, event_pts = load_event_counts()

    aggregate_scope(
        medan_only,
        PUBLIC_DATA / "h3_scores_medan.geojson",
        stations,
        by_kel_code,
        by_kec_code,
        by_kab_kec_name,
        event_pts,
        PUBLIC_DATA / "kelurahan_risk_medan.geojson",
        "Medan 151 Kel",
    )
    aggregate_scope(
        meb_all,
        PUBLIC_DATA / "h3_scores_mebidang.geojson",
        stations,
        by_kel_code,
        by_kec_code,
        by_kab_kec_name,
        event_pts,
        PUBLIC_DATA / "kelurahan_risk_mebidang.geojson",
        "Mebidang 582 Kel/Desa",
    )
    aggregate_scope(
        sumut_kec,
        PUBLIC_DATA / "h3_scores_sumut.geojson",
        stations,
        by_kel_code,
        by_kec_code,
        by_kab_kec_name,
        event_pts,
        PUBLIC_DATA / "kecamatan_risk_sumut.geojson",
        "Sumut 419 Kec",
    )


if __name__ == "__main__":
    main()
