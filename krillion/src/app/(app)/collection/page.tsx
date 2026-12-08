"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, MoreHorizontal, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { api, useAction } from "@/lib/client";
import type { GameCard as Game } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";
import { GameSearchBox } from "@/components/game-dialogs";
import { GameCard } from "@/components/games";
import { RichText } from "@/components/social";
import { Avatar, Badge, Button, Dialog, EmptyState, ErrorState, Field, Input, Menu, MenuContent, MenuItem, MenuTrigger, Select, Skeleton, Switch, Textarea, useConfirm } from "@/components/ui";

interface Collection {
  id: number;
  title: string;
  description: string;
  ranked: boolean;
  visibility: "public" | "unlisted" | "private";
  shareToken?: string;
  likeCount: number;
  coverGameId: number | null;
  updatedAt: string;
  owner: { id: string; username: string; displayName: string; avatarUrl: string | null };
  isOwner: boolean;
  canEdit: boolean;
  items: { position: number; note: string | null; game: Game }[];
  collaborators: { user: { id: string; username: string; displayName: string; avatarUrl: string | null }; status: string }[];
  viewer: { liked: boolean; bookmarked: boolean; inviteStatus: string | null };
}

function Inner() {
  const sp = useSearchParams();
  const id = sp.get("id") ?? "";
  const router = useRouter();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const key = ["collection", id];
  const q = useQuery({ queryKey: key, queryFn: () => api<Collection>(`/collections/${id}`), enabled: /^\d+$/.test(id) });
  const [items, setItems] = React.useState<Collection["items"]>([]);
  const [adding, setAdding] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  React.useEffect(() => {
    if (q.data) setItems(q.data.items);
  }, [q.data]);
  const inv = [key, ["collections"], ["my-collections"]];
  const add = useAction((g: Game) => api(`/collections/${id}/items`, { body: { gameId: g.id } }), { invalidate: inv, success: (g) => `Added ${g.name}` });
  const remove = useAction((g: Game) => api(`/collections/${id}/items/${g.id}`, { method: "DELETE" }), { invalidate: inv, success: (g) => `Removed ${g.name}` });
  const reorder = useAction((ids: number[]) => api(`/collections/${id}/items`, { method: "PATCH", body: { gameIds: ids } }), {});
  const del = useAction(() => api(`/collections/${id}`, { method: "DELETE" }), { invalidate: [["collections"], ["my-collections"]], success: "Collection deleted", onDone: () => router.push("/collections") });
  const note = useAction((v: { gameId: number; note: string | null }) => api(`/collections/${id}/items/${v.gameId}`, { method: "PATCH", body: { note: v.note } }), { invalidate: inv, success: "Note saved" });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  if (q.isLoading) return <div className="mx-auto max-w-[1400px] space-y-4"><Skeleton className="h-32" /><Skeleton className="h-64" /></div>;
  if (q.error) return <div className="mx-auto max-w-xl py-10"><ErrorState error={q.error} /></div>;
  const c = q.data!;
  const onDragEnd = (ev: DragEndEvent) => {
    if (!ev.over || ev.active.id === ev.over.id) return;
    const from = items.findIndex((i) => i.game.id === ev.active.id);
    const to = items.findIndex((i) => i.game.id === ev.over!.id);
    const next = arrayMove(items, from, to);
    setItems(next);
    reorder.mutate(next.map((i) => i.game.id), { onSuccess: () => qc.invalidateQueries({ queryKey: key }) });
  };

  return (
    <div className="mx-auto max-w-[1400px]">
      <header className="mb-8">
        <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
          <Link href="/collections" className="hover:text-fg">Collections</Link> <span>/</span>
          {c.ranked && <Badge tone="accent">Ranked</Badge>}
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">{c.title}</h1>
        {c.description && <RichText text={c.description} className="mt-2 max-w-3xl" />}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link href={"/profile"} className="flex items-center gap-2 text-sm"><Avatar user={c.owner} size={24} /> <span className="font-medium">{c.owner.displayName}</span></Link>
          {c.collaborators.filter((x) => x.status === "accepted").map((x) => (
            <Link key={x.user.id} href={"/profile"} title={`Collaborator: ${x.user.displayName}`}><Avatar user={x.user} size={22} /></Link>
          ))}
          <span className="text-xs text-subtle">{items.length} games · updated {timeAgo(c.updatedAt)}</span>
          <div className="ml-auto flex flex-wrap gap-2">
            {c.canEdit && <Button size="sm" variant="primary" onClick={() => setAdding(true)}><Plus className="size-4" /> Add games</Button>}
            <Menu>
              <MenuTrigger asChild><Button size="icon-sm" aria-label="More"><MoreHorizontal className="size-4" /></Button></MenuTrigger>
              <MenuContent>
                {c.isOwner && <MenuItem onSelect={() => setEditing(true)}><Pencil className="size-4 text-subtle" /> Edit details</MenuItem>}
                {c.isOwner && <MenuItem className="text-red-400" onSelect={async () => (await confirm({ title: "Delete this collection?", description: "This can't be undone.", confirmLabel: "Delete", danger: true })) && del.mutate(undefined)}><Trash2 className="size-4" /> Delete collection</MenuItem>}
              </MenuContent>
            </Menu>
          </div>
        </div>
      </header>

      {!items.length ? (
        <EmptyState title="No games yet" action={c.canEdit ? <Button variant="primary" onClick={() => setAdding(true)}><Plus className="size-4" /> Add games</Button> : undefined}>{c.canEdit ? "Search for games to add to this collection." : "The owner hasn't added any games yet."}</EmptyState>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={items.map((i) => i.game.id)} strategy={rectSortingStrategy}>
            <ol className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
              {items.map((i, idx) => (
                <Item key={i.game.id} item={i} rank={c.ranked ? idx + 1 : null} editable={c.canEdit} onRemove={() => remove.mutate(i.game)} onNote={(n) => note.mutate({ gameId: i.game.id, note: n })} />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
      {c.canEdit && items.length > 1 && <p className="mt-4 text-xs text-subtle">Drag games by the handle to reorder{c.ranked ? " your ranking" : ""}.</p>}


      {adding && (
        <Dialog open onOpenChange={setAdding} title="Add games" description={c.title} footer={<Button onClick={() => setAdding(false)}>Done</Button>}>
          <GameSearchBox autoFocus onPick={(g) => (items.some((i) => i.game.id === g.id) ? toast.info(`${g.name} is already in this collection`) : add.mutate(g))} />
        </Dialog>
      )}
      {editing && <EditDialog c={c} onClose={() => setEditing(false)} />}
    </div>
  );
}

function Item({ item, rank, editable, onRemove, onNote }: { item: Collection["items"][number]; rank: number | null; editable: boolean; onRemove: () => void; onNote: (n: string | null) => void }) {
  const s = useSortable({ id: item.game.id, disabled: !editable });
  const [editingNote, setEditingNote] = React.useState(false);
  return (
    <li ref={s.setNodeRef} style={{ transform: CSS.Transform.toString(s.transform), transition: s.transition }} className={cn("relative", s.isDragging && "z-10 opacity-80")}>
      {rank !== null && <span className="absolute -left-2 -top-2 z-10 grid size-8 place-items-center rounded-full border border-line bg-bg-2 text-sm font-semibold shadow-lg">{rank}</span>}
      {editable && (
        <div className="absolute right-2 top-2 z-10 flex gap-1">
          <button {...s.attributes} {...s.listeners} aria-label={`Drag ${item.game.name}`} className="grid size-7 cursor-grab place-items-center rounded-md bg-black/60 text-white backdrop-blur active:cursor-grabbing"><GripVertical className="size-3.5" /></button>
          <button onClick={() => setEditingNote(true)} aria-label={`Note for ${item.game.name}`} className="grid size-7 place-items-center rounded-md bg-black/60 text-white backdrop-blur"><Pencil className="size-3.5" /></button>
          <button onClick={onRemove} aria-label={`Remove ${item.game.name}`} className="grid size-7 place-items-center rounded-md bg-black/60 text-white backdrop-blur hover:bg-red-600"><X className="size-3.5" /></button>
        </div>
      )}
      <GameCard game={item.game} footer={item.note ? <p className="mt-1 line-clamp-3 text-xs italic text-muted">“{item.note}”</p> : null} />
      {editingNote && (
        <Dialog open onOpenChange={setEditingNote} title="Note" description={item.game.name}>
          <form onSubmit={(e) => { e.preventDefault(); onNote((new FormData(e.currentTarget).get("n") as string) || null); setEditingNote(false); }} className="space-y-3">
            <Textarea name="n" rows={3} maxLength={500} defaultValue={item.note ?? ""} autoFocus placeholder="Why is this game on the list?" />
            <div className="flex justify-end"><Button variant="primary" type="submit">Save note</Button></div>
          </form>
        </Dialog>
      )}
    </li>
  );
}

function EditDialog({ c, onClose }: { c: Collection; onClose: () => void }) {
  const [f, setF] = React.useState({ title: c.title, description: c.description, ranked: c.ranked, visibility: c.visibility, coverGameId: c.coverGameId });
  const save = useAction(() => api(`/collections/${c.id}`, { method: "PATCH", body: f }), { invalidate: [["collection"], ["collections"]], success: "Collection updated", onDone: onClose });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Edit collection" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={save.isPending} disabled={!f.title.trim()} onClick={() => save.mutate(undefined)}>Save</Button></>}>
      <div className="space-y-4">
        <Field label="Name"><Input maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Description"><Textarea rows={3} maxLength={1000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label="Cover artwork">
          <Select value={f.coverGameId ?? ""} onChange={(e) => setF({ ...f, coverGameId: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Automatic (first games)</option>
            {c.items.map((i) => <option key={i.game.id} value={i.game.id}>{i.game.name}</option>)}
          </Select>
        </Field>
        <Switch checked={f.ranked} onCheckedChange={(v) => setF({ ...f, ranked: v })} label="Ranked list" />
      </div>
    </Dialog>
  );
}

export default function CollectionPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
