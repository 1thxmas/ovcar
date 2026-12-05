import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { KitScripts } from "@/components/kit-scripts";
import { TourDriver } from "@/components/tour/driver";
import { sl } from "@/messages/sl";
import "./globals.css";

const KIT_CSS = ["system.css", "ui/cards.css", "motion/motion.css", "backgrounds/backgrounds.css", "layout/layout.css", "icons/icon.css"];

// The dealt :root block, exactly as `start.mjs css` printed it (docs/DESIGN.md).
const ROOT = `:root {
  --p-bg: #dfdedb; --p-surface: #d3d2ce; --p-ink: #26251e; --p-muted: #5a5850;
  --p-accent: #2456d6; --p-accent-ink: #ffffff; --p-action: #2456d6; --p-action-ink: #ffffff;
  --p-inv-bg: #26251e; --p-inv-surface: #313029; --p-inv-ink: #dfdedb; --p-inv-muted: #9e9d99;
  --p-inv-accent: #dfdedb; --p-inv-accent-ink: #26251e; --p-inv-action: #dfdedb; --p-inv-action-ink: #26251e;
  --font-display: "Host Grotesk", system-ui, sans-serif;
  --font-text: "Host Grotesk", system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  --display-weight: 500;
  --display-tracking: -0.035em;
  --display-tracking-xl: -0.04em;
}`;

const ENTER = "document.documentElement.classList.add('m-enter');setTimeout(()=>document.documentElement.classList.add('m-enter-done'),700);document.documentElement.classList.add('mo-js');setTimeout(()=>document.documentElement.classList.add('mo-safe'),2500)";

export const metadata: Metadata = {
  title: sl.meta.title,
  description: sl.meta.description,
  icons: { icon: "/favicon.svg" },
  // Absolute og:image URLs: SHOP_ORIGIN when set, else Next's own fallback (Vercel URL or localhost).
  ...(process.env.SHOP_ORIGIN ? { metadataBase: new URL(process.env.SHOP_ORIGIN) } : {}),
  // Shared by every route; the 1200×630 image comes from ./opengraph-image.tsx and ./twitter-image.tsx.
  openGraph: { type: "website", siteName: sl.brand, locale: "sl_SI", title: sl.og.title, description: sl.og.description },
  twitter: { card: "summary_large_image", title: sl.og.title, description: sl.og.description },
  other: { "site-kind": "software", "page-type": "software" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#dfdedb" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="sl" data-type="software" data-radius="sharp" data-ground="sand" data-buttons="tonal" data-motion="" suppressHydrationWarning>
      <head>
        <link rel="stylesheet" href="/fonts/fonts.css" />
        {KIT_CSS.map((f) => <link key={f} rel="stylesheet" href={`/assets/${f}`} />)}
        <style dangerouslySetInnerHTML={{ __html: ROOT }} />
        <script dangerouslySetInnerHTML={{ __html: ENTER }} />
        <link rel="modulepreload" href="/assets/moments/moments.js" />
        <link rel="modulepreload" href="/assets/moments/lib.js" />
        <link rel="modulepreload" href="/assets/moments/line-carries-colour/moment.js" />
      </head>
      <body>
        {children}
        <TourDriver />
        <KitScripts />
      </body>
    </html>
  );
}
