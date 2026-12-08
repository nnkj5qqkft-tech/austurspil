import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...v: ClassValue[]) => twMerge(clsx(v));

export function formatDate(d: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" }) {
  if (!d) return "";
  const date = typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + "T00:00:00") : new Date(d);
  return isNaN(+date) ? "" : date.toLocaleDateString(undefined, opts);
}

export function year(d: string | null | undefined) {
  return d ? d.slice(0, 4) : null;
}

export function timeAgo(d: string | Date) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(d);
}

export function daysUntil(d: string) {
  const t = new Date(d + "T00:00:00").getTime();
  return Math.ceil((t - Date.now()) / 86400000);
}

/** Display a 1–10 rating in the user's preferred scale. */
export function fmtRating(v: number | null | undefined, scale: "10" | "5" | "100" = "10") {
  if (v === null || v === undefined) return "–";
  if (scale === "5") return (v / 2).toFixed(v % 2 === 0 ? 0 : 1).replace(/\.0$/, "") + "/5";
  if (scale === "100") return Math.round(v * 10) + "";
  return (Number.isInteger(v) ? v.toString() : v.toFixed(1)) + "";
}

export function plural(n: number, one: string, many = one + "s") {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

export function initials(name: string) {
  return name
    .split(/[\s_]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join("");
}

/** The site is served from a sub-path on GitHub Pages; prefix it for raw (non-<Link>) navigation. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const withBase = (p: string) => `${BASE_PATH}${p}`;
