// Supabase Edge Function: vote-report
// Konfirmasi warga ("Saya juga lihat"), tandai surut ("Sudah surut"), atau laporkan penyalahgunaan.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.99.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function hmacHex(secret: string, value: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(value));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return Response.json({ error: "Metode tidak diizinkan." }, { status: 405, headers: corsHeaders });
  }

  try {
    const body = (await req.json()) as {
      reportId: string;
      voteType: "confirm" | "receded" | "deny" | "abuse";
      clientDeviceId: string;
      evidencePhoto?: {
        originalDataUrl: string;
        thumbDataUrl: string;
        phash?: string;
      };
    };

    if (!body.reportId || !["confirm", "receded", "deny", "abuse"].includes(body.voteType)) {
      return Response.json({ error: "Parameter voting tidak valid." }, { status: 400, headers: corsHeaders });
    }
    if (!body.clientDeviceId || body.clientDeviceId.length < 8) {
      return Response.json({ error: "Token perangkat tidak valid." }, { status: 400, headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY")!;
    const salt = Deno.env.get("DEVICE_HASH_SALT") ?? serviceKey.slice(0, 24);
    const deviceHash = await hmacHex(salt, body.clientDeviceId);

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error: voteErr } = await supabase.from("report_votes").insert({
      report_id: body.reportId,
      device_hash: deviceHash,
      vote_type: body.voteType,
    });

    if (voteErr) {
      if (voteErr.code === "23505") {
        return Response.json(
          { error: "Kamu sudah memberikan suara ini untuk laporan tersebut." },
          { status: 409, headers: corsHeaders }
        );
      }
      return Response.json({ error: voteErr.message }, { status: 500, headers: corsHeaders });
    }

    const { data: report } = await supabase
      .from("flood_reports")
      .select("id, status, confirms, denies, abuse_flags")
      .eq("id", body.reportId)
      .single();

    if (!report) {
      return Response.json({ error: "Laporan tidak ditemukan." }, { status: 404, headers: corsHeaders });
    }

    const patch: Record<string, unknown> = {};
    let recededVotesCount: number | undefined;
    const hasEvidencePhoto = Boolean(
      body.voteType === "receded" &&
        body.evidencePhoto?.originalDataUrl?.startsWith("data:image/") &&
        body.evidencePhoto?.thumbDataUrl?.startsWith("data:image/")
    );

    if (body.voteType === "confirm") {
      patch.confirms = (report.confirms ?? 0) + 1;
      if (report.status === "pending") patch.status = "active";
    } else if (body.voteType === "receded") {
      const { count: recededCount } = await supabase
        .from("report_votes")
        .select("id", { count: "exact", head: true })
        .eq("report_id", body.reportId)
        .eq("vote_type", "receded");
      recededVotesCount = Math.max(1, recededCount ?? 1);
      // K-6: status Surut butuh minimal 2 suara warga atau 1 suara + foto bukti
      if (recededVotesCount >= 2 || hasEvidencePhoto) {
        patch.status = "receded";
      }
    } else if (body.voteType === "deny") {
      patch.denies = (report.denies ?? 0) + 1;
    } else if (body.voteType === "abuse") {
      const nextAbuse = (report.abuse_flags ?? 0) + 1;
      patch.abuse_flags = nextAbuse;
      if (nextAbuse >= 3) patch.status = "rejected";
    }

    let finalReport = {
      id: report.id,
      status: report.status,
      confirms: report.confirms ?? 0,
      denies: report.denies ?? 0,
    };

    if (Object.keys(patch).length > 0) {
      const { data: updated } = await supabase
        .from("flood_reports")
        .update(patch)
        .eq("id", body.reportId)
        .select("id, status, confirms, denies")
        .single();
      if (updated) finalReport = updated;
    }

    return Response.json(
      { report: { ...finalReport, recededVotes: recededVotesCount, recededRequired: 2 } },
      { status: 200, headers: corsHeaders }
    );
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Terjadi kesalahan server." },
      { status: 500, headers: corsHeaders }
    );
  }
});
