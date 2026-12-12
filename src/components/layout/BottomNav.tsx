"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MascotLogo } from "@/components/brand/MascotLogo";

interface NavItem {
  href: string;
  label: string;
  desc: string;
  icon: React.ReactNode;
  mobileCore?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

function MapFoldIcon() {
  return (
    <svg viewBox="0 0 44 40" className="h-7 w-8 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
      <path d="M4 11L15 6L28 11L40 6V30L28 35L15 30L4 35V11Z" fill="#FAF8F3" stroke="#16326E" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M15 6V30M28 11V35" stroke="#93C5FD" strokeWidth="1.5" />
      <path d="M12 12C16 16 14 23 20 27" stroke="#1B67D1" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <circle cx="29" cy="18" r="3.4" fill="#0E4A2E" stroke="#FFFFFF" strokeWidth="1.4" />
      <circle cx="11" cy="24" r="2.6" fill="#49ACEF" stroke="#FFFFFF" strokeWidth="1.2" />
    </svg>
  );
}

function HistoryCalendarIcon() {
  return (
    <svg viewBox="0 0 44 40" className="h-7 w-8 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
      <rect x="6" y="8" width="32" height="27" rx="5" fill="#FAF8F3" stroke="#16326E" strokeWidth="1.8" />
      <path d="M6 15H38V13C38 10.2 35.8 8 33 8H11C8.2 8 6 10.2 6 13V15Z" fill="#F0A818" stroke="#16326E" strokeWidth="1.6" />
      <path d="M14 5V11M22 5V11M30 5V11" stroke="#0E4A2E" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="11" y="19" width="5" height="4" rx="1" fill="#A6E3FA" />
      <rect x="19" y="19" width="5" height="4" rx="1" fill="#49ACEF" />
      <rect x="27" y="19" width="6" height="4" rx="1" fill="#1B67D1" />
      <rect x="11" y="26" width="5" height="4" rx="1" fill="#CBD5E1" />
      <rect x="19" y="26" width="5" height="4" rx="1" fill="#0D2C87" />
      <rect x="27" y="26" width="6" height="4" rx="1" fill="#A6E3FA" />
    </svg>
  );
}

function WeatherCloudIcon() {
  return (
    <svg viewBox="0 0 44 40" className="h-7 w-8 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
      <circle cx="30" cy="13" r="6" fill="#F0A818" stroke="#16326E" strokeWidth="1.4" />
      <path
        d="M12 26H31C34.3 26 37 23.5 37 20.4C37 17.6 34.9 15.3 32.1 14.9C31 11.4 27.7 9 23.8 9C19.1 9 15.3 12.6 15 17.2C11.9 17.5 9.5 19.9 9.5 22.8C9.5 24.7 10.6 26 12 26Z"
        fill="#EEF4FB"
        stroke="#16326E"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M15 30L13 35M22 30L20 36M29 30L27 35" stroke="#49ACEF" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function LabsRouteIcon() {
  return (
    <svg viewBox="0 0 44 40" className="h-7 w-8 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
      <rect x="6" y="7" width="32" height="26" rx="6" fill="#FAF8F3" stroke="#16326E" strokeWidth="1.8" />
      <path d="M12 27 C16 27, 17 13, 24 13 C29 13, 29 22, 33 22" fill="none" stroke="#F0A818" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="12" cy="27" r="3" fill="#0E4A2E" stroke="#FFFFFF" strokeWidth="1.2" />
      <circle cx="33" cy="22" r="3" fill="#1B67D1" stroke="#FFFFFF" strokeWidth="1.2" />
    </svg>
  );
}

function ReferenceBookIcon() {
  return (
    <svg viewBox="0 0 44 40" className="h-7 w-8 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
      <path d="M6 10C12 9 18 11 22 14V34C18 31 12 29 6 30V10Z" fill="#FAF8F3" stroke="#16326E" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M38 10C32 9 26 11 22 14V34C26 31 32 29 38 30V10Z" fill="#F6EFE0" stroke="#16326E" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M10 16H17M10 21H17M27 16H34M27 21H34" stroke="#64748B" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="31" cy="27" r="4" fill="#0E4A2E" stroke="#FFFFFF" strokeWidth="1.2" />
      <path d="M29.5 27L30.6 28.2L32.8 25.8" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

function BadgeSunburstIcon() {
  return (
    <svg viewBox="0 0 44 40" className="h-7 w-8 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
      <path
        d="M22 4L25.5 11.2L33.2 8.8L31.4 16.6L38.8 20L31.4 23.4L33.2 31.2L25.5 28.8L22 36L18.5 28.8L10.8 31.2L12.6 23.4L5.2 20L12.6 16.6L10.8 8.8L18.5 11.2L22 4Z"
        fill="#F0A818"
        stroke="#B45309"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="22" cy="20" r="6.2" fill="#FFF7D6" stroke="#D97706" strokeWidth="1.3" />
      <path d="M22 16C20 19 19 20.4 19 22A3 3 0 0 0 25 22C25 20.4 24 19 22 16Z" fill="#1B67D1" />
    </svg>
  );
}

function GovBuildingIcon() {
  return (
    <svg viewBox="0 0 44 40" className="h-7 w-8 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
      <path d="M7 16L22 7L37 16H7Z" fill="#F0A818" stroke="#16326E" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="9" y="16" width="26" height="16" fill="#FAF8F3" stroke="#16326E" strokeWidth="1.8" />
      <path d="M15 16V32M22 16V32M29 16V32" stroke="#93C5FD" strokeWidth="1.6" />
      <rect x="6" y="31" width="32" height="3.5" rx="1.5" fill="#0E4A2E" />
    </svg>
  );
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Pantau Langsung",
    items: [
      { href: "/", label: "Peta", desc: "Peta 3D/2D & lapor", icon: <MapFoldIcon />, mobileCore: true },
      { href: "/cuaca", label: "Cuaca", desc: "BMKG & nowcast", icon: <WeatherCloudIcon />, mobileCore: true },
    ],
  },
  {
    title: "Data & Analisis",
    items: [
      { href: "/riwayat", label: "Riwayat", desc: "Grafik & koroplet", icon: <HistoryCalendarIcon />, mobileCore: true },
      { href: "/labs", label: "Labs", desc: "Rute aman & DEM", icon: <LabsRouteIcon /> },
      { href: "/referensi", label: "Referensi", desc: "18 sumber & metode", icon: <ReferenceBookIcon />, mobileCore: true },
    ],
  },
  {
    title: "Komunitas & Instansi",
    items: [
      { href: "/lencana", label: "Lencana", desc: "Paspor pelapor", icon: <BadgeSunburstIcon />, mobileCore: true },
      { href: "/pemerintah", label: "Instansi", desc: "Prioritas & draft BPBD", icon: <GovBuildingIcon /> },
    ],
  },
];

// Mobile bottom-nav menjaga 5 tab inti agar tetap lapang di layar 360-390px
const MOBILE_NAV_ITEMS: NavItem[] = [
  NAV_GROUPS[0].items[0], // Peta
  NAV_GROUPS[1].items[0], // Riwayat
  NAV_GROUPS[0].items[1], // Cuaca
  NAV_GROUPS[1].items[2], // Referensi
  NAV_GROUPS[2].items[0], // Lencana
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <>
      {/* Tablet (rail kompak 84px) & Desktop (sidebar terklasifikasi 216px) di sisi kiri */}
      <aside
        aria-label="Sidebar navigasi utama"
        className="fixed inset-y-0 left-0 z-40 hidden w-[84px] flex-col justify-between overflow-y-auto bg-[#16326E] px-2.5 py-4 text-white shadow-[4px_0_24px_rgba(12,28,66,0.28)] ring-1 ring-white/10 md:flex lg:w-[216px] lg:px-3"
      >
        <div className="flex flex-col gap-4">
          <Link
            href="/"
            className="flex items-center justify-center gap-2.5 rounded-2xl bg-white/10 p-2 transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#F0A818] lg:justify-start lg:px-2.5"
          >
            <MascotLogo size="sm" />
            <div className="hidden min-w-0 flex-col leading-tight lg:flex">
              <span className="truncate text-xs font-black tracking-wider text-white uppercase">
                Siaga Banjir
              </span>
              <span className="truncate text-[10px] font-semibold text-[#FCD34D]">
                Sumatera Utara
              </span>
            </div>
          </Link>

          <nav aria-label="Navigasi desktop terklasifikasi" className="flex flex-col gap-3.5">
            {NAV_GROUPS.map((group, gIdx) => (
              <div key={group.title} className="flex flex-col gap-1">
                {gIdx > 0 ? <div className="mb-1 h-px w-full bg-white/10 lg:hidden" /> : null}
                <p className="hidden px-2.5 pb-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-blue-200/80 lg:block">
                  {group.title}
                </p>
                {group.items.map((item) => {
                  const isActive =
                    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      title={`${group.title}: ${item.label}`}
                      className={`group flex min-h-11 items-center justify-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0A818] lg:justify-start lg:px-2.5 ${
                        isActive
                          ? "bg-[#0E2250] text-white shadow-inner ring-1 ring-[#F0A818]/50"
                          : "text-blue-100 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <span className="shrink-0 transition-transform duration-150 group-hover:scale-105">
                        {item.icon}
                      </span>
                      <div className="hidden min-w-0 flex-col lg:flex">
                        <span className="truncate text-[13px] font-bold leading-tight">
                          {item.label}
                        </span>
                        <span className="truncate text-[10px] font-medium text-blue-200/90">
                          {item.desc}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-4 hidden rounded-xl bg-white/8 px-3 py-2.5 text-[10.5px] leading-relaxed text-blue-100 lg:block">
          <p className="font-bold text-[#FCD34D]">Cakupan Provinsi</p>
          <p className="mt-0.5 text-blue-100/90">
            33 Kab/Kota Sumatera Utara · pilot detail 151 kelurahan &amp; H3 30 m Kota Medan.
          </p>
        </div>
      </aside>

      {/* Mobile (<768px): floating bottom-nav pil biru tua (5 tab inti, bersih) */}
      <nav
        aria-label="Navigasi utama mobile"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden"
      >
        <div className="pointer-events-auto grid w-full max-w-[520px] grid-cols-5 items-end gap-1 rounded-[20px] bg-[#16326E] px-1.5 pb-1.5 pt-1 text-white shadow-[0_10px_28px_rgba(15,35,85,0.4)] ring-1 ring-white/15">
          {MOBILE_NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`group relative flex min-h-12 flex-col items-center justify-end rounded-[14px] px-1 pb-1 pt-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0A818] ${
                  isActive
                    ? "bg-[#0E2250] text-white shadow-inner ring-1 ring-white/15"
                    : "text-blue-100 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="-mt-3.5 mb-0.5 transition-transform duration-200 group-hover:-translate-y-0.5">
                  {item.icon}
                </span>
                <span className="text-[11px] font-semibold leading-tight tracking-tight">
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
