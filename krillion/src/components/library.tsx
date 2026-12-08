"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { BookmarkPlus, CheckSquare, Download, Grid3x3, Heart, LayoutGrid, Library as LibraryIcon, List, Pencil, Plus, Square, Star, Table2, Timer, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { api, download, LIBRARY_KEYS, useAction, useMe } from "@/lib/client";
import { LIBRARY_STATUSES, statusLabel, type LibraryEntry } from "@/lib/types";
import { cn, fmtRating, formatDate } from "@/lib/utils";
import { SignInPrompt, useGameDialogs } from "./game-dialogs";
import { GameCard, GameCardSkeleton, StatusPill } from "./games";
import { usePrefs } from "./providers";
import { Badge, Button, Dialog, EmptyState, ErrorState, Field, Input, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, PageHeader, Progress, Segmented, Select, Tabs, useConfirm } from "./ui";

type View = "grid" | "compact" | "list" | "table";
interface SavedView { name: string; query: string }

export function LibraryPage({ title, description, fixedStatus }: { title: string; description?: string; fixedStatus?: string[] }) {
  const { me, loading } = useMe();
  const prefs = usePrefs();
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const d = useGameDialogs();
  const confirm = useConfirm();
  const status = fixedStatus ?? (sp.get("status") ? sp.get("status")!.split(",") : []);
  const view = (sp.get("view") as View) || prefs.defaultLibraryView;
  const sort = sp.get("sort") ?? "updated";
  const [selected, setSelected] = React.useState<Set<number>>(new Set());
  const [selecting, setSelecting] = React.useState(false);
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [saved, setSaved] = React.useState<SavedView[]>([]);
  React.useEffect(() => setSaved(JSON.parse(localStorage.getItem("kr-library-views") ?? "[]")), []);

  const qs = new URLSearchParams();
  if (status.length) qs.set("status", status.join(","));
  for (const k of ["q", "platform", "genre", "favorite", "sort"]) if (sp.get(k)) qs.set(k, sp.get(k)!);
  const q = useQuery({ queryKey: ["library", qs.toString()], queryFn: () => api<{ entries: LibraryEntry[]; counts: Record<string, number> }>(`/me/library?${qs}`), enabled: Boolean(me) });
  const facets = useQuery({ queryKey: ["library", "facets"], queryFn: () => api<{ platforms: { id: number; name: string }[]; genres: { slug: string; name: string }[] }>("/me/library/facets"), enabled: Boolean(me) });

  const set = (k: string, v: string | null) => {
    const p = new URLSearchParams(sp.toString());
    if (!v) p.delete(k);
    else p.set(k, v);
    router.replace(`${path}?${p}`, { scroll: false });
  };
  const bulkRemove = useAction(() => api("/me/library/bulk", { body: { gameIds: [...selected], action: "remove" } }), {
    invalidate: LIBRARY_KEYS,
    success: `Removed ${selected.size} games`,
    onDone: () => setSelected(new Set()),
  });

  if (loading) return null;
  if (!me) return <SignInPrompt title="Your library lives here" />;
  const entries = q.data?.entries ?? [];
  const counts = q.data?.counts ?? {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const toggle = (id: number) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const exportAs = (fmt: "csv" | "json") => download(`/me/library/export?format=${fmt}`, `krillion-library-${new Date().toISOString().slice(0, 10)}.${fmt}`);
  const saveView = () => {
    const name = window.prompt("Name this view (e.g. “Switch games I'm playing”)");
    if (!name) return;
    const next = [...saved.filter((s) => s.name !== name), { name, query: sp.toString() }];
    setSaved(next);
    localStorage.setItem("kr-library-views", JSON.stringify(next));
    toast.success(`Saved view “${name}”`);
  };

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        title={title}
        description={description ?? `${total} games tracked`}
        actions={
          <>
            <Button size="sm" onClick={() => d.logSession()}><Timer className="size-4" /> Log session</Button>
            <Button size="sm" variant="primary" onClick={d.quickAdd}><Plus className="size-4" /> Add game</Button>
            <Menu>
              <MenuTrigger asChild><Button size="sm" variant="ghost"><Download className="size-4" /> Export</Button></MenuTrigger>
              <MenuContent>
                <MenuItem onSelect={() => exportAs("csv")}>Download CSV</MenuItem>
                <MenuItem onSelect={() => exportAs("json")}>Download JSON</MenuItem>
              </MenuContent>
            </Menu>
          </>
        }
      />
      {!fixedStatus && (
        <Tabs
          className="mb-4"
          value={status.join(",") || "all"}
          onChange={(v) => set("status", v === "all" ? null : v)}
          tabs={[{ value: "all", label: "All", count: total }, ...LIBRARY_STATUSES.map((s) => ({ value: s.value, label: s.label, count: counts[s.value] ?? 0 }))]}
        />
      )}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <form className="min-w-44 flex-1 sm:max-w-xs" onSubmit={(e) => { e.preventDefault(); set("q", new FormData(e.currentTarget).get("q") as string); }}>
          <Input name="q" placeholder="Search your library…" defaultValue={sp.get("q") ?? ""} key={sp.get("q") ?? ""} aria-label="Search library" />
        </form>
        <Select className="w-auto" value={sp.get("platform") ?? ""} onChange={(e) => set("platform", e.target.value)} aria-label="Filter by platform">
          <option value="">All platforms played</option>
          {facets.data?.platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Select className="w-auto" value={sp.get("genre") ?? ""} onChange={(e) => set("genre", e.target.value)} aria-label="Filter by genre">
          <option value="">All genres</option>
          {facets.data?.genres.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
        </Select>
        <Button size="md" variant={sp.get("favorite") ? "primary" : "secondary"} onClick={() => set("favorite", sp.get("favorite") ? null : "1")} aria-pressed={Boolean(sp.get("favorite"))}>
          <Heart className="size-4" /> Favorites
        </Button>
        <Select className="w-auto" value={sort} onChange={(e) => set("sort", e.target.value)} aria-label="Sort">
          <option value="updated">Recently updated</option>
          <option value="added">Recently added</option>
          <option value="name">Title A–Z</option>
          <option value="rating">My rating</option>
          <option value="hours">Hours played</option>
          <option value="released">Release date</option>
        </Select>
        <div className="ml-auto flex items-center gap-2">
          <Menu>
            <MenuTrigger asChild><Button size="sm" variant="ghost"><BookmarkPlus className="size-4" /> Views</Button></MenuTrigger>
            <MenuContent>
              <MenuItem onSelect={saveView}>Save current filters as a view…</MenuItem>
              {saved.length > 0 && <><MenuSeparator /><MenuLabel>Saved views</MenuLabel></>}
              {saved.map((v) => (
                <MenuItem key={v.name} onSelect={() => router.replace(`/library?${v.query}`)}>
                  <span className="flex-1">{v.name}</span>
                  <span role="button" aria-label={`Delete view ${v.name}`} onClick={(e) => { e.stopPropagation(); const n = saved.filter((s) => s.name !== v.name); setSaved(n); localStorage.setItem("kr-library-views", JSON.stringify(n)); }} className="text-subtle hover:text-fg"><X className="size-3.5" /></span>
                </MenuItem>
              ))}
            </MenuContent>
          </Menu>
          <Button size="sm" variant={selecting ? "primary" : "ghost"} onClick={() => { setSelecting((s) => !s); setSelected(new Set()); }}><CheckSquare className="size-4" /> Select</Button>
          <Segmented
            size="sm"
            label="View"
            value={view}
            onChange={(v) => set("view", v)}
            options={[
              { value: "grid", label: <LayoutGrid className="size-3.5" />, title: "Grid" },
              { value: "compact", label: <Grid3x3 className="size-3.5" />, title: "Compact grid" },
              { value: "list", label: <List className="size-3.5" />, title: "List" },
              { value: "table", label: <Table2 className="size-3.5" />, title: "Table" },
            ]}
          />
        </div>
      </div>

      {selecting && (
        <div className="sticky top-16 z-20 mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-accent/30 bg-bg-2/95 px-4 py-2.5 shadow-lg backdrop-blur">
          <span className="text-sm font-medium">{selected.size} selected</span>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set(entries.map((e) => e.gameId)))}>Select all ({entries.length})</Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
          <div className="ml-auto flex gap-2">
            <Button size="sm" disabled={!selected.size} onClick={() => setBulkOpen(true)}><Pencil className="size-4" /> Edit</Button>
            <Button size="sm" variant="danger" disabled={!selected.size} loading={bulkRemove.isPending} onClick={async () => (await confirm({ title: `Remove ${selected.size} games?`, description: "Their library entries, hours and notes will be deleted. Ratings and reviews are kept.", confirmLabel: "Remove", danger: true })) && bulkRemove.mutate(undefined)}>
              <Trash2 className="size-4" /> Remove
            </Button>
          </div>
        </div>
      )}

      {q.error ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : q.isLoading ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <GameCardSkeleton key={i} />)}</div>
      ) : !entries.length ? (
        <EmptyState icon={LibraryIcon} title={total ? "Nothing matches these filters" : "Your library is empty"} action={total ? <Button onClick={() => router.replace(path)}>Clear filters</Button> : <Button variant="primary" onClick={d.quickAdd}><Plus className="size-4" /> Add your first game</Button>}>
          {total ? "Try a different status, platform or search." : "Add games you've played, are playing, or want to play."}
        </EmptyState>
      ) : view === "table" ? (
        <LibraryTable entries={entries} selecting={selecting} selected={selected} toggle={toggle} />
      ) : (
        <div className={cn(view === "list" ? "flex flex-col gap-1" : view === "compact" ? "grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7" : "grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5")}>
          {entries.map((e) => (
            <div key={e.id} className="relative">
              {selecting && (
                <button onClick={() => toggle(e.gameId)} aria-pressed={selected.has(e.gameId)} aria-label={`Select ${e.game.name}`} className="absolute inset-0 z-10 rounded-xl ring-accent aria-pressed:ring-2">
                  <span className="absolute left-2 top-2 grid size-6 place-items-center rounded-md bg-black/70 text-white">{selected.has(e.gameId) ? <CheckSquare className="size-4 text-accent" /> : <Square className="size-4" />}</span>
                </button>
              )}
              <GameCard game={e.game} variant={view} footer={<EntryFooter e={e} />} />
            </div>
          ))}
        </div>
      )}
      {bulkOpen && <BulkEditDialog ids={[...selected]} onClose={() => { setBulkOpen(false); setSelected(new Set()); }} />}
    </div>
  );
}

function EntryFooter({ e }: { e: LibraryEntry }) {
  const { ratingDisplay } = usePrefs();
  const bits = [e.hoursPlayed ? `${e.hoursPlayed}h` : null, e.completedAt ? `Finished ${formatDate(e.completedAt, { month: "short", year: "numeric" })}` : null].filter(Boolean);
  return (
    <div className="mt-1 space-y-1">
      {e.completionPct != null && e.status !== "completed" && <Progress value={e.completionPct} />}
      <div className="flex items-center gap-2 text-[11px] text-subtle">
        {bits.join(" · ")}
        {e.rating != null && <span className="ml-auto inline-flex items-center gap-0.5 text-accent"><Star className="size-3 fill-current" />{fmtRating(e.rating, ratingDisplay)}</span>}
      </div>
    </div>
  );
}

function LibraryTable({ entries, selecting, selected, toggle }: { entries: LibraryEntry[]; selecting: boolean; selected: Set<number>; toggle: (id: number) => void }) {
  const d = useGameDialogs();
  const { ratingDisplay } = usePrefs();
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[760px] text-left text-[13px]">
        <thead className="border-b border-line bg-bg-2 text-[11px] uppercase tracking-wider text-subtle">
          <tr>
            {selecting && <th className="w-10 px-3 py-2.5" />}
            <th className="px-3 py-2.5 font-medium">Game</th>
            <th className="px-3 py-2.5 font-medium">Status</th>
            <th className="px-3 py-2.5 font-medium">Rating</th>
            <th className="px-3 py-2.5 font-medium">Hours</th>
            <th className="px-3 py-2.5 font-medium">Progress</th>
            <th className="px-3 py-2.5 font-medium">Started</th>
            <th className="px-3 py-2.5 font-medium">Completed</th>
            <th className="px-3 py-2.5" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {entries.map((e) => (
            <tr key={e.id} className="hover:bg-card">
              {selecting && <td className="px-3"><input type="checkbox" checked={selected.has(e.gameId)} onChange={() => toggle(e.gameId)} aria-label={`Select ${e.game.name}`} className="accent-[var(--accent)]" /></td>}
              <td className="px-3 py-2">
                <Link href={`/game?slug=${e.game.slug}`} className="flex items-center gap-3 hover:text-accent">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {e.game.image ? <img src={e.game.image} alt="" className="h-8 w-14 rounded object-cover" loading="lazy" /> : <span className="h-8 w-14 rounded bg-card" />}
                  <span className="font-medium">{e.game.name}</span>
                  {e.isFavorite && <Heart className="size-3.5 fill-accent text-accent" aria-label="Favorite" />}
                </Link>
              </td>
              <td className="px-3"><Badge tone="accent">{statusLabel(e.status)}</Badge></td>
              <td className="px-3 tabular-nums">{fmtRating(e.rating, ratingDisplay)}</td>
              <td className="px-3 tabular-nums">{e.hoursPlayed ?? "–"}</td>
              <td className="px-3">{e.completionPct != null ? <div className="flex items-center gap-2"><Progress value={e.completionPct} className="w-16" /><span className="text-subtle">{e.completionPct}%</span></div> : "–"}</td>
              <td className="px-3 text-subtle">{formatDate(e.startedAt) || "–"}</td>
              <td className="px-3 text-subtle">{formatDate(e.completedAt) || "–"}</td>
              <td className="px-3 text-right"><Button size="sm" variant="ghost" onClick={() => d.editEntry(e.game)}>Edit</Button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BulkEditDialog({ ids, onClose }: { ids: number[]; onClose: () => void }) {
  const [patch, setPatch] = React.useState<{ status?: string; priority?: string | null; backlogCategory?: string | null; isFavorite?: boolean }>({});
  const save = useAction(() => api("/me/library/bulk", { body: { gameIds: ids, action: "set", patch } }), { invalidate: LIBRARY_KEYS, success: `Updated ${ids.length} games`, onDone: onClose });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={`Edit ${ids.length} games`} description="Only the fields you change are applied." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!Object.keys(patch).length} loading={save.isPending} onClick={() => save.mutate(undefined)}>Apply</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Status">
          <Select value={patch.status ?? ""} onChange={(e) => setPatch({ ...patch, status: e.target.value || undefined })}>
            <option value="">Keep current</option>
            {LIBRARY_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </Select>
        </Field>
        <Field label="Backlog priority">
          <Select value={patch.priority === undefined ? "keep" : patch.priority ?? ""} onChange={(e) => setPatch({ ...patch, priority: e.target.value === "keep" ? undefined : e.target.value || null })}>
            <option value="keep">Keep current</option>
            <option value="">None</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
        </Field>
        <Field label="Backlog category">
          <Input placeholder="Keep current" onChange={(e) => setPatch({ ...patch, backlogCategory: e.target.value || undefined })} />
        </Field>
        <Field label="Favorite">
          <Select value={patch.isFavorite === undefined ? "" : String(patch.isFavorite)} onChange={(e) => setPatch({ ...patch, isFavorite: e.target.value === "" ? undefined : e.target.value === "true" })}>
            <option value="">Keep current</option>
            <option value="true">Mark as favorite</option>
            <option value="false">Unfavorite</option>
          </Select>
        </Field>
      </div>
    </Dialog>
  );
}

export { StatusPill };
