import type { Metadata, Viewport } from "next";
import { Anton, Fraunces, Inter } from "next/font/google";
import "./globals.css";
import { BottomNav } from "@/components/layout/BottomNav";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";
import { ActionConfirmGuard } from "@/components/ui/ActionConfirmGuard";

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
  title: "Peta Banjir Medan: Dashboard Analitik Spasial, ML & AI Risiko Banjir (Pratinjau Sumut)",
  description:
    "Dashboard analitik spasial 3D/2D & AI risiko banjir Kota Medan (151 kelurahan, 2.269 sel H3 30 m, benchmark 3 model ML, Simulator What-If, prakiraan BMKG, dan Pratinjau Sumut beta).",
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Peta Banjir Medan",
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
      <body className="min-h-dvh overflow-x-hidden bg-[#FAF8F3] text-slate-900 antialiased">
        <PwaRegistrar />
        <ActionConfirmGuard />
        <BottomNav />
        <div className="min-w-0 md:pl-[84px] lg:pl-[216px]">{children}</div>
      </body>
    </html>
  );
}
