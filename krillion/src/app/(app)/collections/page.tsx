"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { FolderHeart, Plus } from "lucide-react";
import { api, useAction, useMe } from "@/lib/client";
import { CollectionCard, type CollectionRow } from "@/components/social";
import { Button, Dialog, EmptyState, ErrorState, Field, Input, PageHeader, Select, Skeleton, Switch, Tabs, Textarea } from "@/components/ui";

const EXAMPLES = ["My Top 10 Games", "Best Horror Games", "Games to Play With Friends", "Favorite Open-World Games", "Best Indie Games", "Childhood Favorites", "Most Anticipated Games"];

function CollectionsInner() {
  const { me } = useMe();
  const sp = useSearchParams();
  const router = useRouter();
  const tab = "mine";
  const [create, setCreate] = React.useState(false);
  const [sort, setSort] = React.useState<"popular" | "recent">("popular");
  const q = useQuery({
    queryKey: ["collections", tab, sort, me?.username],
    queryFn: () => api<CollectionRow[]>(`/users/${me!.username}/collections`),
    enabled: Boolean(me),
  });
  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader title="Collections" description="Your own lists of games, ranked or unranked." actions={<Button variant="primary" onClick={() => (me ? setCreate(true) : router.push("/onboarding"))}><Plus className="size-4" /> New collection</Button>} />
      {q.error ? <ErrorState error={q.error} /> : q.isLoading ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="aspect-[16/11]" />)}</div>
      ) : !q.data?.length ? (
        <EmptyState icon={FolderHeart} title="No collections yet" action={<Button variant="primary" onClick={() => (me ? setCreate(true) : router.push("/onboarding"))}>Create a collection</Button>}>
          <>Ideas: {EXAMPLES.slice(0, 4).join(", ")}…</>
        </EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">{q.data.map((c) => <CollectionCard key={c.id} c={c} />)}</div>
      )}
      {create && <CreateCollection onClose={() => setCreate(false)} />}
    </div>
  );
}

function CreateCollection({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = React.useState({ title: "", description: "", ranked: false, visibility: "public" });
  const [placeholder] = React.useState(() => EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)]);
  const save = useAction(() => api<{ id: number }>("/collections", { body: f }), { invalidate: [["collections"], ["my-collections"]], success: "Collection created" });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="New collection" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!f.title.trim()} loading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: (r) => router.push(`/collection?id=${(r as { id: number }).id}`) })}>Create</Button></>}>
      <div className="space-y-4">
        <Field label="Name"><Input autoFocus maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={placeholder} /></Field>
        <Field label="Description"><Textarea rows={3} maxLength={1000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Switch checked={f.ranked} onCheckedChange={(v) => setF({ ...f, ranked: v })} label="Ranked list" description="Show numbers next to each game, like a top 10." />
      </div>
    </Dialog>
  );
}

export default function CollectionsPage() {
  return <React.Suspense><CollectionsInner /></React.Suspense>;
}
