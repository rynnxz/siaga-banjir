// Supabase Edge Function: submit-report
// Validasi Turnstile, rate-limit device_hash (tanpa IP mentah), foto wajib bebas EXIF + cek dHash,
// upload bucket privat/publik, dan simpan ke PostGIS (trigger menghitung buffer ±4 m & kelurahan).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.99.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface PhotoInput {
  originalDataUrl: string;
  thumbDataUrl: string;
  phash: string;
  photoGeoOk?: boolean | null;
}

interface SubmitPayload {
  kind: "point" | "line" | "polygon";
  geometry: GeoJSON.Point | GeoJSON.LineString | GeoJSON.Polygon;
  depthClass: 1 | 2 | 3 | 4;
  locationLabel: string;
  note?: string;
  photos: PhotoInput[];
  clientDeviceId: string;
  turnstileToken?: string;
  honeypot?: string;
}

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

function decodeDataUrl(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
  const m = dataUrl.match(/^data:(image\/(?:webp|jpeg|png));base64,(.+)$/);
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { mime: m[1], bytes };
}

function hasExifMarker(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 65536);
  for (let i = 0; i < limit - 5; i++) {
    if (
      bytes[i] === 0x45 &&
      bytes[i + 1] === 0x78 &&
      bytes[i + 2] === 0x69 &&
      bytes[i + 3] === 0x66 &&
      bytes[i + 4] === 0x00 &&
      bytes[i + 5] === 0x00
    ) {
      return true;
    }
  }
  return false;
}

function hammingHex64(a: string, b: string): number {
  if (a.length !== 16 || b.length !== 16) return 64;
  let dist = 0;
  for (let i = 0; i < 16; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x > 0) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}

function computeCentroidSimple(geom: SubmitPayload["geometry"]): [number, number] {
  if (geom.type === "Point") return [geom.coordinates[0], geom.coordinates[1]];
  const pts = geom.type === "LineString" ? geom.coordinates : geom.coordinates[0] ?? [];
  if (pts.length === 0) return [98.6722, 3.5952];
  let sumLon = 0;
  let sumLat = 0;
  for (const p of pts) {
    sumLon += p[0];
    sumLat += p[1];
  }
  return [
    Number((sumLon / pts.length).toFixed(6)),
    Number((sumLat / pts.length).toFixed(6)),
  ];
}

function geometryToEwkt(geom: SubmitPayload["geometry"]): string {
  if (geom.type === "Point") {
    return `SRID=4326;POINT(${geom.coordinates[0]} ${geom.coordinates[1]})`;
  }
  if (geom.type === "LineString") {
    const pts = geom.coordinates.map((c) => `${c[0]} ${c[1]}`).join(", ");
    return `SRID=4326;LINESTRING(${pts})`;
  }
  const rings = geom.coordinates
    .map((ring) => "(" + ring.map((c) => `${c[0]} ${c[1]}`).join(", ") + ")")
    .join(", ");
  return `SRID=4326;POLYGON(${rings})`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return Response.json({ error: "Metode tidak diizinkan." }, { status: 405, headers: corsHeaders });
  }

  try {
    const body = (await req.json()) as SubmitPayload;

    if (body.honeypot && body.honeypot.length > 0) {
      return Response.json({ error: "Permintaan ditolak filter anti-bot." }, { status: 403, headers: corsHeaders });
    }
    if (!Array.isArray(body.photos) || body.photos.length < 1 || body.photos.length > 3) {
      return Response.json({ error: "Minimal 1 dan maksimal 3 foto wajib disertakan." }, { status: 400, headers: corsHeaders });
    }
    if (!body.clientDeviceId || body.clientDeviceId.length < 8) {
      return Response.json({ error: "Token perangkat anonim tidak valid." }, { status: 400, headers: corsHeaders });
    }

    // Fail-closed di produksi: Turnstile wajib aktif kecuali mode dev eksplisit
    const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY")?.trim();
    const allowUnverifiedDev = Deno.env.get("ALLOW_UNVERIFIED_DEV") === "true";
    if (!turnstileSecret && !allowUnverifiedDev) {
      return Response.json(
        { error: "Verifikasi anti-bot Turnstile belum dikonfigurasi di server." },
        { status: 503, headers: corsHeaders }
      );
    }
    if (turnstileSecret) {
      if (!body.turnstileToken) {
        return Response.json({ error: "Verifikasi anti-bot Turnstile diperlukan." }, { status: 403, headers: corsHeaders });
      }
      const verifyResp = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret: turnstileSecret, response: body.turnstileToken }),
      });
      const verifyData = (await verifyResp.json()) as { success?: boolean };
      if (!verifyData.success) {
        return Response.json({ error: "Verifikasi Turnstile gagal." }, { status: 403, headers: corsHeaders });
      }
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY")!;
    const salt = Deno.env.get("DEVICE_HASH_SALT") ?? serviceKey.slice(0, 24);
    const deviceHash = await hmacHex(salt, body.clientDeviceId);

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Rate-limit: maksimal 5 laporan per device_hash dalam 1 jam terakhir
    const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();
    const { count: recentCount } = await supabase
      .from("flood_reports")
      .select("id", { count: "exact", head: true })
      .eq("device_hash", deviceHash)
      .gte("created_at", oneHourAgo);

    if ((recentCount ?? 0) >= 5) {
      return Response.json(
        { error: "Batas pengiriman tercapai (maksimal 5 laporan per jam). Coba lagi nanti." },
        { status: 429, headers: corsHeaders }
      );
    }

    // Validasi biner foto: ukuran <500 KB, bebas EXIF, dan deteksi duplikat pHash 6 jam terakhir
    const sixHoursAgo = new Date(Date.now() - 6 * 3600_000).toISOString();
    const { data: recentPhotos } = await supabase
      .from("report_photos")
      .select("phash")
      .gte("created_at", sixHoursAgo)
      .not("phash", "is", null)
      .limit(300);

    const existingHashes = (recentPhotos ?? []).map((p) => String(p.phash));
    const decodedPhotos: { orig: Uint8Array; thumb: Uint8Array; mime: string; phash: string; photoGeoOk: boolean | null }[] = [];

    for (const ph of body.photos) {
      const orig = decodeDataUrl(ph.originalDataUrl);
      const thumb = decodeDataUrl(ph.thumbDataUrl);
      if (!orig || !thumb) {
        return Response.json({ error: "Format foto tidak valid." }, { status: 400, headers: corsHeaders });
      }
      if (orig.bytes.byteLength > 524_288) {
        return Response.json({ error: "Ukuran foto melebihi 500 KB." }, { status: 400, headers: corsHeaders });
      }
      if (hasExifMarker(orig.bytes) || hasExifMarker(thumb.bytes)) {
        return Response.json({ error: "Foto masih mengandung metadata EXIF. Hapus EXIF sebelum mengirim." }, { status: 400, headers: corsHeaders });
      }
      if (existingHashes.some((h) => hammingHex64(h, ph.phash) <= 5)) {
        return Response.json({ error: "Foto terdeteksi duplikat dengan laporan terbaru." }, { status: 409, headers: corsHeaders });
      }
      decodedPhotos.push({
        orig: orig.bytes,
        thumb: thumb.bytes,
        mime: orig.mime,
        phash: ph.phash,
        photoGeoOk: ph.photoGeoOk ?? null,
      });
    }

    const anyGeoOk = decodedPhotos.some((p) => p.photoGeoOk === true)
      ? true
      : decodedPhotos.every((p) => p.photoGeoOk === false)
        ? false
        : null;

    // Lolos cek otomatis (tanpa foto duplikat & tanpa anomali GPS jauh) -> langsung active
    const initialStatus = anyGeoOk === false ? "pending" : "active";

    const { data: inserted, error: insErr } = await supabase
      .from("flood_reports")
      .insert({
        kind: body.kind,
        geom: geometryToEwkt(body.geometry),
        depth_class: body.depthClass,
        location_label: body.locationLabel.slice(0, 120),
        note: (body.note ?? "").slice(0, 500) || null,
        status: initialStatus,
        photo_geo_ok: anyGeoOk,
        device_hash: deviceHash,
      })
      .select("id, created_at, expires_at, kind, geom, flood_geom, length_m, area_m2, depth_class, depth_m, kelurahan_code, location_label, note, status, confirms, denies, abuse_flags, photo_geo_ok")
      .single();

    if (insErr || !inserted) {
      return Response.json({ error: insErr?.message ?? "Gagal menyimpan laporan." }, { status: 500, headers: corsHeaders });
    }

    const photoRecords: { report_id: unknown; storage_path: string; thumb_path: string; phash: string }[] = [];
    for (let i = 0; i < decodedPhotos.length; i++) {
      const p = decodedPhotos[i];
      const ext = p.mime === "image/webp" ? "webp" : p.mime === "image/png" ? "png" : "jpg";
      const origPath = `originals/${inserted.id}/${i}.${ext}`;
      const thumbPath = `thumbs/${inserted.id}/${i}.${ext}`;

      const [upOrig, upThumb] = await Promise.all([
        supabase.storage.from("report-photos").upload(origPath, p.orig, { contentType: p.mime, upsert: false }),
        supabase.storage.from("report-photos-public").upload(thumbPath, p.thumb, { contentType: p.mime, upsert: false }),
      ]);

      if (upOrig.error || upThumb.error) {
        await supabase.from("flood_reports").delete().eq("id", inserted.id);
        return Response.json({ error: "Gagal mengunggah foto ke penyimpanan." }, { status: 500, headers: corsHeaders });
      }

      photoRecords.push({
        report_id: inserted.id,
        storage_path: origPath,
        thumb_path: thumbPath,
        phash: p.phash,
      });
    }

    await supabase.from("report_photos").insert(photoRecords);
    await supabase.rpc("refresh_flood_incidents");

    const baseUrl = supabaseUrl.replace(/\/$/, "");
    const thumbUrls = photoRecords.map(
      (pr) => `${baseUrl}/storage/v1/object/public/report-photos-public/${pr.thumb_path}`
    );
    const mappedReport = {
      id: String(inserted.id),
      createdAt: String(inserted.created_at),
      expiresAt: String(inserted.expires_at),
      kind: inserted.kind,
      geometry: body.geometry,
      floodPolygon: inserted.flood_geom ?? null,
      centroid: computeCentroidSimple(body.geometry),
      lengthM: inserted.length_m != null ? Number(inserted.length_m) : null,
      areaM2: inserted.area_m2 != null ? Number(inserted.area_m2) : null,
      affectedBuildingsEst: null,
      depthClass: Number(inserted.depth_class),
      depthM: Number(inserted.depth_m),
      kelurahanCode: inserted.kelurahan_code ? String(inserted.kelurahan_code) : null,
      locationLabel: String(inserted.location_label || body.locationLabel),
      note: inserted.note ? String(inserted.note) : null,
      status: inserted.status,
      confirms: Number(inserted.confirms ?? 0),
      denies: Number(inserted.denies ?? 0),
      abuseFlags: Number(inserted.abuse_flags ?? 0),
      photoGeoOk: inserted.photo_geo_ok ?? null,
      thumbUrls,
      isLocalPreview: false,
      isTemplate: false,
    };

    return Response.json(
      { storageMode: "supabase", report: mappedReport, photosCount: photoRecords.length },
      { status: 201, headers: corsHeaders }
    );
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Terjadi kesalahan server." },
      { status: 500, headers: corsHeaders }
    );
  }
});
