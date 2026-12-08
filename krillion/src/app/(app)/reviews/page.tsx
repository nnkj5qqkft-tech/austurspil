"use client";

import { useQuery } from "@tanstack/react-query";
import { PenSquare } from "lucide-react";
import { api, useMe } from "@/lib/client";
import { SignInPrompt } from "@/components/game-dialogs";
import { ReviewCard, type ReviewRow } from "@/components/social";
import { EmptyState, ErrorState, LinkButton, PageHeader, Skeleton } from "@/components/ui";

export default function ReviewsPage() {
  const { me, loading } = useMe();
  const q = useQuery({ queryKey: ["reviews", "mine"], queryFn: () => api<ReviewRow[]>("/me/reviews"), enabled: Boolean(me) });
  if (loading) return null;
  if (!me) return <SignInPrompt title="Keep a review diary" />;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Your reviews" description="Published reviews and drafts. Open any game and use its Your review tab to write one." />
      {q.error ? <ErrorState error={q.error} /> : q.isLoading ? <div className="space-y-3"><Skeleton className="h-40" /><Skeleton className="h-40" /></div> : !q.data!.length ? (
        <EmptyState icon={PenSquare} title="You haven't written any reviews" action={<LinkButton href="/library" variant="primary">Review a game from your library</LinkButton>} />
      ) : (
        <div className="space-y-3">{q.data!.map((r) => <div key={r.id}>{r.status === "draft" && <div className="mb-1 text-xs font-medium text-amber-400">Draft</div>}<ReviewCard review={r} showGame /></div>)}</div>
      )}
    </div>
  );
}
