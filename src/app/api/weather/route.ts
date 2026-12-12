import { NextRequest, NextResponse } from "next/server";
import {
  getNowcastSummary,
  getWeatherPayload,
  isValidAdm4Code,
} from "@/lib/server/weatherData";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const isSummary = params.get("summary") === "1";

  try {
    if (isSummary) {
      const summary = await getNowcastSummary();
      return NextResponse.json(summary, {
        headers: {
          "Cache-Control": "public, s-maxage=900, stale-while-revalidate=300",
        },
      });
    }

    const adm4Param = params.get("adm4") ?? undefined;
    if (adm4Param && !isValidAdm4Code(adm4Param)) {
      return NextResponse.json(
        {
          error:
            "Kode kelurahan adm4 tidak valid. Gunakan format Kemendagri Sumatera Utara (contoh: 12.71.15.1001).",
        },
        { status: 400 },
      );
    }

    const payload = await getWeatherPayload(adm4Param);
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, s-maxage=10800, stale-while-revalidate=600",
      },
    });
  } catch (err) {
    console.error("[GET /api/weather] gagal:", err);
    return NextResponse.json(
      { error: "Gagal memuat prakiraan cuaca BMKG. Coba muat ulang beberapa saat lagi." },
      { status: 502 },
    );
  }
}
