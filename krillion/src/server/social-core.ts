/** Privacy, blocking, activity and notification primitives shared by the feature modules. */
import type { Visibility } from "@/lib/types";
import { one, sql } from "./db";

export async function areFriends(a: string, b: string) {
  if (a === b) return true;
  const [x, y] = a < b ? [a, b] : [b, a];
  return Boolean(await one(`select 1 from friendships where user_a = $1 and user_b = $2`, [x, y]));
}

export async function isBlockedEitherWay(a: string, b: string) {
  return Boolean(
    await one(`select 1 from blocks where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1)`, [a, b]),
  );
}

/** Can `viewerId` see something of `ownerId`'s with the given visibility? */
export async function canView(viewerId: string | null, ownerId: string, visibility: Visibility) {
  if (viewerId === ownerId) return true;
  if (viewerId && (await isBlockedEitherWay(viewerId, ownerId))) return false;
  if (visibility === "public") return true;
  if (visibility === "private" || !viewerId) return false;
  return areFriends(viewerId, ownerId);
}

export async function prefsOf(userId: string) {
  const p = await one(`select * from user_preferences where user_id = $1`, [userId]);
  return p ?? {
    profile_visibility: "public",
    library_visibility: "public",
    activity_visibility: "friends",
    stats_visibility: "public",
    friend_requests_from: "everyone",
    notification_settings: {},
  };
}

/** SQL fragment: activity rows from `alias` visible to viewer $1. */
export const VISIBLE_ACTIVITY_SQL = (alias: string) => `
  ${alias}.status = 'active'
  and not exists (select 1 from blocks b where (b.blocker_id = $1 and b.blocked_id = ${alias}.user_id) or (b.blocker_id = ${alias}.user_id and b.blocked_id = $1))
  and not exists (select 1 from mutes m where m.muter_id = $1 and m.muted_id = ${alias}.user_id)
  and (
    ${alias}.user_id = $1
    or coalesce((select activity_visibility from user_preferences up where up.user_id = ${alias}.user_id), 'friends') = 'public'
    or (coalesce((select activity_visibility from user_preferences up where up.user_id = ${alias}.user_id), 'friends') = 'friends'
        and exists (select 1 from friendships f where (f.user_a = $1 and f.user_b = ${alias}.user_id) or (f.user_b = $1 and f.user_a = ${alias}.user_id)))
  )`;

export async function logActivity(
  userId: string,
  kind: "status" | "rated" | "reviewed" | "collection" | "milestone" | "wishlist" | "text",
  o: { gameId?: number; reviewId?: number; collectionId?: number; data?: Record<string, unknown>; body?: string } = {},
) {
  // Collapse rapid repeats (e.g. toggling a status back and forth) into a single feed item.
  if (kind !== "text" && kind !== "milestone") {
    await sql(
      `delete from posts where user_id = $1 and kind = $2 and coalesce(game_id, 0) = coalesce($3::bigint, 0)
         and coalesce(collection_id, 0) = coalesce($4::bigint, 0) and created_at > now() - interval '10 minutes'
         and comment_count = 0 and like_count = 0`,
      [userId, kind, o.gameId ?? null, o.collectionId ?? null],
    );
  }
  await sql(`insert into posts (user_id, kind, game_id, review_id, collection_id, data, body) values ($1, $2, $3, $4, $5, $6, $7)`, [
    userId,
    kind,
    o.gameId ?? null,
    o.reviewId ?? null,
    o.collectionId ?? null,
    JSON.stringify(o.data ?? {}),
    o.body ?? null,
  ]);
}

export const NOTIFICATION_KINDS = [
  { key: "friend_request", label: "Friend requests" },
  { key: "follow", label: "New followers" },
  { key: "review_interaction", label: "Review likes, votes and comments" },
  { key: "collection_interaction", label: "Collection likes, comments and invites" },
  { key: "release", label: "Game releases from your wishlist" },
  { key: "wishlist", label: "Wishlist updates" },
  { key: "discussion_reply", label: "Discussion replies" },
  { key: "milestone", label: "Gaming milestones" },
] as const;

export async function notify(userId: string, kind: (typeof NOTIFICATION_KINDS)[number]["key"], actorId: string | null, data: Record<string, unknown>) {
  if (actorId === userId) return;
  if (actorId && (await isBlockedEitherWay(userId, actorId))) return;
  if (actorId && (await one(`select 1 from mutes where muter_id = $1 and muted_id = $2`, [userId, actorId]))) return;
  const prefs = await one<{ notification_settings: Record<string, boolean> }>(`select notification_settings from user_preferences where user_id = $1`, [userId]);
  if (prefs?.notification_settings?.[kind] === false) return;
  await sql(`insert into notifications (user_id, kind, actor_id, data) values ($1, $2, $3, $4)`, [userId, kind, actorId, JSON.stringify(data)]);
}

export const USER_SELECT = (alias: string) =>
  `json_build_object('id', ${alias}.id, 'username', ${alias}.username,
     'displayName', coalesce(nullif((select display_name from user_profiles pp where pp.user_id = ${alias}.id), ''), ${alias}.username),
     'avatarUrl', (select avatar_url from user_profiles pp where pp.user_id = ${alias}.id))`;
