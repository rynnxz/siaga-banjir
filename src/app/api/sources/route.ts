import { NextResponse } from "next/server";
import { getSourcesCatalog } from "@/lib/server/historyData";

export async function GET() {
  try {
    const sources = await getSourcesCatalog();
    return NextResponse.json({ sources }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat katalog sumber data." },
      { status: 500 }
    );
  }
}
