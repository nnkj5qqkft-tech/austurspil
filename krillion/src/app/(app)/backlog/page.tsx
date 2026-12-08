"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarClock, Dices, GripVertical, Hourglass, Play, Target } from "lucide-react";
import { api, LIBRARY_KEYS, useAction, useGameActions, useMe } from "@/lib/client";
import type { GameCard, LibraryEntry } from "@/lib/types";
import { cn, daysUntil, formatDate } from "@/lib/utils";
import { SignInPrompt, useGameDialogs } from "@/components/game-dialogs";
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, Input, LinkButton, PageHeader, Progress, Select, Skeleton } from "@/components/ui";

const PRIORITY_TONE = { high: "danger", medium: "warning", low: "default" } as const;

export default function BacklogPage() {
  const { me, loading } = useMe();
  const qc = useQueryClient();
  const d = useGameDialogs();
  const [category, setCategory] = React.useState("");
  const [priority, setPriority] = React.useState("");
  const [picker, setPicker] = React.useState(false);
  const q = useQuery({ queryKey: ["backlog"], queryFn: () => api<{ entries: LibraryEntry[] }>("/me/library?status=want,owned,on_hold&sort=backlog"), enabled: Boolean(me) });
  const facets = useQuery({ queryKey: ["library", "facets"], queryFn: () => api<{ categories: string[]; genres: { slug: string; name: string }[]; platforms: { id: number; name: string }[] }>("/me/library/facets"), enabled: Boolean(me) });
  const goal = useQuery({ queryKey: ["backlog", "goal"], queryFn: () => api<{ target: number | null; completed: number; month: string }>("/me/backlog/goal"), enabled: Boolean(me) });
  const upcoming = useQuery({ queryKey: ["backlog", "upcoming"], queryFn: () => api<GameCard[]>("/me/backlog/upcoming"), enabled: Boolean(me) });
  const [order, setOrder] = React.useState<LibraryEntry[]>([]);
  React.useEffect(() => {
    if (q.data) setOrder(q.data.entries);
  }, [q.data]);
  const reorder = useAction((ids: number[]) => api("/me/backlog/reorder", { body: { gameIds: ids } }), { onDone: () => qc.invalidateQueries({ queryKey: ["library"] }) });
  const setGoal = useAction((target: number | null) => api("/me/backlog/goal", { method: "PUT", body: { target } }), { invalidate: [["backlog", "goal"]], success: "Monthly goal updated" });
  const patch = useAction((v: { gameId: number; priority: string | null }) => api(`/me/library/${v.gameId}`, { method: "PUT", body: { priority: v.priority } }), { invalidate: LIBRARY_KEYS });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  if (loading) return null;
  if (!me) return <SignInPrompt title="Organize your backlog" />;
  const filtered = order.filter((e) => (!category || e.backlogCategory === category) && (!priority || e.priority === priority));
  const canDrag = !category && !priority;
  const onDragEnd = (ev: DragEndEvent) => {
    if (!ev.over || ev.active.id === ev.over.id) return;
    const from = order.findIndex((e) => e.id === ev.active.id);
    const to = order.findIndex((e) => e.id === ev.over!.id);
    const next = arrayMove(order, from, to);
    setOrder(next);
    reorder.mutate(next.map((e) => e.gameId));
  };
  const known = order.filter((e) => e.game.playtime);
  const totalHours = known.reduce((s, e) => s + (e.game.playtime ?? 0), 0);
  const g = goal.data;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Backlog"
        description="Games you own or want to play, in the order you want to play them. Drag to reprioritize."
        actions={<Button variant="primary" onClick={() => setPicker(true)} disabled={!order.length}><Dices className="size-4" /> Pick my next game</Button>}
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs text-subtle"><Hourglass className="size-3.5" /> Backlog size</div>
          <div className="mt-1 text-2xl font-semibold">{order.length}</div>
          <div className="text-xs text-subtle">{known.length ? `≈${totalHours.toLocaleString()}h for ${known.length} games with RAWG playtime data` : "No playtime estimates available"}</div>
        </Card>
        <Card className="p-4 sm:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-subtle"><Target className="size-3.5" /> Goal for {g ? formatDate(g.month, { month: "long", year: "numeric" }) : "this month"}</div>
            <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); const v = Number(new FormData(e.currentTarget).get("t")); setGoal.mutate(v > 0 ? v : null); }}>
              <Input name="t" type="number" min={1} max={100} defaultValue={g?.target ?? ""} key={g?.target ?? "none"} className="h-8 w-20" aria-label="Games to finish this month" />
              <Button size="sm" type="submit">Set goal</Button>
            </form>
          </div>
          <div className="mt-2 text-2xl font-semibold">{g?.completed ?? 0}{g?.target ? <span className="text-base text-subtle"> / {g.target} completed</span> : <span className="text-base text-subtle"> completed</span>}</div>
          {g?.target ? <Progress value={(g.completed / g.target) * 100} className="mt-2" /> : <p className="mt-1 text-xs text-subtle">Set how many games you want to finish this month.</p>}
        </Card>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
        <div>
          <div className="mb-3 flex flex-wrap gap-2">
            <Select className="w-auto" value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority filter">
              <option value="">All priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
            <Select className="w-auto" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category filter">
              <option value="">All categories</option>
              {facets.data?.categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
            {!canDrag && <span className="self-center text-xs text-subtle">Clear filters to drag and reorder.</span>}
          </div>
          {q.error ? <ErrorState error={q.error} /> : q.isLoading ? <div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-16" />)}</div> : !order.length ? (
            <EmptyState icon={Hourglass} title="Your backlog is empty" action={<LinkButton href="/discover" variant="primary">Find games</LinkButton>}>Games marked Want to Play, Owned or On Hold appear here.</EmptyState>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={filtered.map((e) => e.id)} strategy={verticalListSortingStrategy}>
                <ol className="space-y-2">
                  {filtered.map((e, i) => (
                    <BacklogRow key={e.id} e={e} index={order.indexOf(e) + 1} draggable={canDrag} onPriority={(p) => patch.mutate({ gameId: e.gameId, priority: p })} onEdit={() => d.editEntry(e.game)} first={i === 0} />
                  ))}
                </ol>
              </SortableContext>
            </DndContext>
          )}
        </div>
        <aside>
          <h2 className="mb-3 flex items-center gap-2 text-[13px] font-semibold"><CalendarClock className="size-4 text-subtle" /> Upcoming from your wishlist</h2>
          {upcoming.data?.length ? (
            <ul className="space-y-2">
              {upcoming.data.map((g) => (
                <li key={g.id}>
                  <Link href={`/game?slug=${g.slug}`} className="flex items-center gap-3 rounded-lg p-2 hover:bg-card">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {g.image ? <img src={g.image} alt="" className="h-9 w-16 rounded object-cover" loading="lazy" /> : <span className="h-9 w-16 rounded bg-card" />}
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium">{g.name}</div>
                      <div className="text-[11px] text-subtle">{g.tba || !g.released ? "TBA" : `${formatDate(g.released)} · in ${daysUntil(g.released)} days`}</div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-xs text-subtle">Wishlist upcoming games to get reminders here.</p>}
        </aside>
      </div>
      {picker && <Picker facets={facets.data} onClose={() => setPicker(false)} />}
    </div>
  );
}

function BacklogRow({ e, index, draggable, onPriority, onEdit }: { e: LibraryEntry; index: number; draggable: boolean; onPriority: (p: string | null) => void; onEdit: () => void; first: boolean }) {
  const s = useSortable({ id: e.id, disabled: !draggable });
  return (
    <li ref={s.setNodeRef} style={{ transform: CSS.Transform.toString(s.transform), transition: s.transition }} className={cn("flex items-center gap-3 rounded-xl border border-line bg-card p-2 pr-3", s.isDragging && "relative z-10 shadow-2xl ring-1 ring-accent")}>
      <button {...s.attributes} {...s.listeners} disabled={!draggable} aria-label={`Reorder ${e.game.name}`} className="grid h-10 w-6 cursor-grab place-items-center text-subtle hover:text-fg active:cursor-grabbing disabled:cursor-default disabled:opacity-30">
        <GripVertical className="size-4" />
      </button>
      <span className="w-6 text-right text-xs tabular-nums text-subtle">{index}</span>
      <Link href={`/game?slug=${e.game.slug}`} className="flex min-w-0 flex-1 items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {e.game.image ? <img src={e.game.image} alt="" className="h-11 w-20 rounded-md object-cover" loading="lazy" /> : <span className="h-11 w-20 rounded-md bg-bg-2" />}
        <div className="min-w-0">
          <div className="truncate text-sm font-medium hover:text-accent">{e.game.name}</div>
          <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-subtle">
            <span>{e.status === "owned" ? "Owned" : e.status === "on_hold" ? "On hold" : "Want to play"}</span>
            {e.game.playtime ? <span>· ~{e.game.playtime}h to beat (RAWG avg.)</span> : <span>· playtime unknown</span>}
            {e.backlogCategory && <Badge>{e.backlogCategory}</Badge>}
          </div>
        </div>
      </Link>
      <Select className="h-8 w-28 text-xs" value={e.priority ?? ""} onChange={(ev) => onPriority(ev.target.value || null)} aria-label={`Priority for ${e.game.name}`}>
        <option value="">No priority</option>
        <option value="high">High</option>
        <option value="medium">Medium</option>
        <option value="low">Low</option>
      </Select>
      {e.priority && <Badge tone={PRIORITY_TONE[e.priority]} className="hidden sm:inline-flex">{e.priority}</Badge>}
      <Button size="sm" variant="ghost" onClick={onEdit}>Edit</Button>
    </li>
  );
}

function Picker({ facets, onClose }: { facets?: { categories: string[]; genres: { slug: string; name: string }[]; platforms: { id: number; name: string }[] }; onClose: () => void }) {
  const [f, setF] = React.useState<{ genre?: string; platformId?: number; maxHours?: number; priority?: string; category?: string }>({});
  const [seen, setSeen] = React.useState<number[]>([]);
  const a = useGameActions();
  const pick = useAction((body: object) => api<{ pick: LibraryEntry | null; candidates: number }>("/me/backlog/pick", { body }), {});
  const roll = (fresh = false) => pick.mutate({ ...f, exclude: fresh ? [] : seen }, { onSuccess: (r) => { const res = r as { pick: LibraryEntry | null }; if (res.pick) setSeen((s) => [...s, res.pick!.gameId]); } });
  const res = pick.data as { pick: LibraryEntry | null; candidates: number } | undefined;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="What should I play next?" description="Random pick from your backlog, weighted toward higher priority." size="lg">
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Genre"><Select value={f.genre ?? ""} onChange={(e) => setF({ ...f, genre: e.target.value || undefined })}><option value="">Any</option>{facets?.genres.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}</Select></Field>
        <Field label="Platform"><Select value={f.platformId ?? ""} onChange={(e) => setF({ ...f, platformId: Number(e.target.value) || undefined })}><option value="">Any</option>{facets?.platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <Field label="Time I have"><Select value={f.maxHours ?? ""} onChange={(e) => setF({ ...f, maxHours: Number(e.target.value) || undefined })}><option value="">Any length</option><option value="5">Under 5h</option><option value="10">Under 10h</option><option value="20">Under 20h</option><option value="40">Under 40h</option></Select></Field>
        <Field label="Priority"><Select value={f.priority ?? ""} onChange={(e) => setF({ ...f, priority: e.target.value || undefined })}><option value="">Any</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></Select></Field>
      </div>
      {f.maxHours && <p className="mt-2 text-[11px] text-subtle">Length filters only include games with a RAWG average playtime.</p>}
      <div className="mt-6 min-h-40">
        {pick.isPending ? <Skeleton className="h-40" /> : res ? (
          res.pick ? (
            <div className="flex flex-col gap-4 rounded-xl border border-line bg-card p-4 sm:flex-row">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {res.pick.game.image && <img src={res.pick.game.image} alt="" className="aspect-video w-full rounded-lg object-cover sm:w-56" />}
              <div className="min-w-0 flex-1">
                <div className="text-xs text-subtle">From {res.candidates} matching games</div>
                <h3 className="mt-1 text-lg font-semibold">{res.pick.game.name}</h3>
                <p className="text-xs text-subtle">{res.pick.game.genres.map((g) => g.name).join(", ")}{res.pick.game.playtime ? ` · ~${res.pick.game.playtime}h` : ""}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="primary" size="sm" onClick={() => { a.setStatus.mutate({ game: res.pick!.game, status: "playing" }); onClose(); }}><Play className="size-4" /> Start playing</Button>
                  <Button size="sm" onClick={() => roll()}><Dices className="size-4" /> Roll again</Button>
                  <LinkButton size="sm" variant="ghost" href={`/game?slug=${res.pick.game.slug}`}>View game</LinkButton>
                </div>
              </div>
            </div>
          ) : <EmptyState title={seen.length ? "You've seen every match" : "No games match"} action={seen.length ? <Button onClick={() => { setSeen([]); roll(true); }}>Start over</Button> : undefined}>Try loosening the filters.</EmptyState>
        ) : <div className="grid h-40 place-items-center"><Button variant="primary" size="lg" onClick={() => roll(true)}><Dices className="size-4" /> Roll the dice</Button></div>}
      </div>
    </Dialog>
  );
}
