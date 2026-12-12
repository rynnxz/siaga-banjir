import { z } from "zod";

// Kunci validasi koordinat pada wilayah Provinsi Sumatera Utara (termasuk Kepulauan Nias & Pulau-Pulau Batu).
const SUMUT_LON_MIN = 96.95;
const SUMUT_LON_MAX = 100.55;
const SUMUT_LAT_MIN = -0.75;
const SUMUT_LAT_MAX = 4.45;

const coordSchema = z
  .tuple([
    z.number().min(SUMUT_LON_MIN, "Koordinat bujur di luar wilayah Sumatera Utara").max(SUMUT_LON_MAX, "Koordinat bujur di luar wilayah Sumatera Utara"),
    z.number().min(SUMUT_LAT_MIN, "Koordinat lintang di luar wilayah Sumatera Utara").max(SUMUT_LAT_MAX, "Koordinat lintang di luar wilayah Sumatera Utara"),
  ]);

export const reportGeometrySchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("Point"),
    coordinates: coordSchema,
  }),
  z.object({
    type: z.literal("LineString"),
    coordinates: z.array(coordSchema).min(2, "Garis banjir minimal memiliki 2 titik."),
  }),
  z.object({
    type: z.literal("Polygon"),
    coordinates: z
      .array(z.array(coordSchema).min(4, "Poligon area banjir minimal memiliki 3 sudut tertutup."))
      .min(1),
  }),
]);

export const reportPhotoInputSchema = z.object({
  originalDataUrl: z
    .string()
    .regex(/^data:image\/(webp|jpeg|png);base64,/, "Format foto harus WebP, JPG, atau PNG.")
    .max(750_000, "Ukuran foto terkompresi melebihi batas 500 KB."),
  thumbDataUrl: z
    .string()
    .regex(/^data:image\/(webp|jpeg|png);base64,/, "Format thumbnail tidak valid.")
    .max(280_000, "Ukuran thumbnail terlalu besar."),
  phash: z.string().regex(/^[0-9a-f]{16}$/i, "Hash foto tidak valid."),
  photoGeoOk: z.boolean().nullable().optional(),
});

export const submitReportSchema = z.object({
  kind: z.enum(["point", "line", "polygon"]),
  geometry: reportGeometrySchema,
  depthClass: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  locationLabel: z.string().trim().min(2, "Tulis nama jalan atau lokasi singkat.").max(120),
  note: z.string().trim().max(500, "Catatan maksimal 500 karakter.").optional().default(""),
  photos: z
    .array(reportPhotoInputSchema)
    .min(1, "Minimal 1 foto lokasi wajib diunggah sebelum mengirim laporan.")
    .max(3, "Maksimal 3 foto per laporan."),
  clientDeviceId: z.string().trim().min(8).max(128),
  turnstileToken: z.string().optional().default(""),
  honeypot: z.string().max(0, "Permintaan ditolak oleh filter anti-bot.").optional().default(""),
}).refine(
  (data) =>
    (data.kind === "point" && data.geometry.type === "Point") ||
    (data.kind === "line" && data.geometry.type === "LineString") ||
    (data.kind === "polygon" && data.geometry.type === "Polygon"),
  {
    message: "Jenis laporan harus sesuai dengan bentuk geometri yang digambar.",
    path: ["geometry"],
  }
);

export const voteEvidencePhotoSchema = z.object({
  originalDataUrl: z
    .string()
    .regex(/^data:image\/(webp|jpeg|png);base64,/, "Format foto bukti harus WebP, JPG, atau PNG.")
    .max(750_000, "Ukuran foto bukti melebihi batas 500 KB."),
  thumbDataUrl: z
    .string()
    .regex(/^data:image\/(webp|jpeg|png);base64,/, "Format thumbnail bukti tidak valid.")
    .max(280_000, "Ukuran thumbnail bukti terlalu besar."),
  phash: z.string().regex(/^[0-9a-f]{16}$/i, "Hash foto bukti tidak valid.").optional(),
});

export const voteReportSchema = z.object({
  voteType: z.enum(["confirm", "receded", "deny", "abuse"]),
  clientDeviceId: z.string().trim().min(8).max(128),
  evidencePhoto: voteEvidencePhotoSchema.optional(),
});

export type SubmitReportPayload = z.infer<typeof submitReportSchema>;
export type VoteReportPayload = z.infer<typeof voteReportSchema>;
