import { z } from "zod";
import { cardsByIds } from "./catalog";
import { one, sql, type Row } from "./db";
import { bad, forbidden, notFound, rateLimit } from "./http";
import { areFriends, canView, isBlockedEitherWay, logActivity, notify, prefsOf, USER_SELECT, VISIBLE_ACTIVITY_SQL } from "./social-core";

/* ───────────── Users & relationships ───────────── */
export async function userByUsername(username: string) {
  return one<{ id: string; username: string; status: string; role: string; created_at: string }>(
    `select id, username, status, role, created_at from users where lower(username) = lower($1)`,
    [username],
  );
}

export async function relationship(viewerId: string | null, targetId: string) {
  if (!viewerId || viewerId === targetId) return { self: viewerId === targetId, following: false, followsYou: false, friends: false, requestSent: false, requestReceived: null as number | null, blocked: false, muted: false };
  const r = await one(
    `select exists (select 1 from followers where follower_id = $1 and followee_id = $2) as following,
            exists (select 1 from followers where follower_id = $2 and followee_id = $1) as "followsYou",
            exists (select 1 from friendships where (user_a = $1 and user_b = $2) or (user_a = $2 and user_b = $1)) as friends,
            exists (select 1 from friend_requests where from_user = $1 and to_user = $2 and status = 'pending') as "requestSent",
            (select id from friend_requests where from_user = $2 and to_user = $1 and status = 'pending') as "requestReceived",
            exists (select 1 from blocks where blocker_id = $1 and blocked_id = $2) as blocked,
            exists (select 1 from mutes where muter_id = $1 and muted_id = $2) as muted`,
    [viewerId, targetId],
  );
  return { self: false, ...r } as { self: boolean; following: boolean; followsYou: boolean; friends: boolean; requestSent: boolean; requestReceived: number | null; blocked: boolean; muted: boolean };
}

export async function follow(userId: string, targetId: string, on: boolean) {
  if (userId === targetId) throw bad("You can't follow yourself.");
  if (on) {
    if (await isBlockedEitherWay(userId, targetId)) throw forbidden("You can't follow this user.");
    await rateLimit(`follow:${userId}`, 60, 3600);
    const ins = await sql(`insert into followers (follower_id, followee_id) values ($1, $2) on conflict do nothing returning 1`, [userId, targetId]);
    if (ins.length) await notify(targetId, "follow", userId, {});
  } else {
    await sql(`delete from followers where follower_id = $1 and followee_id = $2`, [userId, targetId]);
  }
}

export async function sendFriendRequest(userId: string, targetId: string) {
  if (userId === targetId) throw bad("You can't add yourself.");
  if (await isBlockedEitherWay(userId, targetId)) throw forbidden("You can't send a request to this user.");
  if (await areFriends(userId, targetId)) throw bad("You're already friends.");
  const prefs = await prefsOf(targetId);
  if (prefs.friend_requests_from === "nobody") throw forbidden("This user isn't accepting friend requests.");
  if (prefs.friend_requests_from === "followers" && !(await one(`select 1 from followers where follower_id = $2 and followee_id = $1`, [userId, targetId]))) {
    throw forbidden("This user only accepts friend requests from people they follow.");
  }
  // If they already asked us, accept instead.
  const reverse = await one<{ id: number }>(`select id from friend_requests where from_user = $1 and to_user = $2 and status = 'pending'`, [targetId, userId]);
  if (reverse) return respondFriendRequest(userId, reverse.id, true);
  await rateLimit(`friendreq:${userId}`, 30, 3600);
  const ins = await sql(`insert into friend_requests (from_user, to_user) values ($1, $2) on conflict do nothing returning id`, [userId, targetId]);
  if (ins.length) await notify(targetId, "friend_request", userId, { requestId: ins[0].id });
}

export async function respondFriendRequest(userId: string, requestId: number, accept: boolean) {
  const r = await one<{ from_user: string }>(
    `update friend_requests set status = $3, responded_at = now() where id = $1 and to_user = $2 and status = 'pending' returning from_user`,
    [requestId, userId, accept ? "accepted" : "declined"],
  );
  if (!r) throw notFound("Friend request not found.");
  if (accept) {
    const [a, b] = r.from_user < userId ? [r.from_user, userId] : [userId, r.from_user];
    await sql(`insert into friendships (user_a, user_b) values ($1, $2) on conflict do nothing`, [a, b]);
    await notify(r.from_user, "friend_request", userId, { accepted: true });
  }
}

export async function cancelFriendRequest(userId: string, targetId: string) {
  await sql(`delete from friend_requests where from_user = $1 and to_user = $2 and status = 'pending'`, [userId, targetId]);
}

export async function unfriend(userId: string, targetId: string) {
  const [a, b] = userId < targetId ? [userId, targetId] : [targetId, userId];
  await sql(`delete from friendships where user_a = $1 and user_b = $2`, [a, b]);
}

export async function block(userId: string, targetId: string, on: boolean) {
  if (userId === targetId) throw bad("You can't block yourself.");
  if (on) {
    await sql(`insert into blocks (blocker_id, blocked_id) values ($1, $2) on conflict do nothing`, [userId, targetId]);
    await unfriend(userId, targetId);
    await sql(`delete from followers where (follower_id = $1 and followee_id = $2) or (follower_id = $2 and followee_id = $1)`, [userId, targetId]);
    await sql(`delete from friend_requests where status = 'pending' and ((from_user = $1 and to_user = $2) or (from_user = $2 and to_user = $1))`, [userId, targetId]);
    await sql(`delete from collection_collaborators cc using collections c where c.id = cc.collection_id and ((c.user_id = $1 and cc.user_id = $2) or (c.user_id = $2 and cc.user_id = $1))`, [userId, targetId]);
  } else {
    await sql(`delete from blocks where blocker_id = $1 and blocked_id = $2`, [userId, targetId]);
  }
}

export async function mute(userId: string, targetId: string, on: boolean) {
  if (on) await sql(`insert into mutes (muter_id, muted_id) values ($1, $2) on conflict do nothing`, [userId, targetId]);
  else await sql(`delete from mutes where muter_id = $1 and muted_id = $2`, [userId, targetId]);
}

export async function friendsOverview(userId: string) {
  const friends = await sql(
    `select ${USER_SELECT("u")} as user, f.created_at as since,
            (select json_build_object('slug', g.slug, 'name', g.name) from user_library l join games g on g.id = l.game_id
              where l.user_id = u.id and l.status in ('playing','replaying')
                and coalesce((select library_visibility from user_preferences p where p.user_id = u.id), 'public') <> 'private'
              order by l.updated_at desc limit 1) as playing
       from friendships f join users u on u.id = case when f.user_a = $1 then f.user_b else f.user_a end
      where (f.user_a = $1 or f.user_b = $1) and u.status = 'active' order by u.username`,
    [userId],
  );
  const incoming = await sql(`select fr.id, fr.created_at, ${USER_SELECT("u")} as user from friend_requests fr join users u on u.id = fr.from_user where fr.to_user = $1 and fr.status = 'pending' order by fr.created_at desc`, [userId]);
  const outgoing = await sql(`select fr.id, fr.created_at, ${USER_SELECT("u")} as user from friend_requests fr join users u on u.id = fr.to_user where fr.from_user = $1 and fr.status = 'pending' order by fr.created_at desc`, [userId]);
  const following = await sql(`select ${USER_SELECT("u")} as user from followers f join users u on u.id = f.followee_id where f.follower_id = $1 and u.status = 'active' order by f.created_at desc`, [userId]);
  const followers = await sql(`select ${USER_SELECT("u")} as user from followers f join users u on u.id = f.follower_id where f.followee_id = $1 and u.status = 'active' order by f.created_at desc`, [userId]);
  const blocked = await sql(`select ${USER_SELECT("u")} as user from blocks b join users u on u.id = b.blocked_id where b.blocker_id = $1`, [userId]);
  const muted = await sql(`select ${USER_SELECT("u")} as user from mutes m join users u on u.id = m.muted_id where m.muter_id = $1`, [userId]);
  return { friends, incoming, outgoing, following, followers, blocked, muted };
}

/** People to discover: users with public profiles and shared favourite genres, excluding existing relationships. */
export async function suggestedUsers(userId: string) {
  return sql(
    `select ${USER_SELECT("u")} as user,
            (select count(*) from user_library l where l.user_id = u.id) as "libraryCount",
            (select count(*) from user_library a join user_library b on a.game_id = b.game_id where a.user_id = $1 and b.user_id = u.id) as "sharedGames"
       from users u left join user_preferences p on p.user_id = u.id
      where u.id <> $1 and u.status = 'active' and coalesce(p.profile_visibility, 'public') = 'public'
        and not exists (select 1 from followers f where f.follower_id = $1 and f.followee_id = u.id)
        and not exists (select 1 from blocks b where (b.blocker_id = $1 and b.blocked_id = u.id) or (b.blocker_id = u.id and b.blocked_id = $1))
      order by "sharedGames" desc, "libraryCount" desc, u.created_at desc limit 12`,
    [userId],
  );
}

/* ───────────── Activity feed ───────────── */
export async function feed(viewerId: string, scope: "following" | "everyone" | "me", before?: string, limit = 30, userId?: string): Promise<{ items: Row[]; nextCursor: string | null }> {
  const where = [VISIBLE_ACTIVITY_SQL("p")];
  const args: unknown[] = [viewerId];
  if (userId) {
    args.push(userId);
    where.push(`p.user_id = $${args.length}`);
  } else if (scope === "following") {
    where.push(`(p.user_id = $1 or p.user_id in (select followee_id from followers where follower_id = $1)
                 or p.user_id in (select case when user_a = $1 then user_b else user_a end from friendships where user_a = $1 or user_b = $1))`);
  } else if (scope === "me") {
    where.push(`p.user_id = $1`);
  }
  if (before) {
    args.push(before);
    where.push(`p.created_at < $${args.length}::timestamptz`);
  }
  args.push(limit + 1);
  const rows = await sql(
    `select p.id, p.kind, p.data, p.body, p.like_count as "likeCount", p.comment_count as "commentCount", p.created_at as "createdAt",
            p.game_id as "gameId", ${USER_SELECT("u")} as user,
            exists (select 1 from likes lk where lk.user_id = $1 and lk.target_type = 'post' and lk.target_id = p.id) as liked,
            (select json_build_object('id', r.id, 'excerpt', left(r.body, 280), 'hasSpoilers', r.has_spoilers, 'recommended', r.recommended) from reviews r where r.id = p.review_id and r.status = 'published') as review,
            (select json_build_object('id', c.id, 'title', c.title, 'visibility', c.visibility) from collections c where c.id = p.collection_id and c.visibility = 'public' and c.status = 'active') as collection
       from posts p join users u on u.id = p.user_id
      where u.status = 'active' and ${where.join(" and ")}
      order by p.created_at desc limit $${args.length}`,
    args,
  );
  const cards = await cardsByIds([...new Set(rows.map((r) => r.gameId).filter(Boolean))]);
  const byId = new Map(cards.map((c) => [c.id, c]));
  const items = rows
    .slice(0, limit)
    .filter((r) => !(r.kind === "reviewed" && !r.review) && !(r.kind === "collection" && !r.collection))
    .map((r) => ({ ...r, game: r.gameId ? byId.get(r.gameId) ?? null : null }));
  return { items, nextCursor: rows.length > limit ? rows[limit - 1].createdAt : null };
}

export async function createTextPost(userId: string, body: string, gameId?: number) {
  await rateLimit(`post:${userId}`, 20, 3600);
  await logActivity(userId, "text", { body, gameId });
}

export async function deletePost(userId: string, postId: number) {
  const r = await one(`delete from posts where id = $1 and user_id = $2 returning id`, [postId, userId]);
  if (!r) throw notFound();
  await sql(`delete from comments where target_type = 'post' and target_id = $1`, [postId]);
}

export async function likePost(userId: string, postId: number, on: boolean) {
  const p = await one<{ user_id: string }>(`select user_id from posts where id = $1 and status = 'active'`, [postId]);
  if (!p) throw notFound();
  if (await isBlockedEitherWay(userId, p.user_id)) throw forbidden();
  if (on) {
    const ins = await sql(`insert into likes (user_id, target_type, target_id) values ($1, 'post', $2) on conflict do nothing returning 1`, [userId, postId]);
    if (ins.length) await sql(`update posts set like_count = like_count + 1 where id = $1`, [postId]);
  } else {
    const del = await sql(`delete from likes where user_id = $1 and target_type = 'post' and target_id = $2 returning 1`, [userId, postId]);
    if (del.length) await sql(`update posts set like_count = greatest(0, like_count - 1) where id = $1`, [postId]);
  }
}

/* ───────────── Comments ───────────── */
export const commentTargets = ["review", "post", "collection", "discussion"] as const;
type Target = (typeof commentTargets)[number];

async function targetOwner(type: Target, id: number, viewerId: string | null) {
  if (type === "review") {
    const r = await one<{ user_id: string; status: string; game_id: number }>(`select user_id, status, game_id from reviews where id = $1`, [id]);
    if (!r || r.status !== "published") throw notFound();
    return { ownerId: r.user_id, meta: { reviewId: id, gameId: r.game_id } };
  }
  if (type === "post") {
    const r = await one<{ user_id: string; status: string }>(`select user_id, status from posts where id = $1`, [id]);
    if (!r || r.status !== "active") throw notFound();
    const vis = (await prefsOf(r.user_id)).activity_visibility;
    if (!(await canView(viewerId, r.user_id, vis))) throw notFound();
    return { ownerId: r.user_id, meta: { postId: id } };
  }
  if (type === "collection") {
    const r = await one<{ user_id: string; visibility: string; status: string; title: string }>(`select user_id, visibility, status, title from collections where id = $1`, [id]);
    if (!r || r.status !== "active" || (r.visibility === "private" && r.user_id !== viewerId)) throw notFound();
    return { ownerId: r.user_id, meta: { collectionId: id, title: r.title } };
  }
  const r = await one<{ user_id: string; status: string; title: string; game_id: number }>(`select user_id, status, title, game_id from discussions where id = $1`, [id]);
  if (!r || r.status === "hidden") throw notFound();
  return { ownerId: r.user_id, meta: { discussionId: id, title: r.title, gameId: r.game_id }, locked: r.status === "locked" };
}

export async function listComments(type: Target, id: number, viewerId: string | null) {
  await targetOwner(type, id, viewerId);
  return sql(
    `select c.id, c.body, c.created_at as "createdAt", ${USER_SELECT("u")} as user, c.user_id = $3 as mine
       from comments c join users u on u.id = c.user_id
      where c.target_type = $1 and c.target_id = $2 and c.status = 'active' and u.status = 'active'
        and ($3::uuid is null or not exists (select 1 from blocks b where (b.blocker_id = $3 and b.blocked_id = c.user_id) or (b.blocker_id = c.user_id and b.blocked_id = $3)))
        and ($3::uuid is null or not exists (select 1 from mutes m where m.muter_id = $3 and m.muted_id = c.user_id))
      order by c.created_at asc limit 500`,
    [type, id, viewerId],
  );
}

export async function addComment(userId: string, type: Target, id: number, body: string) {
  const t = await targetOwner(type, id, userId);
  if ("locked" in t && t.locked) throw forbidden("This discussion is locked.");
  if (await isBlockedEitherWay(userId, t.ownerId)) throw forbidden("You can't comment here.");
  await rateLimit(`comment:${userId}`, 30, 600);
  const dup = await one(`select 1 from comments where user_id = $1 and body = $2 and created_at > now() - interval '2 minutes'`, [userId, body]);
  if (dup) throw bad("You just posted that.");
  await sql(`insert into comments (user_id, target_type, target_id, body) values ($1, $2, $3, $4)`, [userId, type, id, body]);
  if (type === "review") await sql(`update reviews set comment_count = comment_count + 1 where id = $1`, [id]);
  if (type === "post") await sql(`update posts set comment_count = comment_count + 1 where id = $1`, [id]);
  if (type === "discussion") await sql(`update discussions set reply_count = reply_count + 1, last_activity_at = now() where id = $1`, [id]);
  const kind = type === "review" ? "review_interaction" : type === "collection" ? "collection_interaction" : type === "discussion" ? "discussion_reply" : "review_interaction";
  if (type === "discussion") {
    // Notify the author plus everyone else who has replied.
    const participants = await sql<{ user_id: string }>(`select distinct user_id from comments where target_type = 'discussion' and target_id = $1 and user_id <> $2`, [id, userId]);
    const ids = new Set([t.ownerId, ...participants.map((p) => p.user_id)]);
    for (const uid of ids) await notify(uid, "discussion_reply", userId, { type: "comment", ...t.meta });
  } else {
    await notify(t.ownerId, kind, userId, { type: "comment", target: type, ...t.meta });
  }
}

export async function deleteComment(user: { id: string; role: string }, commentId: number) {
  const c = await one<{ user_id: string; target_type: string; target_id: number }>(`select user_id, target_type, target_id from comments where id = $1`, [commentId]);
  if (!c) throw notFound();
  if (c.user_id !== user.id && user.role === "user") throw forbidden();
  await sql(`delete from comments where id = $1`, [commentId]);
  const col = c.target_type === "review" ? "reviews:comment_count" : c.target_type === "post" ? "posts:comment_count" : c.target_type === "discussion" ? "discussions:reply_count" : null;
  if (col) {
    const [table, field] = col.split(":");
    await sql(`update ${table} set ${field} = greatest(0, ${field} - 1) where id = $1`, [c.target_id]);
  }
}

/* ───────────── Discussions ───────────── */
export const discussionSchema = z.object({
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().min(1).max(10000),
  hasSpoilers: z.boolean().default(false),
});

export async function createDiscussion(userId: string, gameId: number, d: z.infer<typeof discussionSchema>) {
  if (!(await one(`select 1 from games where id = $1`, [gameId]))) throw notFound();
  await rateLimit(`discussion:${userId}`, 5, 3600);
  const r = await one<{ id: number }>(`insert into discussions (game_id, user_id, title, body, has_spoilers) values ($1,$2,$3,$4,$5) returning id`, [gameId, userId, d.title, d.body, d.hasSpoilers]);
  return r!.id;
}

export async function listDiscussions(opts: { gameId?: number; viewerId: string | null; q?: string; limit?: number }) {
  return sql(
    `select d.id, d.title, left(d.body, 240) as excerpt, d.has_spoilers as "hasSpoilers", d.reply_count as "replyCount", d.status,
            d.created_at as "createdAt", d.last_activity_at as "lastActivityAt", ${USER_SELECT("u")} as author,
            json_build_object('id', g.id, 'slug', g.slug, 'name', g.name, 'image', g.background_image) as game
       from discussions d join users u on u.id = d.user_id join games g on g.id = d.game_id
      where d.status <> 'hidden' and u.status = 'active' and ($2::bigint is null or d.game_id = $2)
        and ($3::text is null or d.title ilike '%' || $3 || '%')
        and ($1::uuid is null or not exists (select 1 from blocks b where (b.blocker_id = $1 and b.blocked_id = d.user_id) or (b.blocker_id = d.user_id and b.blocked_id = $1)))
      order by d.last_activity_at desc limit $4`,
    [opts.viewerId, opts.gameId ?? null, opts.q || null, opts.limit ?? 50],
  );
}

export async function getDiscussion(id: number, viewerId: string | null) {
  const d = await one(
    `select d.id, d.title, d.body, d.has_spoilers as "hasSpoilers", d.reply_count as "replyCount", d.status, d.created_at as "createdAt",
            d.user_id = $2 as mine, ${USER_SELECT("u")} as author,
            json_build_object('id', g.id, 'slug', g.slug, 'name', g.name, 'image', g.background_image) as game
       from discussions d join users u on u.id = d.user_id join games g on g.id = d.game_id where d.id = $1 and d.status <> 'hidden'`,
    [id, viewerId],
  );
  if (!d) throw notFound("Discussion not found.");
  return d;
}

export async function deleteDiscussion(user: { id: string; role: string }, id: number) {
  const d = await one<{ user_id: string }>(`select user_id from discussions where id = $1`, [id]);
  if (!d) throw notFound();
  if (d.user_id !== user.id && user.role === "user") throw forbidden();
  await sql(`delete from discussions where id = $1`, [id]);
  await sql(`delete from comments where target_type = 'discussion' and target_id = $1`, [id]);
}

/* ───────────── Notifications ───────────── */
export async function listNotifications(userId: string, limit = 50) {
  return sql(
    `select n.id, n.kind, n.data, n.read_at as "readAt", n.created_at as "createdAt",
            case when n.actor_id is null then null else ${USER_SELECT("u")} end as actor
       from notifications n left join users u on u.id = n.actor_id
      where n.user_id = $1 order by n.created_at desc limit $2`,
    [userId, limit],
  );
}

export async function unreadCount(userId: string) {
  return (await one<{ n: number }>(`select count(*) as n from notifications where user_id = $1 and read_at is null`, [userId]))?.n ?? 0;
}

export async function markRead(userId: string, ids: number[] | "all") {
  if (ids === "all") await sql(`update notifications set read_at = now() where user_id = $1 and read_at is null`, [userId]);
  else await sql(`update notifications set read_at = now() where user_id = $1 and id = any($2::bigint[])`, [userId, ids]);
}

/* ───────────── Reports ───────────── */
export const reportSchema = z.object({
  targetType: z.enum(["review", "comment", "post", "collection", "discussion", "user"]),
  targetId: z.string().min(1).max(64),
  reason: z.enum(["spam", "harassment", "hate", "spoilers", "sexual", "violence", "misinformation", "other"]),
  details: z.string().max(1000).optional(),
});

export async function createReport(userId: string, r: z.infer<typeof reportSchema>) {
  await rateLimit(`report:${userId}`, 20, 3600);
  const dup = await one(`select 1 from reports where reporter_id = $1 and target_type = $2 and target_id = $3 and status = 'open'`, [userId, r.targetType, r.targetId]);
  if (dup) return;
  await sql(`insert into reports (reporter_id, target_type, target_id, reason, details) values ($1,$2,$3,$4,$5)`, [userId, r.targetType, r.targetId, r.reason, r.details ?? null]);
}
