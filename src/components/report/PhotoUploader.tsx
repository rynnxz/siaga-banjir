"use client";

import { useState } from "react";
import Image from "next/image";
import { Camera, CheckCircle2, ImagePlus, ShieldCheck, Trash2 } from "lucide-react";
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

  const disabled = photos.length >= 3 || processing;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
        <span className="inline-flex items-center gap-1 font-extrabold text-[#16326E]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#0E4A2E]" aria-hidden="true" />
          Foto genangan (wajib, maks. 3)
        </span>
        <span className="rounded-full bg-[#EEF6F0] px-2 py-0.5 text-[10px] font-bold text-[#0E4A2E]">
          EXIF dihapus otomatis · &lt;500 KB
        </span>
      </div>

      {/* Dua tombol 1-ketukan: Kamera langsung & Galeri */}
      <div className="grid grid-cols-2 gap-2">
        <label
          htmlFor="flood-photo-camera"
          className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed px-3 py-2 text-xs font-bold transition ${
            disabled
              ? "cursor-not-allowed border-slate-300 bg-slate-100 text-slate-500"
              : "border-[#0E4A2E]/45 bg-[#EEF6F0] text-[#0E4A2E] hover:border-[#0E4A2E] hover:bg-[#e1f1e6]"
          }`}
        >
          <input
            id="flood-photo-camera"
            type="file"
            accept="image/*"
            capture="environment"
            disabled={disabled}
            onChange={handleFileSelect}
            className="sr-only"
          />
          <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{processing ? "Memproses..." : "Ambil Foto"}</span>
        </label>

        <label
          htmlFor="flood-photo-input"
          className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed px-3 py-2 text-xs font-bold transition ${
            disabled
              ? "cursor-not-allowed border-slate-300 bg-slate-100 text-slate-500"
              : "border-[#1E3A8A]/40 bg-[#EAF3FB] text-[#16326E] hover:border-[#1E3A8A] hover:bg-[#dcebfa]"
          }`}
        >
          <input
            id="flood-photo-input"
            type="file"
            accept="image/*"
            multiple
            disabled={disabled}
            onChange={handleFileSelect}
            className="sr-only"
          />
          <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{photos.length === 0 ? "Pilih Galeri" : `Tambah (${photos.length}/3)`}</span>
        </label>
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
        >
          {errorMsg}
        </div>
      ) : null}

      <p className="text-[11px] font-medium text-slate-600">
        {photos.length === 0
          ? "Jepret dulu genangannya biar warga lain yakin. Hindari memotret wajah & pelat kendaraan."
          : "Hindari memotret wajah & pelat kendaraan demi privasi bersama."}
      </p>

      {photos.length > 0 && (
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
