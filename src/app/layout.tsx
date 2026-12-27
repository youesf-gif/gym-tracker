import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { UnitProvider } from "@/components/UnitProvider";
import { SyncProvider } from "@/components/SyncProvider";
import { PwaRegistrar } from "@/components/PwaRegistrar";

const barlow = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-barlow",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "IRONLOG — Progressive Overload Tracker",
  description:
    "High-contrast athletic gym weight & progressive overload tracker with plate calculator, rest timer, and PR analytics.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "IRONLOG",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/icon-192.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0A0B0D",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${barlow.variable} ${inter.variable} ${jetbrains.variable}`}
    >
      <body className="min-h-screen bg-[#050607] text-[#F4F5F7] antialiased">
        <PwaRegistrar />
        <SyncProvider>
          <UnitProvider>{children}</UnitProvider>
        </SyncProvider>
      </body>
    </html>
  );
}
