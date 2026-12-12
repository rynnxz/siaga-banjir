import { NextResponse } from "next/server";
import { getLiveScoreContext } from "@/lib/server/scoresData";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const context = await getLiveScoreContext();
    return NextResponse.json(context, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (err) {
    console.error("[GET /api/scores] gagal:", err);
    return NextResponse.json(
      { error: "Gagal memuat konteks Flood Score H3." },
      { status: 500 },
    );
  }
}
