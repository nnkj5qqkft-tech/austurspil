"use client";

import * as React from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import { api, useAction, useMe } from "@/lib/client";
import { SignInPrompt } from "@/components/game-dialogs";
import { ActivityItem, type ActivityRow } from "@/components/social";
import { Avatar, Button, EmptyState, ErrorState, LinkButton, PageHeader, Segmented, Skeleton, Textarea } from "@/components/ui";

export default function ActivityPage() {
  const { me, loading } = useMe();
  const [scope, setScope] = React.useState<"following" | "everyone" | "me">("following");
  const [body, setBody] = React.useState("");
  const q = useInfiniteQuery({
    queryKey: ["feed", scope],
    queryFn: ({ pageParam }) => api<{ items: ActivityRow[]; nextCursor: string | null }>(`/feed?scope=${scope}${pageParam ? `&before=${encodeURIComponent(pageParam)}` : ""}`),
    initialPageParam: "",
    getNextPageParam: (l) => l.nextCursor ?? undefined,
    enabled: Boolean(me),
  });
  const post = useAction(() => api("/posts", { body: { body } }), { invalidate: [["feed"]], success: "Posted", onDone: () => setBody("") });
  if (loading) return null;
  if (!me) return <SignInPrompt title="See what your friends are playing" />;
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Activity" description="What people you follow are playing, finishing, rating and reviewing." actions={<Segmented value={scope} onChange={setScope} options={[{ value: "following", label: "Following" }, { value: "everyone", label: "Everyone" }, { value: "me", label: "You" }]} />} />
      <form onSubmit={(e) => { e.preventDefault(); if (body.trim()) post.mutate(undefined); }} className="mb-6 flex gap-3 rounded-xl border border-line bg-card p-4">
        <Avatar user={me} size={36} />
        <div className="flex-1 space-y-2">
          <Textarea rows={2} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Share an update with your followers…" aria-label="New post" />
          <div className="flex justify-end"><Button type="submit" size="sm" variant="primary" disabled={!body.trim()} loading={post.isPending}>Post</Button></div>
        </div>
      </form>
      {q.error ? <ErrorState error={q.error} /> : q.isLoading ? <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div> : !items.length ? (
        <EmptyState icon={Activity} title="Nothing here yet" action={<LinkButton href="/friends?tab=find" variant="primary">Find people to follow</LinkButton>}>
          {scope === "following" ? "Follow players or add friends to fill your feed. Your own activity shows up here too." : "No public activity yet."}
        </EmptyState>
      ) : (
        <div className="space-y-3">
          {items.map((a) => <ActivityItem key={a.id} a={a} />)}
          {q.hasNextPage && <Button className="w-full" onClick={() => q.fetchNextPage()} loading={q.isFetchingNextPage}>Load more</Button>}
        </div>
      )}
    </div>
  );
}
