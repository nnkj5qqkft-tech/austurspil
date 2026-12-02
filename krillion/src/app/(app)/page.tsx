"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Heart, Info, Play, Settings2, Star, X } from "lucide-react";
import { api, useAction, useGameActions, useLibraryIndex, useMe } from "@/lib/client";
import { HOME_SECTIONS, type GameCard, type LibraryEntry } from "@/lib/types";
import { PARENT_LABELS } from "@/lib/platforms";
import { cn, formatDate, fmtRating } from "@/lib/utils";
import { Carousel, GameRow } from "@/components/games";
import { ActivityItem, CollectionCard, ReviewCard, type ActivityRow, type CollectionRow, type ReviewRow } from "@/components/social";
import { usePrefs } from "@/components/providers";
import { Badge, Button, Dialog, ErrorState, LinkButton, MissingKeyNotice, Progress, SectionHeader, Skeleton, Switch, Tip } from "@/components/ui";

interface Hero extends GameCard {
  headline: string | null;
  description: string | null;
  backdrop: string | null;
  community: { averageRating: number | null; ratingCount: number };
  trailer: string | null;
}
interface HomeData {
  hero: Hero[];
  heroSource: "featured" | "trending";
  sections: { key: string; visible: boolean }[];
  announcements: { id: number; title: string; body: string; level: string }[];
  rawgConfigured: boolean;
}

const SECTION_LINKS: Record<string, string> = {
  trending: "/trending",
  recent: "/new-releases",
  coming: "/upcoming",
  anticipated: "/upcoming",
  top_rated: "/top-rated",
  indie: "/discover?genres=indie",
  recommended: "/recommendations",
  continue: "/library/playing",
  recent_reviews: "/reviews",
  friend_activity: "/activity",
  community_collections: "/collections?tab=community",
};

export default function HomePage() {
  const { me } = useMe();
  const q = useQuery({ queryKey: ["home"], queryFn: () => api<HomeData>("/home") });
  const [customize, setCustomize] = React.useState(false);
  const [dismissed, setDismissed] = React.useState<number[]>([]);
  React.useEffect(() => setDismissed(JSON.parse(localStorage.getItem("kr-dismissed-ann") ?? "[]")), []);

  return (
    <div className="mx-auto max-w-[1600px] space-y-10">
      {q.data?.announcements
        .filter((a) => !dismissed.includes(a.id))
        .map((a) => (
          <div key={a.id} role="status" className={cn("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm", a.level === "warning" ? "border-amber-500/25 bg-amber-500/5" : "border-accent/25 bg-accent-soft")}>
            <Info className="mt-0.5 size-4 shrink-0 text-accent" />
            <div className="flex-1"><b className="font-medium text-fg">{a.title}</b> <span className="text-muted">{a.body}</span></div>
            <button aria-label="Dismiss announcement" onClick={() => { const d = [...dismissed, a.id]; setDismissed(d); localStorage.setItem("kr-dismissed-ann", JSON.stringify(d)); }} className="text-subtle hover:text-fg"><X className="size-4" /></button>
          </div>
        ))}
      {me && !me.onboarded && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3">
          <div className="text-sm"><b className="font-medium">Personalize Krillion.</b> <span className="text-muted">Pick your platforms, genres and favorites to tune your homepage.</span></div>
          <LinkButton href="/onboarding" size="sm" variant="primary">Finish setup</LinkButton>
        </div>
      )}
      {q.data && !q.data.rawgConfigured && <MissingKeyNotice />}
      {q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : <HeroCarousel items={q.data?.hero} loading={q.isLoading} source={q.data?.heroSource} />}
      {q.data && (
        <>
          {q.data.sections.filter((s) => s.visible).map((s) => <HomeSection key={s.key} sectionKey={s.key} />)}
          <div className="flex justify-center">
            <Button variant="ghost" size="sm" onClick={() => (me ? setCustomize(true) : (location.href = "/login"))}>
              <Settings2 className="size-4" /> Customize homepage
            </Button>
          </div>
          {customize && <CustomizeDialog sections={q.data.sections} onClose={() => setCustomize(false)} />}
        </>
      )}
    </div>
  );
}

function HeroCarousel({ items, loading, source }: { items?: Hero[]; loading: boolean; source?: string }) {
  const [i, setI] = React.useState(0);
  const [trailer, setTrailer] = React.useState<Hero | null>(null);
  const [paused, setPaused] = React.useState(false);
  const idx = useLibraryIndex();
  const a = useGameActions();
  const { me } = useMe();
  const { ratingDisplay } = usePrefs();
  const n = items?.length ?? 0;
  React.useEffect(() => {
    if (n < 2 || paused) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 8000);
    return () => clearInterval(t);
  }, [n, paused]);
  if (loading) return <Skeleton className="aspect-[21/9] min-h-[380px] w-full rounded-2xl" />;
  if (!items?.length) return null;
  const g = items[i % n];
  const wished = idx.data?.[g.id]?.wishlisted;
  return (
    <section aria-roledescription="carousel" aria-label="Featured games" className="relative overflow-hidden rounded-2xl border border-line bg-card" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="relative aspect-[4/5] min-h-[420px] sm:aspect-[21/9] sm:min-h-[400px]">
        <AnimatePresence initial={false}>
          <motion.div key={g.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }} className="absolute inset-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {g.backdrop && <img src={g.backdrop} alt="" className="h-full w-full object-cover" fetchPriority="high" />}
          </motion.div>
        </AnimatePresence>
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-bg/90 via-bg/30 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 lg:p-10">
          <AnimatePresence mode="wait">
            <motion.div key={g.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }} className="max-w-2xl">
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                <Badge tone="accent">{source === "featured" ? "Featured" : "Trending"}</Badge>
                {g.genres.slice(0, 3).map((x) => <span key={x.id} className="text-white/70">{x.name}</span>)}
              </div>
              <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-5xl">{g.name}</h2>
              {g.headline && <p className="mt-2 text-sm font-medium text-white/90">{g.headline}</p>}
              {g.description && <p className="mt-3 line-clamp-2 max-w-xl text-sm text-white/70 sm:line-clamp-3">{g.description}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/70">
                <span>{g.tba ? "Release date TBA" : g.released ? `Release: ${formatDate(g.released)}` : "Release date unknown"}</span>
                {g.parents.length > 0 && <span>{g.parents.filter((p) => p !== "other").map((p) => PARENT_LABELS[p]).join(" · ")}</span>}
                <Tip content={g.community.ratingCount ? `${g.community.ratingCount} Krillion ratings` : "No Krillion ratings yet"}>
                  <span className="inline-flex items-center gap-1"><Star className="size-3.5 fill-current text-accent" /> {g.community.averageRating != null ? `${fmtRating(g.community.averageRating, ratingDisplay)} community` : "Not yet rated on Krillion"}</span>
                </Tip>
                {g.metacritic && <span>Metacritic {g.metacritic}</span>}
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                <LinkButton href={`/games/${g.slug}`} variant="primary" size="lg">View game</LinkButton>
                <Button size="lg" className="border-white/15 bg-white/10 text-white backdrop-blur hover:bg-white/20" onClick={() => (me ? a.wishlist.mutate({ game: g, on: !wished }) : (location.href = "/login"))}>
                  <Heart className={cn("size-4", wished && "fill-current text-accent")} /> {wished ? "Wishlisted" : "Add to wishlist"}
                </Button>
                {g.trailer && (
                  <Button size="lg" className="border-white/15 bg-white/10 text-white backdrop-blur hover:bg-white/20" onClick={() => setTrailer(g)}>
                    <Play className="size-4" /> Watch trailer
                  </Button>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
        {n > 1 && (
          <div className="absolute bottom-5 right-5 flex items-center gap-2 sm:bottom-8 sm:right-8">
            <button aria-label="Previous featured game" onClick={() => setI((i - 1 + n) % n)} className="grid size-9 place-items-center rounded-full border border-white/15 bg-black/40 text-white backdrop-blur hover:bg-black/60"><ChevronLeft className="size-4" /></button>
            <div className="flex gap-1.5">
              {items.map((x, j) => (
                <button key={x.id} aria-label={`Show ${x.name}`} aria-current={j === i % n} onClick={() => setI(j)} className={cn("h-1.5 rounded-full transition-all", j === i % n ? "w-6 bg-white" : "w-1.5 bg-white/40 hover:bg-white/70")} />
              ))}
            </div>
            <button aria-label="Next featured game" onClick={() => setI((i + 1) % n)} className="grid size-9 place-items-center rounded-full border border-white/15 bg-black/40 text-white backdrop-blur hover:bg-black/60"><ChevronRight className="size-4" /></button>
          </div>
        )}
      </div>
      {trailer?.trailer && (
        <Dialog open onOpenChange={(o) => !o && setTrailer(null)} title={`${trailer.name} — trailer`} size="xl">
          <video src={trailer.trailer} controls autoPlay className="aspect-video w-full rounded-lg bg-black" />
          <p className="mt-2 text-xs text-subtle">Video provided by RAWG.</p>
        </Dialog>
      )}
    </section>
  );
}

type SectionData =
  | { kind: "games"; games: GameCard[]; explain: string }
  | { kind: "library"; entries: LibraryEntry[]; explain: string }
  | { kind: "recs"; recs: { game: GameCard; why: string }[]; explain: string }
  | { kind: "reviews"; reviews: ReviewRow[]; explain: string }
  | { kind: "activity"; items: ActivityRow[]; explain: string }
  | { kind: "collections"; collections: CollectionRow[]; explain: string };

function HomeSection({ sectionKey }: { sectionKey: string }) {
  const { me } = useMe();
  const label = HOME_SECTIONS.find((s) => s.key === sectionKey)?.label ?? sectionKey;
  const personal = ["continue", "recommended", "friend_activity"].includes(sectionKey);
  const q = useQuery({ queryKey: ["home-section", sectionKey], queryFn: () => api<SectionData>(`/home/section/${sectionKey}`), enabled: !personal || Boolean(me), staleTime: 300_000 });
  const qc = useQueryClient();
  const dismiss = useAction((g: GameCard) => api(`/me/recommendations/dismissed/${g.id}`, { method: "PUT" }), {
    success: (g) => `We won't suggest ${g.name} again`,
    onDone: () => qc.invalidateQueries({ queryKey: ["home-section", "recommended"] }),
  });
  if (personal && !me) return null;
  if (q.error) {
    if ((q.error as { code?: string }).code === "RAWG_KEY_MISSING") return null;
    return (
      <section>
        <SectionHeader title={label} />
        <ErrorState error={q.error} retry={() => q.refetch()} />
      </section>
    );
  }
  const d = q.data;
  const empty =
    d &&
    ((d.kind === "games" && !d.games.length) || (d.kind === "library" && !d.entries.length) || (d.kind === "recs" && !d.recs.length) || (d.kind === "reviews" && !d.reviews.length) || (d.kind === "activity" && !d.items.length) || (d.kind === "collections" && !d.collections.length));
  const emptyText: Record<string, React.ReactNode> = {
    continue: <>Nothing in progress. Mark a game as <b>Playing</b> to see it here.</>,
    popular_week: "No one has added or rated games on Krillion this week yet.",
    recommended: <>Rate a few games or <Link className="text-accent" href="/onboarding">pick favorite genres</Link> to get recommendations.</>,
    recent_reviews: "No reviews have been published yet. Be the first!",
    friend_activity: <>No friend activity yet. <Link className="text-accent" href="/friends?tab=find">Find people to follow</Link>.</>,
    community_collections: <>No public collections yet. <Link className="text-accent" href="/collections">Create one</Link>.</>,
  };
  return (
    <section>
      <SectionHeader title={label} href={SECTION_LINKS[sectionKey]} description={d?.explain} />
      {q.isLoading ? (
        <GameRow loading label={label} />
      ) : empty ? (
        <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{emptyText[sectionKey] ?? "Nothing here yet."}</div>
      ) : d?.kind === "games" ? (
        <GameRow games={d.games} label={label} />
      ) : d?.kind === "library" ? (
        <GameRow
          games={d.entries.map((e) => e.game)}
          label={label}
          renderFooter={(g) => {
            const e = d.entries.find((x) => x.game.id === g.id)!;
            return (
              <div className="mt-1.5 space-y-1">
                {e.completionPct != null && <Progress value={e.completionPct} />}
                <div className="text-[11px] text-subtle">{e.hoursPlayed ? `${e.hoursPlayed}h played` : "No hours logged"}{e.completionPct != null && ` · ${e.completionPct}%`}</div>
              </div>
            );
          }}
        />
      ) : d?.kind === "recs" ? (
        <GameRow
          games={d.recs.map((r) => r.game)}
          label={label}
          renderFooter={(g) => (
            <div className="mt-1 flex items-start justify-between gap-2 text-[11px] text-subtle">
              <span className="line-clamp-2">{d.recs.find((r) => r.game.id === g.id)?.why}</span>
              <button onClick={(e) => { e.preventDefault(); dismiss.mutate(g); }} className="shrink-0 text-subtle hover:text-fg" aria-label={`Not interested in ${g.name}`} title="Not interested"><X className="size-3.5" /></button>
            </div>
          )}
        />
      ) : d?.kind === "reviews" ? (
        <Carousel label={label}>
          {d.reviews.map((r) => (
            <div key={r.id} className="w-[85vw] shrink-0 snap-start sm:w-96">
              <ReviewCard review={r} showGame compact />
            </div>
          ))}
        </Carousel>
      ) : d?.kind === "activity" ? (
        <div className="grid gap-x-8 gap-y-4 rounded-xl border border-line bg-card p-4 md:grid-cols-2">
          {d.items.slice(0, 8).map((a) => <ActivityItem key={a.id} a={a} compact />)}
        </div>
      ) : d?.kind === "collections" ? (
        <Carousel label={label}>
          {d.collections.map((c) => (
            <div key={c.id} className="w-[70vw] shrink-0 snap-start sm:w-72">
              <CollectionCard c={c} />
            </div>
          ))}
        </Carousel>
      ) : null}
    </section>
  );
}

function CustomizeDialog({ sections, onClose }: { sections: { key: string; visible: boolean }[]; onClose: () => void }) {
  const [list, setList] = React.useState(sections);
  const save = useAction(() => api("/me/prefs", { method: "PATCH", body: { homepageSections: list } }), { invalidate: [["home"]], success: "Homepage updated", onDone: onClose });
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const n = [...list];
    [n[i], n[j]] = [n[j], n[i]];
    setList(n);
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Customize homepage"
      description="Choose which sections appear and in what order."
      footer={
        <>
          <Button variant="ghost" className="mr-auto" onClick={() => setList(HOME_SECTIONS.map((s) => ({ key: s.key, visible: true })))}>Reset</Button>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate(undefined)}>Save</Button>
        </>
      }
    >
      <ul className="divide-y divide-line">
        {list.map((s, i) => (
          <li key={s.key} className="flex items-center gap-2">
            <div className="flex flex-col">
              <button aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="text-subtle hover:text-fg disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
              <button aria-label="Move down" disabled={i === list.length - 1} onClick={() => move(i, 1)} className="text-subtle hover:text-fg disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
            </div>
            <div className="flex-1">
              <Switch label={HOME_SECTIONS.find((h) => h.key === s.key)?.label ?? s.key} checked={s.visible} onCheckedChange={(v) => setList(list.map((x) => (x.key === s.key ? { ...x, visible: v } : x)))} />
            </div>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
