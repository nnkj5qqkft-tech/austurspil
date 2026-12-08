import { z } from "zod";
import { cardsByIds } from "./catalog";
import { one, sql } from "./db";
import { bad, forbidden, notFound, rateLimit } from "./http";
import { logActivity, notify, USER_SELECT } from "./social-core";

export const reviewSchema = z.object({
  body: z.string().max(20000),
  hasSpoilers: z.boolean().default(false),
  platformId: z.number().int().nullable().optional(),
  playtimeHours: z.number().min(0).max(100000).nullable().optional(),
  recommended: z.boolean().nullable().optional(),
  publish: z.boolean().default(false),
});

const REVIEW_SELECT = `
  r.id, r.game_id as "gameId", r.body, r.status, r.has_spoilers as "hasSpoilers", r.platform_id as "platformId",
  (select name from platforms p where p.id = r.platform_id) as "platformName",
  r.playtime_hours as "playtimeHours", r.recommended, r.helpful_count as "helpfulCount", r.comment_count as "commentCount",
  r.created_at as "createdAt", r.updated_at as "updatedAt", r.published_at as "publishedAt",
  (select score from ratings ra where ra.user_id = r.user_id and ra.game_id = r.game_id) as rating,
  ${USER_SELECT("u")} as author`;

export async function upsertReview(userId: string, gameId: number, input: z.infer<typeof reviewSchema>) {
  const game = await one<{ id: number }>(`select id from games where id = $1`, [gameId]);
  if (!game) throw notFound();
  if (input.publish) {
    if (input.body.trim().length < 20) throw bad("Published reviews need at least 20 characters.");
    await rateLimit(`review:${userId}`, 10, 3600);
  }
  const prev = await one<{ id: number; status: string }>(`select id, status from reviews where user_id = $1 and game_id = $2`, [userId, gameId]);
  if (prev?.status === "hidden") throw forbidden("This review was hidden by a moderator and can't be edited.");
  const status = input.publish ? "published" : prev?.status === "published" ? "published" : "draft";
  const row = await one<{ id: number }>(
    `insert into reviews (user_id, game_id, body, status, has_spoilers, platform_id, playtime_hours, recommended, published_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8, case when $4 = 'published' then now() end)
     on conflict (user_id, game_id) do update set body = excluded.body, status = excluded.status, has_spoilers = excluded.has_spoilers,
       platform_id = excluded.platform_id, playtime_hours = excluded.playtime_hours, recommended = excluded.recommended,
       updated_at = now(), published_at = coalesce(reviews.published_at, excluded.published_at)
     returning id`,
    [userId, gameId, input.body, status, input.hasSpoilers, input.platformId ?? null, input.playtimeHours ?? null, input.recommended ?? null],
  );
  if (status === "published" && prev?.status !== "published") {
    await logActivity(userId, "reviewed", { gameId, reviewId: row!.id });
  }
  return getReview(row!.id, userId);
}

export async function unpublishReview(userId: string, reviewId: number) {
  const r = await one(`update reviews set status = 'draft' where id = $1 and user_id = $2 and status = 'published' returning id`, [reviewId, userId]);
  if (!r) throw notFound();
  await sql(`delete from posts where review_id = $1`, [reviewId]);
}

export async function deleteReview(userId: string, reviewId: number) {
  const r = await one(`delete from reviews where id = $1 and user_id = $2 returning id`, [reviewId, userId]);
  if (!r) throw notFound();
  await sql(`delete from comments where target_type = 'review' and target_id = $1`, [reviewId]);
}

export async function getReview(id: number, viewerId: string | null) {
  const r = await one(
    `select ${REVIEW_SELECT}, (select json_build_object('slug', g.slug, 'name', g.name, 'image', g.background_image) from games g where g.id = r.game_id) as game,
            exists (select 1 from review_votes v where v.review_id = r.id and v.user_id = $2) as "votedHelpful", r.user_id
       from reviews r join users u on u.id = r.user_id where r.id = $1`,
    [id, viewerId],
  );
  if (!r) return null;
  if (r.status !== "published" && r.user_id !== viewerId) return null;
  delete r.user_id;
  return r;
}

export async function myReview(userId: string, gameId: number) {
  return one(`select ${REVIEW_SELECT} from reviews r join users u on u.id = r.user_id where r.user_id = $1 and r.game_id = $2`, [userId, gameId]);
}

export async function gameReviews(gameId: number, viewerId: string | null, sort: string, page: number, size = 10) {
  const order =
    sort === "recent"
      ? `r."publishedAt" desc`
      : sort === "highest"
        ? `r.rating desc nulls last, r."publishedAt" desc`
        : sort === "lowest"
          ? `r.rating asc nulls last, r."publishedAt" desc`
          : `r."helpfulCount" desc, r."publishedAt" desc`;
  const rows = await sql(
    `select * from (
       select ${REVIEW_SELECT}, exists (select 1 from review_votes v where v.review_id = r.id and v.user_id = $2) as "votedHelpful"
         from reviews r join users u on u.id = r.user_id
        where r.game_id = $1 and r.status = 'published' and u.status = 'active'
          and ($2::uuid is null or not exists (select 1 from blocks b where (b.blocker_id = $2 and b.blocked_id = r.user_id) or (b.blocker_id = r.user_id and b.blocked_id = $2)))
     ) r order by ${order} limit $3 offset $4`,
    [gameId, viewerId, size + 1, (page - 1) * size],
  );
  return { results: rows.slice(0, size), page, hasMore: rows.length > size };
}

export async function recentReviews(viewerId: string | null, limit = 12, userId?: string) {
  return sql(
    `select ${REVIEW_SELECT}, (select json_build_object('id', g.id, 'slug', g.slug, 'name', g.name, 'image', g.background_image) from games g where g.id = r.game_id) as game
       from reviews r join users u on u.id = r.user_id
      where r.status = 'published' and u.status = 'active' and ($3::uuid is null or r.user_id = $3)
        and ($1::uuid is null or not exists (select 1 from blocks b where (b.blocker_id = $1 and b.blocked_id = r.user_id) or (b.blocker_id = r.user_id and b.blocked_id = $1)))
      order by r.published_at desc limit $2`,
    [viewerId, limit, userId ?? null],
  );
}

export async function voteHelpful(userId: string, reviewId: number, on: boolean) {
  const r = await one<{ user_id: string; game_id: number }>(`select user_id, game_id from reviews where id = $1 and status = 'published'`, [reviewId]);
  if (!r) throw notFound();
  if (r.user_id === userId) throw bad("You can't vote on your own review.");
  if (on) {
    const ins = await sql(`insert into review_votes (review_id, user_id) values ($1, $2) on conflict do nothing returning review_id`, [reviewId, userId]);
    if (ins.length) {
      await sql(`update reviews set helpful_count = helpful_count + 1 where id = $1`, [reviewId]);
      const g = await one<{ slug: string; name: string }>(`select slug, name from games where id = $1`, [r.game_id]);
      await notify(r.user_id, "review_interaction", userId, { type: "helpful", reviewId, gameSlug: g?.slug, gameName: g?.name });
    }
  } else {
    const del = await sql(`delete from review_votes where review_id = $1 and user_id = $2 returning review_id`, [reviewId, userId]);
    if (del.length) await sql(`update reviews set helpful_count = greatest(0, helpful_count - 1) where id = $1`, [reviewId]);
  }
}

export async function userReviewsWithGames(userId: string, viewerId: string | null) {
  const rows = await sql(
    `select ${REVIEW_SELECT} from reviews r join users u on u.id = r.user_id
      where r.user_id = $1 and (r.status = 'published' or (r.user_id = $2 and r.status = 'draft')) order by r.updated_at desc limit 100`,
    [userId, viewerId],
  );
  const cards = await cardsByIds(rows.map((r) => r.gameId));
  const byId = new Map(cards.map((c) => [c.id, c]));
  return rows.map((r) => ({ ...r, game: byId.get(r.gameId) ?? null }));
}
