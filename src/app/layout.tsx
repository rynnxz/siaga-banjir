import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, Barlow_Condensed } from "next/font/google";
import "./globals.css";
import { BottomNav } from "@/components/layout/BottomNav";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";
import { ActionConfirmGuard } from "@/components/ui/ActionConfirmGuard";

const body = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-body",
  display: "swap",
});

const signage = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-signage",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Siaga Banjir Medan: cek risiko banjir di kelurahanmu",
  description:
    "Peta risiko banjir Kota Medan dan Sumatera Utara dari data terbuka: riwayat kejadian, kondisi fisik wilayah, dan prakiraan cuaca BMKG.",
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
  themeColor: "#0F2E35",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${body.variable} ${signage.variable}`}
    >
      <body className="min-h-dvh overflow-x-hidden bg-[#F3F6F5] text-slate-900 antialiased">
        <PwaRegistrar />
        <ActionConfirmGuard />
        <BottomNav />
        <div className="min-w-0 md:pl-[84px] lg:pl-[216px]">{children}</div>
      </body>
    </html>
  );
}
