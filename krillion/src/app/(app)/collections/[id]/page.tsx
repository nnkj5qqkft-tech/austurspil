"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Bookmark, Flag, GripVertical, Heart, Link2, Lock, MessageCircle, MoreHorizontal, Pencil, Plus, Trash2, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";
import { api, useAction, useMe } from "@/lib/client";
import type { GameCard as Game } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";
import { GameSearchBox } from "@/components/game-dialogs";
import { GameCard } from "@/components/games";
import { Comments, ReportDialog, RichText } from "@/components/social";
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
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const token = sp.get("token");
  const router = useRouter();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { me } = useMe();
  const key = ["collection", id];
  const q = useQuery({ queryKey: key, queryFn: () => api<Collection>(`/collections/${id}${token ? `?token=${encodeURIComponent(token)}` : ""}`) });
  const [items, setItems] = React.useState<Collection["items"]>([]);
  const [adding, setAdding] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [people, setPeople] = React.useState(false);
  const [report, setReport] = React.useState(false);
  React.useEffect(() => {
    if (q.data) setItems(q.data.items);
  }, [q.data]);
  const inv = [key, ["collections"], ["my-collections"]];
  const like = useAction((on: boolean) => api(`/collections/${id}/like`, { method: on ? "PUT" : "DELETE" }), { invalidate: inv });
  const bookmark = useAction((on: boolean) => api(`/collections/${id}/bookmark`, { method: on ? "PUT" : "DELETE" }), { invalidate: inv, success: (on) => (on ? "Bookmarked" : "Bookmark removed") });
  const add = useAction((g: Game) => api(`/collections/${id}/items`, { body: { gameId: g.id } }), { invalidate: inv, success: (g) => `Added ${g.name}` });
  const remove = useAction((g: Game) => api(`/collections/${id}/items/${g.id}`, { method: "DELETE" }), { invalidate: inv, success: (g) => `Removed ${g.name}` });
  const reorder = useAction((ids: number[]) => api(`/collections/${id}/items`, { method: "PATCH", body: { gameIds: ids } }), {});
  const del = useAction(() => api(`/collections/${id}`, { method: "DELETE" }), { invalidate: [["collections"], ["my-collections"]], success: "Collection deleted", onDone: () => router.push("/collections") });
  const respond = useAction((accept: boolean) => api(`/collections/${id}/invite`, { body: { accept } }), { invalidate: inv, success: (a) => (a ? "You're now a collaborator" : "Invitation declined") });
  const note = useAction((v: { gameId: number; note: string | null }) => api(`/collections/${id}/items/${v.gameId}`, { method: "PATCH", body: { note: v.note } }), { invalidate: inv, success: "Note saved" });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  if (q.isLoading) return <div className="mx-auto max-w-[1400px] space-y-4"><Skeleton className="h-32" /><Skeleton className="h-64" /></div>;
  if (q.error) return <div className="mx-auto max-w-xl py-10"><ErrorState error={q.error} /></div>;
  const c = q.data!;
  const shareUrl = c.visibility === "unlisted" && c.shareToken ? `${location.origin}/c/${c.shareToken}` : `${location.origin}/collections/${c.id}`;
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
      {c.viewer.inviteStatus === "invited" && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm">
          <span><b className="font-medium">{c.owner.displayName}</b> invited you to edit this collection.</span>
          <div className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => respond.mutate(false)}>Decline</Button><Button size="sm" variant="primary" onClick={() => respond.mutate(true)}>Accept</Button></div>
        </div>
      )}
      <header className="mb-8">
        <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
          <Link href="/collections" className="hover:text-fg">Collections</Link> <span>/</span>
          {c.visibility !== "public" && <Badge><Lock className="size-3" /> {c.visibility}</Badge>}
          {c.ranked && <Badge tone="accent">Ranked</Badge>}
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">{c.title}</h1>
        {c.description && <RichText text={c.description} className="mt-2 max-w-3xl" />}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link href={`/u/${c.owner.username}`} className="flex items-center gap-2 text-sm"><Avatar user={c.owner} size={24} /> <span className="font-medium">{c.owner.displayName}</span></Link>
          {c.collaborators.filter((x) => x.status === "accepted").map((x) => (
            <Link key={x.user.id} href={`/u/${x.user.username}`} title={`Collaborator: ${x.user.displayName}`}><Avatar user={x.user} size={22} /></Link>
          ))}
          <span className="text-xs text-subtle">{items.length} games · updated {timeAgo(c.updatedAt)}</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button size="sm" aria-pressed={c.viewer.liked} disabled={!me || like.isPending} onClick={() => like.mutate(!c.viewer.liked)}><Heart className={cn("size-4", c.viewer.liked && "fill-accent text-accent")} /> {c.likeCount}</Button>
            {!c.isOwner && <Button size="sm" aria-pressed={c.viewer.bookmarked} disabled={!me} onClick={() => bookmark.mutate(!c.viewer.bookmarked)}><Bookmark className={cn("size-4", c.viewer.bookmarked && "fill-accent text-accent")} /> {c.viewer.bookmarked ? "Bookmarked" : "Bookmark"}</Button>}
            {c.visibility !== "private" && <Button size="sm" onClick={() => { navigator.clipboard.writeText(shareUrl); toast.success("Share link copied"); }}><Link2 className="size-4" /> Share</Button>}
            {c.canEdit && <Button size="sm" variant="primary" onClick={() => setAdding(true)}><Plus className="size-4" /> Add games</Button>}
            <Menu>
              <MenuTrigger asChild><Button size="icon-sm" aria-label="More"><MoreHorizontal className="size-4" /></Button></MenuTrigger>
              <MenuContent>
                {c.isOwner && <MenuItem onSelect={() => setEditing(true)}><Pencil className="size-4 text-subtle" /> Edit details</MenuItem>}
                {c.isOwner && <MenuItem onSelect={() => setPeople(true)}><UserPlus className="size-4 text-subtle" /> Collaborators</MenuItem>}
                {!c.isOwner && c.canEdit && <MenuItem onSelect={() => respond.mutate(false)}><X className="size-4 text-subtle" /> Leave collaboration</MenuItem>}
                {c.isOwner && <MenuItem className="text-red-400" onSelect={async () => (await confirm({ title: "Delete this collection?", description: "This can't be undone.", confirmLabel: "Delete", danger: true })) && del.mutate(undefined)}><Trash2 className="size-4" /> Delete collection</MenuItem>}
                {me && !c.isOwner && <MenuItem onSelect={() => setReport(true)}><Flag className="size-4 text-subtle" /> Report</MenuItem>}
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

      {c.visibility !== "private" && (
        <section className="mt-12 max-w-3xl">
          <h2 className="mb-4 flex items-center gap-2 text-[15px] font-semibold"><MessageCircle className="size-4" /> Comments</h2>
          <Comments type="collection" id={c.id} />
        </section>
      )}

      {adding && (
        <Dialog open onOpenChange={setAdding} title="Add games" description={c.title} footer={<Button onClick={() => setAdding(false)}>Done</Button>}>
          <GameSearchBox autoFocus onPick={(g) => (items.some((i) => i.game.id === g.id) ? toast.info(`${g.name} is already in this collection`) : add.mutate(g))} />
        </Dialog>
      )}
      {editing && <EditDialog c={c} onClose={() => setEditing(false)} />}
      {people && <PeopleDialog c={c} onClose={() => setPeople(false)} />}
      {report && <ReportDialog target={{ type: "collection", id: c.id, label: "collection" }} onClose={() => setReport(false)} />}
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
        <Field label="Visibility" hint="Unlisted: anyone with the link can view. Private: only you and collaborators.">
          <Select value={f.visibility} onChange={(e) => setF({ ...f, visibility: e.target.value as Collection["visibility"] })}>
            <option value="public">Public</option>
            <option value="unlisted">Unlisted</option>
            <option value="private">Private</option>
          </Select>
        </Field>
        <Switch checked={f.ranked} onCheckedChange={(v) => setF({ ...f, ranked: v })} label="Ranked list" />
      </div>
    </Dialog>
  );
}

function PeopleDialog({ c, onClose }: { c: Collection; onClose: () => void }) {
  const [username, setUsername] = React.useState("");
  const friends = useQuery({ queryKey: ["friends"], queryFn: () => api<{ friends: { user: { username: string; displayName: string; avatarUrl: string | null } }[] }>("/friends") });
  const invite = useAction((u: string) => api(`/collections/${c.id}/collaborators`, { body: { username: u } }), { invalidate: [["collection"]], success: (u) => `Invited ${u}`, onDone: () => setUsername("") });
  const remove = useAction((uid: string) => api(`/collections/${c.id}/collaborators/${uid}`, { method: "DELETE" }), { invalidate: [["collection"]], success: "Collaborator removed" });
  const already = new Set(c.collaborators.map((x) => x.user.username));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Collaborators" description="Friends you invite can add, remove and reorder games." footer={<Button onClick={onClose}>Done</Button>}>
      <div className="space-y-5">
        {c.collaborators.length > 0 && (
          <ul className="space-y-2">
            {c.collaborators.map((x) => (
              <li key={x.user.id} className="flex items-center gap-3">
                <Avatar user={x.user} size={28} />
                <span className="flex-1 text-sm">{x.user.displayName} <span className="text-xs text-subtle">{x.status === "invited" ? "· invited" : ""}</span></span>
                <Button size="sm" variant="ghost" onClick={() => remove.mutate(x.user.id)}>Remove</Button>
              </li>
            ))}
          </ul>
        )}
        <div>
          <div className="mb-2 text-[13px] font-medium">Invite a friend</div>
          {friends.data?.friends.length ? (
            <div className="flex gap-2">
              <Select value={username} onChange={(e) => setUsername(e.target.value)}>
                <option value="">Choose a friend…</option>
                {friends.data.friends.filter((f) => !already.has(f.user.username)).map((f) => <option key={f.user.username} value={f.user.username}>{f.user.displayName} (@{f.user.username})</option>)}
              </Select>
              <Button variant="primary" disabled={!username} loading={invite.isPending} onClick={() => invite.mutate(username)}><Users className="size-4" /> Invite</Button>
            </div>
          ) : <p className="text-sm text-muted">Only friends can collaborate. <Link href="/friends?tab=find" className="text-accent">Find friends</Link>.</p>}
        </div>
      </div>
    </Dialog>
  );
}

export default function CollectionPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
