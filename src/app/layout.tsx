import type { Metadata } from "next";
import { IBM_Plex_Sans_Thai, JetBrains_Mono } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import { TeamStatsProvider } from "@/components/TeamStats";
import { AppBoot } from "@/components/AppBoot";
import { SETTINGS_BOOT_SCRIPT } from "@/lib/monitor-settings-boot";
import "./globals.css";

// CodeLab's Thai font (same as codelab-school-supa).
const plexThai = IBM_Plex_Sans_Thai({
  variable: "--font-plex-thai",
  weight: ["300", "400", "500", "600", "700"],
  subsets: ["thai", "latin"],
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "VEX Hub",
  description:
    "All-in-one toolkit for VEX Robotics — events, rankings, awards, match scouting, eligibility checks, and more.",
  icons: {
    icon: "/logo.svg",
    shortcut: "/logo.svg",
    apple: "/icons/apple-touch-icon.png",
  },
  manifest: "/manifest.webmanifest",
  // PWA: installable, full-screen on iOS home screen.
  appleWebApp: { capable: true, title: "VEX Hub", statusBarStyle: "black-translucent" },
};

export const viewport = {
  themeColor: "#d73428", // the red header
  viewportFit: "cover" as const,
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      className={`${plexThai.variable} ${jetbrains.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Theme + font size from the monitor settings, before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: SETTINGS_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full bg-background text-foreground">
        <TooltipProvider delayDuration={150}>
          <TeamStatsProvider>
            <AppBoot />
            {children}
          </TeamStatsProvider>
        </TooltipProvider>
      </body>
    </html>
  );
}
