import { NextResponse } from "next/server";
import { voteReportSchema } from "@/lib/validators/report";
import { voteOnFloodReport } from "@/lib/server/reportsStore";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const raw = await request.json();
    const parsed = voteReportSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Permintaan suara tidak valid." },
        { status: 400 }
      );
    }

    const result = await voteOnFloodReport(id, parsed.data);
    return NextResponse.json(result.body, { status: result.status });
  } catch {
    return NextResponse.json(
      { error: "Format permintaan JSON tidak valid." },
      { status: 400 }
    );
  }
}
