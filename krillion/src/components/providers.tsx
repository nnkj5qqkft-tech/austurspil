"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { Toaster } from "sonner";
import { ApiError, api, type Me } from "@/lib/client";
import { GameDialogsProvider } from "./game-dialogs";
import { ConfirmProvider, TipProvider } from "./ui";

export interface ClientPrefs {
  theme: "dark" | "light" | "system";
  accent: string;
  compact: boolean;
  reducedMotion: boolean;
  cardSize: "sm" | "md" | "lg";
  ratingDisplay: "10" | "5" | "100";
  showSpoilers: boolean;
  hideMature: boolean;
  defaultLibraryView: "grid" | "compact" | "list";
}

export const DEFAULT_PREFS: ClientPrefs = {
  theme: "dark",
  accent: "#8B5CF6",
  compact: false,
  reducedMotion: false,
  cardSize: "md",
  ratingDisplay: "10",
  showSpoilers: false,
  hideMature: true,
  defaultLibraryView: "grid",
};

const PrefsCtx = React.createContext<ClientPrefs>(DEFAULT_PREFS);
export const usePrefs = () => React.useContext(PrefsCtx);

/** Applies appearance preferences (theme, accent, density, motion) to <html>. */
function PrefsApplier({ initial, children }: { initial: ClientPrefs; children: React.ReactNode }) {
  const q = useQuery({
    queryKey: ["prefs"],
    queryFn: async () => ({ ...DEFAULT_PREFS, ...((await api<{ prefs: Partial<ClientPrefs> }>("/me/prefs")).prefs) }),
    initialData: initial,
    staleTime: 60_000,
    enabled: false,
  });
  const p = q.data ?? initial;
  React.useEffect(() => {
    const html = document.documentElement;
    const apply = () => {
      const dark = p.theme === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : p.theme === "dark";
      html.dataset.theme = dark ? "dark" : "light";
    };
    apply();
    html.style.setProperty("--accent", p.accent);
    html.dataset.compact = String(p.compact);
    html.dataset.reducedMotion = String(p.reducedMotion);
    html.dataset.cardSize = p.cardSize;
    try {
      localStorage.setItem("kr-theme", p.theme);
    } catch {}
    if (p.theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [p]);
  return (
    <PrefsCtx.Provider value={p}>
      <MotionConfig reducedMotion={p.reducedMotion ? "always" : "user"}>{children}</MotionConfig>
    </PrefsCtx.Provider>
  );
}

export function Providers({ children, me, prefs, rawgConfigured }: { children: React.ReactNode; me: Me | null; prefs: ClientPrefs; rawgConfigured: boolean }) {
  const [client] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            refetchOnWindowFocus: false,
            retry: (n, e) => !(e instanceof ApiError && ((e.status >= 400 && e.status < 500) || e.code === "RAWG_KEY_MISSING" || e.code === "RAWG_KEY_INVALID")) && n < 2,
          },
        },
      }),
  );
  // Seed the session so the first render already knows who is signed in.
  React.useState(() => client.setQueryData(["me"], { user: me, rawgConfigured }));
  return (
    <QueryClientProvider client={client}>
      <PrefsApplier initial={prefs}>
        <TipProvider>
          <ConfirmProvider>
            <GameDialogsProvider>{children}</GameDialogsProvider>
          </ConfirmProvider>
        </TipProvider>
      </PrefsApplier>
      <Toaster
        position="bottom-right"
        theme={prefs.theme === "light" ? "light" : "dark"}
        toastOptions={{ className: "!bg-bg-2 !border-line !text-fg !rounded-xl !text-[13px]" }}
        offset={{ bottom: 80 }}
        mobileOffset={{ bottom: 76 }}
      />
    </QueryClientProvider>
  );
}
