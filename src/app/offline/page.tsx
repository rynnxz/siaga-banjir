"use client";

import Link from "next/link";
import { WifiOff, RefreshCw } from "lucide-react";
import { MascotLogo } from "@/components/brand/MascotLogo";

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-10 text-center md:pb-10">
      <div className="w-full rounded-3xl bg-white p-6 shadow-md ring-1 ring-[#0F2E35]/12">
        <div className="mx-auto flex w-fit items-center gap-2.5">
          <MascotLogo size="md" />
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E7EFEE] text-[#0F2E35]">
            <WifiOff className="h-5 w-5" aria-hidden="true" />
          </span>
        </div>

        <h1 className="font-editorial mt-4 text-2xl font-bold text-[#0F2E35]">
          Koneksi Internet Terputus
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          Peta Banjir Medan sedang berjalan dalam mode offline. Data batas wilayah dan halaman yang sudah pernah dibuka tetap tersimpan di cache perangkatmu.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F2E35] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B2328]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Muat Ulang Halaman
          </button>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-xl bg-[#E7EFEE] px-4 py-2 text-xs font-bold text-[#0F2E35] hover:bg-[#dce9f8]"
          >
            Kembali ke Peta
          </Link>
        </div>
      </div>
    </main>
  );
}
