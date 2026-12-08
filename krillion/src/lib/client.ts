"use client";

import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import type { GameCard, MyGameState } from "./types";
import { withBase } from "./utils";

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

/**
 * Calls Krillion's data layer, which runs inside this browser tab (PostgreSQL in IndexedDB).
 * Same JSON contract as an HTTP API, so pages don't care where it runs.
 */
export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const { router } = await import("@/server/api");
  const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
  const req = new Request(`http://krillion.local/api${path}`, {
    method,
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const res = await router.handle(req);
  const text = await res.text();
  const ct = res.headers.get("Content-Type") ?? "";
  const data = text && ct.includes("json") ? JSON.parse(text) : text;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`, data?.code);
  return data as T;
}

/** Runs an export endpoint and saves the result as a file. */
export async function download(path: string, filename: string) {
  const { router } = await import("@/server/api");
  const res = await router.handle(new Request(`http://krillion.local/api${path}`));
  if (!res.ok) throw new ApiError(res.status, "Export failed");
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface Me {
  id: string;
  email: string;
  username: string;
  role: "user" | "moderator" | "admin";
  onboarded: boolean;
  displayName: string;
  avatarUrl: string | null;
}

export function useMe() {
  const q = useQuery({ queryKey: ["me"], queryFn: () => api<{ user: Me | null; rawgConfigured: boolean }>("/auth/me"), staleTime: 60_000 });
  return { me: q.data?.user ?? null, rawgConfigured: q.data?.rawgConfigured ?? true, loading: q.isLoading };
}

/** Map of gameId → the signed-in user's status, wishlist, rating. Powers the badges on every card. */
export function useLibraryIndex() {
  const { me } = useMe();
  return useQuery({
    queryKey: ["index"],
    queryFn: () => api<Record<number, MyGameState>>("/me/index"),
    enabled: Boolean(me),
    staleTime: 30_000,
  });
}

export function errMsg(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong.";
}

/** Mutation helper that toasts errors and invalidates the given keys. */
export function useAction<V>(fn: (v: V) => Promise<unknown>, opts: { invalidate?: QueryKey[]; success?: string | ((v: V) => string); onDone?: (v: V) => void } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (_d, v) => {
      for (const k of opts.invalidate ?? []) qc.invalidateQueries({ queryKey: k });
      const s = typeof opts.success === "function" ? opts.success(v) : opts.success;
      if (s) toast.success(s);
      opts.onDone?.(v);
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === "UNAUTHENTICATED") {
        toast.error("Set up your profile first.", { action: { label: "Set up", onClick: () => (window.location.href = withBase("/onboarding")) } });
      } else toast.error(errMsg(e));
    },
  });
}

export const LIBRARY_KEYS: QueryKey[] = [["index"], ["library"], ["game"], ["wishlist"], ["backlog"], ["stats"], ["home-section", "continue"], ["profile"]];

export function useGameActions() {
  return {
    setStatus: useAction(
      (v: { game: Pick<GameCard, "id" | "name">; status: string | null }) =>
        v.status ? api(`/me/library/${v.game.id}`, { method: "PUT", body: { status: v.status } }) : api(`/me/library/${v.game.id}`, { method: "DELETE" }),
      { invalidate: LIBRARY_KEYS, success: (v) => (v.status ? `${v.game.name} updated` : `${v.game.name} removed from your library`) },
    ),
    wishlist: useAction(
      (v: { game: Pick<GameCard, "id" | "name">; on: boolean }) =>
        api(`/me/wishlist/${v.game.id}`, { method: v.on ? "PUT" : "DELETE", body: v.on ? { notifyRelease: true } : undefined }),
      { invalidate: LIBRARY_KEYS, success: (v) => (v.on ? `Added ${v.game.name} to your wishlist` : `Removed ${v.game.name} from your wishlist`) },
    ),
  };
}
