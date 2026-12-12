import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

const subscribeSchema = z.object({
  endpoint: z.string().url().max(1000),
  p256dh: z.string().min(10).max(300),
  auth: z.string().min(6).max(200),
  kelurahanCode: z.string().regex(/^12\.\d{2}\.\d{2}\.\d{4}$/),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().url().max(1000),
});

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = subscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Payload langganan push tidak valid." },
        { status: 400 },
      );
    }

    const { endpoint, p256dh, auth, kelurahanCode } = parsed.data;
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { error } = await supabase.from("push_subscriptions").upsert(
        {
          endpoint,
          p256dh,
          auth,
          kelurahan_code: kelurahanCode,
        },
        { onConflict: "endpoint" },
      );
      if (!error) {
        return NextResponse.json({
          ok: true,
          storageMode: "supabase",
          kelurahanCode,
        });
      }
    }

    return NextResponse.json({
      ok: true,
      storageMode: "local-preview",
      kelurahanCode,
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal menyimpan langganan notifikasi." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = unsubscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Endpoint tidak valid." }, { status: 400 });
    }
    const supabase = getSupabaseAdmin();
    if (supabase) {
      await supabase
        .from("push_subscriptions")
        .delete()
        .eq("endpoint", parsed.data.endpoint);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Gagal membatalkan langganan notifikasi." },
      { status: 500 },
    );
  }
}
