"use client";

import { useState } from "react";
import Image from "next/image";
import { Camera, CheckCircle2, ShieldCheck, Trash2, Upload } from "lucide-react";
import { processReportPhoto, type ProcessedPhoto } from "@/lib/photo";

interface PhotoUploaderProps {
  photos: ProcessedPhoto[];
  onChange: (next: ProcessedPhoto[]) => void;
  targetCoords: [number, number] | null;
}

export function PhotoUploader({
  photos,
  onChange,
  targetCoords,
}: PhotoUploaderProps) {
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    const remaining = 3 - photos.length;
    if (remaining <= 0) {
      setErrorMsg("Maksimal 3 foto per laporan.");
      return;
    }

    setProcessing(true);
    setErrorMsg(null);
    const added: ProcessedPhoto[] = [];

    try {
      for (const file of files.slice(0, remaining)) {
        const processed = await processReportPhoto(file, targetCoords);
        added.push(processed);
      }
      onChange([...photos, ...added]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memproses foto yang dipilih."
      );
    } finally {
      setProcessing(false);
    }
  }

  function handleRemove(id: string) {
    onChange(photos.filter((p) => p.id !== id));
    setErrorMsg(null);
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-[#0E4A2E]/20 bg-[#F6EFE0]/80 p-3 text-xs text-slate-800">
        <p className="flex items-center gap-1.5 font-bold text-[#0E4A2E]">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Foto wajib (minimal 1, maksimal 3)</span>
        </p>
        <p className="mt-1 leading-relaxed text-slate-700">
          Foto otomatis dikompres di bawah 500 KB di perangkatmu. Koordinat GPS EXIF dibaca untuk kecocokan lokasi lalu seluruh metadata EXIF dihapus sebelum dikirim.
        </p>
      </div>

      <label
        htmlFor="flood-photo-input"
        className={`flex min-h-[92px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed p-4 text-center transition ${
          photos.length >= 3 || processing
            ? "cursor-not-allowed border-slate-300 bg-slate-100 text-slate-500"
            : "cursor-pointer border-[#1E3A8A]/40 bg-[#EAF3FB]/70 text-[#1E3A8A] hover:border-[#1E3A8A] hover:bg-[#EAF3FB]"
        }`}
      >
        <input
          id="flood-photo-input"
          type="file"
          accept="image/*"
          multiple
          disabled={photos.length >= 3 || processing}
          onChange={handleFileSelect}
          className="sr-only"
        />
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0A818] text-slate-950 shadow-xs">
          {photos.length === 0 ? (
            <Camera className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Upload className="h-5 w-5" aria-hidden="true" />
          )}
        </span>
        <span className="text-xs font-bold">
          {processing
            ? "Mengompres & menghapus EXIF foto..."
            : photos.length >= 3
              ? "Batas 3 foto tercapai"
              : photos.length === 0
                ? "Ambil atau pilih foto kondisi banjir"
                : `Tambah foto lagi (${photos.length}/3)`}
        </span>
        <span className="text-[11px] text-slate-600">
          Format JPG, PNG, atau WebP (hasil akhir otomatis &lt;500 KB)
        </span>
      </label>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
        >
          {errorMsg}
        </div>
      ) : null}

      {photos.length === 0 ? (
        <p className="text-center text-xs text-slate-600">
          Belum ada foto. Unggah minimal 1 foto nyata kondisi banjir agar tombol lanjut aktif.
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((photo, index) => (
            <div
              key={photo.id}
              className="relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
            >
              <div className="relative aspect-square w-full">
                <Image
                  src={photo.thumbDataUrl}
                  alt={`Pratinjau foto banjir ${index + 1}`}
                  fill
                  unoptimized
                  className="object-cover"
                />
              </div>
              <button
                type="button"
                onClick={() => handleRemove(photo.id)}
                aria-label={`Hapus foto ${index + 1}`}
                className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-full bg-slate-950/75 text-white transition hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-[#F0A818]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="bg-white px-1.5 py-1 text-[10px] font-semibold text-slate-700">
                <div className="flex items-center justify-between gap-1">
                  <span>{Math.max(1, Math.round(photo.sizeBytes / 1024))} KB</span>
                  <span className="inline-flex items-center gap-0.5 text-[#0E4A2E]">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    <span>No EXIF</span>
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
