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
    <svg viewBox="0 0 44 40" className="h-8 w-9 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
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
    <svg viewBox="0 0 44 40" className="h-8 w-9 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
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
    <svg viewBox="0 0 44 40" className="h-8 w-9 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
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

function ReferenceBookIcon() {
  return (
    <svg viewBox="0 0 44 40" className="h-8 w-9 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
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
    <svg viewBox="0 0 44 40" className="h-8 w-9 drop-shadow-[0_2px_4px_rgba(15,23,42,0.3)]" aria-hidden="true">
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

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Peta", desc: "Peta 3D/2D Sumut", icon: <MapFoldIcon /> },
  { href: "/riwayat", label: "Riwayat", desc: "Grafik & koroplet", icon: <HistoryCalendarIcon /> },
  { href: "/cuaca", label: "Cuaca", desc: "BMKG & nowcast", icon: <WeatherCloudIcon /> },
  { href: "/referensi", label: "Referensi", desc: "Sumber & lisensi", icon: <ReferenceBookIcon /> },
  { href: "/lencana", label: "Lencana", desc: "Paspor pelapor", icon: <BadgeSunburstIcon /> },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <>
      {/* Tablet (rail kompak 84px) & Desktop (sidebar 216px) di sisi kiri */}
      <aside
        aria-label="Sidebar navigasi utama"
        className="fixed inset-y-0 left-0 z-40 hidden w-[84px] flex-col justify-between bg-[#16326E] px-2.5 py-4 text-white shadow-[4px_0_24px_rgba(12,28,66,0.28)] ring-1 ring-white/10 md:flex lg:w-[216px] lg:px-3.5"
      >
        <div className="flex flex-col gap-5">
          <Link
            href="/"
            className="flex items-center justify-center gap-2.5 rounded-2xl bg-white/10 p-2 transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#F0A818] lg:justify-start lg:px-2.5"
          >
            <MascotLogo size="sm" />
            <div className="hidden min-w-0 flex-col leading-tight lg:flex">
              <span className="truncate text-xs font-black tracking-wider text-white uppercase">
                Peta Banjir
              </span>
              <span className="truncate text-[10px] font-semibold text-[#FCD34D]">
                Medan &amp; Sumut
              </span>
            </div>
          </Link>

          <nav aria-label="Navigasi desktop" className="flex flex-col gap-1.5">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  title={item.label}
                  className={`group flex min-h-12 items-center justify-center gap-3 rounded-xl px-2 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0A818] lg:justify-start lg:px-3 ${
                    isActive
                      ? "bg-[#0E2250] text-white shadow-inner ring-1 ring-[#F0A818]/50"
                      : "text-blue-100 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="shrink-0 transition-transform duration-150 group-hover:scale-105">
                    {item.icon}
                  </span>
                  <div className="hidden min-w-0 flex-col lg:flex">
                    <span className="truncate text-sm font-bold leading-tight">
                      {item.label}
                    </span>
                    <span className="truncate text-[10px] font-medium text-blue-200">
                      {item.desc}
                    </span>
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="hidden rounded-xl bg-white/8 p-3 text-[11px] leading-relaxed text-blue-100 lg:block">
          <p className="font-bold text-[#FCD34D]">Cakupan Wilayah</p>
          <p className="mt-0.5 text-blue-100/90">
            Fokus Sumatera Utara (detail 21 kecamatan &amp; 151 kelurahan Kota Medan).
          </p>
          <div className="mt-2.5 flex flex-col gap-1.5">
            <Link
              href="/labs"
              className={`inline-flex min-h-9 w-full items-center justify-center rounded-lg px-2.5 text-[11px] font-bold transition ${
                pathname.startsWith("/labs")
                  ? "bg-[#F0A818] text-[#0E2250]"
                  : "bg-[#0E2250] text-[#FCD34D] hover:bg-white/15"
              }`}
            >
              Labs: Rute Aman &amp; DEM
            </Link>
            <Link
              href="/pemerintah"
              className={`inline-flex min-h-9 w-full items-center justify-center rounded-lg px-2.5 text-[11px] font-bold transition ${
                pathname.startsWith("/pemerintah")
                  ? "bg-[#F0A818] text-[#0E2250]"
                  : "bg-[#0E2250] text-blue-100 hover:bg-white/15"
              }`}
            >
              Ringkasan Instansi (/pemerintah)
            </Link>
          </div>
        </div>
      </aside>

      {/* Mobile (<768px): floating bottom-nav pil biru tua sesuai referensi §2b */}
      <nav
        aria-label="Navigasi utama mobile"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden"
      >
        <div className="pointer-events-auto grid w-full max-w-[520px] grid-cols-5 items-end gap-1 rounded-[20px] bg-[#16326E] px-1.5 pb-1.5 pt-1 text-white shadow-[0_10px_28px_rgba(15,35,85,0.4)] ring-1 ring-white/15">
          {NAV_ITEMS.map((item) => {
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
                <span className="-mt-4 mb-0.5 transition-transform duration-200 group-hover:-translate-y-0.5">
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
