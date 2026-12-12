import { NextResponse } from "next/server";
import { getHistoryAnalytics } from "@/lib/server/historyData";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const data = await getHistoryAnalytics({
      year: searchParams.get("year") ?? "all",
      kabkota: searchParams.get("kabkota") ?? "all",
      kecamatan: searchParams.get("kecamatan") ?? "all",
      kelurahan: searchParams.get("kelurahan") ?? "all",
      cause: searchParams.get("cause") ?? "all",
      source: searchParams.get("source") ?? "all",
    });

    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat data riwayat banjir." },
      { status: 500 }
    );
  }
}
