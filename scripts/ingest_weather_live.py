"""
F4-04: Job otomatisasi pengambilan cuaca BMKG, Nowcast RSS, dan hujan Open-Meteo,
auto-expire laporan >24 jam, serta pembaruan skor H3 live untuk GitHub Actions cron.

Tidak pernah mencetak nilai rahasia (SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY).
Mendukung --dry-run untuk verifikasi lokal aman tanpa menulis DB.
"""

from __future__ import annotations

import argparse
import json
import os
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

KEY_ADM4_CODES = [
    "12.71.15.1001",  # Aur (Medan Maimun)
    "12.71.15.1005",  # Sei Mati (Medan Maimun)
    "12.71.11.1001",  # Gedung Johor (Medan Johor)
    "12.71.08.1001",  # Belawan I (Medan Belawan)
    "12.71.07.1001",  # Beringin / Sunggal (Medan Sunggal)
]


def fetch_json(url: str, timeout: int = 15) -> Any:
    req = urllib.request.Request(url, headers={"User-Agent": "PetaBanjirMedan-Cron/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_text(url: str, timeout: int = 15) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "PetaBanjirMedan-Cron/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8")


def supabase_post(path: str, payload: Any, prefer: str | None = None) -> int:
    url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SECRET_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not url or not key:
        return 0
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer
    req = urllib.request.Request(
        f"{url}{path}",
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers=headers,
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return int(resp.status)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--task",
        choices=["all", "nowcast", "openmeteo", "bmkg", "expire"],
        default="all",
    )
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()
    has_creds = bool(
        os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
        and (os.environ.get("SUPABASE_SECRET_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE_KEY"))
    )

    if args.task in ("all", "nowcast"):
        xml = fetch_text("https://www.bmkg.go.id/alerts/nowcast/id/rss.xml")
        item_count = xml.count("<item>")
        print(f"[CRON] BMKG Nowcast RSS diambil ({item_count} item nasional).")
        if not args.dry_run and has_creds:
            supabase_post(
                "/rest/v1/weather_cache?on_conflict=cache_key",
                [
                    {
                        "cache_key": "bmkg:nowcast:id",
                        "source": "bmkg-nowcast",
                        "payload": {"xml": xml},
                        "fetched_at": now_iso,
                        "expires_at": (now + timedelta(minutes=20)).isoformat(),
                    }
                ],
                prefer="resolution=merge-duplicates,return=minimal",
            )

    if args.task in ("all", "openmeteo"):
        try:
            om = fetch_json(
                "https://api.open-meteo.com/v1/forecast?latitude=3.5839&longitude=98.6847"
                "&hourly=precipitation,temperature_2m&forecast_days=3&timezone=Asia%2FBangkok"
            )
            hourly = om.get("hourly", {})
            times = hourly.get("time", [])[:24]
            precips = hourly.get("precipitation", [])[:24]
            temps = hourly.get("temperature_2m", [])[:24]
            rows = [
                {
                    "ts": f"{times[i]}:00+07:00",
                    "kelurahan_code": "12.71.15.1001",
                    "mm": float(precips[i]) if i < len(precips) and precips[i] is not None else 0.0,
                    "temp_c": float(temps[i]) if i < len(temps) and temps[i] is not None else None,
                    "weather_desc": "Open-Meteo hourly forecast",
                    "source": "open-meteo",
                    "fetched_at": now_iso,
                }
                for i in range(len(times))
            ]
            print(f"[CRON] Open-Meteo diambil ({len(rows)} slot per jam 24 jam ke depan).")
            if not args.dry_run and has_creds and rows:
                supabase_post(
                    "/rest/v1/rainfall_obs?on_conflict=ts,kelurahan_code,source",
                    rows,
                    prefer="resolution=merge-duplicates,return=minimal",
                )
        except Exception as err:
            print(f"[CRON] Peringatan Open-Meteo dilewati sementara: {err}")

    if args.task in ("all", "bmkg"):
        ok_count = 0
        for code in KEY_ADM4_CODES:
            try:
                raw = fetch_json(f"https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4={code}")
                ok_count += 1
                if not args.dry_run and has_creds:
                    supabase_post(
                        "/rest/v1/weather_cache?on_conflict=cache_key",
                        [
                            {
                                "cache_key": f"bmkg:forecast:{code}",
                                "source": "bmkg-forecast",
                                "payload": raw,
                                "fetched_at": now_iso,
                                "expires_at": (now + timedelta(hours=3)).isoformat(),
                            }
                        ],
                        prefer="resolution=merge-duplicates,return=minimal",
                    )
            except Exception as err:
                print(f"[CRON] Peringatan BMKG {code}: {err}")
        print(f"[CRON] BMKG prakiraan adm4 selesai ({ok_count}/{len(KEY_ADM4_CODES)} kelurahan kunci).")

    if args.task in ("all", "expire"):
        if args.dry_run:
            print("[CRON] --dry-run: simulasi pemanggilan RPC expire_old_reports().")
        elif has_creds:
            status = supabase_post("/rest/v1/rpc/expire_old_reports", {})
            print(f"[CRON] RPC expire_old_reports selesai (HTTP {status}).")
        else:
            print("[CRON] Lewati RPC expire_old_reports (kredensial Supabase tidak diset).")

    out_stamp = Path(__file__).resolve().parent.parent / "data" / "raw" / "last_cron_check.json"
    out_stamp.parent.mkdir(parents=True, exist_ok=True)
    out_stamp.write_text(
        json.dumps({"checked_at": now_iso, "task": args.task, "dry_run": args.dry_run}, indent=2),
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
