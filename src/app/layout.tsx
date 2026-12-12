import type { Metadata, Viewport } from "next";
import { Anton, Fraunces, Inter } from "next/font/google";
import "./globals.css";
import { BottomNav } from "@/components/layout/BottomNav";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  weight: ["500", "600", "700"],
  variable: "--font-fraunces",
  display: "swap",
});

const anton = Anton({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-anton",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Siaga Banjir Sumut: Peta 3D/2D, Laporan Warga & Analitik Sumatera Utara",
  description:
    "Dashboard peta 3D/2D kerawanan banjir se-Sumatera Utara (33 Kab/Kota + pilot detail 151 kelurahan Kota Medan) berbasis open data: laporan warga berfoto, riwayat 2020-2026, prakiraan BMKG, dan skor risiko indikatif.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Siaga Banjir Sumut",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#16326E",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${inter.variable} ${fraunces.variable} ${anton.variable}`}
    >
      <body className="min-h-dvh bg-[#FAF8F3] text-slate-900 antialiased">
        <PwaRegistrar />
        <BottomNav />
        <div className="md:pl-[84px] lg:pl-[216px]">{children}</div>
      </body>
    </html>
  );
}
