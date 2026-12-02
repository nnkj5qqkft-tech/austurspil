import { z } from "zod";
import type { LibraryEntry, MyGameState } from "@/lib/types";
import { LIBRARY_STATUSES } from "@/lib/types";
import { CARD_SELECT, rowToCard } from "./catalog";
import { one, sql } from "./db";
import { bad, notFound } from "./http";
import { logActivity, notify } from "./social-core";

const statusValues = LIBRARY_STATUSES.map((s) => s.value) as [string, ...string[]];
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").nullable();

export const entryPatch = z
  .object({
    status: z.enum(statusValues),
    hoursPlayed: z.number().min(0).max(100000).nullable(),
    startedAt: dateStr,
    completedAt: dateStr,
    isFavorite: z.boolean(),
    platformId: z.number().int().nullable(),
    notes: z.string().max(4000).nullable(),
    completionPct: z.number().int().min(0).max(100).nullable(),
    playthroughs: z.number().int().min(0).max(999),
    priority: z.enum(["high", "medium", "low"]).nullable(),
    backlogCategory: z.string().trim().max(40).nullable(),
  })
  .partial();
export type EntryPatch = z.infer<typeof entryPatch>;

const COLS: Record<keyof EntryPatch, string> = {
  status: "status",
  hoursPlayed: "hours_played",
  startedAt: "started_at",
  completedAt: "completed_at",
  isFavorite: "is_favorite",
  platformId: "platform_id",
  notes: "notes",
  completionPct: "completion_pct",
  playthroughs: "playthroughs",
  priority: "priority",
  backlogCategory: "backlog_category",
};

const ENTRY_SELECT = `
  l.id as entry_id, l.game_id, l.status, l.hours_played, l.started_at, l.completed_at, l.is_favorite, l.platform_id, l.notes,
  l.completion_pct, l.playthroughs, l.priority, l.backlog_position, l.backlog_category, l.created_at, l.updated_at,
  (select score from ratings r where r.user_id = l.user_id and r.game_id = l.game_id) as rating`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toEntry(r: any): LibraryEntry {
  return {
    id: r.entry_id,
    gameId: r.game_id,
    status: r.status,
    hoursPlayed: r.hours_played,
    startedAt: r.started_at,
    completedAt: r.completed_at,
    isFavorite: r.is_favorite,
    platformId: r.platform_id,
    notes: r.notes,
    completionPct: r.completion_pct,
    playthroughs: r.playthroughs,
    priority: r.priority,
    backlogPosition: r.backlog_position,
    backlogCategory: r.backlog_category,
    rating: r.rating,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    game: rowToCard(r),
  };
}

export async function libraryIndex(userId: string): Promise<Record<number, MyGameState>> {
  const rows = await sql<{ game_id: number; status: string | null; wishlisted: boolean; rating: number | null; favorite: boolean }>(
    `select coalesce(l.game_id, w.game_id, r.game_id) as game_id, l.status, (w.game_id is not null) as wishlisted, r.score as rating, coalesce(l.is_favorite, false) as favorite
       from (select game_id, status, is_favorite from user_library where user_id = $1) l
       full join (select game_id from wishlists where user_id = $1) w on w.game_id = l.game_id
       full join (select game_id, score from ratings where user_id = $1) r on r.game_id = coalesce(l.game_id, w.game_id)`,
    [userId],
  );
  const out: Record<number, MyGameState> = {};
  for (const r of rows) out[r.game_id] = { status: r.status as MyGameState["status"], wishlisted: r.wishlisted, rating: r.rating, favorite: r.favorite };
  return out;
}

export interface LibraryQuery {
  status?: string[];
  q?: string;
  platformId?: number;
  genre?: string;
  favorite?: boolean;
  sort?: "updated" | "added" | "name" | "rating" | "hours" | "released" | "backlog";
  limit?: number;
  offset?: number;
}

export async function listLibrary(userId: string, q: LibraryQuery) {
  const where = [`l.user_id = $1`];
  const args: unknown[] = [userId];
  if (q.status?.length) {
    args.push(q.status);
    where.push(`l.status = any($${args.length})`);
  }
  if (q.q) {
    args.push(q.q);
    where.push(`(g.name ilike '%' || $${args.length} || '%' or similarity(g.name, $${args.length}) > 0.35)`);
  }
  if (q.platformId) {
    args.push(q.platformId);
    where.push(`l.platform_id = $${args.length}`);
  }
  if (q.genre) {
    args.push(q.genre);
    where.push(`exists (select 1 from game_genres gg join genres ge on ge.id = gg.genre_id where gg.game_id = g.id and ge.slug = $${args.length})`);
  }
  if (q.favorite) where.push(`l.is_favorite`);
  const order = {
    updated: "l.updated_at desc",
    added: "l.created_at desc",
    name: "g.name asc",
    rating: "rating desc nulls last, g.name",
    hours: "l.hours_played desc nulls last, g.name",
    released: "g.released desc nulls last",
    backlog: "l.backlog_position asc nulls last, l.created_at",
  }[q.sort ?? "updated"];
  const limit = Math.min(q.limit ?? 500, 1000);
  args.push(limit, q.offset ?? 0);
  const rows = await sql(
    `select ${ENTRY_SELECT}, ${CARD_SELECT} from user_library l join games g on g.id = l.game_id
      where ${where.join(" and ")} order by ${order} limit $${args.length - 1} offset $${args.length}`,
    args,
  );
  const counts = await sql<{ status: string; n: number }>(`select status, count(*) as n from user_library where user_id = $1 group by status`, [userId]);
  return { entries: rows.map(toEntry), counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) as Record<string, number> };
}

export async function getEntry(userId: string, gameId: number) {
  const r = await one(`select ${ENTRY_SELECT}, ${CARD_SELECT} from user_library l join games g on g.id = l.game_id where l.user_id = $1 and l.game_id = $2`, [userId, gameId]);
  return r ? toEntry(r) : null;
}

const MILESTONES = [1, 5, 10, 25, 50, 100, 250, 500, 1000];

export async function upsertEntry(userId: string, gameId: number, patch: EntryPatch) {
  const game = await one<{ id: number; name: string }>(`select id, name from games where id = $1`, [gameId]);
  if (!game) throw notFound("That game isn't in the catalog.");
  const before = await one<{ status: string }>(`select status from user_library where user_id = $1 and game_id = $2`, [userId, gameId]);
  if (!before && !patch.status) throw bad("Choose a status to add this game to your library.");

  const p = { ...patch };
  const today = new Date().toISOString().slice(0, 10);
  if (p.status && p.status !== before?.status) {
    if ((p.status === "playing" || p.status === "replaying") && p.startedAt === undefined) {
      const cur = await one<{ started_at: string | null }>(`select started_at from user_library where user_id = $1 and game_id = $2`, [userId, gameId]);
      if (!cur?.started_at) p.startedAt = today;
    }
    if ((p.status === "completed" || p.status === "full_completed") && p.completedAt === undefined) p.completedAt = today;
    if (p.status === "full_completed" && p.completionPct === undefined) p.completionPct = 100;
  }
  if (p.startedAt && p.completedAt && p.completedAt < p.startedAt) throw bad("Completion date can't be before the start date.");

  const keys = (Object.keys(p) as (keyof EntryPatch)[]).filter((k) => p[k] !== undefined);
  if (before) {
    if (keys.length) {
      const sets = keys.map((k, i) => `${COLS[k]} = $${i + 3}`);
      await sql(`update user_library set ${sets.join(", ")}, updated_at = now() where user_id = $1 and game_id = $2`, [userId, gameId, ...keys.map((k) => p[k])]);
    }
  } else {
    const cols = keys.map((k) => COLS[k]);
    await sql(
      `insert into user_library (user_id, game_id, ${cols.join(", ")}, backlog_position)
       values ($1, $2, ${keys.map((_, i) => `$${i + 3}`).join(", ")},
         (select coalesce(max(backlog_position), 0) + 1 from user_library where user_id = $1))`,
      [userId, gameId, ...keys.map((k) => p[k])],
    );
  }

  if (p.status && p.status !== before?.status) {
    await logActivity(userId, "status", { gameId, data: { status: p.status, previous: before?.status ?? null } });
    if (p.status === "completed" || p.status === "full_completed") {
      if (p.status === "completed" || before?.status !== "completed") {
        await sql(`update user_library set playthroughs = greatest(playthroughs, 1) where user_id = $1 and game_id = $2`, [userId, gameId]);
      }
      const n = (await one<{ n: number }>(`select count(*) as n from user_library where user_id = $1 and status in ('completed','full_completed')`, [userId]))!.n;
      if (MILESTONES.includes(n)) {
        await logActivity(userId, "milestone", { data: { type: "completed", count: n } });
        await notify(userId, "milestone", null, { type: "completed", count: n });
      }
    }
  }
  return getEntry(userId, gameId);
}

export async function removeEntry(userId: string, gameId: number) {
  await sql(`delete from user_library where user_id = $1 and game_id = $2`, [userId, gameId]);
}

export const bulkSchema = z.object({
  gameIds: z.array(z.number().int()).min(1).max(500),
  action: z.enum(["set", "remove"]),
  patch: entryPatch.pick({ status: true, platformId: true, priority: true, backlogCategory: true, isFavorite: true }).optional(),
});

export async function bulkUpdate(userId: string, input: z.infer<typeof bulkSchema>) {
  if (input.action === "remove") {
    await sql(`delete from user_library where user_id = $1 and game_id = any($2::bigint[])`, [userId, input.gameIds]);
    return { updated: input.gameIds.length };
  }
  const patch = input.patch ?? {};
  const keys = (Object.keys(patch) as (keyof typeof patch)[]).filter((k) => patch[k] !== undefined);
  if (!keys.length) throw bad("Nothing to change.");
  const sets = keys.map((k, i) => `${COLS[k]} = $${i + 3}`);
  const rows = await sql(
    `update user_library set ${sets.join(", ")}, updated_at = now() where user_id = $1 and game_id = any($2::bigint[]) returning game_id`,
    [userId, input.gameIds, ...keys.map((k) => patch[k])],
  );
  return { updated: rows.length };
}

/* ───────────── Wishlist ───────────── */
export async function setWishlist(userId: string, gameId: number, on: boolean, notifyRelease = true) {
  if (on) {
    const g = await one<{ id: number }>(`select id from games where id = $1`, [gameId]);
    if (!g) throw notFound();
    const ins = await sql(
      `insert into wishlists (user_id, game_id, notify_release) values ($1, $2, $3) on conflict (user_id, game_id) do update set notify_release = excluded.notify_release returning (xmax = 0) as inserted`,
      [userId, gameId, notifyRelease],
    );
    if (ins[0]?.inserted) await logActivity(userId, "wishlist", { gameId });
  } else {
    await sql(`delete from wishlists where user_id = $1 and game_id = $2`, [userId, gameId]);
  }
}

export async function listWishlist(userId: string) {
  const rows = await sql(
    `select w.notify_release, w.created_at as wished_at, ${CARD_SELECT} from wishlists w join games g on g.id = w.game_id where w.user_id = $1 order by g.released asc nulls last, w.created_at desc`,
    [userId],
  );
  return rows.map((r) => ({ notifyRelease: r.notify_release as boolean, wishedAt: r.wished_at as string, game: rowToCard(r) }));
}

/** Creates release notifications for wishlisted games that are now out. Called lazily when notifications load. */
export async function processReleaseReminders(userId: string) {
  const due = await sql<{ game_id: number; name: string; slug: string }>(
    `select w.game_id, g.name, g.slug from wishlists w join games g on g.id = w.game_id
      where w.user_id = $1 and w.notify_release and w.release_notified_at is null and not g.tba and g.released is not null and g.released <= current_date
        and g.released >= w.created_at::date - interval '1 day'`,
    [userId],
  );
  for (const d of due) {
    await notify(userId, "release", null, { gameId: d.game_id, name: d.name, slug: d.slug });
    await sql(`update wishlists set release_notified_at = now() where user_id = $1 and game_id = $2`, [userId, d.game_id]);
  }
}

/* ───────────── Ratings ───────────── */
const half = z.number().min(1).max(10).refine((n) => Number.isInteger(n * 2), "Ratings use half-point steps");
export const ratingSchema = z.object({
  score: half,
  gameplay: half.nullable().optional(),
  story: half.nullable().optional(),
  graphics: half.nullable().optional(),
  soundtrack: half.nullable().optional(),
  performance: half.nullable().optional(),
  replayability: half.nullable().optional(),
});

export async function setRating(userId: string, gameId: number, r: z.infer<typeof ratingSchema>) {
  const g = await one(`select id from games where id = $1`, [gameId]);
  if (!g) throw notFound();
  const existed = await one(`select 1 from ratings where user_id = $1 and game_id = $2`, [userId, gameId]);
  await sql(
    `insert into ratings (user_id, game_id, score, gameplay, story, graphics, soundtrack, performance, replayability)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     on conflict (user_id, game_id) do update set score = excluded.score, gameplay = excluded.gameplay, story = excluded.story,
       graphics = excluded.graphics, soundtrack = excluded.soundtrack, performance = excluded.performance,
       replayability = excluded.replayability, updated_at = now()`,
    [userId, gameId, r.score, r.gameplay ?? null, r.story ?? null, r.graphics ?? null, r.soundtrack ?? null, r.performance ?? null, r.replayability ?? null],
  );
  await logActivity(userId, "rated", { gameId, data: { score: r.score, updated: Boolean(existed) } });
}

export async function getRating(userId: string, gameId: number) {
  return one(`select score, gameplay, story, graphics, soundtrack, performance, replayability from ratings where user_id = $1 and game_id = $2`, [userId, gameId]);
}

export async function clearRating(userId: string, gameId: number) {
  await sql(`delete from ratings where user_id = $1 and game_id = $2`, [userId, gameId]);
}

/* ───────────── Play sessions ───────────── */
export const sessionSchema = z.object({
  gameId: z.number().int(),
  playedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  minutes: z.number().int().min(1).max(1440),
  note: z.string().max(500).optional(),
});

export async function addPlaySession(userId: string, s: z.infer<typeof sessionSchema>) {
  if (s.playedOn > new Date(Date.now() + 86400_000).toISOString().slice(0, 10)) throw bad("Play sessions can't be in the future.");
  const entry = await one(`select 1 from user_library where user_id = $1 and game_id = $2`, [userId, s.gameId]);
  if (!entry) await upsertEntry(userId, s.gameId, { status: "playing" });
  await sql(`insert into play_sessions (user_id, game_id, played_on, minutes, note) values ($1,$2,$3,$4,$5)`, [userId, s.gameId, s.playedOn, s.minutes, s.note ?? null]);
  await sql(`update user_library set hours_played = coalesce(hours_played, 0) + round($3::numeric / 60, 1), updated_at = now() where user_id = $1 and game_id = $2`, [userId, s.gameId, s.minutes]);
}

export async function listPlaySessions(userId: string, gameId?: number) {
  return sql(
    `select ps.id, ps.game_id as "gameId", g.name as "gameName", g.slug as "gameSlug", ps.played_on as "playedOn", ps.minutes, ps.note
       from play_sessions ps join games g on g.id = ps.game_id
      where ps.user_id = $1 and ($2::bigint is null or ps.game_id = $2) order by ps.played_on desc, ps.id desc limit 200`,
    [userId, gameId ?? null],
  );
}

export async function deletePlaySession(userId: string, id: number) {
  const s = await one<{ game_id: number; minutes: number }>(`delete from play_sessions where id = $1 and user_id = $2 returning game_id, minutes`, [id, userId]);
  if (!s) throw notFound();
  await sql(`update user_library set hours_played = greatest(0, coalesce(hours_played, 0) - round($3::numeric / 60, 1)) where user_id = $1 and game_id = $2`, [userId, s.game_id, s.minutes]);
}

/* ───────────── Backlog ───────────── */
export async function reorderBacklog(userId: string, gameIds: number[]) {
  await sql(
    `update user_library l set backlog_position = x.pos
       from unnest($2::bigint[]) with ordinality as x(game_id, pos)
      where l.user_id = $1 and l.game_id = x.game_id`,
    [userId, gameIds],
  );
}

export async function getGoal(userId: string, month: string) {
  const g = await one<{ target: number }>(`select target from backlog_goals where user_id = $1 and month = $2`, [userId, month]);
  const done = await one<{ n: number }>(
    `select count(*) as n from user_library where user_id = $1 and status in ('completed','full_completed') and completed_at >= $2::date and completed_at < ($2::date + interval '1 month')`,
    [userId, month],
  );
  return { month, target: g?.target ?? null, completed: done?.n ?? 0 };
}

export async function setGoal(userId: string, month: string, target: number | null) {
  if (target === null) await sql(`delete from backlog_goals where user_id = $1 and month = $2`, [userId, month]);
  else
    await sql(`insert into backlog_goals (user_id, month, target) values ($1, $2, $3) on conflict (user_id, month) do update set target = excluded.target`, [userId, month, target]);
}

export const pickerSchema = z.object({
  genre: z.string().optional(),
  platformId: z.number().int().optional(),
  maxHours: z.number().int().positive().optional(),
  priority: z.enum(["high", "medium", "low"]).optional(),
  category: z.string().optional(),
  exclude: z.array(z.number().int()).max(200).optional(),
});

/** Random pick from the user's backlog (Want to Play / Owned / On Hold), weighted toward higher priority. */
export async function pickNext(userId: string, f: z.infer<typeof pickerSchema>) {
  const where = [`l.user_id = $1`, `l.status in ('want', 'owned', 'on_hold')`];
  const args: unknown[] = [userId];
  if (f.genre) {
    args.push(f.genre);
    where.push(`exists (select 1 from game_genres gg join genres ge on ge.id = gg.genre_id where gg.game_id = g.id and ge.slug = $${args.length})`);
  }
  if (f.platformId) {
    args.push(f.platformId);
    where.push(`(l.platform_id = $${args.length} or exists (select 1 from game_platforms gp where gp.game_id = g.id and gp.platform_id = $${args.length}))`);
  }
  if (f.maxHours) {
    args.push(f.maxHours);
    where.push(`g.playtime_hours is not null and g.playtime_hours <= $${args.length}`);
  }
  if (f.priority) {
    args.push(f.priority);
    where.push(`l.priority = $${args.length}`);
  }
  if (f.category) {
    args.push(f.category);
    where.push(`l.backlog_category = $${args.length}`);
  }
  if (f.exclude?.length) {
    args.push(f.exclude);
    where.push(`not (l.game_id = any($${args.length}::bigint[]))`);
  }
  const rows = await sql(
    `select ${ENTRY_SELECT}, ${CARD_SELECT} from user_library l join games g on g.id = l.game_id where ${where.join(" and ")}
      order by -ln(random()) / (case l.priority when 'high' then 3 when 'medium' then 2 else 1 end) limit 1`,
    args,
  );
  const total = await one<{ n: number }>(`select count(*) as n from user_library l join games g on g.id = l.game_id where ${where.join(" and ")}`, args);
  return { pick: rows[0] ? toEntry(rows[0]) : null, candidates: total?.n ?? 0 };
}

/* ───────────── Export ───────────── */
export async function exportLibrary(userId: string) {
  return sql(
    `select g.name as game, g.slug, g.released, l.status, l.hours_played, l.started_at, l.completed_at,
            (select score from ratings r where r.user_id = l.user_id and r.game_id = l.game_id) as rating,
            l.is_favorite as favorite, p.name as platform, l.completion_pct, l.playthroughs, l.priority,
            l.backlog_category, l.notes, l.created_at as added_at, l.updated_at
       from user_library l join games g on g.id = l.game_id left join platforms p on p.id = l.platform_id
      where l.user_id = $1 order by g.name`,
    [userId],
  );
}

export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    let s = v instanceof Date ? v.toISOString() : String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // spreadsheet formula injection guard
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}
