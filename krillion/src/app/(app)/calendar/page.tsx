"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bell, ChevronLeft, ChevronRight, Heart } from "lucide-react";
import { api, LIBRARY_KEYS, useAction, useGameActions, useMe } from "@/lib/client";
import type { GameCard, Ref } from "@/lib/types";
import { cn, daysUntil, formatDate } from "@/lib/utils";
import { Badge, Button, EmptyState, ErrorState, PageHeader, Segmented, Select, Skeleton, Tip } from "@/components/ui";

type Release = GameCard & { wishlisted: boolean; precision: "listed" | "estimated" | "tba" };
type View = "month" | "week" | "timeline";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function range(view: View, anchor: Date): [Date, Date] {
  if (view === "week") {
    const start = addDays(anchor, -anchor.getDay());
    return [start, addDays(start, 6)];
  }
  if (view === "timeline") return [anchor, addDays(anchor, 89)];
  return [new Date(anchor.getFullYear(), anchor.getMonth(), 1), new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0)];
}

function PrecisionBadge({ p }: { p: Release["precision"] }) {
  if (p === "tba") return <Tip content="No release date announced"><span><Badge tone="warning">TBA</Badge></span></Tip>;
  if (p === "estimated") return <Tip content="Dated Dec 31 — usually a placeholder for 'sometime this year'"><span><Badge tone="warning">Estimated</Badge></span></Tip>;
  return null;
}

export default function CalendarPage() {
  const { me } = useMe();
  const [view, setView] = React.useState<View>("month");
  const [anchor, setAnchor] = React.useState(() => new Date());
  const [platform, setPlatform] = React.useState("");
  const [genre, setGenre] = React.useState("");
  const [wishlist, setWishlist] = React.useState(false);
  const [from, to] = range(view, anchor);
  const qs = new URLSearchParams({ from: iso(from), to: iso(to), pages: view === "week" ? "1" : "3" });
  if (platform) qs.set("platforms", platform);
  if (genre) qs.set("genres", genre);
  if (wishlist) qs.set("wishlist", "1");
  const q = useQuery({ queryKey: ["calendar", qs.toString()], queryFn: () => api<{ releases: Release[]; unannounced: Release[] }>(`/calendar?${qs}`), staleTime: 600_000 });
  const filters = useQuery({ queryKey: ["filters"], queryFn: () => api<{ platforms: { key: string; label: string; available: boolean }[]; genres: Ref[] }>("/catalog/filters"), staleTime: 3600_000 });
  const a = useGameActions();
  const remind = useAction((g: Release) => api(`/me/wishlist/${g.id}`, { method: "PUT", body: { notifyRelease: true } }), { invalidate: [...LIBRARY_KEYS, ["calendar"]], success: (g) => `We'll remind you when ${g.name} releases` });

  const shift = (n: number) => {
    if (view === "month") setAnchor(new Date(anchor.getFullYear(), anchor.getMonth() + n, 1));
    else if (view === "week") setAnchor(addDays(anchor, 7 * n));
    else setAnchor(addDays(anchor, 90 * n));
  };
  const byDate = new Map<string, Release[]>();
  for (const r of q.data?.releases ?? []) {
    const k = r.released!;
    byDate.set(k, [...(byDate.get(k) ?? []), r]);
  }
  const today = iso(new Date());
  const title = view === "month" ? formatDate(iso(from), { month: "long", year: "numeric" }) : `${formatDate(iso(from), { month: "short", day: "numeric" })} – ${formatDate(iso(to), { month: "short", day: "numeric", year: "numeric" })}`;

  const Mini = ({ g }: { g: Release }) => (
    <Link href={`/game?slug=${g.slug}`} className={cn("group flex items-center gap-1.5 truncate rounded px-1 py-0.5 text-[11px] hover:bg-card-hover", g.wishlisted ? "text-accent" : "text-muted hover:text-fg")} title={g.name}>
      {g.wishlisted && <Heart className="size-2.5 shrink-0 fill-current" />}
      <span className="truncate">{g.name}</span>
    </Link>
  );

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader title="Release calendar" description="Release dates as listed by RAWG. Dates can change; TBA and placeholder dates are marked." />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button size="icon-sm" onClick={() => shift(-1)} aria-label="Previous"><ChevronLeft className="size-4" /></Button>
          <Button size="sm" onClick={() => setAnchor(new Date())}>Today</Button>
          <Button size="icon-sm" onClick={() => shift(1)} aria-label="Next"><ChevronRight className="size-4" /></Button>
        </div>
        <h2 className="min-w-48 text-[15px] font-semibold">{title}</h2>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Select className="w-auto" value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="Platform" disabled={wishlist}>
            <option value="">All platforms</option>
            {filters.data?.platforms.filter((p) => p.available).map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </Select>
          <Select className="w-auto" value={genre} onChange={(e) => setGenre(e.target.value)} aria-label="Genre" disabled={wishlist}>
            <option value="">All genres</option>
            {filters.data?.genres.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
          </Select>
          {me && <Button size="sm" variant={wishlist ? "primary" : "secondary"} aria-pressed={wishlist} onClick={() => setWishlist((w) => !w)}><Heart className="size-4" /> Wishlist only</Button>}
          <Segmented value={view} onChange={setView} options={[{ value: "month", label: "Month" }, { value: "week", label: "Week" }, { value: "timeline", label: "Timeline" }]} />
        </div>
      </div>

      {q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : q.isLoading ? <Skeleton className="h-[520px]" /> : view === "month" ? (
        <div className="overflow-hidden rounded-xl border border-line">
          <div className="grid grid-cols-7 border-b border-line bg-bg-2 text-center text-[11px] font-medium uppercase tracking-wider text-subtle">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-2">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: from.getDay() }, (_, i) => <div key={`b${i}`} className="min-h-28 border-b border-r border-line bg-bg-2/40" />)}
            {Array.from({ length: to.getDate() }, (_, i) => {
              const d = iso(new Date(from.getFullYear(), from.getMonth(), i + 1));
              const list = byDate.get(d) ?? [];
              return (
                <div key={d} className={cn("min-h-28 border-b border-r border-line p-1.5", d === today && "bg-accent-soft")}>
                  <div className={cn("mb-1 text-right text-xs", d === today ? "font-semibold text-accent" : "text-subtle")}>{i + 1}</div>
                  <div className="space-y-0.5">
                    {list.slice(0, 4).map((g) => <Mini key={g.id} g={g} />)}
                    {list.length > 4 && <Tip content={list.slice(4).map((g) => g.name).join(", ")}><span className="block px-1 text-[10px] text-subtle">+{list.length - 4} more</span></Tip>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {[...byDate.entries()].sort(([x], [y]) => x.localeCompare(y)).map(([date, list]) => (
            <section key={date} className="grid gap-3 md:grid-cols-[160px_1fr]">
              <div className="md:sticky md:top-20 md:self-start">
                <div className={cn("text-sm font-semibold", date === today && "text-accent")}>{formatDate(date, { weekday: "short", month: "short", day: "numeric" })}</div>
                <div className="text-xs text-subtle">{date === today ? "Today" : daysUntil(date) > 0 ? `in ${daysUntil(date)} days` : `${-daysUntil(date)} days ago`}</div>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {list.map((g) => (
                  <li key={g.id} className="flex items-center gap-3 rounded-xl border border-line bg-card p-2">
                    <Link href={`/game?slug=${g.slug}`} className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {g.image ? <img src={g.image} alt="" className="h-12 w-20 rounded-md object-cover" loading="lazy" /> : <span className="block h-12 w-20 rounded-md bg-bg-2" />}
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link href={`/game?slug=${g.slug}`} className="block truncate text-[13px] font-medium hover:text-accent">{g.name}</Link>
                      <div className="flex items-center gap-1.5 text-[11px] text-subtle"><span className="truncate">{g.genres.slice(0, 2).map((x) => x.name).join(", ") || "—"}</span><PrecisionBadge p={g.precision} /></div>
                    </div>
                    {me && (g.wishlisted ? (
                      daysUntil(date) > 0 && <Tip content="Remind me on release day"><Button size="icon-sm" variant="ghost" aria-label="Turn on release reminder" onClick={() => remind.mutate(g)}><Bell className="size-4" /></Button></Tip>
                    ) : (
                      <Tip content="Add to wishlist"><Button size="icon-sm" variant="ghost" aria-label="Add to wishlist" onClick={() => a.wishlist.mutate({ game: g, on: true })}><Heart className="size-4" /></Button></Tip>
                    ))}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!byDate.size && <EmptyState title="No releases in this range">Try another week, platform or genre.</EmptyState>}
        </div>
      )}

      {q.data?.unannounced.length ? (
        <section className="mt-10">
          <h2 className="mb-3 text-[15px] font-semibold">Wishlisted, date not announced</h2>
          <ul className="flex flex-wrap gap-2">
            {q.data.unannounced.map((g) => <li key={g.id}><Link href={`/game?slug=${g.slug}`} className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-[13px] hover:border-subtle/50">{g.name} <Badge tone="warning">TBA</Badge></Link></li>)}
          </ul>
        </section>
      ) : null}
      <p className="mt-6 text-[11px] text-subtle">The calendar shows up to 120 of the most-followed releases per range. Wishlisted games are highlighted. Release data from <a className="underline" href="https://rawg.io" target="_blank" rel="noreferrer">RAWG</a>.</p>
    </div>
  );
}
