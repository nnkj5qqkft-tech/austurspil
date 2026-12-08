import { z } from "zod";
import { cardsByIds } from "./catalog";
import { one, sql, type Row } from "./db";
import { bad, forbidden, notFound, rateLimit } from "./http";
import { areFriends, isBlockedEitherWay, logActivity, notify, USER_SELECT } from "./social-core";

const shareToken = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(16).padStart(2, "0")).join("");

export const collectionSchema = z.object({
  title: z.string().trim().min(1).max(80),
  description: z.string().max(1000).default(""),
  ranked: z.boolean().default(false),
  visibility: z.enum(["public", "unlisted", "private"]).default("public"),
  coverGameId: z.number().int().nullable().optional(),
});

const COLLECTION_SELECT = `
  c.id, c.title, c.description, c.ranked, c.visibility, c.share_token as "shareToken", c.like_count as "likeCount",
  c.cover_game_id as "coverGameId", c.created_at as "createdAt", c.updated_at as "updatedAt", c.user_id as "ownerId",
  ${USER_SELECT("u")} as owner,
  (select count(*) from collection_items ci where ci.collection_id = c.id) as "itemCount",
  coalesce((select g.background_image from games g where g.id = c.cover_game_id),
           (select g.background_image from collection_items ci join games g on g.id = ci.game_id where ci.collection_id = c.id order by ci.position limit 1)) as cover,
  coalesce((select json_agg(x.bg) from (select g.background_image as bg from collection_items ci join games g on g.id = ci.game_id where ci.collection_id = c.id order by ci.position limit 4) x), '[]'::json) as previews`;

async function role(collectionId: number, userId: string | null) {
  const c = await one<{ user_id: string; visibility: string; status: string }>(`select user_id, visibility, status from collections where id = $1`, [collectionId]);
  if (!c) throw notFound("Collection not found.");
  const isOwner = c.user_id === userId;
  const isEditor = isOwner || (userId ? Boolean(await one(`select 1 from collection_collaborators where collection_id = $1 and user_id = $2 and status = 'accepted'`, [collectionId, userId])) : false);
  return { ...c, isOwner, isEditor };
}

export async function createCollection(userId: string, input: z.infer<typeof collectionSchema>) {
  await rateLimit(`collection:${userId}`, 30, 3600);
  const row = await one<{ id: number }>(
    `insert into collections (user_id, title, description, ranked, visibility, cover_game_id, share_token) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [userId, input.title, input.description, input.ranked, input.visibility, input.coverGameId ?? null, shareToken()],
  );
  if (input.visibility === "public") await logActivity(userId, "collection", { collectionId: row!.id, data: { action: "created" } });
  return row!.id;
}

export async function updateCollection(userId: string, id: number, input: Partial<z.infer<typeof collectionSchema>>) {
  const r = await role(id, userId);
  if (!r.isOwner) throw forbidden();
  const map: Record<string, string> = { title: "title", description: "description", ranked: "ranked", visibility: "visibility", coverGameId: "cover_game_id" };
  const keys = Object.keys(input).filter((k) => k in map && (input as Record<string, unknown>)[k] !== undefined);
  if (!keys.length) return;
  await sql(`update collections set ${keys.map((k, i) => `${map[k]} = $${i + 2}`).join(", ")}, updated_at = now() where id = $1`, [
    id,
    ...keys.map((k) => (input as Record<string, unknown>)[k]),
  ]);
}

export async function deleteCollection(userId: string, id: number) {
  const r = await role(id, userId);
  if (!r.isOwner) throw forbidden();
  await sql(`delete from collections where id = $1`, [id]);
  await sql(`delete from comments where target_type = 'collection' and target_id = $1`, [id]);
  await sql(`delete from likes where target_type = 'collection' and target_id = $1`, [id]);
}

/** Visibility: public → anyone; unlisted → anyone with the share token (or owner/collaborators); private → owner/collaborators. */
export async function getCollection(id: number, viewerId: string | null, token?: string | null): Promise<Row> {
  const c = await one(`select ${COLLECTION_SELECT}, c.status from collections c join users u on u.id = c.user_id where c.id = $1`, [id]);
  if (!c) throw notFound("Collection not found.");
  const r = await role(id, viewerId);
  if (!r.isEditor) {
    if (c.status === "hidden") throw notFound("Collection not found.");
    if (viewerId && (await isBlockedEitherWay(viewerId, c.ownerId))) throw notFound("Collection not found.");
    if (c.visibility === "private") throw notFound("Collection not found.");
    if (c.visibility === "unlisted" && token !== c.shareToken) throw notFound("Collection not found.");
  }
  if (!r.isOwner) delete c.shareToken;
  const items = await sql<{ game_id: number; position: number; note: string | null }>(
    `select game_id, position, note from collection_items where collection_id = $1 order by position`,
    [id],
  );
  const cards = await cardsByIds(items.map((i) => i.game_id));
  const byId = new Map(cards.map((x) => [x.id, x]));
  const collaborators = await sql(
    `select ${USER_SELECT("u")} as user, cc.status from collection_collaborators cc join users u on u.id = cc.user_id where cc.collection_id = $1`,
    [id],
  );
  const viewerState = viewerId
    ? await one(
        `select exists (select 1 from likes where user_id = $1 and target_type = 'collection' and target_id = $2) as liked,
                exists (select 1 from collection_bookmarks where user_id = $1 and collection_id = $2) as bookmarked,
                (select status from collection_collaborators where user_id = $1 and collection_id = $2) as "inviteStatus"`,
        [viewerId, id],
      )
    : { liked: false, bookmarked: false, inviteStatus: null };
  return {
    ...c,
    isOwner: r.isOwner,
    canEdit: r.isEditor,
    items: items.map((i) => ({ position: i.position, note: i.note, game: byId.get(i.game_id) })).filter((i) => i.game),
    collaborators: r.isEditor ? collaborators : collaborators.filter((x) => x.status === "accepted"),
    viewer: viewerState,
  };
}

export async function listCollections(opts: { ownerId?: string; viewerId: string | null; sort?: "popular" | "recent"; q?: string; bookmarkedBy?: string; limit?: number }) {
  const where: string[] = [`c.status = 'active'`];
  const args: unknown[] = [opts.viewerId];
  if (opts.ownerId) {
    args.push(opts.ownerId);
    const own = opts.ownerId === opts.viewerId;
    where.push(
      own
        ? `(c.user_id = $${args.length} or exists (select 1 from collection_collaborators cc where cc.collection_id = c.id and cc.user_id = $${args.length} and cc.status = 'accepted'))`
        : `c.user_id = $${args.length} and c.visibility = 'public'`,
    );
  } else if (opts.bookmarkedBy) {
    args.push(opts.bookmarkedBy);
    where.push(`exists (select 1 from collection_bookmarks b where b.collection_id = c.id and b.user_id = $${args.length})`);
    where.push(`(c.visibility <> 'private' or c.user_id = $1)`);
  } else {
    where.push(`c.visibility = 'public'`);
  }
  if (opts.q) {
    args.push(opts.q);
    where.push(`(c.title ilike '%' || $${args.length} || '%' or similarity(c.title, $${args.length}) > 0.3)`);
  }
  where.push(`($1::uuid is null or not exists (select 1 from blocks b where (b.blocker_id = $1 and b.blocked_id = c.user_id) or (b.blocker_id = c.user_id and b.blocked_id = $1)))`);
  args.push(opts.limit ?? 48);
  const order = opts.sort === "popular" ? "c.like_count desc, c.updated_at desc" : "c.updated_at desc";
  return sql(`select ${COLLECTION_SELECT} from collections c join users u on u.id = c.user_id where ${where.join(" and ")} order by ${order} limit $${args.length}`, args);
}

export async function addItem(userId: string, collectionId: number, gameId: number, note?: string) {
  const r = await role(collectionId, userId);
  if (!r.isEditor) throw forbidden();
  const n = await one<{ n: number }>(`select count(*) as n from collection_items where collection_id = $1`, [collectionId]);
  if ((n?.n ?? 0) >= 500) throw bad("Collections can hold up to 500 games.");
  if (!(await one(`select 1 from games where id = $1`, [gameId]))) throw notFound();
  await sql(
    `insert into collection_items (collection_id, game_id, position, note, added_by)
     values ($1, $2, (select coalesce(max(position), 0) + 1 from collection_items where collection_id = $1), $3, $4)
     on conflict (collection_id, game_id) do nothing`,
    [collectionId, gameId, note ?? null, userId],
  );
  await sql(`update collections set updated_at = now() where id = $1`, [collectionId]);
}

export async function removeItem(userId: string, collectionId: number, gameId: number) {
  const r = await role(collectionId, userId);
  if (!r.isEditor) throw forbidden();
  await sql(`delete from collection_items where collection_id = $1 and game_id = $2`, [collectionId, gameId]);
}

export async function updateItemNote(userId: string, collectionId: number, gameId: number, note: string | null) {
  const r = await role(collectionId, userId);
  if (!r.isEditor) throw forbidden();
  await sql(`update collection_items set note = $3 where collection_id = $1 and game_id = $2`, [collectionId, gameId, note]);
}

export async function reorderItems(userId: string, collectionId: number, gameIds: number[]) {
  const r = await role(collectionId, userId);
  if (!r.isEditor) throw forbidden();
  await sql(
    `update collection_items ci set position = x.pos from unnest($2::bigint[]) with ordinality as x(game_id, pos)
      where ci.collection_id = $1 and ci.game_id = x.game_id`,
    [collectionId, gameIds],
  );
  await sql(`update collections set updated_at = now() where id = $1`, [collectionId]);
}

export async function toggleCollectionLike(userId: string, collectionId: number, on: boolean) {
  const c = await getCollection(collectionId, userId).catch(() => null);
  if (!c) throw notFound();
  if (on) {
    const ins = await sql(`insert into likes (user_id, target_type, target_id) values ($1, 'collection', $2) on conflict do nothing returning 1`, [userId, collectionId]);
    if (ins.length) {
      await sql(`update collections set like_count = like_count + 1 where id = $1`, [collectionId]);
      await notify(c.ownerId, "collection_interaction", userId, { type: "like", collectionId, title: c.title });
    }
  } else {
    const del = await sql(`delete from likes where user_id = $1 and target_type = 'collection' and target_id = $2 returning 1`, [userId, collectionId]);
    if (del.length) await sql(`update collections set like_count = greatest(0, like_count - 1) where id = $1`, [collectionId]);
  }
}

export async function toggleBookmark(userId: string, collectionId: number, on: boolean) {
  const c = await getCollection(collectionId, userId).catch(() => null);
  if (!c) throw notFound();
  if (on) await sql(`insert into collection_bookmarks (user_id, collection_id) values ($1, $2) on conflict do nothing`, [userId, collectionId]);
  else await sql(`delete from collection_bookmarks where user_id = $1 and collection_id = $2`, [userId, collectionId]);
}

/** Collaborators must be friends of the owner (the "approved friends" rule). */
export async function inviteCollaborator(userId: string, collectionId: number, username: string) {
  const r = await role(collectionId, userId);
  if (!r.isOwner) throw forbidden();
  const u = await one<{ id: string }>(`select id from users where lower(username) = lower($1) and status = 'active'`, [username]);
  if (!u) throw notFound("No user with that username.");
  if (u.id === userId) throw bad("You already own this collection.");
  if (!(await areFriends(userId, u.id))) throw bad("You can only invite friends to collaborate.");
  await sql(`insert into collection_collaborators (collection_id, user_id) values ($1, $2) on conflict do nothing`, [collectionId, u.id]);
  const c = await one<{ title: string }>(`select title from collections where id = $1`, [collectionId]);
  await notify(u.id, "collection_interaction", userId, { type: "invite", collectionId, title: c?.title });
}

export async function respondInvite(userId: string, collectionId: number, accept: boolean) {
  if (accept) {
    const r = await sql(`update collection_collaborators set status = 'accepted' where collection_id = $1 and user_id = $2 returning 1`, [collectionId, userId]);
    if (!r.length) throw notFound();
  } else {
    await sql(`delete from collection_collaborators where collection_id = $1 and user_id = $2`, [collectionId, userId]);
  }
}

export async function removeCollaborator(userId: string, collectionId: number, targetId: string) {
  const r = await role(collectionId, userId);
  if (!r.isOwner && targetId !== userId) throw forbidden();
  await sql(`delete from collection_collaborators where collection_id = $1 and user_id = $2`, [collectionId, targetId]);
}

export async function collectionIdByToken(token: string) {
  return (await one<{ id: number }>(`select id from collections where share_token = $1`, [token]))?.id ?? null;
}

export async function myEditableCollections(userId: string) {
  return sql(
    `select c.id, c.title, c.ranked, (select count(*) from collection_items ci where ci.collection_id = c.id) as "itemCount",
            coalesce((select json_agg(ci.game_id) from collection_items ci where ci.collection_id = c.id), '[]'::json) as "gameIds"
       from collections c
      where c.user_id = $1 or exists (select 1 from collection_collaborators cc where cc.collection_id = c.id and cc.user_id = $1 and cc.status = 'accepted')
      order by c.updated_at desc`,
    [userId],
  );
}
