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
  const tab = sp.get("tab") ?? (me ? "mine" : "community");
  const [create, setCreate] = React.useState(false);
  const [sort, setSort] = React.useState<"popular" | "recent">("popular");
  const q = useQuery({
    queryKey: ["collections", tab, sort, me?.username],
    queryFn: () => api<CollectionRow[]>(tab === "mine" ? `/users/${me!.username}/collections` : tab === "bookmarks" ? "/me/bookmarks" : `/collections?sort=${sort}`),
    enabled: tab === "community" || Boolean(me),
  });
  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader title="Collections" description="Curated lists of games — ranked or unranked, private or shared." actions={<Button variant="primary" onClick={() => (me ? setCreate(true) : router.push("/login"))}><Plus className="size-4" /> New collection</Button>} />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <Tabs value={tab} onChange={(t) => router.replace(`/collections?tab=${t}`)} tabs={[...(me ? [{ value: "mine", label: "My collections" }, { value: "bookmarks", label: "Bookmarked" }] : []), { value: "community", label: "Community" }]} />
        {tab === "community" && <Select className="w-auto" value={sort} onChange={(e) => setSort(e.target.value as "popular")}><option value="popular">Most liked</option><option value="recent">Recently updated</option></Select>}
      </div>
      {q.error ? <ErrorState error={q.error} /> : q.isLoading ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="aspect-[16/11]" />)}</div>
      ) : !q.data?.length ? (
        <EmptyState icon={FolderHeart} title={tab === "mine" ? "No collections yet" : tab === "bookmarks" ? "No bookmarks yet" : "No public collections yet"} action={tab !== "bookmarks" ? <Button variant="primary" onClick={() => (me ? setCreate(true) : router.push("/login"))}>Create a collection</Button> : undefined}>
          {tab === "bookmarks" ? "Bookmark collections from other players to find them here." : <>Ideas: {EXAMPLES.slice(0, 4).join(", ")}…</>}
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
    <Dialog open onOpenChange={(o) => !o && onClose()} title="New collection" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!f.title.trim()} loading={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: (r) => router.push(`/collections/${(r as { id: number }).id}`) })}>Create</Button></>}>
      <div className="space-y-4">
        <Field label="Name"><Input autoFocus maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={placeholder} /></Field>
        <Field label="Description"><Textarea rows={3} maxLength={1000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label="Visibility" hint="Unlisted collections are only visible to people with the link.">
          <Select value={f.visibility} onChange={(e) => setF({ ...f, visibility: e.target.value })}>
            <option value="public">Public</option>
            <option value="unlisted">Unlisted</option>
            <option value="private">Private</option>
          </Select>
        </Field>
        <Switch checked={f.ranked} onCheckedChange={(v) => setF({ ...f, ranked: v })} label="Ranked list" description="Show numbers next to each game, like a top 10." />
      </div>
    </Dialog>
  );
}

export default function CollectionsPage() {
  return <React.Suspense><CollectionsInner /></React.Suspense>;
}
