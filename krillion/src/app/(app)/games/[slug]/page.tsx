"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import {
  Bell, BellOff, ChevronLeft, ChevronRight, ChevronDown, ExternalLink, FolderPlus, Gamepad2, Heart, ImageOff, Library, MessagesSquare,
  PenSquare, Play, Scale, Share2, Shield, Star, Timer, Users, X,
} from "lucide-react";
import { toast } from "sonner";
import { api, LIBRARY_KEYS, useAction, useGameActions, useMe } from "@/lib/client";
import { LIBRARY_STATUSES, statusLabel, type GameCard, type LibraryEntry, type Ref } from "@/lib/types";
import { cn, daysUntil, fmtRating, formatDate, timeAgo } from "@/lib/utils";
import { useGameDialogs } from "@/components/game-dialogs";
import { GameRow, Score } from "@/components/games";
import { usePrefs } from "@/components/providers";
import { ReviewEditor, type MyReview } from "@/components/review-editor";
import { ReviewCard, type ReviewRow } from "@/components/social";
import {
  Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, Input, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, Select, Skeleton, Spinner, Switch, Tabs, Textarea, Tip,
} from "@/components/ui";

interface Detail extends GameCard {
  rawgId: number | null;
  description: string | null;
  backdrop: string | null;
  cover: string | null;
  website: string | null;
  rawgRatingsCount: number | null;
  developers: Ref[];
  publishers: Ref[];
  tags: Ref[];
  franchises: Ref[];
  platformDetails: (Ref & { releasedAt: string | null; requirements: { minimum?: string; recommended?: string } | null })[];
  alternativeNames: string[];
  engine: string | null;
  corrected: boolean;
  community: { averageRating: number | null; ratingCount: number; reviewCount: number; tracking: number; wishlists: number; playing: number; completed: number; distribution: { score: number; count: number }[] };
}
interface Viewer {
  entry: LibraryEntry | null;
  rating: { score: number } | null;
  review: MyReview | null;
  wishlisted: boolean;
  notifyRelease: boolean;
}

type Tab = "overview" | "media" | "reviews" | "details" | "related" | "discussions";

export default function GamePage() {
  const { slug } = useParams<{ slug: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const tab = (sp.get("tab") as Tab) || "overview";
  const setTab = (t: Tab) => router.replace(`${path}${t === "overview" ? "" : `?tab=${t}`}`, { scroll: false });
  const q = useQuery({ queryKey: ["game", slug], queryFn: () => api<{ game: Detail; viewer: Viewer | null }>(`/games/${slug}`) });

  if (q.isLoading) return <GameSkeleton />;
  if (q.error) return <div className="mx-auto max-w-3xl py-10"><ErrorState error={q.error} retry={() => q.refetch()} /></div>;
  const { game, viewer } = q.data!;
  return (
    <div className="mx-auto max-w-[1400px]">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-subtle">
        <Link href="/" className="hover:text-fg">Home</Link>
        <ChevronRight className="size-3" />
        <Link href="/discover" className="hover:text-fg">Games</Link>
        {game.genres[0] && (
          <>
            <ChevronRight className="size-3" />
            <Link href={`/discover?genres=${game.genres[0].slug}`} className="hover:text-fg">{game.genres[0].name}</Link>
          </>
        )}
        <ChevronRight className="size-3" />
        <span className="truncate text-muted">{game.name}</span>
      </nav>
      <Header game={game} viewer={viewer} onTab={setTab} />
      <Tabs
        className="mt-8"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "overview", label: "Overview" },
          { value: "media", label: "Media" },
          { value: "reviews", label: "Reviews", count: game.community.reviewCount },
          { value: "details", label: "Details" },
          { value: "related", label: "Related" },
          { value: "discussions", label: "Discussions" },
        ]}
      />
      <div className="py-6">
        {tab === "overview" && <Overview game={game} />}
        {tab === "media" && <Media slug={slug} name={game.name} />}
        {tab === "reviews" && <Reviews game={game} viewer={viewer} />}
        {tab === "details" && <Details game={game} />}
        {tab === "related" && <Related slug={slug} game={game} />}
        {tab === "discussions" && <Discussions slug={slug} game={game} />}
      </div>
      <p className="border-t border-line pt-4 text-[11px] text-subtle">
        Game information and artwork from <a className="underline" href={game.rawgId ? `https://rawg.io/games/${game.slug}` : "https://rawg.io"} target="_blank" rel="noreferrer">RAWG</a>.
        {game.corrected && " Some fields were corrected by Krillion moderators."} Community ratings and counts come from Krillion members only.
      </p>
    </div>
  );
}

function GameSkeleton() {
  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-[360px] w-full rounded-2xl" />
      <Skeleton className="h-10 w-full" />
      <div className="grid gap-4 md:grid-cols-3"><Skeleton className="h-40" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <Tip content={hint}>
      <div className="min-w-0">
        <div className="text-[11px] uppercase tracking-wider text-white/60 light:text-subtle">{label}</div>
        <div className="mt-0.5 text-sm font-semibold text-white light:text-fg">{value}</div>
      </div>
    </Tip>
  );
}

function Header({ game, viewer, onTab }: { game: Detail; viewer: Viewer | null; onTab: (t: Tab) => void }) {
  const { me } = useMe();
  const { ratingDisplay } = usePrefs();
  const d = useGameDialogs();
  const a = useGameActions();
  const [review, setReview] = React.useState(false);
  const [admin, setAdmin] = React.useState(false);
  const status = viewer?.entry?.status ?? null;
  const upcoming = game.released && daysUntil(game.released) > 0;
  const needAuth = (fn: () => void) => () => (me ? fn() : (location.href = `/login?next=${encodeURIComponent(location.pathname)}`));
  const notify = useAction((on: boolean) => api(`/me/wishlist/${game.id}`, { method: "PUT", body: { notifyRelease: on } }), { invalidate: LIBRARY_KEYS, success: (on) => (on ? "We'll notify you on release day" : "Release reminder turned off") });
  const share = async () => {
    const url = location.origin + `/games/${game.slug}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: game.name, url });
        return;
      } catch {}
    }
    await navigator.clipboard.writeText(url);
    toast.success("Link copied");
  };
  const addCompare = () => {
    const list: string[] = JSON.parse(localStorage.getItem("kr-compare") ?? "[]");
    if (list.includes(game.slug)) return (location.href = `/compare?games=${list.join(",")}`);
    const next = [...list, game.slug].slice(-4);
    localStorage.setItem("kr-compare", JSON.stringify(next));
    toast.success(`Added to comparison (${next.length}/4)`, { action: { label: "Compare", onClick: () => (location.href = `/compare?games=${next.join(",")}`) } });
  };

  return (
    <section className="relative overflow-hidden rounded-2xl border border-line">
      <div className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {game.backdrop && <img src={game.backdrop} alt="" className="h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/85 to-bg/40 light:via-bg/90" />
        <div className="absolute inset-0 bg-gradient-to-r from-bg/80 to-transparent" />
      </div>
      <div className="relative flex flex-col gap-6 p-5 sm:p-8 md:flex-row md:items-end">
        <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl border border-white/10 bg-card shadow-2xl md:w-80">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {game.cover ? <img src={game.cover} alt={`${game.name} artwork`} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-subtle"><ImageOff className="size-8" /></div>}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {game.genres.map((g) => <Link key={g.id} href={`/discover?genres=${g.slug}`}><Badge>{g.name}</Badge></Link>)}
            {game.esrb && <Badge>{game.esrb}</Badge>}
            {status && <Badge tone="accent">{statusLabel(status)}</Badge>}
          </div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white light:text-fg sm:text-4xl">{game.name}</h1>
          <p className="mt-2 text-sm text-white/70 light:text-muted">
            {game.developers.length ? <>by {game.developers.map((x, i) => <React.Fragment key={x.id}>{i > 0 && ", "}<Link href={`/discover?developer=${x.slug}`} className="text-white light:text-fg hover:text-accent">{x.name}</Link></React.Fragment>)}</> : "Developer unknown"}
            {game.publishers.length > 0 && <> · published by {game.publishers.map((x, i) => <React.Fragment key={x.id}>{i > 0 && ", "}<Link href={`/discover?publisher=${x.slug}`} className="text-white light:text-fg hover:text-accent">{x.name}</Link></React.Fragment>)}</>}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Release" value={game.tba ? "TBA" : game.released ? formatDate(game.released) : "Unknown"} hint={upcoming ? `${daysUntil(game.released!)} days to go` : undefined} />
            <Stat label="Community" value={game.community.averageRating != null ? <span className="inline-flex items-center gap-1"><Star className="size-3.5 fill-current text-accent" />{fmtRating(game.community.averageRating, ratingDisplay)}</span> : "No ratings"} hint={`${game.community.ratingCount} Krillion ratings`} />
            <Stat label="Critics" value={game.metacritic ?? "N/A"} hint="Metacritic score via RAWG" />
            <Stat label="Reviews" value={game.community.reviewCount.toLocaleString()} hint="Published Krillion reviews" />
            <Stat label="Tracking" value={game.community.tracking.toLocaleString()} hint={`${game.community.playing} playing · ${game.community.completed} completed on Krillion`} />
            <Stat label="Wishlisted" value={game.community.wishlists.toLocaleString()} hint="Krillion members with this on their wishlist" />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <div className="flex">
              <Button variant="primary" className="rounded-r-none" onClick={needAuth(() => d.editEntry(game))}>
                <Library className="size-4" /> {status ? statusLabel(status) : "Add to library"}
              </Button>
              <Menu>
                <MenuTrigger asChild>
                  <Button variant="primary" className="rounded-l-none border-l border-white/20 px-2" aria-label="Set playing status"><ChevronDown className="size-4" /></Button>
                </MenuTrigger>
                <MenuContent align="start">
                  <MenuLabel>Set status</MenuLabel>
                  {LIBRARY_STATUSES.map((s) => (
                    <MenuItem key={s.value} onSelect={needAuth(() => a.setStatus.mutate({ game, status: s.value }))}>
                      <span className={cn("size-1.5 rounded-full", status === s.value ? "bg-accent" : "bg-transparent")} /> {s.label}
                    </MenuItem>
                  ))}
                  {status && (
                    <>
                      <MenuSeparator />
                      <MenuItem onSelect={() => d.editEntry(game)}>Edit hours, dates & notes…</MenuItem>
                      <MenuItem onSelect={() => a.setStatus.mutate({ game, status: null })} className="text-red-400">Remove from library</MenuItem>
                    </>
                  )}
                </MenuContent>
              </Menu>
            </div>
            <Button onClick={needAuth(() => a.wishlist.mutate({ game, on: !viewer?.wishlisted }))} aria-pressed={viewer?.wishlisted}>
              <Heart className={cn("size-4", viewer?.wishlisted && "fill-accent text-accent")} /> {viewer?.wishlisted ? "Wishlisted" : "Wishlist"}
            </Button>
            {viewer?.wishlisted && upcoming && (
              <Tip content={viewer.notifyRelease ? "You'll get a notification on release day" : "Get notified on release day"}>
                <Button size="icon" onClick={() => notify.mutate(!viewer.notifyRelease)} aria-label="Toggle release reminder">
                  {viewer.notifyRelease ? <Bell className="size-4 text-accent" /> : <BellOff className="size-4" />}
                </Button>
              </Tip>
            )}
            <Button onClick={needAuth(() => d.rate(game))}>
              <Star className={cn("size-4", viewer?.rating && "fill-accent text-accent")} /> {viewer?.rating ? `Rated ${fmtRating(viewer.rating.score, ratingDisplay)}` : "Rate"}
            </Button>
            <Button onClick={needAuth(() => setReview(true))}>
              <PenSquare className="size-4" /> {viewer?.review ? (viewer.review.status === "draft" ? "Edit draft" : "Edit review") : "Write review"}
            </Button>
            <Menu>
              <MenuTrigger asChild>
                <Button size="icon" aria-label="More actions">⋯</Button>
              </MenuTrigger>
              <MenuContent>
                <MenuItem onSelect={needAuth(() => d.addToCollection(game))}><FolderPlus className="size-4 text-subtle" /> Add to collection</MenuItem>
                <MenuItem onSelect={needAuth(() => d.logSession(game))}><Timer className="size-4 text-subtle" /> Log play session</MenuItem>
                <MenuItem onSelect={share}><Share2 className="size-4 text-subtle" /> Share game</MenuItem>
                <MenuItem onSelect={addCompare}><Scale className="size-4 text-subtle" /> Add to comparison</MenuItem>
                <MenuItem onSelect={() => onTab("discussions")}><MessagesSquare className="size-4 text-subtle" /> Discussions</MenuItem>
                {me?.role === "admin" && (
                  <>
                    <MenuSeparator />
                    <MenuItem onSelect={() => setAdmin(true)}><Shield className="size-4 text-subtle" /> Admin: correct metadata / feature</MenuItem>
                  </>
                )}
              </MenuContent>
            </Menu>
          </div>
        </div>
      </div>
      {review && <ReviewEditor game={game} existing={viewer?.review ?? null} platforms={game.platformDetails} hoursPlayed={viewer?.entry?.hoursPlayed} onClose={() => setReview(false)} />}
      {admin && <AdminGameDialog game={game} onClose={() => setAdmin(false)} />}
    </section>
  );
}

function AdminGameDialog({ game, onClose }: { game: Detail; onClose: () => void }) {
  const q = useQuery({ queryKey: ["override", game.id], queryFn: () => api<Record<string, string>>(`/admin/games/${game.id}/override`) });
  const [f, setF] = React.useState<Record<string, string> | null>(null);
  const [headline, setHeadline] = React.useState("");
  React.useEffect(() => {
    if (q.data && !f) setF({ ...q.data, franchise: game.franchises[0]?.name ?? "" });
  }, [q.data, f, game.franchises]);
  const save = useAction(() => api(`/admin/games/${game.id}/override`, { method: "PUT", body: Object.fromEntries(Object.entries(f!).map(([k, v]) => [k, v || undefined]).concat([["franchise", f!.franchise ?? ""]])) }), { invalidate: [["game"]], success: "Metadata saved", onDone: onClose });
  const feature = useAction(() => api(`/admin/featured/${game.id}`, { method: "PUT", body: { headline: headline || null, active: true } }), { invalidate: [["home"]], success: "Added to the homepage hero" });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Admin: game metadata" description="Corrections override RAWG data for display. Leave a field empty to use RAWG's value." size="lg" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => save.mutate(undefined)} loading={save.isPending}>Save corrections</Button></>}>
      {!f ? <Spinner /> : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name"><Input value={f.name ?? ""} placeholder={game.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Release date"><Input type="date" value={f.released ?? ""} onChange={(e) => setF({ ...f, released: e.target.value })} /></Field>
            <Field label="Game engine"><Input value={f.engine ?? ""} onChange={(e) => setF({ ...f, engine: e.target.value })} /></Field>
            <Field label="Franchise"><Input value={f.franchise ?? ""} onChange={(e) => setF({ ...f, franchise: e.target.value })} /></Field>
            <Field label="Website"><Input type="url" value={f.website ?? ""} onChange={(e) => setF({ ...f, website: e.target.value })} /></Field>
          </div>
          <Field label="Description"><Textarea rows={5} value={f.description ?? ""} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <div className="rounded-lg border border-line p-3">
            <div className="mb-2 text-[13px] font-medium">Feature on homepage</div>
            <div className="flex gap-2">
              <Input placeholder="Optional headline" value={headline} onChange={(e) => setHeadline(e.target.value)} maxLength={200} />
              <Button onClick={() => feature.mutate(undefined)} loading={feature.isPending}>Feature</Button>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function Overview({ game }: { game: Detail }) {
  const [more, setMore] = React.useState(false);
  const desc = game.description?.trim();
  const steam = useQuery({ queryKey: ["steam", game.slug], queryFn: () => api<{ steam: Steam | null }>(`/games/${game.slug}/steam`), staleTime: 3600_000 });
  const modes = game.tags.filter((t) => ["singleplayer", "multiplayer", "co-op", "online-co-op", "local-co-op", "split-screen", "pvp", "online-multiplayer", "local-multiplayer", "massively-multiplayer"].includes(t.slug));
  const features = game.tags.filter((t) => !modes.includes(t)).slice(0, 18);
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <div className="space-y-8">
        <section>
          <h2 className="mb-3 text-[15px] font-semibold">About</h2>
          {desc ? (
            <>
              <p className={cn("whitespace-pre-line text-sm leading-relaxed text-muted", !more && "line-clamp-[8]")}>{desc}</p>
              {desc.length > 700 && <button className="mt-2 text-xs font-medium text-accent" onClick={() => setMore((m) => !m)}>{more ? "Show less" : "Read more"}</button>}
            </>
          ) : (
            <p className="text-sm text-subtle">No description is available for this game.</p>
          )}
        </section>
        {features.length > 0 && (
          <section>
            <h2 className="mb-3 text-[15px] font-semibold">Features & themes</h2>
            <div className="flex flex-wrap gap-1.5">{features.map((t) => <Badge key={t.id}>{t.name}</Badge>)}</div>
          </section>
        )}
        {steam.data?.steam?.categories.length ? (
          <section>
            <h2 className="mb-3 text-[15px] font-semibold">Steam features</h2>
            <div className="flex flex-wrap gap-1.5">{steam.data.steam.categories.map((c) => <Badge key={c}>{c}</Badge>)}</div>
          </section>
        ) : null}
      </div>
      <aside className="space-y-4">
        <Card className="p-4">
          <dl className="space-y-3 text-sm">
            <Row label="Genres">{game.genres.length ? game.genres.map((g) => g.name).join(", ") : <NA />}</Row>
            <Row label="Game modes">{modes.length ? modes.map((m) => m.name).join(", ") : <NA />}</Row>
            <Row label="Release">{game.tba ? "To be announced" : game.released ? formatDate(game.released, { year: "numeric", month: "long", day: "numeric" }) : <NA />}</Row>
            <Row label="Average playtime">{game.playtime ? `${game.playtime} hours (RAWG players)` : <NA />}</Row>
            <Row label="Franchise">{game.franchises.length ? game.franchises.map((f) => f.name).join(", ") : <NA />}</Row>
            {game.website && <Row label="Website"><a href={game.website} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-accent">Official site <ExternalLink className="size-3" /></a></Row>}
          </dl>
        </Card>
        <Card className="p-4">
          <h3 className="mb-3 text-[13px] font-semibold">Platforms & release dates</h3>
          {game.platformDetails.length ? (
            <ul className="space-y-1.5 text-[13px]">
              {game.platformDetails.map((p) => (
                <li key={p.id} className="flex justify-between gap-3">
                  <span className="text-fg">{p.name}</span>
                  <span className="text-subtle">{p.releasedAt ? formatDate(p.releasedAt) : game.tba ? "TBA" : "—"}</span>
                </li>
              ))}
            </ul>
          ) : <NA />}
        </Card>
      </aside>
    </div>
  );
}

const NA = () => <span className="text-subtle">Not available</span>;
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wider text-subtle">{label}</dt>
      <dd className="mt-0.5 text-fg">{children}</dd>
    </div>
  );
}

function Media({ slug, name }: { slug: string; name: string }) {
  const q = useQuery({ queryKey: ["media", slug], queryFn: () => api<{ screenshots: { id: number; url: string; thumb: string }[]; trailers: { id: number; name: string; preview: string; url: string }[] }>(`/games/${slug}/media`), staleTime: 3600_000 });
  const [view, setView] = React.useState<number | null>(null);
  const [video, setVideo] = React.useState<{ name: string; url: string } | null>(null);
  const shots = q.data?.screenshots ?? [];
  React.useEffect(() => {
    if (view === null) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setView((v) => (v! + 1) % shots.length);
      if (e.key === "ArrowLeft") setView((v) => (v! - 1 + shots.length) % shots.length);
      if (e.key === "Escape") setView(null);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [view, shots.length]);
  if (q.isLoading) return <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="aspect-video" />)}</div>;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 text-[15px] font-semibold">Trailers & gameplay videos</h2>
        {q.data!.trailers.length ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {q.data!.trailers.map((t) => (
              <button key={t.id} onClick={() => setVideo(t)} className="group relative aspect-video overflow-hidden rounded-xl border border-line bg-card text-left">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={t.preview} alt="" loading="lazy" className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]" />
                <div className="absolute inset-0 grid place-items-center bg-black/30"><span className="grid size-12 place-items-center rounded-full bg-white/90 text-black"><Play className="size-5 fill-current" /></span></div>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-[13px] font-medium text-white">{t.name}</div>
              </button>
            ))}
          </div>
        ) : <p className="text-sm text-subtle">RAWG has no trailers for this game. Check the publisher&apos;s official channels.</p>}
      </section>
      <section>
        <h2 className="mb-3 text-[15px] font-semibold">Screenshots & artwork</h2>
        {shots.length ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {shots.map((s, i) => (
              <button key={s.id} onClick={() => setView(i)} className="group aspect-video overflow-hidden rounded-xl border border-line bg-card" aria-label={`Open screenshot ${i + 1} fullscreen`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.thumb} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
              </button>
            ))}
          </div>
        ) : <p className="text-sm text-subtle">No screenshots available.</p>}
      </section>
      {view !== null && shots[view] && (
        <div role="dialog" aria-modal aria-label={`${name} screenshot viewer`} className="fixed inset-0 z-[60] flex items-center justify-center bg-black/95" onClick={() => setView(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shots[view].url} alt={`${name} screenshot ${view + 1}`} className="max-h-[90vh] max-w-[94vw] rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
          <button aria-label="Close" className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"><X className="size-5" /></button>
          <button aria-label="Previous" onClick={(e) => { e.stopPropagation(); setView((view - 1 + shots.length) % shots.length); }} className="absolute left-4 grid size-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"><ChevronLeft className="size-5" /></button>
          <button aria-label="Next" onClick={(e) => { e.stopPropagation(); setView((view + 1) % shots.length); }} className="absolute right-4 grid size-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"><ChevronRight className="size-5" /></button>
          <div className="absolute bottom-4 text-xs text-white/60">{view + 1} / {shots.length}</div>
        </div>
      )}
      {video && (
        <Dialog open onOpenChange={(o) => !o && setVideo(null)} title={video.name} size="xl">
          <video src={video.url} controls autoPlay className="aspect-video w-full rounded-lg bg-black" />
        </Dialog>
      )}
    </div>
  );
}

function Reviews({ game, viewer }: { game: Detail; viewer: Viewer | null }) {
  const [sort, setSort] = React.useState("helpful");
  const [page, setPage] = React.useState(1);
  const [all, setAll] = React.useState<ReviewRow[]>([]);
  const [editor, setEditor] = React.useState(false);
  const { me } = useMe();
  const { ratingDisplay } = usePrefs();
  const q = useQuery({ queryKey: ["game-reviews", game.slug, sort, page], queryFn: () => api<{ results: ReviewRow[]; hasMore: boolean }>(`/games/${game.slug}/reviews?sort=${sort}&page=${page}`) });
  React.useEffect(() => {
    if (q.data) setAll((prev) => (page === 1 ? q.data.results : [...prev, ...q.data.results.filter((r) => !prev.some((p) => p.id === r.id))]));
  }, [q.data, page]);
  const c = game.community;
  return (
    <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
      <aside className="space-y-4">
        <Card className="p-5">
          <div className="text-[11px] uppercase tracking-wider text-subtle">Krillion community</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-4xl font-semibold tabular-nums">{c.averageRating != null ? fmtRating(c.averageRating, ratingDisplay) : "–"}</span>
            {ratingDisplay === "10" && c.averageRating != null && <span className="text-sm text-subtle">/ 10</span>}
          </div>
          <div className="text-xs text-subtle">{c.ratingCount} ratings · {c.reviewCount} reviews</div>
          <div className="mt-4 h-36">
            {c.ratingCount ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={c.distribution} margin={{ top: 0, right: 0, left: -28, bottom: 0 }}>
                  <XAxis dataKey="score" tick={{ fontSize: 10, fill: "var(--fg-3)" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--fg-3)" }} axisLine={false} tickLine={false} />
                  <RTooltip cursor={{ fill: "var(--card-hover)" }} contentStyle={{ background: "var(--bg-2)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} formatter={(v) => [v, "Ratings"]} labelFormatter={(l) => `Score ${l}`} />
                  <Bar dataKey="count" fill="var(--accent)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <div className="grid h-full place-items-center text-xs text-subtle">No ratings yet</div>}
          </div>
        </Card>
        <Button variant="primary" className="w-full" onClick={() => (me ? setEditor(true) : (location.href = "/login"))}>
          <PenSquare className="size-4" /> {viewer?.review ? "Edit your review" : "Write a review"}
        </Button>
      </aside>
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">Reviews</h2>
          <Select className="w-auto" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} aria-label="Sort reviews">
            <option value="helpful">Most helpful</option>
            <option value="recent">Newest</option>
            <option value="highest">Highest rated</option>
            <option value="lowest">Lowest rated</option>
          </Select>
        </div>
        {q.error ? <ErrorState error={q.error} /> : q.isLoading && page === 1 ? <div className="space-y-3"><Skeleton className="h-36" /><Skeleton className="h-36" /></div> : !all.length ? (
          <EmptyState icon={PenSquare} title="No reviews yet">Be the first to share what you think of {game.name}.</EmptyState>
        ) : (
          <div className="space-y-3">
            {all.map((r) => <ReviewCard key={r.id} review={r} />)}
            {q.data?.hasMore && <Button className="w-full" onClick={() => setPage((p) => p + 1)} loading={q.isFetching}>Load more reviews</Button>}
          </div>
        )}
      </div>
      {editor && <ReviewEditor game={game} existing={viewer?.review ?? null} platforms={game.platformDetails} hoursPlayed={viewer?.entry?.hoursPlayed} onClose={() => setEditor(false)} />}
    </div>
  );
}

interface Steam {
  appId: number;
  url: string;
  price: { final: string; initial: string | null; discountPct: number; currency: string } | null;
  isFree: boolean;
  languages: string[];
  fullAudioLanguages: string[];
  controllerSupport: string | null;
  accessibility: string[];
  categories: string[];
  requirements: { minimum: string | null; recommended: string | null };
  fetchedAt: string;
}

function Details({ game }: { game: Detail }) {
  const steam = useQuery({ queryKey: ["steam", game.slug], queryFn: () => api<{ steam: Steam | null }>(`/games/${game.slug}/steam`), staleTime: 3600_000 });
  const s = steam.data?.steam;
  const pc = game.platformDetails.find((p) => p.slug === "pc")?.requirements;
  const req = { minimum: s?.requirements.minimum ?? pc?.minimum ?? null, recommended: s?.requirements.recommended ?? pc?.recommended ?? null };
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="p-5">
        <h2 className="mb-4 text-[15px] font-semibold">Credits</h2>
        <dl className="space-y-3 text-sm">
          <Row label="Developers">{game.developers.length ? game.developers.map((d) => d.name).join(", ") : <NA />}</Row>
          <Row label="Publishers">{game.publishers.length ? game.publishers.map((d) => d.name).join(", ") : <NA />}</Row>
          <Row label="Game engine">{game.engine ?? <NA />}</Row>
          <Row label="Age rating">{game.esrb ? `ESRB ${game.esrb}` : <NA />}</Row>
          {game.alternativeNames.length > 0 && <Row label="Also known as">{game.alternativeNames.join(" · ")}</Row>}
        </dl>
      </Card>
      <Card className="p-5">
        <h2 className="mb-1 text-[15px] font-semibold">Store, languages & accessibility</h2>
        <p className="mb-4 text-[11px] text-subtle">{steam.isLoading ? "Checking Steam…" : s ? `From the Steam store (US), checked ${timeAgo(s.fetchedAt)}.` : "This game isn't on Steam, so Steam store data isn't available."}</p>
        {steam.isLoading ? <Spinner /> : (
          <dl className="space-y-3 text-sm">
            <Row label="Price on Steam">{s ? (s.isFree ? "Free to play" : s.price ? <span>{s.price.final}{s.price.initial && <span className="ml-2 text-xs text-subtle line-through">{s.price.initial}</span>}{s.price.discountPct > 0 && <Badge tone="success" className="ml-2">-{s.price.discountPct}%</Badge>}</span> : <NA />) : <NA />}{s && <a href={s.url} target="_blank" rel="noreferrer noopener" className="ml-2 inline-flex items-center gap-1 text-xs text-accent">Steam page <ExternalLink className="size-3" /></a>}</Row>
            <Row label="Controller support">{s?.controllerSupport ? (s.controllerSupport === "full" ? "Full controller support" : "Partial controller support") : <NA />}</Row>
            <Row label="Supported languages">{s?.languages.length ? s.languages.join(", ") : <NA />}</Row>
            {s?.fullAudioLanguages.length ? <Row label="Full audio">{s.fullAudioLanguages.join(", ")}</Row> : null}
            <Row label="Accessibility features">{s?.accessibility.length ? <div className="flex flex-wrap gap-1.5">{s.accessibility.map((a) => <Badge key={a} tone="accent">{a}</Badge>)}</div> : <NA />}</Row>
          </dl>
        )}
      </Card>
      <Card className="p-5 md:col-span-2">
        <h2 className="mb-4 text-[15px] font-semibold">PC system requirements</h2>
        {req.minimum || req.recommended ? (
          <div className="grid gap-6 md:grid-cols-2">
            {(["minimum", "recommended"] as const).map((k) => (
              <div key={k}>
                <div className="mb-2 text-[11px] uppercase tracking-wider text-subtle">{k}</div>
                {req[k] ? <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-muted">{req[k]!.replace(/^(Minimum|Recommended):\s*/i, "")}</pre> : <NA />}
              </div>
            ))}
          </div>
        ) : <NA />}
      </Card>
    </div>
  );
}

function Related({ slug, game }: { slug: string; game: Detail }) {
  const q = useQuery({ queryKey: ["related", slug], queryFn: () => api<{ series: GameCard[]; sequels: GameCard[]; prequels: GameCard[]; dlc: GameCard[]; parents: GameCard[]; sameDeveloper: GameCard[]; sameDeveloperName: string | null; similar: GameCard[] }>(`/games/${slug}/related`), staleTime: 3600_000 });
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const d = q.data;
  const rows: [string, GameCard[] | undefined, string?][] = [
    ["Sequels", d?.sequels],
    ["Prequels", d?.prequels],
    ["Base game", d?.parents],
    ["DLC & expansions", d?.dlc],
    [`Same franchise${game.franchises[0] ? ` · ${game.franchises[0].name}` : ""}`, d?.series.filter((s) => !d.sequels.some((x) => x.id === s.id) && !d.prequels.some((x) => x.id === s.id)), "Other entries in the series"],
    [d?.sameDeveloperName ? `More from ${d.sameDeveloperName}` : "From the same developer", d?.sameDeveloper],
    ["Similar games", d?.similar, "Shares genres and gameplay tags"],
  ];
  if (q.isLoading) return <GameRow loading label="Related" />;
  const shown = rows.filter(([, g]) => g && g.length);
  if (!shown.length) return <EmptyState icon={Gamepad2} title="No related games found">RAWG doesn&apos;t list sequels, DLC or similar games for this title.</EmptyState>;
  return (
    <div className="space-y-10">
      {shown.map(([title, games, desc]) => (
        <section key={title}>
          <div className="mb-3"><h2 className="text-[15px] font-semibold">{title}</h2>{desc && <p className="text-xs text-subtle">{desc}</p>}</div>
          <GameRow games={games} label={title} />
        </section>
      ))}
    </div>
  );
}

interface DiscussionRow { id: number; title: string; excerpt: string; hasSpoilers: boolean; replyCount: number; status: string; lastActivityAt: string; author: { username: string; displayName: string } }

function Discussions({ slug, game }: { slug: string; game: Detail }) {
  const { me } = useMe();
  const q = useQuery({ queryKey: ["discussions", slug], queryFn: () => api<DiscussionRow[]>(`/games/${slug}/discussions`) });
  const [open, setOpen] = React.useState(false);
  const [f, setF] = React.useState({ title: "", body: "", hasSpoilers: false });
  const router = useRouter();
  const create = useAction(() => api<{ id: number }>(`/games/${slug}/discussions`, { body: f }), { invalidate: [["discussions"]], success: "Discussion started" });
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Discussions about {game.name}</h2>
        <Button variant="primary" size="sm" onClick={() => (me ? setOpen(true) : (location.href = "/login"))}><MessagesSquare className="size-4" /> New discussion</Button>
      </div>
      {q.isLoading ? <Skeleton className="h-24" /> : q.error ? <ErrorState error={q.error} /> : !q.data!.length ? (
        <EmptyState icon={MessagesSquare} title="No discussions yet">Start one: ask for tips, share theories or find people to play with.</EmptyState>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-card">
          {q.data!.map((d) => (
            <li key={d.id}>
              <Link href={`/discussions/${d.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-card-hover">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="truncate text-sm font-medium text-fg">{d.title}</span>{d.hasSpoilers && <Badge tone="warning">Spoilers</Badge>}{d.status === "locked" && <Badge>Locked</Badge>}</div>
                  <div className="mt-0.5 text-xs text-subtle">by {d.author.displayName} · active {timeAgo(d.lastActivityAt)}</div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs text-subtle"><Users className="size-3.5" /> {d.replyCount}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={open} onOpenChange={setOpen} title="New discussion" description={game.name} footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" loading={create.isPending} disabled={f.title.trim().length < 3 || !f.body.trim()} onClick={() => create.mutate(undefined, { onSuccess: (r) => { setOpen(false); router.push(`/discussions/${(r as { id: number }).id}`); } })}>Post</Button></>}>
        <div className="space-y-4">
          <Field label="Title"><Input maxLength={140} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="Message" hint="Use ||spoiler|| to hide spoilers."><Textarea rows={6} maxLength={10000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
          <Switch checked={f.hasSpoilers} onCheckedChange={(v) => setF({ ...f, hasSpoilers: v })} label="Contains spoilers" />
        </div>
      </Dialog>
    </div>
  );
}

