import { NextResponse } from "next/server";
import { submitReportSchema } from "@/lib/validators/report";
import { createFloodReport, getReportsFeed } from "@/lib/server/reportsStore";

export async function GET() {
  try {
    const feed = await getReportsFeed();
    return NextResponse.json(feed, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat data laporan banjir." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = submitReportSchema.safeParse(raw);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        { error: firstIssue?.message ?? "Data laporan tidak valid." },
        { status: 400 }
      );
    }

    const result = await createFloodReport(parsed.data);
    return NextResponse.json(result.body, { status: result.status });
  } catch {
    return NextResponse.json(
      { error: "Format permintaan JSON tidak valid." },
      { status: 400 }
    );
  }
}
