"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { MascotLogo } from "@/components/brand/MascotLogo";
import { AttributionFooter } from "@/components/layout/AttributionFooter";
import { getOrCreateAnonDeviceId } from "@/lib/deviceId";
import {
  createEmptyActivity,
  evaluateBadges,
  readPassportActivity,
  type PassportActivityState,
} from "@/lib/badges";

function formatAnonymousTag(deviceId: string): string {
  const clean = deviceId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  if (clean.length < 6) return "ANON-SUMUT";
  return `ID-${clean.slice(0, 4)}-${clean.slice(-4)}`;
}

export function PassportDashboard() {
  const [activity, setActivity] = useState<PassportActivityState>(createEmptyActivity);
  const [anonTag, setAnonTag] = useState<string>("ID-ANONIM");

  useEffect(() => {
    const loaded = readPassportActivity();
    const id = getOrCreateAnonDeviceId();
    queueMicrotask(() => {
      setActivity(loaded);
      setAnonTag(formatAnonymousTag(id));
    });
  }, []);

  const { badges, earnedCount, totalCount } = evaluateBadges(activity);
  const pct = Math.round((earnedCount / totalCount) * 100);

  return (
    <main className="mx-auto min-h-dvh max-w-5xl px-4 pb-28 pt-5 sm:px-6 md:pb-12">
      {/* Sampul ePaspor Siaga Banjir */}
      <section className="overflow-hidden rounded-3xl bg-[#16326E] text-white shadow-[0_14px_34px_rgba(14,34,80,0.26)] ring-1 ring-[#16326E]/20">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-7 sm:py-6">
          <div className="flex items-center gap-3.5">
            <MascotLogo size="lg" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FCD34D]">
                ePaspor Pelapor · Sumatera Utara
              </p>
              <h1 className="font-editorial mt-0.5 text-2xl font-bold text-white sm:text-3xl">
                Paspor &amp; Lencana Komunitas
              </h1>
              <p className="mt-1 text-xs text-blue-100">
                Kode perangkat anonim:{" "}
                <span className="rounded bg-[#0E2250] px-1.5 py-0.5 font-mono text-[11px] text-[#FCD34D]">
                  {anonTag}
                </span>
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#0E2250] px-4 py-3 text-right ring-1 ring-white/15">
            <p className="text-[11px] font-semibold text-blue-100">Cap terkumpul</p>
            <p className="mt-0.5 text-3xl font-black text-[#FCD34D] tabular-nums">
              {earnedCount}
              <span className="text-base font-bold text-blue-200">/{totalCount}</span>
            </p>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="bg-[#0E2250]/80 px-5 py-3.5 sm:px-7">
          <div className="flex items-center justify-between text-xs text-blue-100">
            <span>Progres Paspor Siaga Banjir</span>
            <span className="font-bold text-[#FCD34D] tabular-nums">{pct}%</span>
          </div>
          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-[#F0A818] transition-all duration-300"
              style={{ width: `${Math.max(4, pct)}%` }}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-blue-100">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#FCD34D]" aria-hidden="true" />
              Tanpa login, nama, email, atau nomor HP. Tersimpan lokal &amp; tersinkron dengan kartu Paspor di Peta.
            </span>
            <span className="tabular-nums text-blue-200">
              {activity.reportsCount} laporan · {activity.votesCount} verifikasi · {activity.weatherChecks} cek cuaca
            </span>
          </div>
        </div>
      </section>

      {/* Grid 6 Cap Lencana */}
      <section aria-label="Daftar 6 lencana kontribusi" className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-editorial text-lg font-bold text-[#16326E]">
            6 Stempel Kontribusi Warga
          </h2>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/labs"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#FFF8E6] px-3.5 text-xs font-bold text-[#7C2D12] ring-1 ring-[#F0A818]/60 transition hover:bg-[#fef0c7]"
            >
              Labs: Rute Aman &amp; DEM
            </Link>
            <Link
              href="/pemerintah"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#EEF4FB] px-3.5 text-xs font-bold text-[#16326E] transition hover:bg-[#dce9f8]"
            >
              Ringkasan Instansi (/pemerintah)
            </Link>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {badges.map((badge) => (
            <article
              key={badge.id}
              className={`flex flex-col justify-between rounded-2xl p-4 transition ${
                badge.unlocked
                  ? "bg-white shadow-sm ring-2 ring-[#0E4A2E]/30"
                  : "bg-[#FAF8F3] ring-1 ring-[#16326E]/12"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                      badge.unlocked ? "text-white shadow-xs" : "bg-slate-200 text-slate-600"
                    }`}
                    style={badge.unlocked ? { backgroundColor: badge.accentHex } : undefined}
                  >
                    {badge.unlocked ? (
                      <Award className="h-6 w-6" aria-hidden="true" />
                    ) : (
                      <Lock className="h-5 w-5" aria-hidden="true" />
                    )}
                  </div>

                  <span
                    className={`rounded-full border border-dashed px-2.5 py-0.5 font-mono text-[10px] font-extrabold tracking-wider ${
                      badge.unlocked
                        ? "border-[#0E4A2E] bg-[#EEF6F0] text-[#0E4A2E]"
                        : "border-slate-300 bg-white text-slate-500"
                    }`}
                  >
                    {badge.stampCode}
                  </span>
                </div>

                <h3 className="mt-3 text-base font-extrabold text-[#16326E]">{badge.title}</h3>
                <p className="text-xs font-semibold text-[#0E4A2E]">{badge.subtitle}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{badge.criteria}</p>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-3">
                {badge.unlocked ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0E4A2E]">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Tercapai
                  </span>
                ) : (
                  <span className="text-xs font-medium text-slate-600">Belum terbuka</span>
                )}

                <Link
                  href={badge.actionHref}
                  className={`inline-flex min-h-11 items-center rounded-xl px-3 text-xs font-bold transition ${
                    badge.unlocked
                      ? "bg-[#EEF4FB] text-[#16326E] hover:bg-[#dce9f8]"
                      : "bg-[#16326E] text-white hover:bg-[#0E2250]"
                  }`}
                >
                  {badge.actionLabel}
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 text-xs text-slate-600 ring-1 ring-[#16326E]/10">
        <p className="max-w-xl leading-relaxed">
          Sistem lencana mengikuti prinsip privasi UU PDP: hanya memakai token acak perangkat (hash satu arah di server), tanpa mengumpulkan identitas pribadi apa pun.
        </p>
        <AttributionFooter />
      </footer>
    </main>
  );
}
