"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Search, Users } from "lucide-react";
import { api, useAction, useMe } from "@/lib/client";
import { SignInPrompt } from "@/components/game-dialogs";
import { Avatar, Button, EmptyState, ErrorState, Input, PageHeader, Skeleton, Tabs } from "@/components/ui";

type U = { username: string; displayName: string; avatarUrl: string | null };
interface Overview {
  friends: { user: U; playing: { slug: string; name: string } | null }[];
  incoming: { id: number; user: U }[];
  outgoing: { id: number; user: U }[];
  following: { user: U }[];
  followers: { user: U }[];
  blocked: { user: U }[];
  muted: { user: U }[];
}

function Person({ u, sub, children }: { u: U; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 rounded-xl border border-line bg-card p-3">
      <Link href={`/u/${u.username}`}><Avatar user={u} size={40} /></Link>
      <div className="min-w-0 flex-1">
        <Link href={`/u/${u.username}`} className="block truncate text-sm font-medium hover:text-accent">{u.displayName}</Link>
        <div className="truncate text-xs text-subtle">{sub ?? `@${u.username}`}</div>
      </div>
      <div className="flex gap-2">{children}</div>
    </li>
  );
}

function Inner() {
  const { me, loading } = useMe();
  const sp = useSearchParams();
  const router = useRouter();
  const tab = sp.get("tab") ?? "friends";
  const q = useQuery({ queryKey: ["friends"], queryFn: () => api<Overview>("/friends"), enabled: Boolean(me) });
  const suggested = useQuery({ queryKey: ["friends", "suggested"], queryFn: () => api<{ user: U; libraryCount: number; sharedGames: number }[]>("/friends/suggested"), enabled: Boolean(me) && tab === "find" });
  const [term, setTerm] = React.useState("");
  const search = useQuery({ queryKey: ["user-search", term], queryFn: () => api<{ users: U[] }>(`/search?q=${encodeURIComponent(term)}`), enabled: term.length >= 2 });
  const respond = useAction((v: { id: number; accept: boolean }) => api(`/friends/requests/${v.id}`, { body: { accept: v.accept } }), { invalidate: [["friends"]], success: (v) => (v.accept ? "Friend request accepted" : "Request declined") });
  const cancel = useAction((u: string) => api(`/users/${u}/friend`, { method: "DELETE" }), { invalidate: [["friends"]], success: "Request cancelled" });
  const follow = useAction((v: { u: string; on: boolean }) => api(`/users/${v.u}/follow`, { method: v.on ? "PUT" : "DELETE" }), { invalidate: [["friends"]], success: (v) => (v.on ? `Following ${v.u}` : `Unfollowed ${v.u}`) });
  const unblock = useAction((u: string) => api(`/users/${u}/block`, { method: "DELETE" }), { invalidate: [["friends"]], success: "Unblocked" });
  const unmute = useAction((u: string) => api(`/users/${u}/mute`, { method: "DELETE" }), { invalidate: [["friends"]], success: "Unmuted" });
  if (loading) return null;
  if (!me) return <SignInPrompt title="Connect with other players" />;
  const d = q.data;
  const followingSet = new Set(d?.following.map((f) => f.user.username));
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Friends" description="Friends can see friends-only profiles and collaborate on collections. Following shows someone's public activity in your feed." />
      <Tabs
        className="mb-6"
        value={tab}
        onChange={(t) => router.replace(`/friends?tab=${t}`)}
        tabs={[
          { value: "friends", label: "Friends", count: d?.friends.length },
          { value: "requests", label: "Requests", count: d ? d.incoming.length : undefined },
          { value: "following", label: "Following", count: d?.following.length },
          { value: "followers", label: "Followers", count: d?.followers.length },
          { value: "find", label: "Find people" },
          { value: "blocked", label: "Blocked & muted" },
        ]}
      />
      {q.error ? <ErrorState error={q.error} /> : q.isLoading ? <Skeleton className="h-40" /> : (
        <>
          {tab === "friends" && (d!.friends.length ? <ul className="space-y-2">{d!.friends.map((f) => <Person key={f.user.username} u={f.user} sub={f.playing ? <>Playing <Link href={`/games/${f.playing.slug}`} className="text-fg hover:text-accent">{f.playing.name}</Link></> : undefined} />)}</ul> : <EmptyState icon={Users} title="No friends yet" action={<Button variant="primary" onClick={() => router.replace("/friends?tab=find")}>Find people</Button>}>Send friend requests from people&apos;s profiles.</EmptyState>)}
          {tab === "requests" && (
            <div className="space-y-6">
              <div>
                <h2 className="mb-2 text-[13px] font-semibold">Received</h2>
                {d!.incoming.length ? <ul className="space-y-2">{d!.incoming.map((r) => <Person key={r.id} u={r.user}><Button size="sm" variant="ghost" onClick={() => respond.mutate({ id: r.id, accept: false })}>Decline</Button><Button size="sm" variant="primary" onClick={() => respond.mutate({ id: r.id, accept: true })}>Accept</Button></Person>)}</ul> : <p className="text-sm text-subtle">No pending requests.</p>}
              </div>
              <div>
                <h2 className="mb-2 text-[13px] font-semibold">Sent</h2>
                {d!.outgoing.length ? <ul className="space-y-2">{d!.outgoing.map((r) => <Person key={r.id} u={r.user}><Button size="sm" onClick={() => cancel.mutate(r.user.username)}>Cancel</Button></Person>)}</ul> : <p className="text-sm text-subtle">No sent requests.</p>}
              </div>
            </div>
          )}
          {tab === "following" && (d!.following.length ? <ul className="space-y-2">{d!.following.map((f) => <Person key={f.user.username} u={f.user}><Button size="sm" onClick={() => follow.mutate({ u: f.user.username, on: false })}>Unfollow</Button></Person>)}</ul> : <EmptyState title="You're not following anyone" />)}
          {tab === "followers" && (d!.followers.length ? <ul className="space-y-2">{d!.followers.map((f) => <Person key={f.user.username} u={f.user}>{!followingSet.has(f.user.username) && <Button size="sm" variant="primary" onClick={() => follow.mutate({ u: f.user.username, on: true })}>Follow back</Button>}</Person>)}</ul> : <EmptyState title="No followers yet" />)}
          {tab === "find" && (
            <div className="space-y-6">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
                <Input className="h-10 pl-9" placeholder="Search by username or display name" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Search people" />
              </div>
              {term.length >= 2 ? (
                search.data?.users.length ? <ul className="space-y-2">{search.data.users.filter((u) => u.username !== me.username).map((u) => <Person key={u.username} u={u}>{!followingSet.has(u.username) && <Button size="sm" variant="primary" onClick={() => follow.mutate({ u: u.username, on: true })}>Follow</Button>}</Person>)}</ul> : search.isFetching ? <Skeleton className="h-16" /> : <p className="text-sm text-subtle">No people found.</p>
              ) : (
                <div>
                  <h2 className="mb-2 text-[13px] font-semibold">Suggested for you</h2>
                  {suggested.data?.length ? <ul className="space-y-2">{suggested.data.map((s) => <Person key={s.user.username} u={s.user} sub={s.sharedGames ? `${s.sharedGames} games in common` : `${s.libraryCount} games tracked`}><Button size="sm" variant="primary" onClick={() => follow.mutate({ u: s.user.username, on: true })}>Follow</Button></Person>)}</ul> : <p className="text-sm text-subtle">No suggestions yet. As more people join, players with games in common show up here.</p>}
                </div>
              )}
            </div>
          )}
          {tab === "blocked" && (
            <div className="space-y-6">
              <div>
                <h2 className="mb-2 text-[13px] font-semibold">Blocked</h2>
                {d!.blocked.length ? <ul className="space-y-2">{d!.blocked.map((b) => <Person key={b.user.username} u={b.user}><Button size="sm" onClick={() => unblock.mutate(b.user.username)}>Unblock</Button></Person>)}</ul> : <p className="text-sm text-subtle">You haven&apos;t blocked anyone.</p>}
              </div>
              <div>
                <h2 className="mb-2 text-[13px] font-semibold">Muted</h2>
                {d!.muted.length ? <ul className="space-y-2">{d!.muted.map((b) => <Person key={b.user.username} u={b.user}><Button size="sm" onClick={() => unmute.mutate(b.user.username)}>Unmute</Button></Person>)}</ul> : <p className="text-sm text-subtle">You haven&apos;t muted anyone.</p>}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function FriendsPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
