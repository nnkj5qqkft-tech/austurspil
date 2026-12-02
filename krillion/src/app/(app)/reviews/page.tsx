"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { PenSquare } from "lucide-react";
import { api, useMe } from "@/lib/client";
import { ReviewCard, type ReviewRow } from "@/components/social";
import { EmptyState, ErrorState, LinkButton, PageHeader, Skeleton, Tabs } from "@/components/ui";

export default function ReviewsPage() {
  const { me } = useMe();
  const [tab, setTab] = React.useState<"recent" | "mine">("recent");
  const q = useQuery({ queryKey: ["reviews", tab], queryFn: () => api<ReviewRow[]>(tab === "mine" ? "/me/reviews" : "/reviews?limit=60") });
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Reviews" description="Written by Krillion members. Open any game to write your own." />
      <Tabs className="mb-6" value={tab} onChange={setTab} tabs={[{ value: "recent", label: "Latest" }, ...(me ? [{ value: "mine" as const, label: "Your reviews & drafts" }] : [])]} />
      {q.error ? <ErrorState error={q.error} /> : q.isLoading ? <div className="space-y-3"><Skeleton className="h-40" /><Skeleton className="h-40" /></div> : !q.data!.length ? (
        <EmptyState icon={PenSquare} title={tab === "mine" ? "You haven't written any reviews" : "No reviews yet"} action={<LinkButton href="/library" variant="primary">Review a game from your library</LinkButton>} />
      ) : (
        <div className="space-y-3">{q.data!.map((r) => <div key={r.id}>{r.status === "draft" && <div className="mb-1 text-xs font-medium text-amber-400">Draft — only you can see this</div>}<ReviewCard review={r} showGame /></div>)}</div>
      )}
    </div>
  );
}
