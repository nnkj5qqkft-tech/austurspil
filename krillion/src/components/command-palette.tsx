"use client";

import * as React from "react";
import { Command } from "cmdk";
import { Dialog as D } from "radix-ui";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Clock, Compass, FolderHeart, Gamepad2, Layers, Loader2, PenSquare, Search, Tag, TrendingUp, User, X } from "lucide-react";
import { api, useMe } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Kbd } from "./ui";

interface Results {
  games: { id: number; slug: string; name: string; released: string | null; image: string | null }[];
  developers: { slug: string; name: string }[];
  publishers: { slug: string; name: string }[];
  franchises: { slug: string; name: string }[];
  genres: { slug: string; name: string }[];
  users: { username: string; displayName: string }[];
  collections: { id: number; title: string; username: string }[];
  reviews: { id: number; excerpt: string; hasSpoilers: boolean; gameName: string; username: string }[];
}

/** Highlights the matched part of `text` (case-insensitive). */
export function Highlight({ text, term }: { text: string; term: string }) {
  if (!term) return <>{text}</>;
  const i = text.toLowerCase().indexOf(term.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-accent-soft px-0.5 text-fg">{text.slice(i, i + term.length)}</mark>
      {text.slice(i + term.length)}
    </>
  );
}

const PAGES = [
  ["Discover games", "/discover"],
  ["Trending", "/trending"],
  ["Release calendar", "/calendar"],
  ["My library", "/library"],
  ["Backlog", "/backlog"],
  ["Wishlist", "/wishlist"],
  ["Statistics", "/stats"],
  ["Collections", "/collections"],
  ["Recommendations", "/recommendations"],
  ["Compare games", "/compare"],
  ["Gaming news", "/news"],
  ["Activity feed", "/activity"],
  ["Settings", "/settings"],
] as const;

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { me } = useMe();
  const [term, setTerm] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(term.trim()), 200);
    return () => clearTimeout(t);
  }, [term]);
  React.useEffect(() => {
    if (!open) setTerm("");
  }, [open]);

  const sugg = useQuery({ queryKey: ["search-suggestions"], queryFn: () => api<{ recent: { query: string }[]; popular: { query: string }[] }>("/search/suggestions"), enabled: open, staleTime: 30_000 });
  const res = useQuery({ queryKey: ["search", debounced], queryFn: () => api<Results>(`/search?q=${encodeURIComponent(debounced)}`), enabled: open && debounced.length >= 2, staleTime: 60_000, placeholderData: (p) => p });

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
    qc.invalidateQueries({ queryKey: ["search-suggestions"] });
  };
  const r = debounced.length >= 2 ? res.data : undefined;
  const itemCls = "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-fg aria-selected:bg-card";
  const groupCls = "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-subtle";
  const pages = PAGES.filter(([l]) => !term || l.toLowerCase().includes(term.toLowerCase()));
  const total = r ? Object.values(r).reduce((n, v) => n + (Array.isArray(v) ? v.length : 0), 0) : 0;

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-[var(--overlay)] backdrop-blur-[2px]" />
        <D.Content className="fixed left-1/2 top-[10vh] z-50 w-[calc(100vw-1.5rem)] max-w-2xl -translate-x-1/2 overflow-hidden rounded-2xl border border-line bg-bg-2 shadow-2xl focus:outline-none" aria-describedby={undefined}>
          <D.Title className="sr-only">Search Krillion</D.Title>
          <Command shouldFilter={false} loop className={groupCls}>
            <div className="flex items-center gap-3 border-b border-line px-4">
              {res.isFetching ? <Loader2 className="size-4 animate-spin text-subtle" /> : <Search className="size-4 text-subtle" />}
              <Command.Input value={term} onValueChange={setTerm} placeholder="Search games, developers, people, collections, reviews…" className="h-14 flex-1 bg-transparent text-[15px] text-fg placeholder:text-subtle focus:outline-none focus-visible:outline-none" />
              {term && (
                <button onClick={() => setTerm("")} aria-label="Clear search" className="text-subtle hover:text-fg">
                  <X className="size-4" />
                </button>
              )}
            </div>
            <Command.List className="max-h-[60vh] overflow-y-auto p-2">
              {debounced.length >= 2 && r && total === 0 && <Command.Empty className="px-3 py-10 text-center text-sm text-muted">No results for “{debounced}”. Check the spelling or try a shorter term.</Command.Empty>}
              {res.error && <div className="px-3 py-6 text-center text-sm text-red-400">{(res.error as Error).message}</div>}

              {!r && !term && (
                <>
                  {me && sugg.data?.recent.length ? (
                    <Command.Group heading="Recent searches">
                      {sugg.data.recent.map((s) => (
                        <Command.Item key={"r" + s.query} value={"recent " + s.query} onSelect={() => setTerm(s.query)} className={itemCls}>
                          <Clock className="size-4 text-subtle" /> {s.query}
                        </Command.Item>
                      ))}
                      <Command.Item value="clear recent" onSelect={async () => { await api("/search/recent", { method: "DELETE" }); sugg.refetch(); }} className={cn(itemCls, "text-xs text-subtle")}>
                        Clear recent searches
                      </Command.Item>
                    </Command.Group>
                  ) : null}
                  {sugg.data?.popular.length ? (
                    <Command.Group heading="Popular on Krillion">
                      {sugg.data.popular.map((s) => (
                        <Command.Item key={"p" + s.query} value={"popular " + s.query} onSelect={() => setTerm(s.query)} className={itemCls}>
                          <TrendingUp className="size-4 text-subtle" /> {s.query}
                        </Command.Item>
                      ))}
                    </Command.Group>
                  ) : null}
                </>
              )}

              {r?.games.length ? (
                <Command.Group heading="Games">
                  {r.games.map((g) => (
                    <Command.Item key={g.id} value={"game " + g.slug} onSelect={() => go(`/games/${g.slug}`)} className={itemCls}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {g.image ? <img src={g.image} alt="" className="h-8 w-14 rounded object-cover" loading="lazy" /> : <Gamepad2 className="size-4 text-subtle" />}
                      <span className="flex-1 truncate"><Highlight text={g.name} term={debounced} /></span>
                      <span className="text-xs text-subtle">{g.released?.slice(0, 4) ?? "TBA"}</span>
                    </Command.Item>
                  ))}
                  <Command.Item value="all games" onSelect={() => go(`/discover?q=${encodeURIComponent(debounced)}`)} className={cn(itemCls, "text-muted")}>
                    <Compass className="size-4 text-subtle" /> See all game results for “{debounced}”
                  </Command.Item>
                </Command.Group>
              ) : null}
              {r?.developers.length ? (
                <Command.Group heading="Developers">
                  {r.developers.map((d) => (
                    <Command.Item key={d.slug} value={"dev " + d.slug} onSelect={() => go(`/discover?developer=${d.slug}`)} className={itemCls}>
                      <Building2 className="size-4 text-subtle" /> <Highlight text={d.name} term={debounced} />
                    </Command.Item>
                  ))}
                </Command.Group>
              ) : null}
              {r?.publishers.length ? (
                <Command.Group heading="Publishers">
                  {r.publishers.map((d) => (
                    <Command.Item key={d.slug} value={"pub " + d.slug} onSelect={() => go(`/discover?publisher=${d.slug}`)} className={itemCls}>
                      <Building2 className="size-4 text-subtle" /> <Highlight text={d.name} term={debounced} />
                    </Command.Item>
                  ))}
                </Command.Group>
              ) : null}
              {r?.franchises.length ? (
                <Command.Group heading="Franchises">
                  {r.franchises.map((d) => (
                    <Command.Item key={d.slug} value={"fr " + d.slug} onSelect={() => go(`/discover?q=${encodeURIComponent(d.name)}`)} className={itemCls}>
                      <Layers className="size-4 text-subtle" /> <Highlight text={d.name} term={debounced} />
                    </Command.Item>
                  ))}
                </Command.Group>
              ) : null}
              {r?.genres.length ? (
                <Command.Group heading="Genres">
                  {r.genres.map((d) => (
                    <Command.Item key={d.slug} value={"genre " + d.slug} onSelect={() => go(`/discover?genres=${d.slug}`)} className={itemCls}>
                      <Tag className="size-4 text-subtle" /> <Highlight text={d.name} term={debounced} />
                    </Command.Item>
                  ))}
                </Command.Group>
              ) : null}
              {r?.users.length ? (
                <Command.Group heading="People">
                  {r.users.map((u) => (
                    <Command.Item key={u.username} value={"user " + u.username} onSelect={() => go(`/u/${u.username}`)} className={itemCls}>
                      <User className="size-4 text-subtle" /> <Highlight text={u.displayName} term={debounced} /> <span className="text-xs text-subtle">@<Highlight text={u.username} term={debounced} /></span>
                    </Command.Item>
                  ))}
                </Command.Group>
              ) : null}
              {r?.collections.length ? (
                <Command.Group heading="Collections">
                  {r.collections.map((c) => (
                    <Command.Item key={c.id} value={"col " + c.id} onSelect={() => go(`/collections/${c.id}`)} className={itemCls}>
                      <FolderHeart className="size-4 text-subtle" /> <span className="flex-1 truncate"><Highlight text={c.title} term={debounced} /></span>
                      <span className="text-xs text-subtle">by {c.username}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              ) : null}
              {r?.reviews.length ? (
                <Command.Group heading="Reviews">
                  {r.reviews.map((c) => (
                    <Command.Item key={c.id} value={"rev " + c.id} onSelect={() => go(`/reviews/${c.id}`)} className={itemCls}>
                      <PenSquare className="size-4 shrink-0 text-subtle" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{c.gameName} <span className="text-xs text-subtle">· {c.username}</span></span>
                        <span className="block truncate text-xs text-subtle">{c.hasSpoilers ? "Contains spoilers" : c.excerpt}</span>
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
              ) : null}

              {pages.length > 0 && (!r || term.length < 2 || total < 6) && (
                <Command.Group heading="Go to">
                  {pages.map(([label, href]) => (
                    <Command.Item key={href} value={"page " + label} onSelect={() => go(href)} className={itemCls}>
                      <Compass className="size-4 text-subtle" /> {label}
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>
            <div className="flex items-center gap-4 border-t border-line px-4 py-2 text-[11px] text-subtle">
              <span className="flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> navigate</span>
              <span className="flex items-center gap-1"><Kbd>↵</Kbd> open</span>
              <span className="flex items-center gap-1"><Kbd>esc</Kbd> close</span>
              <span className="ml-auto hidden sm:inline">Tip: press <Kbd>g</Kbd> then <Kbd>l</Kbd> to jump to your library</span>
            </div>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
