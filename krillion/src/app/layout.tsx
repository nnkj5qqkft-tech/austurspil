import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Krillion — your gaming life, organized", template: "%s · Krillion" },
  description: "Discover games, track your library and backlog, rate and review, and see your stats. Everything stays in your browser.",
};

export const viewport: Viewport = { themeColor: "#09090B", width: "device-width", initialScale: 1 };

// Applies saved appearance before first paint to avoid a theme/accent flash.
const bootScript = `try{var d=document.documentElement,p=JSON.parse(localStorage.getItem('kr-appearance')||'{}'),t=p.theme||'dark';if(t==='system'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}d.setAttribute('data-theme',t);if(p.accent)d.style.setProperty('--accent',p.accent);if(p.compact)d.dataset.compact='true';if(p.reducedMotion)d.dataset.reducedMotion='true';if(p.cardSize)d.dataset.cardSize=p.cardSize}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable} data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
