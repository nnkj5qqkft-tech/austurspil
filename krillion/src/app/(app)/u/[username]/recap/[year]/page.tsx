"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { RecapCard, type Recap } from "@/components/stats";
import { ErrorState, Skeleton } from "@/components/ui";

export default function PublicRecap() {
  const { username, year } = useParams<{ username: string; year: string }>();
  const q = useQuery({ queryKey: ["recap", username, year], queryFn: () => api<{ user: { username: string }; recap: Recap }>(`/users/${username}/recap/${year}`) });
  return (
    <div className="mx-auto max-w-4xl">
      {q.error ? <ErrorState error={q.error} /> : q.isLoading ? <Skeleton className="h-96" /> : <RecapCard r={q.data!.recap} username={q.data!.user.username} />}
    </div>
  );
}
