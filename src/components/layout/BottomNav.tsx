"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MascotLogo } from "@/components/brand/MascotLogo";

interface NavItem {
  href: string;
  label: string;
  desc: string;
  icon: React.ReactNode;
}

function MapFoldIcon() {
  return (
    <svg viewBox="0 0 44 40" className="h-7 w-8 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
      <path d="M4 11L15 6L28 11L40 6V30L28 35L15 30L4 35V11Z" fill="#F3F6F5" stroke="#0F2E35" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M15 6V30M28 11V35" stroke="#93C5FD" strokeWidth="1.5" />
      <path d="M12 12C16 16 14 23 20 27" stroke="#1B67D1" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <circle cx="29" cy="18" r="3.4" fill="#0F5257" stroke="#FFFFFF" strokeWidth="1.4" />
      <circle cx="11" cy="24" r="2.6" fill="#49ACEF" stroke="#FFFFFF" strokeWidth="1.2" />
    </svg>
  );
}

function HistoryCalendarIcon() {
  return (
    <svg viewBox="0 0 44 40" className="h-7 w-8 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
      <rect x="6" y="8" width="32" height="27" rx="5" fill="#F3F6F5" stroke="#0F2E35" strokeWidth="1.8" />
      <path d="M6 15H38V13C38 10.2 35.8 8 33 8H11C8.2 8 6 10.2 6 13V15Z" fill="#F26B1D" stroke="#0F2E35" strokeWidth="1.6" />
      <path d="M14 5V11M22 5V11M30 5V11" stroke="#0F5257" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="11" y="19" width="5" height="4" rx="1" fill="#A6E3FA" />
      <rect x="19" y="19" width="5" height="4" rx="1" fill="#49ACEF" />
      <rect x="27" y="19" width="6" height="4" rx="1" fill="#1B67D1" />
      <rect x="11" y="26" width="5" height="4" rx="1" fill="#CBD5E1" />
      <rect x="19" y="26" width="5" height="4" rx="1" fill="#0D2C87" />
      <rect x="27" y="26" width="6" height="4" rx="1" fill="#A6E3FA" />
    </svg>
  );
}

function ReferenceBookIcon() {
  return (
    <svg viewBox="0 0 44 40" className="h-7 w-8 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
      <path d="M6 10C12 9 18 11 22 14V34C18 31 12 29 6 30V10Z" fill="#F3F6F5" stroke="#0F2E35" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M38 10C32 9 26 11 22 14V34C26 31 32 29 38 30V10Z" fill="#EEF2F0" stroke="#0F2E35" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M10 16H17M10 21H17M27 16H34M27 21H34" stroke="#64748B" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="31" cy="27" r="4" fill="#0F5257" stroke="#FFFFFF" strokeWidth="1.2" />
      <path d="M29.5 27L30.6 28.2L32.8 25.8" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

// 3 tab inti: Cek wilayah (/), Riwayat banjir (/riwayat), Data & metode (/referensi)
const CORE_NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Cek wilayah", desc: "Peta risiko & cuaca", icon: <MapFoldIcon /> },
  { href: "/riwayat", label: "Riwayat banjir", desc: "Temuan & saran", icon: <HistoryCalendarIcon /> },
  { href: "/referensi", label: "Data & metode", desc: "Sumber & cara hitung", icon: <ReferenceBookIcon /> },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <>
      {/* Tablet (rail 84px) & Desktop (sidebar 216px) */}
      <aside
        aria-label="Sidebar navigasi utama"
        className="fixed inset-y-0 left-0 z-40 hidden w-[84px] flex-col justify-between overflow-y-auto bg-[#0F2E35] px-2.5 py-4 text-white shadow-[4px_0_24px_rgba(12,28,66,0.28)] ring-1 ring-white/10 md:flex lg:w-[216px] lg:px-3"
      >
        <div className="flex flex-col gap-5">
          <Link
            href="/"
            className="flex items-center justify-center gap-2.5 rounded-2xl bg-white/10 p-2 transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#F26B1D] lg:justify-start lg:px-2.5"
          >
            <MascotLogo size="sm" />
            <div className="hidden min-w-0 flex-col leading-tight lg:flex">
              <span className="font-banner truncate text-xl font-bold leading-none text-white">
                Siaga Banjir
              </span>
              <span className="truncate text-[11px] text-[#FFB27A]">
                Kota Medan &amp; Sumut
              </span>
            </div>
          </Link>

          <nav aria-label="Navigasi utama 3 tab" className="flex flex-col gap-1.5">
            {CORE_NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  title={item.label}
                  className={`group flex min-h-12 items-center justify-center gap-2.5 rounded-xl px-2 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F26B1D] lg:justify-start lg:px-2.5 ${
                    isActive
                      ? "bg-[#0B2328] text-white shadow-inner ring-1 ring-[#F26B1D]/50"
                      : "text-white/75 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="shrink-0 transition-transform duration-150 group-hover:scale-105">
                    {item.icon}
                  </span>
                  <div className="hidden min-w-0 flex-col lg:flex">
                    <span className="truncate text-[13px] font-bold leading-tight">
                      {item.label}
                    </span>
                    <span className="truncate text-[10px] font-medium text-white/60">
                      {item.desc}
                    </span>
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="mt-4 hidden rounded-xl bg-white/8 px-3 py-2.5 text-[10.5px] leading-relaxed text-white/85 lg:block">
          <p className="font-bold text-[#FFB27A]">Darurat banjir?</p>
          <p className="mt-0.5 text-white/85">
            Telepon <a href="tel:112" className="font-bold text-white underline">112</a>. Peta ini indikatif, bukan peringatan resmi.
          </p>
        </div>
      </aside>

      {/* Mobile (<768px): floating bottom-nav pil biru tua (3 tab inti, lapang) */}
      <nav
        aria-label="Navigasi utama mobile"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden"
      >
        <div className="pointer-events-auto grid w-full max-w-[390px] grid-cols-3 items-end gap-1.5 rounded-[20px] bg-[#0F2E35] px-2 pb-1.5 pt-1 text-white shadow-[0_10px_28px_rgba(15,35,85,0.4)] ring-1 ring-white/15">
          {CORE_NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`group relative flex min-h-12 flex-col items-center justify-end rounded-[14px] px-2 pb-1 pt-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F26B1D] ${
                  isActive
                    ? "bg-[#0B2328] text-white shadow-inner ring-1 ring-[#F26B1D]/45"
                    : "text-white/75 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="-mt-3.5 mb-0.5 transition-transform duration-200 group-hover:-translate-y-0.5">
                  {item.icon}
                </span>
                <span className="text-[11px] font-bold leading-tight tracking-tight">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
