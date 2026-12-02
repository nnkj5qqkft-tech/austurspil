"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { MessagesSquare } from "lucide-react";
import { api } from "@/lib/client";
import { timeAgo } from "@/lib/utils";
import { Badge, EmptyState, ErrorState, Input, PageHeader, Skeleton } from "@/components/ui";

interface Row { id: number; title: string; excerpt: string; hasSpoilers: boolean; replyCount: number; status: string; lastActivityAt: string; author: { displayName: string }; game: { slug: string; name: string; image: string | null } }

export default function DiscussionsPage() {
  const [term, setTerm] = React.useState("");
  const [q2, setQ2] = React.useState("");
  React.useEffect(() => { const t = setTimeout(() => setQ2(term), 300); return () => clearTimeout(t); }, [term]);
  const q = useQuery({ queryKey: ["discussions", "all", q2], queryFn: () => api<Row[]>(`/discussions${q2 ? `?q=${encodeURIComponent(q2)}` : ""}`) });
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Discussions" description="Game-specific threads. Start one from any game page's Discussions tab." />
      <Input className="mb-4 max-w-sm" placeholder="Search discussion titles…" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Search discussions" />
      {q.error ? <ErrorState error={q.error} /> : q.isLoading ? <Skeleton className="h-60" /> : !q.data!.length ? (
        <EmptyState icon={MessagesSquare} title="No discussions yet">Open a game and start the first conversation.</EmptyState>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          {q.data!.map((d) => (
            <li key={d.id}>
              <Link href={`/discussions/${d.id}`} className="flex items-center gap-4 p-3 hover:bg-card-hover">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {d.game.image ? <img src={d.game.image.replace("/media/", "/media/resize/420/-/")} alt="" className="h-12 w-20 rounded-md object-cover" loading="lazy" /> : <span className="h-12 w-20 rounded-md bg-bg-2" />}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="truncate text-sm font-medium">{d.title}</span>{d.hasSpoilers && <Badge tone="warning">Spoilers</Badge>}</div>
                  <div className="text-xs text-subtle">{d.game.name} · {d.author.displayName} · active {timeAgo(d.lastActivityAt)}</div>
                </div>
                <span className="text-xs text-subtle">{d.replyCount} replies</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
