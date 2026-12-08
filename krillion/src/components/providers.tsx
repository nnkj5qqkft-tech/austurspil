"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { Toaster } from "sonner";
import { ApiError, api } from "@/lib/client";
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

/** Loads appearance preferences from the local database and applies them to <html>. */
function PrefsApplier({ children }: { children: React.ReactNode }) {
  const q = useQuery({
    queryKey: ["prefs"],
    queryFn: async () => {
      try {
        return { ...DEFAULT_PREFS, ...((await api<{ prefs: Partial<ClientPrefs> }>("/me/prefs")).prefs) };
      } catch {
        return DEFAULT_PREFS; // no profile yet
      }
    },
    staleTime: Infinity,
  });
  const p = q.data ?? DEFAULT_PREFS;
  React.useEffect(() => {
    if (!q.data) return;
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
      localStorage.setItem("kr-appearance", JSON.stringify({ theme: p.theme, accent: p.accent, compact: p.compact, reducedMotion: p.reducedMotion, cardSize: p.cardSize }));
    } catch {}
    if (p.theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [p, q.data]);
  return (
    <PrefsCtx.Provider value={p}>
      <MotionConfig reducedMotion={p.reducedMotion ? "always" : "user"}>{children}</MotionConfig>
    </PrefsCtx.Provider>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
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
  return (
    <QueryClientProvider client={client}>
      <PrefsApplier>
        <TipProvider>
          <ConfirmProvider>
            <GameDialogsProvider>{children}</GameDialogsProvider>
          </ConfirmProvider>
        </TipProvider>
      </PrefsApplier>
      <Toaster
        position="bottom-right"
        theme="system"
        toastOptions={{ className: "!bg-bg-2 !border-line !text-fg !rounded-xl !text-[13px]" }}
        offset={{ bottom: 80 }}
        mobileOffset={{ bottom: 76 }}
      />
    </QueryClientProvider>
  );
}
