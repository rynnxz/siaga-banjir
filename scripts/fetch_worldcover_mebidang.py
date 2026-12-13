"""Unduh jendela raster ESA WorldCover 10 m (v200/2021, CC BY 4.0) khusus koridor Mebidang
(Medan, Deli Serdang incl. Depan Unimed, Binjai) via Cloud-Optimized GeoTIFF (/vsicurl/)
agar super cepat (~1-2 MB) tanpa mengunduh seluruh tile 3x3 derajat.
"""

from __future__ import annotations

import pathlib
import time
import rasterio
from rasterio.windows import from_bounds

RAW_DIR = pathlib.Path("data/raw")
RAW_DIR.mkdir(parents=True, exist_ok=True)
OUT_MEB_WC = RAW_DIR / "esa_worldcover_10m_mebidang.tif"

COG_URL_N03E096 = (
    "/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/"
    "ESA_WorldCover_10m_2021_v200_N03E096_Map.tif"
)


def main() -> None:
    if OUT_MEB_WC.exists() and OUT_MEB_WC.stat().st_size > 100_000:
        print(f"[SKIP] {OUT_MEB_WC.name} sudah ada ({OUT_MEB_WC.stat().st_size / 1024:.1f} KB)")
        return

    t0 = time.time()
    print("[ESA] Membaca jendela COG 10 m Mebidang (3.15..3.88 N, 98.35..99.00 E)...")
    env_opts = {
        "GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR",
        "CPL_VSIL_CURL_ALLOWED_EXTENSIONS": ".tif",
        "VSI_CACHE": "TRUE",
        "GDAL_HTTP_TIMEOUT": "45",
        "GDAL_HTTP_MAX_RETRY": "3",
    }
    with rasterio.Env(**env_opts):
        with rasterio.open(COG_URL_N03E096) as src:
            # Bbox Medan + Deli Serdang + Binjai di dalam tile N03E096 (max lon 99.0)
            win = from_bounds(98.35, 3.15, 98.999, 3.88, src.transform)
            data = src.read(1, window=win)
            transform = src.window_transform(win)
            profile = src.profile.copy()
            profile.update(
                driver="GTiff",
                height=data.shape[0],
                width=data.shape[1],
                transform=transform,
                compress="deflate",
                tiled=True,
            )
            with rasterio.open(OUT_MEB_WC, "w", **profile) as dst:
                dst.write(data, 1)

    print(
        f"[ESA] Selesai dalam {time.time() - t0:.1f} dtk: {OUT_MEB_WC.name} "
        f"({data.shape[0]}x{data.shape[1]} piksel 10 m, {OUT_MEB_WC.stat().st_size / 1024:.1f} KB)"
    )


if __name__ == "__main__":
    main()
