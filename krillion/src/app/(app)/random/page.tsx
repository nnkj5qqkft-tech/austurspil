"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Dices } from "lucide-react";
import { api } from "@/lib/client";
import { Button, ErrorState, PageHeader, Spinner } from "@/components/ui";

export default function RandomGame() {
  const router = useRouter();
  const [seed, setSeed] = React.useState(0);
  const q = useQuery({ queryKey: ["random", seed], queryFn: () => api<{ slug: string }>("/random"), gcTime: 0, staleTime: 0 });
  React.useEffect(() => {
    if (q.data) router.replace(`/game?slug=${q.data.slug}&from=random`);
  }, [q.data, router]);
  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="Random game" description="Rolling the dice across the 4,000 most popular games…" />
      {q.error ? (
        <div className="space-y-4">
          <ErrorState error={q.error} />
          <Button onClick={() => setSeed((s) => s + 1)}><Dices className="size-4" /> Try again</Button>
        </div>
      ) : (
        <div className="grid place-items-center py-16"><Spinner className="size-8" /></div>
      )}
    </div>
  );
}
