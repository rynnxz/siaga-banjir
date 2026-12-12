// Edge Function: send-alerts
// Memeriksa peringatan dini nowcast BMKG Sumatera Utara dari weather_cache
// dan menyiapkan pengiriman notifikasi Web Push ke pelanggan public.push_subscriptions
// berdasarkan kelurahan_code (hanya endpoint + kunci push, nol data pribadi).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Metode tidak diizinkan." }), {
      status: 405,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY");

  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ error: "Konfigurasi Supabase belum lengkap." }), {
      status: 500,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  const body = (await req.json().catch(() => ({}))) as {
    dryRun?: boolean;
    kelurahanCode?: string;
  };

  const { data: nowcastRow } = await supabase
    .from("weather_cache")
    .select("payload, fetched_at")
    .eq("cache_key", "bmkg:nowcast:id")
    .maybeSingle();

  const xml = String((nowcastRow?.payload as { xml?: string } | null)?.xml ?? "");
  const hasSumutNowcast = /sumatera utara|sumut|kota medan|deli serdang/i.test(xml);

  let query = supabase
    .from("push_subscriptions")
    .select("id, endpoint, kelurahan_code");
  if (body.kelurahanCode) {
    query = query.eq("kelurahan_code", body.kelurahanCode);
  }
  const { data: subs, error } = await query.limit(500);
  if (error) {
    return new Response(JSON.stringify({ error: "Gagal membaca push_subscriptions." }), {
      status: 500,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }

  const recipients = subs ?? [];
  const vapidConfigured = Boolean(vapidPublic && vapidPrivate);

  return new Response(
    JSON.stringify({
      ok: true,
      dryRun: Boolean(body.dryRun || !vapidConfigured),
      vapidConfigured,
      hasSumutNowcast,
      matchedSubscribers: recipients.length,
      checkedAt: new Date().toISOString(),
    }),
    {
      status: 200,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    },
  );
});
