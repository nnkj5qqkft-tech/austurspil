import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers, DEFAULT_PREFS, type ClientPrefs } from "@/components/providers";
import { getSessionUser } from "@/server/auth";
import { getPrefs } from "@/server/profiles";
import { hasRawgKey } from "@/server/rawg";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Krillion — your gaming life, organized", template: "%s · Krillion" },
  description: "Discover games, track your library and backlog, rate and review, and follow friends.",
};

export const viewport: Viewport = { themeColor: "#09090B", width: "device-width", initialScale: 1 };

// Resolves "system" before paint to avoid a theme flash.
const themeScript = `try{var t=document.documentElement.getAttribute('data-theme-pref')||localStorage.getItem('kr-theme')||'dark';if(t==='system'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.setAttribute('data-theme',t)}catch(e){}`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getSessionUser().catch(() => null);
  let prefs: ClientPrefs = DEFAULT_PREFS;
  if (user) {
    const p = await getPrefs(user.id).catch(() => null);
    if (p) prefs = { ...DEFAULT_PREFS, ...(p as Partial<ClientPrefs>) };
  }
  const resolved = prefs.theme === "light" ? "light" : "dark";
  return (
    <html
      lang="en"
      className={inter.variable}
      data-theme={resolved}
      data-theme-pref={user ? prefs.theme : undefined}
      data-compact={String(prefs.compact)}
      data-reduced-motion={String(prefs.reducedMotion)}
      data-card-size={prefs.cardSize}
      style={{ ["--accent" as string]: prefs.accent }}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers me={user} prefs={prefs} rawgConfigured={hasRawgKey()}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
