"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Ban, CalendarDays, Flag, Lock, MoreHorizontal, Pencil, UserCheck, UserMinus, UserPlus, VolumeX } from "lucide-react";
import { api, useAction, useMe } from "@/lib/client";
import { LIBRARY_STATUSES, type GameCard, type LibraryEntry, type Ref } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { GameGrid, GameRow } from "@/components/games";
import { ActivityItem, CollectionCard, ReportDialog, ReviewCard, type ActivityRow, type CollectionRow, type ReviewRow } from "@/components/social";
import { StatsDashboard, type Stats } from "@/components/stats";
import { Avatar, Badge, Button, EmptyState, ErrorState, LinkButton, Menu, MenuContent, MenuItem, MenuTrigger, Select, Skeleton, Tabs, useConfirm } from "@/components/ui";

interface Profile {
  user: { id: string; username: string; displayName: string; avatarUrl: string | null; bannerUrl: string | null; accentColor: string; theme: string; joinedAt: string; role: string };
  counts: { followers: number; following: number; friends: number };
  relationship: { self: boolean; following: boolean; followsYou: boolean; friends: boolean; requestSent: boolean; requestReceived: number | null; blocked: boolean; muted: boolean };
  restricted?: boolean;
  visibility?: string;
  blockedByYou?: boolean;
  bio?: string;
  favoriteGenres?: Ref[];
  favoritePlatforms?: Ref[];
  favoriteGames?: GameCard[];
  library?: { playing: GameCard[]; completed: GameCard[]; counts: Record<string, number> } | null;
  libraryVisible?: boolean;
  statsVisible?: boolean;
  activityVisible?: boolean;
}

const THEMES: Record<string, string> = {
  default: "from-accent/30 via-bg-2 to-bg",
  midnight: "from-indigo-900/60 via-slate-900 to-bg",
  ember: "from-orange-700/40 via-rose-900/30 to-bg",
  forest: "from-emerald-800/40 via-teal-900/30 to-bg",
  ocean: "from-sky-700/40 via-cyan-900/30 to-bg",
};

type Tab = "overview" | "library" | "reviews" | "collections" | "activity" | "stats";

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const tab = (sp.get("tab") as Tab) || "overview";
  const q = useQuery({ queryKey: ["profile", username], queryFn: () => api<Profile>(`/users/${username}`) });
  if (q.isLoading) return <div className="mx-auto max-w-6xl space-y-4"><Skeleton className="h-56 rounded-2xl" /><Skeleton className="h-10" /></div>;
  if (q.error) return <div className="mx-auto max-w-xl py-10"><ErrorState error={q.error} /></div>;
  const p = q.data!;
  const setTab = (t: Tab) => router.replace(`${path}${t === "overview" ? "" : `?tab=${t}`}`, { scroll: false });
  return (
    <div className="mx-auto max-w-6xl" style={{ ["--accent" as string]: p.user.accentColor }}>
      <ProfileHeader p={p} />
      {p.blockedByYou ? (
        <EmptyState icon={Ban} title="You blocked this user">Unblock them from the menu above to see their profile.</EmptyState>
      ) : p.restricted ? (
        <EmptyState icon={Lock} title="This profile is private">{p.visibility === "friends" ? `Only ${p.user.displayName}'s friends can see their profile.` : "Only they can see their profile."}</EmptyState>
      ) : (
        <>
          <Tabs
            className="mb-6 mt-6"
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "overview", label: "Overview" },
              { value: "library", label: "Library", count: p.libraryVisible ? p.library?.counts.total : undefined },
              { value: "reviews", label: "Reviews" },
              { value: "collections", label: "Collections" },
              { value: "activity", label: "Activity" },
              { value: "stats", label: "Statistics" },
            ]}
          />
          {tab === "overview" && <Overview p={p} />}
          {tab === "library" && (p.libraryVisible ? <PublicLibrary username={p.user.username} /> : <Private what="library" />)}
          {tab === "reviews" && <UserReviews username={p.user.username} />}
          {tab === "collections" && <UserCollections username={p.user.username} />}
          {tab === "activity" && (p.activityVisible ? <UserActivity username={p.user.username} /> : <Private what="activity" />)}
          {tab === "stats" && (p.statsVisible ? <UserStats username={p.user.username} /> : <Private what="statistics" />)}
        </>
      )}
    </div>
  );
}

function Private({ what }: { what: string }) {
  return <EmptyState icon={Lock} title={`This ${what} is private`}>The owner has limited who can see their {what}.</EmptyState>;
}

function ProfileHeader({ p }: { p: Profile }) {
  const { me } = useMe();
  const confirm = useConfirm();
  const [report, setReport] = React.useState(false);
  const r = p.relationship;
  const u = p.user.username;
  const inv = [["profile", u], ["friends"]];
  const follow = useAction((on: boolean) => api(`/users/${u}/follow`, { method: on ? "PUT" : "DELETE" }), { invalidate: inv, success: (on) => (on ? `Following ${p.user.displayName}` : "Unfollowed") });
  const friend = useAction((on: boolean) => api(`/users/${u}/friend`, { method: on ? "POST" : "DELETE" }), { invalidate: inv, success: (on) => (on ? (r.requestReceived ? "You're now friends" : "Friend request sent") : r.friends ? "Removed from friends" : "Request cancelled") });
  const respond = useAction((accept: boolean) => api(`/friends/requests/${r.requestReceived}`, { body: { accept } }), { invalidate: inv, success: (a) => (a ? "You're now friends" : "Request declined") });
  const block = useAction((on: boolean) => api(`/users/${u}/block`, { method: on ? "PUT" : "DELETE" }), { invalidate: inv, success: (on) => (on ? `Blocked ${p.user.displayName}` : "Unblocked") });
  const mute = useAction((on: boolean) => api(`/users/${u}/mute`, { method: on ? "PUT" : "DELETE" }), { invalidate: inv, success: (on) => (on ? "Muted. You won't see their activity." : "Unmuted") });
  return (
    <section className="overflow-hidden rounded-2xl border border-line">
      <div className={cn("relative h-36 bg-gradient-to-br sm:h-48", THEMES[p.user.theme] ?? THEMES.default)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.user.bannerUrl && <img src={p.user.bannerUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      </div>
      <div className="relative flex flex-col gap-4 bg-bg-2 px-5 pb-5 sm:flex-row sm:items-end sm:px-8">
        <div className="-mt-12 shrink-0 rounded-full border-4 border-bg-2"><Avatar user={p.user} size={96} /></div>
        <div className="min-w-0 flex-1 sm:pb-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{p.user.displayName}</h1>
            {p.user.role !== "user" && <Badge tone="accent" className="capitalize">{p.user.role}</Badge>}
            {r.followsYou && <Badge>Follows you</Badge>}
            {r.friends && <Badge tone="success">Friend</Badge>}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-subtle">
            <span>@{p.user.username}</span>
            <span className="inline-flex items-center gap-1"><CalendarDays className="size-3" /> Joined {formatDate(p.user.joinedAt, { month: "long", year: "numeric" })}</span>
          </div>
          <div className="mt-2 flex gap-4 text-[13px]">
            <span><b className="font-semibold">{p.counts.followers}</b> <span className="text-subtle">followers</span></span>
            <span><b className="font-semibold">{p.counts.following}</b> <span className="text-subtle">following</span></span>
            <span><b className="font-semibold">{p.counts.friends}</b> <span className="text-subtle">friends</span></span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {r.self ? (
            <LinkButton href="/settings?tab=profile" size="sm"><Pencil className="size-4" /> Edit profile</LinkButton>
          ) : me ? (
            <>
              {!r.blocked && (
                <>
                  <Button size="sm" variant={r.following ? "secondary" : "primary"} onClick={() => follow.mutate(!r.following)} loading={follow.isPending}>{r.following ? "Following" : "Follow"}</Button>
                  {r.friends ? (
                    <Button size="sm" onClick={async () => (await confirm({ title: `Remove ${p.user.displayName} from friends?`, confirmLabel: "Remove", danger: true })) && friend.mutate(false)}><UserCheck className="size-4" /> Friends</Button>
                  ) : r.requestReceived ? (
                    <>
                      <Button size="sm" variant="primary" onClick={() => respond.mutate(true)}><UserPlus className="size-4" /> Accept request</Button>
                      <Button size="sm" variant="ghost" onClick={() => respond.mutate(false)}>Decline</Button>
                    </>
                  ) : r.requestSent ? (
                    <Button size="sm" onClick={() => friend.mutate(false)}><UserMinus className="size-4" /> Cancel request</Button>
                  ) : (
                    <Button size="sm" onClick={() => friend.mutate(true)} loading={friend.isPending}><UserPlus className="size-4" /> Add friend</Button>
                  )}
                </>
              )}
              <Menu>
                <MenuTrigger asChild><Button size="icon-sm" aria-label="More options"><MoreHorizontal className="size-4" /></Button></MenuTrigger>
                <MenuContent>
                  <MenuItem onSelect={() => mute.mutate(!r.muted)}><VolumeX className="size-4 text-subtle" /> {r.muted ? "Unmute" : "Mute"}</MenuItem>
                  <MenuItem onSelect={async () => (r.blocked || (await confirm({ title: `Block ${p.user.displayName}?`, description: "They won't be able to follow you, comment on your content or see your profile. Existing follows and friendship are removed.", confirmLabel: "Block", danger: true }))) && block.mutate(!r.blocked)}><Ban className="size-4 text-subtle" /> {r.blocked ? "Unblock" : "Block"}</MenuItem>
                  <MenuItem onSelect={() => setReport(true)}><Flag className="size-4 text-subtle" /> Report profile</MenuItem>
                </MenuContent>
              </Menu>
            </>
          ) : (
            <LinkButton href="/login" size="sm" variant="primary">Sign in to follow</LinkButton>
          )}
        </div>
      </div>
      {p.bio && <p className="whitespace-pre-line border-t border-line bg-bg-2 px-5 py-4 text-sm text-muted sm:px-8">{p.bio}</p>}
      {report && <ReportDialog target={{ type: "user", id: p.user.id, label: "profile" }} onClose={() => setReport(false)} />}
    </section>
  );
}

function Overview({ p }: { p: Profile }) {
  return (
    <div className="space-y-10">
      {(p.favoriteGenres?.length || p.favoritePlatforms?.length) ? (
        <div className="flex flex-wrap gap-6 text-sm">
          {p.favoriteGenres?.length ? <div><div className="mb-2 text-[11px] uppercase tracking-wider text-subtle">Favorite genres</div><div className="flex flex-wrap gap-1.5">{p.favoriteGenres.map((g) => <Badge key={g.id}>{g.name}</Badge>)}</div></div> : null}
          {p.favoritePlatforms?.length ? <div><div className="mb-2 text-[11px] uppercase tracking-wider text-subtle">Platforms</div><div className="flex flex-wrap gap-1.5">{p.favoritePlatforms.map((g) => <Badge key={g.id}>{g.name}</Badge>)}</div></div> : null}
        </div>
      ) : null}
      <Section title="Favorite games" games={p.favoriteGames} empty="No favorites picked yet." />
      {p.libraryVisible ? (
        <>
          <Section title="Currently playing" games={p.library?.playing} empty="Not playing anything right now." />
          <Section title="Recently completed" games={p.library?.completed} empty="No completed games yet." />
        </>
      ) : <Private what="library" />}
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

function PublicLibrary({ username }: { username: string }) {
  const [status, setStatus] = React.useState("");
  const q = useQuery({ queryKey: ["profile", username, "library", status], queryFn: () => api<{ entries: LibraryEntry[] }>(`/users/${username}/library${status ? `?status=${status}` : ""}`) });
  return (
    <div>
      <Select className="mb-4 w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
        <option value="">All statuses</option>
        {LIBRARY_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
      </Select>
      {q.error ? <ErrorState error={q.error} /> : q.data && !q.data.entries.length ? <EmptyState title="Nothing here yet" /> : <GameGrid games={q.data?.entries.map((e) => e.game)} loading={q.isLoading} />}
    </div>
  );
}

function UserReviews({ username }: { username: string }) {
  const q = useQuery({ queryKey: ["profile", username, "reviews"], queryFn: () => api<ReviewRow[]>(`/users/${username}/reviews`) });
  if (q.error) return <ErrorState error={q.error} />;
  if (q.isLoading) return <Skeleton className="h-40" />;
  if (!q.data!.length) return <EmptyState title="No reviews yet" />;
  return <div className="space-y-3">{q.data!.map((r) => <ReviewCard key={r.id} review={r} showGame />)}</div>;
}

function UserCollections({ username }: { username: string }) {
  const q = useQuery({ queryKey: ["profile", username, "collections"], queryFn: () => api<CollectionRow[]>(`/users/${username}/collections`) });
  if (q.error) return <ErrorState error={q.error} />;
  if (q.isLoading) return <Skeleton className="h-40" />;
  if (!q.data!.length) return <EmptyState title="No public collections" />;
  return <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4">{q.data!.map((c) => <CollectionCard key={c.id} c={c} />)}</div>;
}

function UserActivity({ username }: { username: string }) {
  const q = useQuery({ queryKey: ["profile", username, "activity"], queryFn: () => api<{ items: ActivityRow[] }>(`/users/${username}/activity`) });
  if (q.error) return <ErrorState error={q.error} />;
  if (q.isLoading) return <Skeleton className="h-40" />;
  if (!q.data!.items.length) return <EmptyState title="No activity yet" />;
  return <div className="max-w-2xl space-y-3">{q.data!.items.map((a) => <ActivityItem key={a.id} a={a} />)}</div>;
}

function UserStats({ username }: { username: string }) {
  const q = useQuery({ queryKey: ["profile", username, "stats"], queryFn: () => api<Stats>(`/users/${username}/stats`) });
  if (q.error) return <ErrorState error={q.error} />;
  if (q.isLoading) return <Skeleton className="h-60" />;
  return (
    <div>
      <StatsDashboard s={q.data!} />
      <p className="mt-4 text-xs text-subtle">
        See {username}&apos;s <Link className="text-accent" href={`/u/${username}/recap/${new Date().getFullYear()}`}>{new Date().getFullYear()} recap</Link>.
      </p>
    </div>
  );
}
