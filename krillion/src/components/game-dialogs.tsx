"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus, Search } from "lucide-react";
import Link from "next/link";
import { api, LIBRARY_KEYS, useAction, useMe, type ApiError } from "@/lib/client";
import { LIBRARY_STATUSES, RATING_CATEGORIES, type GameCard, type LibraryEntry } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button, Dialog, Field, Input, RatingInput, Select, Spinner, Switch, Textarea, inputCls } from "./ui";

type G = Pick<GameCard, "id" | "name" | "slug"> & Partial<GameCard>;
interface Ctx {
  editEntry: (g: G) => void;
  addToCollection: (g: G) => void;
  rate: (g: G) => void;
  quickAdd: () => void;
  logSession: (g?: G) => void;
}
const GameDialogsCtx = React.createContext<Ctx | null>(null);
export const useGameDialogs = () => React.useContext(GameDialogsCtx)!;

export function GameDialogsProvider({ children }: { children: React.ReactNode }) {
  const [editing, setEditing] = React.useState<G | null>(null);
  const [collecting, setCollecting] = React.useState<G | null>(null);
  const [rating, setRating] = React.useState<G | null>(null);
  const [quick, setQuick] = React.useState(false);
  const [session, setSession] = React.useState<{ game?: G } | null>(null);
  const { me } = useMe();
  const guard = (fn: () => void) => () => {
    if (!me) {
      window.location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
      return;
    }
    fn();
  };
  const value: Ctx = {
    editEntry: (g) => guard(() => setEditing(g))(),
    addToCollection: (g) => guard(() => setCollecting(g))(),
    rate: (g) => guard(() => setRating(g))(),
    quickAdd: () => guard(() => setQuick(true))(),
    logSession: (g) => guard(() => setSession({ game: g }))(),
  };
  return (
    <GameDialogsCtx.Provider value={value}>
      {children}
      {editing && <EntryEditor game={editing} onClose={() => setEditing(null)} />}
      {collecting && <CollectionPicker game={collecting} onClose={() => setCollecting(null)} />}
      {rating && <RatingDialog game={rating} onClose={() => setRating(null)} />}
      {quick && <QuickAdd onClose={() => setQuick(false)} onPick={(g) => { setQuick(false); setEditing(g); }} />}
      {session && <SessionDialog initial={session.game} onClose={() => setSession(null)} />}
    </GameDialogsCtx.Provider>
  );
}

/* ───────────── Library entry editor ───────────── */
function EntryEditor({ game, onClose }: { game: G; onClose: () => void }) {
  const q = useQuery({ queryKey: ["game", game.slug], queryFn: () => api<{ game: { platformDetails: { id: number; name: string }[] }; viewer: { entry: LibraryEntry | null } | null }>(`/games/${game.slug}`) });
  const entry = q.data?.viewer?.entry ?? null;
  const [f, setF] = React.useState<Partial<LibraryEntry> | null>(null);
  React.useEffect(() => {
    if (q.data && !f) setF(entry ? { ...entry } : { status: "want", playthroughs: 0, isFavorite: false });
  }, [q.data, entry, f]);
  const dirty = React.useRef(false);
  const set = <K extends keyof LibraryEntry>(k: K, v: LibraryEntry[K]) => {
    dirty.current = true;
    setF((x) => ({ ...x, [k]: v }));
  };
  const save = useAction(
    () =>
      api(`/me/library/${game.id}`, {
        method: "PUT",
        body: {
          status: f!.status,
          hoursPlayed: f!.hoursPlayed ?? null,
          startedAt: f!.startedAt || null,
          completedAt: f!.completedAt || null,
          isFavorite: f!.isFavorite ?? false,
          platformId: f!.platformId ?? null,
          notes: f!.notes || null,
          completionPct: f!.completionPct ?? null,
          playthroughs: f!.playthroughs ?? 0,
          priority: f!.priority ?? null,
          backlogCategory: f!.backlogCategory || null,
        },
      }),
    { invalidate: LIBRARY_KEYS, success: `Saved ${game.name}`, onDone: onClose },
  );
  const remove = useAction(() => api(`/me/library/${game.id}`, { method: "DELETE" }), { invalidate: LIBRARY_KEYS, success: `Removed ${game.name} from your library`, onDone: onClose });
  const close = () => {
    if (dirty.current && !window.confirm("Discard your unsaved changes?")) return;
    onClose();
  };
  const num = (v: string) => (v === "" ? null : Number(v));
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && close()}
      title={entry ? "Edit library entry" : "Add to library"}
      description={game.name}
      size="lg"
      footer={
        <>
          {entry && (
            <Button variant="ghost" className="mr-auto text-red-400 hover:text-red-300" onClick={() => remove.mutate(undefined)} loading={remove.isPending}>
              Remove from library
            </Button>
          )}
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => save.mutate(undefined)} loading={save.isPending} disabled={!f}>
            Save
          </Button>
        </>
      }
    >
      {!f ? (
        <div className="grid place-items-center py-10">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <div className="mb-2 text-[13px] font-medium">Status</div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {LIBRARY_STATUSES.map((s) => (
                <button
                  key={s.value}
                  onClick={() => set("status", s.value)}
                  className={cn("h-9 rounded-lg border text-[13px] font-medium transition-colors", f.status === s.value ? "border-accent bg-accent-soft text-fg" : "border-line text-muted hover:text-fg")}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Hours played">
              <Input type="number" min={0} step={0.5} value={f.hoursPlayed ?? ""} onChange={(e) => set("hoursPlayed", num(e.target.value))} />
            </Field>
            <Field label="Started">
              <Input type="date" value={f.startedAt ?? ""} onChange={(e) => set("startedAt", e.target.value || null)} />
            </Field>
            <Field label="Completed">
              <Input type="date" value={f.completedAt ?? ""} onChange={(e) => set("completedAt", e.target.value || null)} />
            </Field>
            <Field label="Platform played on">
              <Select value={f.platformId ?? ""} onChange={(e) => set("platformId", num(e.target.value))}>
                <option value="">Not set</option>
                {(q.data?.game.platformDetails ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Completion %">
              <Input type="number" min={0} max={100} value={f.completionPct ?? ""} onChange={(e) => set("completionPct", num(e.target.value))} />
            </Field>
            <Field label="Playthroughs">
              <Input type="number" min={0} max={999} value={f.playthroughs ?? 0} onChange={(e) => set("playthroughs", Number(e.target.value) || 0)} />
            </Field>
            <Field label="Backlog priority">
              <Select value={f.priority ?? ""} onChange={(e) => set("priority", (e.target.value || null) as LibraryEntry["priority"])}>
                <option value="">None</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </Select>
            </Field>
            <Field label="Backlog category" hint="e.g. Short games, Co-op">
              <Input maxLength={40} value={f.backlogCategory ?? ""} onChange={(e) => set("backlogCategory", e.target.value)} />
            </Field>
          </div>
          <Field label="Personal notes" hint="Only you can see your notes.">
            <Textarea rows={3} maxLength={4000} value={f.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
          </Field>
          <Switch checked={Boolean(f.isFavorite)} onCheckedChange={(v) => set("isFavorite", v)} label="Favorite game" description="Favorites appear on your profile and shape recommendations." />
        </div>
      )}
    </Dialog>
  );
}

/* ───────────── Rating ───────────── */
function RatingDialog({ game, onClose }: { game: G; onClose: () => void }) {
  const q = useQuery({ queryKey: ["game", game.slug], queryFn: () => api<{ viewer: { rating: Record<string, number | null> | null } | null }>(`/games/${game.slug}`) });
  const [r, setR] = React.useState<Record<string, number | null> | null>(null);
  const [more, setMore] = React.useState(false);
  React.useEffect(() => {
    if (q.data && !r) {
      const cur = q.data.viewer?.rating ?? { score: null };
      setR(cur);
      setMore(RATING_CATEGORIES.some((c) => cur[c.key] != null));
    }
  }, [q.data, r]);
  const save = useAction(() => api(`/me/ratings/${game.id}`, { method: "PUT", body: r }), { invalidate: [...LIBRARY_KEYS, ["reviews"]], success: "Rating saved", onDone: onClose });
  const clear = useAction(() => api(`/me/ratings/${game.id}`, { method: "DELETE" }), { invalidate: LIBRARY_KEYS, success: "Rating removed", onDone: onClose });
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Rate game"
      description={game.name}
      footer={
        <>
          {q.data?.viewer?.rating && (
            <Button variant="ghost" className="mr-auto" onClick={() => clear.mutate(undefined)} loading={clear.isPending}>
              Remove rating
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!r?.score} loading={save.isPending} onClick={() => save.mutate(undefined)}>
            Save rating
          </Button>
        </>
      }
    >
      {!r ? (
        <Spinner />
      ) : (
        <div className="space-y-5">
          <div>
            <div className="mb-2 text-[13px] font-medium">Overall · 1–10 in half points</div>
            <RatingInput value={r.score ?? null} onChange={(v) => setR({ ...r, score: v })} label="Overall rating" />
          </div>
          <button className="text-[13px] font-medium text-accent" onClick={() => setMore((m) => !m)}>
            {more ? "Hide category ratings" : "Add category ratings (optional)"}
          </button>
          {more && (
            <div className="space-y-3">
              {RATING_CATEGORIES.map((c) => (
                <div key={c.key} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="w-28 text-[13px] text-muted">{c.label}</span>
                  <RatingInput size="sm" value={r[c.key] ?? null} onChange={(v) => setR({ ...r, [c.key]: v })} label={`${c.label} rating`} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

/* ───────────── Add to collection ───────────── */
function CollectionPicker({ game, onClose }: { game: G; onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["my-collections"], queryFn: () => api<{ id: number; title: string; itemCount: number; gameIds: number[] }[]>("/me/collections") });
  const [title, setTitle] = React.useState("");
  const toggle = useAction(
    (c: { id: number; title: string; has: boolean }) => (c.has ? api(`/collections/${c.id}/items/${game.id}`, { method: "DELETE" }) : api(`/collections/${c.id}/items`, { body: { gameId: game.id } })),
    { invalidate: [["my-collections"], ["collection"], ["collections"]], success: (c) => (c.has ? `Removed from ${c.title}` : `Added to ${c.title}`) },
  );
  const create = useAction(
    async () => {
      const { id } = await api<{ id: number }>("/collections", { body: { title, visibility: "public" } });
      await api(`/collections/${id}/items`, { body: { gameId: game.id } });
    },
    { invalidate: [["my-collections"], ["collections"]], success: `Created “${title}”`, onDone: () => setTitle("") },
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Add to collection" description={game.name} footer={<Button onClick={onClose}>Done</Button>}>
      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) create.mutate(undefined);
        }}
      >
        <Input placeholder="New collection name" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
        <Button type="submit" variant="primary" loading={create.isPending} disabled={!title.trim()}>
          <Plus className="size-4" /> Create
        </Button>
      </form>
      {q.isLoading ? (
        <Spinner />
      ) : !q.data?.length ? (
        <p className="text-sm text-muted">You don&apos;t have any collections yet. Create one above.</p>
      ) : (
        <ul className="space-y-1">
          {q.data.map((c) => {
            const has = c.gameIds.includes(game.id);
            return (
              <li key={c.id}>
                <button
                  onClick={() => {
                    toggle.mutate({ id: c.id, title: c.title, has });
                    qc.setQueryData(["my-collections"], (old: typeof q.data) => old?.map((x) => (x.id === c.id ? { ...x, gameIds: has ? x.gameIds.filter((i) => i !== game.id) : [...x.gameIds, game.id] } : x)));
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-card"
                >
                  <span>
                    {c.title} <span className="text-xs text-subtle">· {c.itemCount} games</span>
                  </span>
                  <span className={cn("grid size-5 place-items-center rounded border", has ? "border-accent bg-accent text-white" : "border-line")}>{has && <Check className="size-3.5" />}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}

/* ───────────── Quick add (search any game) ───────────── */
export function GameSearchBox({ onPick, autoFocus, placeholder = "Search games…" }: { onPick: (g: GameCard) => void; autoFocus?: boolean; placeholder?: string }) {
  const [term, setTerm] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(term.trim()), 250);
    return () => clearTimeout(t);
  }, [term]);
  const q = useQuery({
    queryKey: ["game-search", debounced],
    queryFn: () => api<{ results: GameCard[] }>(`/games?q=${encodeURIComponent(debounced)}&pageSize=10`),
    enabled: debounced.length >= 2,
    staleTime: 300_000,
  });
  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <input autoFocus={autoFocus} value={term} onChange={(e) => setTerm(e.target.value)} placeholder={placeholder} className={cn(inputCls, "h-10 pl-9")} aria-label="Search games" />
      </div>
      <div className="mt-2 max-h-80 overflow-y-auto">
        {q.isFetching && <div className="p-3"><Spinner /></div>}
        {q.error && <p className="p-3 text-sm text-red-400">{(q.error as ApiError).message}</p>}
        {q.data?.results.map((g) => (
          <button key={g.id} onClick={() => onPick(g)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {g.image ? <img src={g.image} alt="" className="h-9 w-16 rounded object-cover" loading="lazy" /> : <div className="h-9 w-16 rounded bg-card" />}
            <div className="min-w-0">
              <div className="truncate text-sm text-fg">{g.name}</div>
              <div className="text-xs text-subtle">{g.released?.slice(0, 4) ?? "TBA"}</div>
            </div>
          </button>
        ))}
        {q.data && !q.data.results.length && <p className="p-3 text-sm text-muted">No games found for “{debounced}”.</p>}
      </div>
    </div>
  );
}

function QuickAdd({ onClose, onPick }: { onClose: () => void; onPick: (g: GameCard) => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Quick add" description="Find a game and add it to your library.">
      <GameSearchBox autoFocus onPick={onPick} />
    </Dialog>
  );
}

/* ───────────── Log play session ───────────── */
function SessionDialog({ initial, onClose }: { initial?: G; onClose: () => void }) {
  const [game, setGame] = React.useState<G | null>(initial ?? null);
  const [date, setDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [hours, setHours] = React.useState("1");
  const [note, setNote] = React.useState("");
  const save = useAction(
    () => api("/me/sessions", { body: { gameId: game!.id, playedOn: date, minutes: Math.round(Number(hours) * 60), note: note || undefined } }),
    { invalidate: [...LIBRARY_KEYS, ["sessions"]], success: "Play session logged", onDone: onClose },
  );
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Log play session"
      description="Sessions add to your hours played and fill your activity heatmap."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!game || !(Number(hours) > 0)} loading={save.isPending} onClick={() => save.mutate(undefined)}>
            Log session
          </Button>
        </>
      }
    >
      {!game ? (
        <GameSearchBox autoFocus onPick={setGame} />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm">
            <span className="truncate">{game.name}</span>
            {!initial && (
              <button className="text-xs text-accent" onClick={() => setGame(null)}>
                Change
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">
              <Input type="date" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Hours">
              <Input type="number" min={0.25} max={24} step={0.25} value={hours} onChange={(e) => setHours(e.target.value)} />
            </Field>
          </div>
          <Field label="Note (optional)">
            <Input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      )}
    </Dialog>
  );
}

export function SignInPrompt({ title = "Sign in to continue", children }: { title?: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-muted">{children ?? "Create a free account to track your games, write reviews and follow friends."}</p>
      <div className="mt-6 flex justify-center gap-2">
        <Link href={`/login?next=${typeof window !== "undefined" ? encodeURIComponent(location.pathname) : "/"}`} className="inline-flex h-9 items-center rounded-lg border border-line px-4 text-sm font-medium hover:bg-card">
          Sign in
        </Link>
        <Link href="/register" className="inline-flex h-9 items-center rounded-lg bg-accent px-4 text-sm font-medium text-white hover:brightness-110">
          Create account
        </Link>
      </div>
    </div>
  );
}
