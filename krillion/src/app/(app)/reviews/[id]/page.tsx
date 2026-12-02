"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { api } from "@/lib/client";
import { ReviewCard, type ReviewRow } from "@/components/social";
import { ErrorState, Skeleton } from "@/components/ui";

export default function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ["review", id], queryFn: () => api<ReviewRow & { game: { slug: string; name: string; image: string | null } }>(`/reviews/${id}`) });
  return (
    <div className="mx-auto max-w-3xl">
      {q.data && <Link href={`/games/${q.data.game.slug}?tab=reviews`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ChevronLeft className="size-4" /> All reviews of {q.data.game.name}</Link>}
      {q.error ? <ErrorState error={q.error} /> : q.isLoading ? <Skeleton className="h-60" /> : <ReviewCard review={q.data!} showGame expanded />}
    </div>
  );
}
