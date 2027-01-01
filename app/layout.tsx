import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { GoogleTagManager } from "@next/third-parties/google";
import { cn } from "@/lib/utils";
import { VisitBeacon } from "@/components/site/visit-beacon";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const silkscreen = localFont({
  src: [
    { path: "./fonts/silkscreen-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/silkscreen-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-silkscreen",
  display: "swap",
  fallback: ["ui-monospace", "monospace"],
});

const plexMono = localFont({
  src: [
    { path: "./fonts/plex-mono-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/plex-mono-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-plex",
  display: "swap",
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
});

export const metadata: Metadata = {
  title: {
    default: "Maze, Alcyone, Mail & Farm · Four pixel robots at work",
    template: "%s · Four pixel robots at work",
  },
  description:
    "Four little robots you can watch in the browser. Maze AI is steered out of a maze it can't see by a small AI model, live. Alcyone is a baby language model you can talk to. Mail AI sorts spam from mail, including yours. Farm AI runs a whole pixel farm on its own.",
};

/** ID container GTM dari environment server. Dibaca saat build; kosong = GTM tidak dimuat. */
const GTM_ID = process.env.GTM_ID?.trim();

export const viewport: Viewport = {
  themeColor: "#0d0f14",
  viewportFit: "cover",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={cn("dark antialiased motion-safe:scroll-smooth", silkscreen.variable, plexMono.variable)}>
      <body className="min-h-dvh">
        {children}
        <VisitBeacon />
        {GTM_ID && <GoogleTagManager gtmId={GTM_ID} />}
        <Toaster position="bottom-center" offset={{ bottom: "1.5rem" }} mobileOffset={{ bottom: "6.5rem" }} />
      </body>
    </html>
  );
}
