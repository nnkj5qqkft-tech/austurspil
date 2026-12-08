/**
 * RAWG Video Games Database client (https://rawg.io/apidocs).
 * - Each player brings their own free key (Settings → Game data); it's stored only in their browser.
 * - Responses are cached in Postgres (api_cache) and concurrent identical requests are deduplicated.
 * - Every upstream call is logged to api_requests for the admin usage monitor.
 * RAWG's terms require attribution with a link back to rawg.io wherever its data is shown.
 */
import { HttpError } from "./http";
import { one, sql } from "./db";

const BASE = "https://api.rawg.io/api";

export class MissingKeyError extends HttpError {
  constructor() {
    super(503, "Game data needs a free RAWG API key. Add yours in Settings → Game data.", "RAWG_KEY_MISSING");
  }
}

export const RAWG_KEY_STORAGE = "kr-rawg-key";
export function rawgKey(): string | null {
  if (typeof window === "undefined") return process.env.RAWG_API_KEY || null;
  try {
    return localStorage.getItem(RAWG_KEY_STORAGE) || null;
  } catch {
    return null;
  }
}
export const hasRawgKey = () => Boolean(rawgKey());

const inflight = new Map<string, Promise<unknown>>();

type Params = Record<string, string | number | boolean | undefined | null>;

function cacheKey(path: string, params: Params) {
  const entries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`);
  return `rawg:${path}?${entries.join("&")}`;
}

export async function cached<T>(key: string, ttlSec: number, load: () => Promise<T>): Promise<T> {
  const hit = await one<{ value: T }>(`select value from api_cache where key = $1 and expires_at > now()`, [key]);
  if (hit) return hit.value;
  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const p = (async () => {
    try {
      const value = await load();
      await sql(
        `insert into api_cache (key, value, expires_at) values ($1, $2, now() + make_interval(secs => $3))
         on conflict (key) do update set value = excluded.value, expires_at = excluded.expires_at`,
        [key, JSON.stringify(value), ttlSec],
      );
      return value;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

/** Returns a stale cache entry (ignoring expiry) — used as a fallback when RAWG is unreachable. */
async function stale<T>(key: string) {
  return (await one<{ value: T }>(`select value from api_cache where key = $1`, [key]))?.value ?? null;
}

export async function rawgFetch<T>(path: string, params: Params = {}): Promise<T> {
  const key = rawgKey();
  if (!key) throw new MissingKeyError();
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  url.searchParams.set("key", key);
  const started = Date.now();
  let status = 0;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    status = res.status;
    if (res.status === 404) throw new HttpError(404, "That game couldn't be found.", "NOT_FOUND");
    if (res.status === 401 || res.status === 403) throw new HttpError(503, "RAWG rejected your API key. Check it in Settings → Game data.", "RAWG_KEY_INVALID");
    if (res.status === 429) throw new HttpError(503, "The game database rate limit was reached. Please try again later.", "RAWG_RATE_LIMIT");
    if (!res.ok) throw new HttpError(502, "The game database is having trouble right now.", "RAWG_ERROR");
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, "Couldn't reach the game database. Check your connection.", "RAWG_UNREACHABLE");
  } finally {
    sql(`insert into api_requests (provider, endpoint, status, duration_ms) values ('rawg', $1, $2, $3)`, [
      path.replace(/^\/games\/[^/]+/, "/games/:id"),
      status || null,
      Date.now() - started,
    ]).catch(() => {});
  }
}

/** Cached RAWG GET. Falls back to stale cache when the upstream call fails for transient reasons. */
export async function rawg<T>(path: string, params: Params, ttlSec: number, transform?: (raw: unknown) => Promise<T> | T): Promise<T> {
  const key = cacheKey(path, params);
  try {
    return await cached(key, ttlSec, async () => {
      const raw = await rawgFetch<unknown>(path, params);
      return transform ? await transform(raw) : (raw as T);
    });
  } catch (e) {
    if (e instanceof HttpError && ["RAWG_ERROR", "RAWG_UNREACHABLE", "RAWG_RATE_LIMIT"].includes(e.code ?? "")) {
      const old = await stale<T>(key);
      if (old) return old;
    }
    throw e;
  }
}

/** RAWG media CDN supports server-side resizing; use it to avoid shipping 4K images to cards. */
export function resized(url: string | null | undefined, width: 420 | 640 | 1280 | 1920 = 640) {
  if (!url) return null;
  if (!url.includes("media.rawg.io/media/")) return url;
  if (url.includes("/media/resize/") || url.includes("/media/crop/")) return url;
  return url.replace("/media/", `/media/resize/${width}/-/`);
}
