import { z } from "zod";
import { HOME_SECTIONS } from "@/lib/types";
import { destroyAllSessions, hashPassword, verifyPassword } from "./auth";
import { cardsByIds } from "./catalog";
import { one, sql } from "./db";
import { bad, notFound } from "./http";
import { exportLibrary } from "./library";
import { canView, prefsOf } from "./social-core";
import { relationship, userByUsername } from "./social";

export async function getProfile(username: string, viewerId: string | null) {
  const u = await userByUsername(username);
  if (!u || u.status !== "active") throw notFound("User not found.");
  const rel = await relationship(viewerId, u.id);
  if (rel.blocked) {
    return { blockedByYou: true, user: { id: u.id, username: u.username }, relationship: rel };
  }
  if (viewerId && viewerId !== u.id) {
    const blockedMe = await one(`select 1 from blocks where blocker_id = $1 and blocked_id = $2`, [u.id, viewerId]);
    if (blockedMe) throw notFound("User not found.");
  }
  const prefs = await prefsOf(u.id);
  const p = await one(`select * from user_profiles where user_id = $1`, [u.id]);
  const counts = await one(
    `select (select count(*) from followers where followee_id = $1) as followers,
            (select count(*) from followers where follower_id = $1) as following,
            (select count(*) from friendships where user_a = $1 or user_b = $1) as friends`,
    [u.id],
  );
  const base = {
    user: {
      id: u.id,
      username: u.username,
      displayName: p?.display_name || u.username,
      avatarUrl: p?.avatar_url ?? null,
      bannerUrl: p?.banner_url ?? null,
      accentColor: p?.accent_color ?? "#8B5CF6",
      theme: p?.profile_theme ?? "default",
      joinedAt: u.created_at,
      role: u.role,
    },
    counts,
    relationship: rel,
  };
  const profileVisible = await canView(viewerId, u.id, prefs.profile_visibility);
  if (!profileVisible) return { ...base, restricted: true, visibility: prefs.profile_visibility };

  const libraryVisible = await canView(viewerId, u.id, prefs.library_visibility);
  const statsVisible = await canView(viewerId, u.id, prefs.stats_visibility);
  const favoriteGenres = prefs.favorite_genres?.length
    ? await sql(`select id, slug, name from genres where id = any($1::int[])`, [prefs.favorite_genres])
    : [];
  const favoritePlatforms = prefs.preferred_platforms?.length
    ? await sql(`select id, slug, name from platforms where id = any($1::int[])`, [prefs.preferred_platforms])
    : [];
  const favoriteGames = await cardsByIds(((p?.favorite_game_ids ?? []) as number[]).slice(0, 10));
  let library = null;
  if (libraryVisible) {
    const playing = await sql<{ game_id: number }>(`select game_id from user_library where user_id = $1 and status in ('playing','replaying') order by updated_at desc limit 8`, [u.id]);
    const completed = await sql<{ game_id: number }>(`select game_id from user_library where user_id = $1 and status in ('completed','full_completed') order by completed_at desc nulls last, updated_at desc limit 8`, [u.id]);
    const c = await one(
      `select count(*) as total, count(*) filter (where status in ('completed','full_completed')) as completed,
              count(*) filter (where status in ('playing','replaying')) as playing, count(*) filter (where status = 'want') as backlog,
              coalesce(sum(hours_played), 0)::float8 as hours from user_library where user_id = $1`,
      [u.id],
    );
    library = { playing: await cardsByIds(playing.map((x) => x.game_id)), completed: await cardsByIds(completed.map((x) => x.game_id)), counts: c };
  }
  return {
    ...base,
    restricted: false,
    bio: p?.bio ?? "",
    favoriteGenres,
    favoritePlatforms,
    favoriteGames,
    library,
    libraryVisible,
    statsVisible,
    activityVisible: await canView(viewerId, u.id, prefs.activity_visibility),
  };
}

export const profileSchema = z.object({
  displayName: z.string().trim().max(40).optional(),
  bio: z.string().max(600).optional(),
  avatarUrl: z.string().max(300).nullable().optional(),
  bannerUrl: z.string().max(300).nullable().optional(),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  profileTheme: z.enum(["default", "midnight", "ember", "forest", "ocean"]).optional(),
  favoriteGameIds: z.array(z.number().int()).max(10).optional(),
});

const localUpload = (s: string | null | undefined) => s == null || /^\/api\/uploads\/[0-9a-f-]{36}$/.test(s);

export async function updateProfile(userId: string, p: z.infer<typeof profileSchema>) {
  if (!localUpload(p.avatarUrl) || !localUpload(p.bannerUrl)) throw bad("Images must be uploaded through Krillion.");
  const map: Record<string, string> = {
    displayName: "display_name",
    bio: "bio",
    avatarUrl: "avatar_url",
    bannerUrl: "banner_url",
    accentColor: "accent_color",
    profileTheme: "profile_theme",
    favoriteGameIds: "favorite_game_ids",
  };
  const keys = Object.keys(p).filter((k) => (p as Record<string, unknown>)[k] !== undefined && k in map);
  await sql(`insert into user_profiles (user_id) values ($1) on conflict do nothing`, [userId]);
  if (!keys.length) return;
  await sql(`update user_profiles set ${keys.map((k, i) => `${map[k]} = $${i + 2}`).join(", ")}, updated_at = now() where user_id = $1`, [
    userId,
    ...keys.map((k) => (p as Record<string, unknown>)[k]),
  ]);
}

/* ───────────── Preferences ───────────── */
const vis = z.enum(["public", "friends", "private"]);
export const prefsSchema = z
  .object({
    theme: z.enum(["dark", "light", "system"]),
    accent: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    compact: z.boolean(),
    reducedMotion: z.boolean(),
    cardSize: z.enum(["sm", "md", "lg"]),
    profileVisibility: vis,
    libraryVisibility: vis,
    activityVisibility: vis,
    statsVisibility: vis,
    friendRequestsFrom: z.enum(["everyone", "followers", "nobody"]),
    defaultLibraryView: z.enum(["grid", "compact", "list"]),
    ratingDisplay: z.enum(["10", "5", "100"]),
    hideMature: z.boolean(),
    showSpoilers: z.boolean(),
    preferredPlatforms: z.array(z.number().int()).max(30),
    favoriteGenres: z.array(z.number().int()).max(20),
    homepageSections: z.array(z.object({ key: z.string(), visible: z.boolean() })).max(30).nullable(),
    notificationSettings: z.record(z.string(), z.boolean()),
    recommendationPrefs: z.object({ includeOwned: z.boolean().optional(), excludeGenres: z.array(z.number().int()).optional(), adventurous: z.boolean().optional() }),
  })
  .partial();

const PREF_COLS: Record<string, string> = {
  theme: "theme",
  accent: "accent",
  compact: "compact",
  reducedMotion: "reduced_motion",
  cardSize: "card_size",
  profileVisibility: "profile_visibility",
  libraryVisibility: "library_visibility",
  activityVisibility: "activity_visibility",
  statsVisibility: "stats_visibility",
  friendRequestsFrom: "friend_requests_from",
  defaultLibraryView: "default_library_view",
  ratingDisplay: "rating_display",
  hideMature: "hide_mature",
  showSpoilers: "show_spoilers",
  preferredPlatforms: "preferred_platforms",
  favoriteGenres: "favorite_genres",
  homepageSections: "homepage_sections",
  notificationSettings: "notification_settings",
  recommendationPrefs: "recommendation_prefs",
};

export async function getPrefs(userId: string) {
  await sql(`insert into user_preferences (user_id) values ($1) on conflict do nothing`, [userId]);
  const r = (await one(`select * from user_preferences where user_id = $1`, [userId]))!;
  const out: Record<string, unknown> = {};
  for (const [k, col] of Object.entries(PREF_COLS)) out[k] = r[col];
  const saved = (r.homepage_sections ?? []) as { key: string; visible: boolean }[];
  out.homepageSections = [
    ...saved.filter((s) => HOME_SECTIONS.some((h) => h.key === s.key)),
    ...HOME_SECTIONS.filter((h) => !saved.some((s) => s.key === h.key)).map((h) => ({ key: h.key, visible: true })),
  ];
  return out;
}

export async function updatePrefs(userId: string, p: z.infer<typeof prefsSchema>) {
  await sql(`insert into user_preferences (user_id) values ($1) on conflict do nothing`, [userId]);
  const keys = Object.keys(p).filter((k) => (p as Record<string, unknown>)[k] !== undefined && k in PREF_COLS);
  if (!keys.length) return;
  const jsonCols = new Set(["homepageSections", "notificationSettings", "recommendationPrefs"]);
  await sql(
    `update user_preferences set ${keys.map((k, i) => `${PREF_COLS[k]} = $${i + 2}`).join(", ")}, updated_at = now() where user_id = $1`,
    [userId, ...keys.map((k) => (jsonCols.has(k) ? JSON.stringify((p as Record<string, unknown>)[k]) : (p as Record<string, unknown>)[k]))],
  );
}

/* ───────────── Account ───────────── */
export async function changeUsername(userId: string, username: string) {
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) throw bad("Usernames are 3–20 letters, numbers or underscores.");
  const taken = await one(`select 1 from users where lower(username) = lower($1) and id <> $2`, [username, userId]);
  if (taken) throw bad("That username is taken.");
  await sql(`update users set username = $2 where id = $1`, [userId, username]);
}

export async function changeEmail(userId: string, email: string, password: string) {
  const u = await one<{ password_hash: string }>(`select password_hash from users where id = $1`, [userId]);
  if (!u || !(await verifyPassword(password, u.password_hash))) throw bad("Your current password is incorrect.");
  const taken = await one(`select 1 from users where lower(email) = lower($1) and id <> $2`, [email, userId]);
  if (taken) throw bad("That email is already in use.");
  await sql(`update users set email = $2 where id = $1`, [userId, email.trim()]);
}

export async function changePassword(userId: string, current: string, next: string) {
  const u = await one<{ password_hash: string }>(`select password_hash from users where id = $1`, [userId]);
  if (!u || !(await verifyPassword(current, u.password_hash))) throw bad("Your current password is incorrect.");
  await sql(`update users set password_hash = $2 where id = $1`, [userId, await hashPassword(next)]);
  await destroyAllSessions(userId);
}

export async function deleteAccount(userId: string, password: string) {
  const u = await one<{ password_hash: string; role: string }>(`select password_hash, role from users where id = $1`, [userId]);
  if (!u || !(await verifyPassword(password, u.password_hash))) throw bad("Your password is incorrect.");
  if (u.role === "admin") {
    const admins = await one<{ n: number }>(`select count(*) as n from users where role = 'admin' and status = 'active'`);
    if ((admins?.n ?? 0) <= 1) throw bad("You're the only administrator. Promote someone else before deleting your account.");
  }
  await sql(`delete from comments where user_id = $1`, [userId]);
  await sql(`delete from likes where user_id = $1`, [userId]);
  await sql(`delete from users where id = $1`, [userId]);
}

export async function exportAllData(userId: string) {
  const [user, profile, prefs, library, wishlist, ratings, reviews, collections, sessions, posts, comments, following, friends] = await Promise.all([
    one(`select id, email, username, role, created_at from users where id = $1`, [userId]),
    one(`select display_name, bio, avatar_url, banner_url, accent_color, profile_theme, favorite_game_ids from user_profiles where user_id = $1`, [userId]),
    getPrefs(userId),
    exportLibrary(userId),
    sql(`select g.name, g.slug, w.notify_release, w.created_at from wishlists w join games g on g.id = w.game_id where w.user_id = $1`, [userId]),
    sql(`select g.name, g.slug, r.* from ratings r join games g on g.id = r.game_id where r.user_id = $1`, [userId]),
    sql(`select g.name as game, r.body, r.status, r.has_spoilers, r.recommended, r.playtime_hours, r.created_at, r.updated_at from reviews r join games g on g.id = r.game_id where r.user_id = $1`, [userId]),
    sql(`select c.title, c.description, c.visibility, c.ranked, c.created_at, coalesce((select json_agg(g.name order by ci.position) from collection_items ci join games g on g.id = ci.game_id where ci.collection_id = c.id), '[]') as games from collections c where c.user_id = $1`, [userId]),
    sql(`select g.name, ps.played_on, ps.minutes, ps.note from play_sessions ps join games g on g.id = ps.game_id where ps.user_id = $1`, [userId]),
    sql(`select kind, data, body, created_at from posts where user_id = $1`, [userId]),
    sql(`select target_type, target_id, body, created_at from comments where user_id = $1`, [userId]),
    sql(`select u.username from followers f join users u on u.id = f.followee_id where f.follower_id = $1`, [userId]),
    sql(`select u.username from friendships f join users u on u.id = case when f.user_a = $1 then f.user_b else f.user_a end where f.user_a = $1 or f.user_b = $1`, [userId]),
  ]);
  return { exportedAt: new Date().toISOString(), user, profile, preferences: prefs, library, wishlist, ratings, reviews, collections, playSessions: sessions, activity: posts, comments, following, friends };
}

/* ───────────── Onboarding ───────────── */
export async function completeOnboarding(userId: string) {
  await sql(`update users set onboarded = true where id = $1`, [userId]);
}
