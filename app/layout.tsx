import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cn } from "@/lib/utils";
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
  title: "Maze AI · Watch a robot learn its way out of a maze",
  description:
    "A little robot learns to escape a maze in three attempts: lost, then mapping, then the shortest route. A live pixel-art demo with a terminal log, running entirely in your browser.",
};

export const viewport: Viewport = {
  themeColor: "#0d0f14",
  viewportFit: "cover",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={cn("dark antialiased motion-safe:scroll-smooth", silkscreen.variable, plexMono.variable)}>
      <body className="min-h-dvh">
        {children}
        <Toaster position="bottom-center" offset={{ bottom: "1.5rem" }} mobileOffset={{ bottom: "6.5rem" }} />
      </body>
    </html>
  );
}
