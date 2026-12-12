import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AI_ANALYST_DISCLAIMER,
  checkAiRateLimit,
  getAiAnalystStatus,
  runGroundedAiAnalyst,
} from "@/lib/server/aiAnalyst";

export const dynamic = "force-dynamic";

const selectedCellSchema = z
  .object({
    h3: z.string().min(4).max(32),
    kel: z.string().min(1).max(100),
    kec: z.string().min(1).max(100),
    kab: z.string().max(100).optional(),
    cat: z.string().max(32).optional(),
    res: z.number().int().min(4).max(12).optional(),
    score: z.number().min(0).max(100),
    staticScore: z.number().min(0).max(1),
    historyScore: z.number().min(0).max(1),
    mlLrScore: z.number().min(0).max(100).optional(),
    mlRfScore: z.number().min(0).max(100).optional(),
    elevationM: z.number().min(-10).max(3500),
    handM: z.number().min(0).max(1500),
    distRiverM: z.number().min(0).max(100000),
    kelEventsTotal: z.number().int().min(0).max(1000),
  })
  .nullable()
  .optional();

const whatIfSchema = z
  .object({
    scope: z.enum(["sumut", "mebidang", "medan"]).optional(),
    category: z.enum(["all", "sungai", "rob", "urban"]).optional(),
    rainMmHour: z.number().min(0).max(100),
    tideSurgeM: z.number().min(0).max(2.5),
    drainageReductionPct: z.number().min(0).max(50),
    impactedCells: z.number().int().min(0).max(10000),
    baselineImpactedCells: z.number().int().min(0).max(10000),
    estimatedAreaKm2: z.number().min(0).max(100000),
    topKelurahan: z.array(z.string().max(100)).max(6).optional(),
  })
  .nullable()
  .optional();

const requestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "Pertanyaan terlalu singkat.")
    .max(320, "Pertanyaan maksimal 320 karakter."),
  adm4: z
    .string()
    .regex(/^12\.\d{2}\.\d{2}\.\d{4}$/)
    .optional(),
  regionScope: z.enum(["sumut", "mebidang", "medan"]).optional(),
  floodCategory: z.enum(["all", "sungai", "rob", "urban"]).optional(),
  forceLocalMode: z.boolean().optional(),
  selectedCell: selectedCellSchema,
  whatIf: whatIfSchema,
});

export async function GET() {
  const status = getAiAnalystStatus();
  return NextResponse.json(
    {
      ...status,
      disclaimer: AI_ANALYST_DISCLAIMER,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

export async function POST(req: Request) {
  try {
    const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const ua = req.headers.get("user-agent")?.slice(0, 64) || "anon";
    const clientKey = fwd ? `${fwd}|${ua}` : `local|${ua}`;

    const rate = checkAiRateLimit(clientKey);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Batas pertanyaan AI Analis tercapai. Coba lagi dalam ${rate.retryAfterSec} detik.`,
          disclaimer: AI_ANALYST_DISCLAIMER,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSec) },
        },
      );
    }

    const rawBody = (await req.json().catch(() => null)) as unknown;
    const parsed = requestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Format permintaan AI Analis tidak valid.",
          disclaimer: AI_ANALYST_DISCLAIMER,
        },
        { status: 400 },
      );
    }

    const result = await runGroundedAiAnalyst({
      question: parsed.data.question,
      adm4: parsed.data.adm4,
      regionScope: parsed.data.regionScope,
      floodCategory: parsed.data.floodCategory,
      forceLocalMode: parsed.data.forceLocalMode,
      selectedCell: parsed.data.selectedCell ?? null,
      whatIf: parsed.data.whatIf ?? null,
    });

    return NextResponse.json(
      {
        ...result,
        rateRemaining: rate.remaining,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (err) {
    console.error("[POST /api/ai-analyst] gagal:", err);
    return NextResponse.json(
      {
        error: "AI Analis sedang sibuk. Silakan coba beberapa saat lagi.",
        disclaimer: AI_ANALYST_DISCLAIMER,
      },
      { status: 500 },
    );
  }
}
