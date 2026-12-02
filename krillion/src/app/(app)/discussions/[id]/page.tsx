"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, EyeOff, Flag, Trash2 } from "lucide-react";
import { api, useAction, useMe } from "@/lib/client";
import { timeAgo } from "@/lib/utils";
import { usePrefs } from "@/components/providers";
import { Comments, ReportDialog, RichText } from "@/components/social";
import { Avatar, Badge, Button, ErrorState, Skeleton, useConfirm } from "@/components/ui";

interface D { id: number; title: string; body: string; hasSpoilers: boolean; status: string; createdAt: string; mine: boolean; author: { username: string; displayName: string; avatarUrl: string | null }; game: { slug: string; name: string } }

export default function DiscussionPage() {
  const { id } = useParams<{ id: string }>();
  const { me } = useMe();
  const { showSpoilers } = usePrefs();
  const router = useRouter();
  const confirm = useConfirm();
  const [reveal, setReveal] = React.useState(showSpoilers);
  const [report, setReport] = React.useState(false);
  const q = useQuery({ queryKey: ["discussion", id], queryFn: () => api<D>(`/discussions/${id}`) });
  const del = useAction(() => api(`/discussions/${id}`, { method: "DELETE" }), { invalidate: [["discussions"]], success: "Discussion deleted", onDone: () => router.push("/discussions") });
  if (q.error) return <div className="mx-auto max-w-xl py-10"><ErrorState error={q.error} /></div>;
  if (q.isLoading) return <div className="mx-auto max-w-3xl"><Skeleton className="h-60" /></div>;
  const d = q.data!;
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/games/${d.game.slug}?tab=discussions`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ChevronLeft className="size-4" /> {d.game.name} discussions</Link>
      <article className="rounded-xl border border-line bg-card p-5">
        <div className="flex items-start gap-3">
          <Avatar user={d.author} size={36} />
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold tracking-tight">{d.title}</h1>
            <div className="text-xs text-subtle"><Link href={`/u/${d.author.username}`} className="hover:text-fg">{d.author.displayName}</Link> · {timeAgo(d.createdAt)} {d.hasSpoilers && <Badge tone="warning" className="ml-1">Spoilers</Badge>} {d.status === "locked" && <Badge className="ml-1">Locked</Badge>}</div>
          </div>
          {me && (d.mine || me.role !== "user") && <Button size="icon-sm" variant="ghost" aria-label="Delete discussion" onClick={async () => (await confirm({ title: "Delete this discussion?", description: "All replies will be removed too.", confirmLabel: "Delete", danger: true })) && del.mutate(undefined)}><Trash2 className="size-4" /></Button>}
          {me && !d.mine && <Button size="icon-sm" variant="ghost" aria-label="Report discussion" onClick={() => setReport(true)}><Flag className="size-4" /></Button>}
        </div>
        <div className="mt-4">
          {d.hasSpoilers && !reveal ? <button onClick={() => setReveal(true)} className="flex w-full items-center gap-2 rounded-lg border border-dashed border-line px-3 py-3 text-[13px] text-muted hover:text-fg"><EyeOff className="size-4" /> Contains spoilers — click to show</button> : <RichText text={d.body} />}
        </div>
      </article>
      <section className="mt-8">
        <h2 className="mb-4 text-[15px] font-semibold">Replies</h2>
        <Comments type="discussion" id={d.id} />
      </section>
      {report && <ReportDialog target={{ type: "discussion", id: d.id, label: "discussion" }} onClose={() => setReport(false)} />}
    </div>
  );
}
