"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Pencil } from "lucide-react";
import { api, useMe } from "@/lib/client";
import type { GameCard, Ref } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { SignInPrompt } from "@/components/game-dialogs";
import { GameRow } from "@/components/games";
import { CollectionCard, ReviewCard, type CollectionRow, type ReviewRow } from "@/components/social";
import { StatsDashboard, type Stats } from "@/components/stats";
import { Avatar, Badge, EmptyState, ErrorState, LinkButton, Skeleton, Tabs } from "@/components/ui";

interface Profile {
  user: { id: string; username: string; displayName: string; avatarUrl: string | null; bannerUrl: string | null; accentColor: string; theme: string; joinedAt: string };
  bio?: string;
  favoriteGenres?: Ref[];
  favoritePlatforms?: Ref[];
  favoriteGames?: GameCard[];
  library?: { playing: GameCard[]; completed: GameCard[]; counts: Record<string, number> } | null;
}

const THEMES: Record<string, string> = {
  default: "from-accent/30 via-bg-2 to-bg",
  midnight: "from-indigo-900/60 via-slate-900 to-bg",
  ember: "from-orange-700/40 via-rose-900/30 to-bg",
  forest: "from-emerald-800/40 via-teal-900/30 to-bg",
  ocean: "from-sky-700/40 via-cyan-900/30 to-bg",
};

type Tab = "overview" | "reviews" | "collections" | "stats";

function ProfilePage() {
  const { me, loading } = useMe();
  const sp = useSearchParams();
  const router = useRouter();
  const tab = (sp.get("tab") as Tab) || "overview";
  const q = useQuery({ queryKey: ["profile", me?.username], queryFn: () => api<Profile>(`/users/${me!.username}`), enabled: Boolean(me) });
  if (loading) return null;
  if (!me) return <SignInPrompt title="Set up your profile" />;
  if (q.error) return <ErrorState error={q.error} />;
  if (!q.data) return <div className="mx-auto max-w-6xl space-y-4"><Skeleton className="h-56 rounded-2xl" /><Skeleton className="h-10" /></div>;
  const p = q.data;
  return (
    <div className="mx-auto max-w-6xl" style={{ ["--accent" as string]: p.user.accentColor }}>
      <section className="overflow-hidden rounded-2xl border border-line">
        <div className={cn("relative h-36 bg-gradient-to-br sm:h-48", THEMES[p.user.theme] ?? THEMES.default)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.user.bannerUrl && <img src={p.user.bannerUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}
        </div>
        <div className="relative flex flex-col gap-4 bg-bg-2 px-5 pb-5 sm:flex-row sm:items-end sm:px-8">
          <div className="-mt-12 shrink-0 rounded-full border-4 border-bg-2"><Avatar user={p.user} size={96} /></div>
          <div className="min-w-0 flex-1 sm:pb-1">
            <h1 className="text-xl font-semibold tracking-tight">{p.user.displayName}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-subtle">
              <span>@{p.user.username}</span>
              <span className="inline-flex items-center gap-1"><CalendarDays className="size-3" /> Since {formatDate(p.user.joinedAt, { month: "long", year: "numeric" })}</span>
              {p.library && <span>{p.library.counts.total} games tracked · {p.library.counts.completed} completed</span>}
            </div>
          </div>
          <LinkButton href="/settings?tab=profile" size="sm"><Pencil className="size-4" /> Edit profile</LinkButton>
        </div>
        {p.bio && <p className="whitespace-pre-line border-t border-line bg-bg-2 px-5 py-4 text-sm text-muted sm:px-8">{p.bio}</p>}
      </section>
      <Tabs
        className="mb-6 mt-6"
        value={tab}
        onChange={(t) => router.replace(`/profile${t === "overview" ? "" : `?tab=${t}`}`, { scroll: false })}
        tabs={[{ value: "overview", label: "Overview" }, { value: "reviews", label: "Reviews" }, { value: "collections", label: "Collections" }, { value: "stats", label: "Statistics" }]}
      />
      {tab === "overview" && (
        <div className="space-y-10">
          {p.favoriteGenres?.length || p.favoritePlatforms?.length ? (
            <div className="flex flex-wrap gap-6 text-sm">
              {p.favoriteGenres?.length ? <div><div className="mb-2 text-[11px] uppercase tracking-wider text-subtle">Favorite genres</div><div className="flex flex-wrap gap-1.5">{p.favoriteGenres.map((g) => <Badge key={g.id}>{g.name}</Badge>)}</div></div> : null}
              {p.favoritePlatforms?.length ? <div><div className="mb-2 text-[11px] uppercase tracking-wider text-subtle">Platforms</div><div className="flex flex-wrap gap-1.5">{p.favoritePlatforms.map((g) => <Badge key={g.id}>{g.name}</Badge>)}</div></div> : null}
            </div>
          ) : null}
          <Section title="Favorite games" games={p.favoriteGames} empty="Pick favorites in Settings → Profile." />
          <Section title="Currently playing" games={p.library?.playing} empty="Not playing anything right now." />
          <Section title="Recently completed" games={p.library?.completed} empty="No completed games yet." />
        </div>
      )}
      {tab === "reviews" && <MyReviews />}
      {tab === "collections" && <MyCollections username={me.username} />}
      {tab === "stats" && <MyStats />}
    </div>
  );
}

function Section({ title, games, empty }: { title: string; games?: GameCard[]; empty: string }) {
  return (
    <section>
      <h2 className="mb-3 text-[15px] font-semibold">{title}</h2>
      {games?.length ? <GameRow games={games} label={title} /> : <p className="text-sm text-subtle">{empty}</p>}
    </section>
  );
}

function MyReviews() {
  const q = useQuery({ queryKey: ["reviews", "mine"], queryFn: () => api<ReviewRow[]>("/me/reviews") });
  if (q.error) return <ErrorState error={q.error} />;
  if (q.isLoading) return <Skeleton className="h-40" />;
  if (!q.data!.length) return <EmptyState title="No reviews yet">Open any game and write one from its Your review tab.</EmptyState>;
  return <div className="space-y-3">{q.data!.map((r) => <ReviewCard key={r.id} review={r} showGame />)}</div>;
}

function MyCollections({ username }: { username: string }) {
  const q = useQuery({ queryKey: ["collections", "mine", username], queryFn: () => api<CollectionRow[]>(`/users/${username}/collections`) });
  if (q.error) return <ErrorState error={q.error} />;
  if (q.isLoading) return <Skeleton className="h-40" />;
  if (!q.data!.length) return <EmptyState title="No collections yet" action={<LinkButton href="/collections" variant="primary">Create one</LinkButton>} />;
  return <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4">{q.data!.map((c) => <CollectionCard key={c.id} c={c} />)}</div>;
}

function MyStats() {
  const q = useQuery({ queryKey: ["stats"], queryFn: () => api<Stats>("/me/stats") });
  if (q.error) return <ErrorState error={q.error} />;
  if (q.isLoading) return <Skeleton className="h-60" />;
  return <StatsDashboard s={q.data!} />;
}

export default function Page() {
  return (
    <React.Suspense>
      <ProfilePage />
    </React.Suspense>
  );
}
