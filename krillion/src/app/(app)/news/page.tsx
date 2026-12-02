"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Newspaper } from "lucide-react";
import { api } from "@/lib/client";
import { cn, timeAgo } from "@/lib/utils";
import { Badge, EmptyState, ErrorState, Input, PageHeader, Select, Skeleton } from "@/components/ui";

interface Item { id: string; title: string; url: string; excerpt: string; image: string | null; publishedAt: string | null; source: string; sourceKind: string; topics: string[] }
interface Data { items: Item[]; sources: { id: string; name: string; kind: string; site: string }[]; unavailable: string[]; topics: string[] }

export default function NewsPage() {
  const [source, setSource] = React.useState("");
  const [topic, setTopic] = React.useState("");
  const [term, setTerm] = React.useState("");
  const q = useQuery({ queryKey: ["news", source, topic], queryFn: () => api<Data>(`/news?source=${source}&topic=${encodeURIComponent(topic)}`), staleTime: 600_000 });
  const items = (q.data?.items ?? []).filter((i) => !term || i.title.toLowerCase().includes(term.toLowerCase()));
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Gaming news" description="Headlines from official platform blogs and established gaming publications. Every story links to the original article." />
      <div className="mb-6 flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Filter headlines…" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Filter headlines" />
        <Select className="w-auto" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Source">
          <option value="">All sources</option>
          {q.data?.sources.map((s) => <option key={s.id} value={s.id}>{s.name}{s.kind === "official" ? " (official)" : ""}</option>)}
        </Select>
        <Select className="w-auto" value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Topic">
          <option value="">All topics</option>
          {q.data?.topics.map((t) => <option key={t} value={t}>{t}</option>)}
        </Select>
      </div>
      {q.data?.unavailable.length ? <p className="mb-4 text-xs text-subtle">Couldn&apos;t load right now: {q.data.unavailable.join(", ")}.</p> : null}
      {q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : q.isLoading ? <div className="space-y-3">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-28" />)}</div> : !items.length ? (
        <EmptyState icon={Newspaper} title="No stories found">Try another source or topic.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {items.map((n) => (
            <li key={n.id}>
              <a href={n.url} target="_blank" rel="noreferrer noopener" className="group flex gap-4 rounded-xl border border-line bg-card p-3 transition-colors hover:border-subtle/40">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {n.image ? <img src={n.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="hidden h-24 w-40 shrink-0 rounded-lg object-cover sm:block" /> : <div className="hidden h-24 w-40 shrink-0 place-items-center rounded-lg bg-bg-2 text-subtle sm:grid"><Newspaper className="size-6" /></div>}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-subtle">
                    <span className={cn("font-medium", n.sourceKind === "official" ? "text-accent" : "text-muted")}>{n.source}</span>
                    {n.publishedAt && <time dateTime={n.publishedAt}>{timeAgo(n.publishedAt)}</time>}
                    {n.topics.slice(0, 2).map((t) => <Badge key={t}>{t}</Badge>)}
                  </div>
                  <h2 className="mt-1 line-clamp-2 text-[15px] font-medium leading-snug group-hover:text-accent">{n.title}</h2>
                  {n.excerpt && <p className="mt-1 line-clamp-2 text-[13px] text-muted">{n.excerpt}</p>}
                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-subtle">Read on {n.source} <ExternalLink className="size-3" /></span>
                </div>
              </a>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 text-[11px] text-subtle">Topics are tagged automatically from headlines. Krillion shows short excerpts only; full stories belong to their publishers.</p>
    </div>
  );
}
