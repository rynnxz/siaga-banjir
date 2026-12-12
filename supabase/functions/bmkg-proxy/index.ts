// Edge Function: bmkg-proxy
// Mem-proxy prakiraan cuaca 3 hari BMKG (adm4) & feed RSS nowcast BMKG dengan cache 3 jam
// pada tabel public.weather_cache agar tidak melanggar batas 60 req/menit/IP BMKG.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

const ADM4_RE = /^12\.\d{2}\.\d{2}\.\d{4}$/;
const FORECAST_TTL_MS = 3 * 60 * 60 * 1000;
const NOWCAST_TTL_MS = 15 * 60 * 1000;

function jsonResponse(body: unknown, status = 200, maxAgeSec = 10800): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, s-maxage=${maxAgeSec}, stale-while-revalidate=600`,
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }
  if (req.method !== "GET") {
    return jsonResponse({ error: "Metode tidak diizinkan." }, 405, 0);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const supabase =
    supabaseUrl && serviceKey
      ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
      : null;

  const url = new URL(req.url);
  const mode = url.searchParams.get("mode") ?? "forecast";

  if (mode === "nowcast") {
    const cacheKey = "bmkg:nowcast:id";
    if (supabase) {
      const { data: cached } = await supabase
        .from("weather_cache")
        .select("payload, fetched_at, expires_at")
        .eq("cache_key", cacheKey)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();

      if (cached?.payload) {
        return jsonResponse(
          {
            source: "BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)",
            cached: true,
            fetchedAt: cached.fetched_at,
            ...(cached.payload as Record<string, unknown>),
          },
          200,
          900,
        );
      }
    }

    const res = await fetch("https://www.bmkg.go.id/alerts/nowcast/id/rss.xml", {
      headers: { "User-Agent": "PetaBanjirMedan/1.0 (non-komersial edukasi)" },
    });
    if (!res.ok) {
      return jsonResponse({ error: `BMKG nowcast gagal (${res.status}).` }, 502, 60);
    }
    const xml = await res.text();
    const nowIso = new Date().toISOString();
    const payload = { xml };

    if (supabase) {
      await supabase.from("weather_cache").upsert({
        cache_key: cacheKey,
        source: "bmkg-nowcast",
        payload,
        fetched_at: nowIso,
        expires_at: new Date(Date.now() + NOWCAST_TTL_MS).toISOString(),
      });
    }

    return jsonResponse(
      {
        source: "BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)",
        cached: false,
        fetchedAt: nowIso,
        xml,
      },
      200,
      900,
    );
  }

  const adm4 = url.searchParams.get("adm4") ?? "12.71.15.1001";
  if (!ADM4_RE.test(adm4)) {
    return jsonResponse(
      { error: "Kode adm4 tidak valid. Gunakan format Kemendagri Sumatera Utara (contoh: 12.71.15.1001)." },
      400,
      0,
    );
  }

  const cacheKey = `bmkg:forecast:${adm4}`;
  if (supabase) {
    const { data: cached } = await supabase
      .from("weather_cache")
      .select("payload, fetched_at, expires_at")
      .eq("cache_key", cacheKey)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    if (cached?.payload) {
      return jsonResponse(
        {
          source: "BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)",
          cached: true,
          fetchedAt: cached.fetched_at,
          data: cached.payload,
        },
        200,
        10800,
      );
    }
  }

  const bmkgUrl = `https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=${encodeURIComponent(adm4)}`;
  const res = await fetch(bmkgUrl, {
    headers: { "User-Agent": "PetaBanjirMedan/1.0 (non-komersial edukasi)" },
  });
  if (!res.ok) {
    return jsonResponse({ error: `API BMKG mengembalikan status ${res.status}.` }, 502, 60);
  }
  const rawJson = await res.json();
  const nowIso = new Date().toISOString();

  if (supabase) {
    await supabase.from("weather_cache").upsert({
      cache_key: cacheKey,
      source: "bmkg-forecast",
      payload: rawJson,
      fetched_at: nowIso,
      expires_at: new Date(Date.now() + FORECAST_TTL_MS).toISOString(),
    });
  }

  return jsonResponse(
    {
      source: "BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)",
      cached: false,
      fetchedAt: nowIso,
      data: rawJson,
    },
    200,
    10800,
  );
});
