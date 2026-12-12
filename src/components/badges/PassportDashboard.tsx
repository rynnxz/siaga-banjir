"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { MascotLogo } from "@/components/brand/MascotLogo";
import { AttributionFooter } from "@/components/layout/AttributionFooter";
import {
  createEmptyActivity,
  evaluateBadges,
  readPassportActivity,
  type PassportActivityState,
} from "@/lib/badges";

interface PassportDashboardProps {
  embedded?: boolean;
  onNavigate?: () => void;
}

export function PassportDashboard({
  embedded = false,
  onNavigate,
}: PassportDashboardProps = {}) {
  const [activity, setActivity] = useState<PassportActivityState>(createEmptyActivity);

  useEffect(() => {
    const loaded = readPassportActivity();
    queueMicrotask(() => {
      setActivity(loaded);
    });
  }, []);

  const { badges, earnedCount, totalCount } = evaluateBadges(activity);
  const pct = Math.round((earnedCount / totalCount) * 100);
  const Wrapper = embedded ? "div" : "main";

  return (
    <Wrapper
      className={
        embedded
          ? "mx-auto max-w-4xl px-4 pb-6 pt-4 sm:px-6"
          : "mx-auto min-h-dvh max-w-5xl px-4 pb-28 pt-5 sm:px-6 md:pb-12"
      }
    >
      {/* Sampul ePaspor Peta Banjir Medan */}
      <section className="overflow-hidden rounded-3xl bg-[#16326E] text-white shadow-[0_14px_34px_rgba(14,34,80,0.26)] ring-1 ring-[#16326E]/20">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <MascotLogo size="md" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#FCD34D]">
                ePaspor Warga · Kota Medan
              </p>
              <h2 className="font-editorial mt-0.5 text-xl font-bold text-white sm:text-2xl">
                Paspor &amp; 6 Stempel Medan
              </h2>
            </div>
          </div>

          <div className="rounded-2xl bg-[#0E2250] px-4 py-2.5 text-right ring-1 ring-white/15">
            <p className="text-[10px] font-semibold text-blue-100">Cap terkumpul</p>
            <p className="mt-0.5 text-2xl font-black text-[#FCD34D] tabular-nums">
              {earnedCount}
              <span className="text-sm font-bold text-blue-200">/{totalCount}</span>
            </p>
          </div>
        </div>

        <div className="bg-[#0E2250]/80 px-5 py-3 sm:px-6">
          <div className="flex items-center justify-between text-xs text-blue-100">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#FCD34D]" aria-hidden="true" />
              Anonim di perangkatmu, sinkron dengan kartu Paspor di Peta.
            </span>
            <span className="font-bold text-[#FCD34D] tabular-nums">{pct}%</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-[#F0A818] transition-all duration-300"
              style={{ width: `${Math.max(4, pct)}%` }}
            />
          </div>
        </div>
      </section>

      {/* Grid 6 Cap Lencana Ringkas */}
      <section aria-label="Daftar 6 lencana kontribusi" className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-editorial text-base font-bold text-[#16326E]">
            6 Stempel Kontribusi
          </h3>
          <Link
            href="/riwayat?tab=instansi"
            onClick={onNavigate}
            className="inline-flex min-h-11 items-center rounded-xl bg-[#EEF4FB] px-3.5 text-xs font-bold text-[#16326E] transition hover:bg-[#dce9f8]"
          >
            Rekap untuk BPBD &amp; Pemko
          </Link>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {badges.map((badge) => (
            <article
              key={badge.id}
              className={`flex flex-col justify-between rounded-2xl p-3.5 transition ${
                badge.unlocked
                  ? "bg-white shadow-sm ring-2 ring-[#0E4A2E]/35"
                  : "bg-[#FAF8F3] ring-1 ring-[#16326E]/12"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                      badge.unlocked ? "text-white shadow-xs" : "bg-slate-200 text-slate-600"
                    }`}
                    style={badge.unlocked ? { backgroundColor: badge.accentHex } : undefined}
                  >
                    {badge.unlocked ? (
                      <Award className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Lock className="h-4 w-4" aria-hidden="true" />
                    )}
                  </div>

                  <span
                    className={`rounded-full border border-dashed px-2 py-0.5 font-mono text-[10px] font-extrabold tracking-wider ${
                      badge.unlocked
                        ? "-rotate-3 border-[#0E4A2E] bg-[#EEF6F0] text-[#0E4A2E]"
                        : "border-slate-300 bg-white text-slate-500"
                    }`}
                  >
                    {badge.unlocked ? "TERCAP!" : badge.stampCode}
                  </span>
                </div>

                <h4 className="mt-2.5 text-sm font-extrabold text-[#16326E]">{badge.title}</h4>
                <p className="mt-0.5 text-xs text-slate-700">{badge.criteria}</p>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5">
                {badge.unlocked ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0E4A2E]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Mantap!
                  </span>
                ) : (
                  <span className="text-[11px] font-medium text-slate-500">Belum terbuka</span>
                )}

                <Link
                  href={badge.actionHref}
                  onClick={onNavigate}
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

      {!embedded ? (
        <footer className="mt-5 flex justify-end">
          <AttributionFooter />
        </footer>
      ) : null}
    </Wrapper>
  );
}
