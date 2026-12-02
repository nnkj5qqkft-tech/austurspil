import { z } from "zod";
import { cardsByIds } from "./catalog";
import { one, sql } from "./db";
import { bad, notFound } from "./http";
import { destroyAllSessions } from "./auth";

async function log(moderatorId: string, action: string, targetType: string, targetId: string, reason?: string | null) {
  await sql(`insert into moderation_actions (moderator_id, action, target_type, target_id, reason) values ($1,$2,$3,$4,$5)`, [moderatorId, action, targetType, targetId, reason ?? null]);
}

export async function listUsers(q: string | null, page: number) {
  return sql(
    `select u.id, u.username, u.email, u.role, u.status, u.created_at as "createdAt", u.last_seen_at as "lastSeenAt",
            (select count(*) from reports r where r.target_type = 'user' and r.target_id = u.id::text) as reports,
            (select count(*) from user_library l where l.user_id = u.id) as "libraryCount"
       from users u where ($1::text is null or u.username ilike '%' || $1 || '%' or u.email ilike '%' || $1 || '%')
      order by u.created_at desc limit 50 offset $2`,
    [q || null, (page - 1) * 50],
  );
}

export const userAdminSchema = z.object({
  role: z.enum(["user", "moderator", "admin"]).optional(),
  status: z.enum(["active", "suspended", "banned"]).optional(),
  reason: z.string().max(500).optional(),
});

export async function updateUser(adminId: string, userId: string, p: z.infer<typeof userAdminSchema>) {
  if (userId === adminId && (p.role && p.role !== "admin" || p.status && p.status !== "active")) throw bad("You can't demote or suspend yourself.");
  const u = await one(`select id from users where id = $1`, [userId]);
  if (!u) throw notFound();
  if (p.role) {
    await sql(`update users set role = $2 where id = $1`, [userId, p.role]);
    await log(adminId, `set_role:${p.role}`, "user", userId, p.reason);
  }
  if (p.status) {
    await sql(`update users set status = $2 where id = $1`, [userId, p.status]);
    if (p.status !== "active") await destroyAllSessions(userId);
    await log(adminId, `set_status:${p.status}`, "user", userId, p.reason);
  }
}

async function targetPreview(type: string, id: string) {
  const n = Number(id);
  switch (type) {
    case "review":
      return one(`select r.body as text, r.status, u.username as author, g.name as context, '/games/' || g.slug || '?tab=reviews' as href from reviews r join users u on u.id = r.user_id join games g on g.id = r.game_id where r.id = $1`, [n]);
    case "comment":
      return one(`select c.body as text, c.status, u.username as author, c.target_type || ' #' || c.target_id as context, null as href from comments c join users u on u.id = c.user_id where c.id = $1`, [n]);
    case "post":
      return one(`select coalesce(p.body, p.kind) as text, p.status, u.username as author, 'activity' as context, null as href from posts p join users u on u.id = p.user_id where p.id = $1`, [n]);
    case "collection":
      return one(`select c.title || E'\n' || c.description as text, c.status, u.username as author, 'collection' as context, '/collections/' || c.id as href from collections c join users u on u.id = c.user_id where c.id = $1`, [n]);
    case "discussion":
      return one(`select d.title || E'\n' || d.body as text, d.status, u.username as author, g.name as context, '/discussions/' || d.id as href from discussions d join users u on u.id = d.user_id join games g on g.id = d.game_id where d.id = $1`, [n]);
    case "user":
      return one(`select coalesce(p.bio, '') as text, u.status, u.username as author, 'profile' as context, '/u/' || u.username as href from users u left join user_profiles p on p.user_id = u.id where u.id::text = $1`, [id]);
  }
  return null;
}

export async function listReports(status: string) {
  const rows = await sql(
    `select r.id, r.target_type as "targetType", r.target_id as "targetId", r.reason, r.details, r.status, r.created_at as "createdAt",
            ru.username as reporter, (select count(*) from reports r2 where r2.target_type = r.target_type and r2.target_id = r.target_id) as "reportCount"
       from reports r join users ru on ru.id = r.reporter_id where r.status = $1 order by r.created_at desc limit 100`,
    [status],
  );
  return Promise.all(rows.map(async (r) => ({ ...r, target: await targetPreview(r.targetType, r.targetId) })));
}

const HIDE_TABLE: Record<string, string> = { review: "reviews", comment: "comments", post: "posts", collection: "collections", discussion: "discussions" };

export async function moderate(modId: string, input: { targetType: string; targetId: string; action: "hide" | "restore" | "suspend_user" | "ban_user"; reason?: string }) {
  const { targetType, targetId, action } = input;
  if (action === "hide" || action === "restore") {
    const table = HIDE_TABLE[targetType];
    if (!table) throw bad("That content type can't be hidden.");
    const status = action === "hide" ? "hidden" : targetType === "review" ? "published" : "active";
    const r = await sql(`update ${table} set status = $2 where id = $1 returning id`, [Number(targetId), status]);
    if (!r.length) throw notFound();
  } else {
    let userId = targetId;
    if (targetType !== "user") {
      const table = HIDE_TABLE[targetType];
      const row = await one<{ user_id: string }>(`select user_id from ${table} where id = $1`, [Number(targetId)]);
      if (!row) throw notFound();
      userId = row.user_id;
    }
    const target = await one<{ role: string }>(`select role from users where id = $1`, [userId]);
    if (target?.role === "admin") throw bad("Administrators can't be suspended from moderation tools.");
    await sql(`update users set status = $2 where id = $1`, [userId, action === "ban_user" ? "banned" : "suspended"]);
    await destroyAllSessions(userId);
  }
  await log(modId, action, targetType, targetId, input.reason);
  await sql(`update reports set status = 'resolved', resolved_by = $3, resolved_at = now() where target_type = $1 and target_id = $2 and status = 'open'`, [targetType, targetId, modId]);
}

export async function dismissReport(modId: string, reportId: number) {
  const r = await one<{ target_type: string; target_id: string }>(`update reports set status = 'dismissed', resolved_by = $2, resolved_at = now() where id = $1 returning target_type, target_id`, [reportId, modId]);
  if (!r) throw notFound();
  await log(modId, "dismiss_report", r.target_type, r.target_id);
}

export async function moderationLog() {
  return sql(
    `select m.id, m.action, m.target_type as "targetType", m.target_id as "targetId", m.reason, m.created_at as "createdAt", u.username as moderator
       from moderation_actions m left join users u on u.id = m.moderator_id order by m.created_at desc limit 200`,
  );
}

export async function hiddenContent() {
  return sql(
    `select 'review' as type, r.id::text as id, left(r.body, 140) as text, u.username as author from reviews r join users u on u.id = r.user_id where r.status = 'hidden'
     union all select 'discussion', d.id::text, d.title, u.username from discussions d join users u on u.id = d.user_id where d.status = 'hidden'
     union all select 'comment', c.id::text, left(c.body, 140), u.username from comments c join users u on u.id = c.user_id where c.status = 'hidden'
     union all select 'collection', c.id::text, c.title, u.username from collections c join users u on u.id = c.user_id where c.status = 'hidden'
     union all select 'post', p.id::text, coalesce(left(p.body, 140), p.kind), u.username from posts p join users u on u.id = p.user_id where p.status = 'hidden'
     limit 200`,
  );
}

/* ───────────── Featured games ───────────── */
export async function featured() {
  const rows = await sql<{ game_id: number; position: number; headline: string | null; active: boolean }>(`select game_id, position, headline, active from featured_games order by position, created_at`);
  const cards = await cardsByIds(rows.map((r) => r.game_id));
  return rows.map((r) => ({ ...r, game: cards.find((c) => c.id === r.game_id) ?? null }));
}

export async function setFeatured(adminId: string, gameId: number, data: { headline?: string | null; active?: boolean; position?: number } | null) {
  if (data === null) {
    await sql(`delete from featured_games where game_id = $1`, [gameId]);
    await log(adminId, "unfeature_game", "game", String(gameId));
    return;
  }
  if (!(await one(`select 1 from games where id = $1`, [gameId]))) throw notFound();
  await sql(
    `insert into featured_games (game_id, headline, active, position) values ($1, $2, coalesce($3, true), coalesce($4, (select coalesce(max(position), 0) + 1 from featured_games)))
     on conflict (game_id) do update set headline = coalesce($2, featured_games.headline), active = coalesce($3, featured_games.active), position = coalesce($4, featured_games.position)`,
    [gameId, data.headline ?? null, data.active ?? null, data.position ?? null],
  );
  await log(adminId, "feature_game", "game", String(gameId));
}

/* ───────────── App settings (default homepage sections) ───────────── */
export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const r = await one<{ value: T }>(`select value from app_settings where key = $1`, [key]);
  return r?.value ?? fallback;
}

export async function setSetting(adminId: string, key: string, value: unknown) {
  await sql(`insert into app_settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value`, [key, JSON.stringify(value)]);
  await log(adminId, "update_setting", "setting", key);
}

/* ───────────── Metadata corrections ───────────── */
export const overrideSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  released: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  description: z.string().max(20000).optional(),
  website: z.string().url().max(300).optional(),
  engine: z.string().trim().max(80).optional(),
  franchise: z.string().trim().max(80).optional(),
});

export async function getOverride(gameId: number) {
  return (await one(`select data from metadata_overrides where game_id = $1`, [gameId]))?.data ?? {};
}

export async function setOverride(adminId: string, gameId: number, data: z.infer<typeof overrideSchema>) {
  if (!(await one(`select 1 from games where id = $1`, [gameId]))) throw notFound();
  const { franchise, ...rest } = data;
  const clean = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined && v !== ""));
  if (Object.keys(clean).length) {
    await sql(`insert into metadata_overrides (game_id, data, updated_by) values ($1, $2, $3) on conflict (game_id) do update set data = excluded.data, updated_by = excluded.updated_by, updated_at = now()`, [gameId, JSON.stringify(clean), adminId]);
  } else {
    await sql(`delete from metadata_overrides where game_id = $1`, [gameId]);
  }
  if (franchise !== undefined) {
    await sql(`delete from game_franchises where game_id = $1`, [gameId]);
    if (franchise) {
      const slug = franchise.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const f = await one<{ id: number }>(`insert into franchises (slug, name) values ($1, $2) on conflict (slug) do update set name = excluded.name returning id`, [slug, franchise]);
      await sql(`insert into game_franchises (game_id, franchise_id) values ($1, $2) on conflict do nothing`, [gameId, f!.id]);
    }
  }
  await log(adminId, "correct_metadata", "game", String(gameId));
}

/* ───────────── API usage ───────────── */
export async function apiUsage() {
  const byDay = await sql(
    `select to_char(d, 'YYYY-MM-DD') as day,
            (select count(*) from api_requests a where a.created_at::date = d and a.provider = 'rawg') as rawg,
            (select count(*) from api_requests a where a.created_at::date = d and a.provider = 'steam') as steam,
            (select count(*) from api_requests a where a.created_at::date = d and a.provider = 'news') as news
       from generate_series(current_date - 13, current_date, interval '1 day') d order by d`,
  );
  const byEndpoint = await sql(
    `select provider, endpoint, count(*) as calls, round(avg(duration_ms))::int as "avgMs",
            count(*) filter (where status is null or status >= 400) as errors
       from api_requests where created_at > now() - interval '30 days' group by provider, endpoint order by calls desc limit 30`,
  );
  const month = await one(`select count(*) as n from api_requests where provider = 'rawg' and created_at >= date_trunc('month', now())`);
  const cache = await one(`select count(*) as entries, count(*) filter (where expires_at > now()) as fresh from api_cache`);
  return { byDay, byEndpoint, rawgThisMonth: month?.n ?? 0, cache };
}

export async function clearApiCache(adminId: string) {
  await sql(`delete from api_cache`);
  await log(adminId, "clear_api_cache", "system", "api_cache");
}

/* ───────────── Announcements ───────────── */
export const announcementSchema = z.object({
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().max(2000),
  level: z.enum(["info", "warning"]).default("info"),
  active: z.boolean().default(true),
});

export async function listAnnouncements(activeOnly: boolean) {
  return sql(`select id, title, body, level, active, created_at as "createdAt" from announcements where ($1 = false or active) order by created_at desc limit 50`, [activeOnly]);
}

export async function createAnnouncement(adminId: string, a: z.infer<typeof announcementSchema>) {
  await sql(`insert into announcements (title, body, level, active, created_by) values ($1,$2,$3,$4,$5)`, [a.title, a.body, a.level, a.active, adminId]);
  await log(adminId, "create_announcement", "announcement", a.title);
}

export async function updateAnnouncement(adminId: string, id: number, active: boolean | null) {
  if (active === null) await sql(`delete from announcements where id = $1`, [id]);
  else await sql(`update announcements set active = $2 where id = $1`, [id, active]);
  await log(adminId, active === null ? "delete_announcement" : active ? "activate_announcement" : "deactivate_announcement", "announcement", String(id));
}
