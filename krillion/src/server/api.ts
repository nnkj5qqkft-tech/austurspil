import { z } from "zod";
import { HOME_SECTIONS, type HomeSectionKey } from "@/lib/types";
import { TAG_FILTERS } from "@/lib/platforms";
import { createLocalUser } from "./auth";
import * as catalog from "./catalog";
import * as col from "./collections";
import { one, sql } from "./db";
import { bad, body, forbidden, HttpError, notFound } from "./http";
import * as lib from "./library";
import * as prof from "./profiles";
import { hasRawgKey, resized } from "./rawg";
import * as recs from "./recommendations";
import * as rev from "./reviews";
import { int, Router, type AuthedCtx, type Ctx } from "./router";
import * as search from "./search";
import * as social from "./social";
import { canView, NOTIFICATION_KINDS, prefsOf } from "./social-core";
import * as stats from "./stats";

const r = new Router();

/* ═════════════ Auth ═════════════ */
r.get("/auth/me", async ({ user }) => ({ user, rawgConfigured: hasRawgKey() }));
r.open("POST", "/auth/setup", async ({ req }) => {
  const b = await body(req, z.object({ username: z.string().trim().regex(/^[a-zA-Z0-9_]{3,20}$/, "Use 3–20 letters, numbers or underscores.") }));
  await createLocalUser(b.username);
});



/* ═════════════ Catalog ═════════════ */
function parseDiscover(q: URLSearchParams): catalog.DiscoverParams {
  const list = (k: string) => (q.get(k) ? q.get(k)!.split(",").filter(Boolean).slice(0, 20) : undefined);
  const tags = [...(list("modes") ?? []), ...(list("features") ?? [])].filter((t) => TAG_FILTERS.some((f) => f.slug === t));
  const genres = list("genres") ?? [];
  if (q.get("indie") === "1" && !genres.includes("indie")) genres.push("indie");
  return {
    q: q.get("q") || undefined,
    genres: genres.length ? genres : undefined,
    platforms: list("platforms"),
    yearFrom: Number(q.get("from")) || undefined,
    yearTo: Number(q.get("to")) || undefined,
    developer: q.get("developer") || undefined,
    publisher: q.get("publisher") || undefined,
    metacriticMin: Number(q.get("metacritic")) || undefined,
    tags: tags.length ? tags : undefined,
    sort: q.get("sort") || undefined,
    page: Math.min(Number(q.get("page")) || 1, 250),
    pageSize: Math.min(Number(q.get("pageSize")) || 24, 40),
  };
}

r.get("/catalog/filters", async () => {
  const [platforms, genres] = await Promise.all([catalog.platformFilterOptions(), catalog.rawgGenres()]);
  return { platforms, genres, tags: TAG_FILTERS, sorts: catalog.SORTS };
});

r.get("/games", async ({ q }) => catalog.discover(parseDiscover(q)));

r.get("/games/:slug", async ({ params, user }) => {
  const g = await catalog.gameDetail(params.slug);
  let viewer = null;
  if (user) {
    const [entry, rating, review, wish, reminder] = await Promise.all([
      lib.getEntry(user.id, g.id),
      lib.getRating(user.id, g.id),
      rev.myReview(user.id, g.id),
      one(`select notify_release from wishlists where user_id = $1 and game_id = $2`, [user.id, g.id]),
      one(`select 1 from recommendation_dismissals where user_id = $1 and game_id = $2`, [user.id, g.id]),
    ]);
    viewer = { entry, rating, review, wishlisted: Boolean(wish), notifyRelease: wish?.notify_release ?? false, dismissed: Boolean(reminder) };
  }
  return { game: g, viewer };
});

r.get("/games/:slug/media", async ({ params }) => catalog.gameMedia(await catalog.resolveGameId(params.slug)));
r.get("/games/:slug/related", async ({ params }) => catalog.gameRelated(await catalog.resolveGameId(params.slug)));
r.get("/games/:slug/steam", async ({ params }) => ({ steam: await catalog.steamInfo(await catalog.resolveGameId(params.slug)).catch(() => null) }));
r.get("/games/:slug/reviews", async ({ params, q, user }) => {
  const id = await catalog.resolveGameId(params.slug);
  return rev.gameReviews(id, user?.id ?? null, q.get("sort") ?? "helpful", Math.max(1, Number(q.get("page")) || 1));
});
r.get("/games/:slug/discussions", async ({ params, user }) => social.listDiscussions({ gameId: await catalog.resolveGameId(params.slug), viewerId: user?.id ?? null }));
r.authed("POST", "/games/:slug/discussions", async ({ params, user, req }) => ({
  id: await social.createDiscussion(user.id, await catalog.resolveGameId(params.slug), await body(req, social.discussionSchema)),
}));

r.get("/random", async ({ q }) => {
  // A random pick among the 4,000 most-added games on RAWG (optionally filtered by genre/platform).
  const p = parseDiscover(q);
  const page = 1 + Math.floor(Math.random() * 100);
  const res = await catalog.discover({ ...p, sort: "popular", page, pageSize: 40 });
  const pick = res.results[Math.floor(Math.random() * res.results.length)];
  if (!pick) throw notFound("No games match those filters.");
  return { slug: pick.slug };
});

r.get("/compare", async ({ q, user }) => {
  const slugs = (q.get("games") ?? "").split(",").filter(Boolean).slice(0, 4);
  const games = await Promise.all(
    slugs.map(async (s) => {
      const g = await catalog.gameDetail(s);
      const steam = await catalog.steamInfo(g.id).catch(() => null);
      const myRating = user ? (await lib.getRating(user.id, g.id))?.score ?? null : null;
      return { ...g, steam, myRating };
    }),
  );
  return { games };
});

/* ═════════════ Home ═════════════ */
r.get("/home", async ({ user }) => {
  let hero: unknown[] = [];
  const toHero = async (gameId: number, headline: string | null) => {
    const row = await one(`select id, slug, name, released, tba, description, background_image, background_image_additional, metacritic, rawg_rating from games where id = $1`, [gameId]);
    if (!row) return null;
    const card = (await catalog.cardsByIds([gameId]))[0];
    const community = await catalog.communityStats(gameId);
    const trailer = await one(`select url from game_media where game_id = $1 and kind = 'trailer' order by position limit 1`, [gameId]);
    return {
      ...card,
      headline,
      description: row.description ? String(row.description).slice(0, 320) : null,
      backdrop: resized(row.background_image, 1920),
      community: { averageRating: community.averageRating, ratingCount: community.ratingCount },
      trailer: trailer?.url ?? null,
    };
  };
  if (hasRawgKey()) {
    try {
      const t = await catalog.sectionGames("trending", 10);
      const withArt = t.results.filter((g) => g.image).slice(0, 5);
      for (const g of withArt) await catalog.ensureDetails(g.id).catch(() => {});
      hero = (await Promise.all(withArt.map((g) => toHero(g.id, null)))).filter(Boolean);
    } catch {
      hero = [];
    }
  }
  const sections = user
    ? ((await prof.getPrefs(user.id)).homepageSections as { key: string; visible: boolean }[])
    : HOME_SECTIONS.map((s) => ({ key: s.key, visible: true }));
  return { hero, heroSource: "trending", sections, announcements: [], rawgConfigured: hasRawgKey() };
});

r.get("/home/section/:key", async ({ params, user }) => {
  const key = params.key as HomeSectionKey | "popular_week" | "recent_reviews" | "friend_activity" | "community_collections";
  if (key in catalog.SECTION_QUERIES) {
    const res = await catalog.sectionGames(key as keyof typeof catalog.SECTION_QUERIES);
    return { kind: "games", games: res.results, explain: catalog.SECTION_QUERIES[key].explain };
  }
  switch (key) {
    case "continue": {
      if (!user) return { kind: "games", games: [], explain: "Sign in to see games you're playing." };
      const l = await lib.listLibrary(user.id, { status: ["playing", "replaying"], sort: "updated", limit: 20 });
      return { kind: "library", entries: l.entries, explain: "Games marked Playing or Replaying in your library." };
    }
    case "popular_week": {
      const rows = await sql<{ game_id: number; n: number }>(
        `select game_id, count(distinct user_id) as n from (
           select game_id, user_id from user_library where updated_at > now() - interval '7 days'
           union all select game_id, user_id from wishlists where created_at > now() - interval '7 days'
           union all select game_id, user_id from ratings where updated_at > now() - interval '7 days') x
         group by game_id order by n desc limit 20`,
      );
      return { kind: "games", games: await catalog.cardsByIds(rows.map((r) => r.game_id)), explain: "Games Krillion members added, wishlisted or rated most in the last 7 days." };
    }
    case "recommended": {
      if (!user) return { kind: "games", games: [], explain: "Sign in for personal recommendations." };
      const rec = await recs.recommendations(user.id);
      const games = rec.rows.flatMap((r) => r.games).filter((g, i, a) => a.findIndex((x) => x.game.id === g.game.id) === i).slice(0, 20);
      return { kind: "recs", recs: games, explain: "Based on your ratings, library and favourite genres." };
    }
    case "recent_reviews":
      return { kind: "reviews", reviews: await rev.recentReviews(user?.id ?? null, 12), explain: "The latest reviews published on Krillion." };
    case "friend_activity": {
      if (!user) return { kind: "activity", items: [], explain: "Sign in to see what your friends are playing." };
      const f = await social.feed(user.id, "following", undefined, 12);
      return { kind: "activity", items: f.items.filter((i) => i.user.id !== user.id), explain: "Recent activity from people you follow and your friends." };
    }
    case "community_collections":
      return { kind: "collections", collections: await col.listCollections({ viewerId: user?.id ?? null, sort: "popular", limit: 12 }), explain: "Public collections with the most likes." };
  }
  throw notFound("Unknown section.");
});

/* ═════════════ Calendar ═════════════ */
r.get("/calendar", async ({ q, user }) => {
  const from = q.get("from");
  const to = q.get("to");
  if (!from || !to || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw bad("from and to dates are required.");
  const span = (new Date(to).getTime() - new Date(from).getTime()) / 86400000;
  if (span < 0 || span > 120) throw bad("Calendar ranges are limited to 120 days.");
  const wishlistOnly = q.get("wishlist") === "1";
  let games;
  if (wishlistOnly) {
    if (!user) throw new HttpError(401, "Sign in to filter by wishlist.", "UNAUTHENTICATED");
    const rows = await sql<{ game_id: number }>(
      `select w.game_id from wishlists w join games g on g.id = w.game_id where w.user_id = $1 and g.released between $2::date and $3::date`,
      [user.id, from, to],
    );
    games = await catalog.cardsByIds(rows.map((r) => r.game_id));
  } else {
    const base = parseDiscover(q);
    const pages = Math.min(Number(q.get("pages")) || 2, 3);
    const all = [];
    for (let page = 1; page <= pages; page++) {
      const res = await catalog.discover({ ...base, q: undefined, sort: "popular", dates: `${from},${to}`, page, pageSize: 40 });
      all.push(...res.results);
      if (!res.hasMore) break;
    }
    games = all;
  }
  const wish = user ? new Set((await sql<{ game_id: number }>(`select game_id from wishlists where user_id = $1`, [user.id])).map((r) => r.game_id)) : new Set<number>();
  const tba = user
    ? await catalog.cardsByIds(
        (await sql<{ game_id: number }>(`select w.game_id from wishlists w join games g on g.id = w.game_id where w.user_id = $1 and (g.tba or g.released is null)`, [user.id])).map((r) => r.game_id),
      )
    : [];
  const today = new Date().toISOString().slice(0, 10);
  const precision = (g: { released: string | null; tba: boolean }) =>
    g.tba || !g.released ? "tba" : g.released > today && /-12-31$/.test(g.released) ? "estimated" : "listed";
  return {
    releases: games.filter((g) => g.released).map((g) => ({ ...g, wishlisted: wish.has(g.id), precision: precision(g) })),
    unannounced: tba.map((g) => ({ ...g, wishlisted: true, precision: "tba" })),
  };
});

/* ═════════════ Search ═════════════ */
r.get("/search", async ({ q, user }) => search.globalSearch(q.get("q") ?? "", user?.id ?? null));
r.get("/search/suggestions", async ({ user }) => ({
  recent: user ? await search.recentSearches(user.id) : [],
  popular: await search.popularSearches(),
}));
r.authed("DELETE", "/search/recent", async ({ user }) => search.clearRecentSearches(user.id));

/* ═════════════ Me: library ═════════════ */
const gid = (c: Ctx) => int(c.params.gameId, "game");
r.authed("GET", "/me/index", async ({ user }) => lib.libraryIndex(user.id));
r.authed("GET", "/me/library", async ({ user, q }) =>
  lib.listLibrary(user.id, {
    status: q.get("status") ? q.get("status")!.split(",") : undefined,
    q: q.get("q") || undefined,
    platformId: Number(q.get("platform")) || undefined,
    genre: q.get("genre") || undefined,
    favorite: q.get("favorite") === "1",
    sort: (q.get("sort") as lib.LibraryQuery["sort"]) || undefined,
  }),
);
r.authed("GET", "/me/library/facets", async ({ user }) => ({
  platforms: await sql(`select distinct p.id, p.name from user_library l join game_platforms gp on gp.game_id = l.game_id join platforms p on p.id = gp.platform_id where l.user_id = $1 order by p.name`, [user.id]),
  genres: await sql(`select distinct ge.slug, ge.name from user_library l join game_genres gg on gg.game_id = l.game_id join genres ge on ge.id = gg.genre_id where l.user_id = $1 order by ge.name`, [user.id]),
  categories: (await sql<{ c: string }>(`select distinct backlog_category as c from user_library where user_id = $1 and backlog_category is not null order by 1`, [user.id])).map((x) => x.c),
}));
r.authed("PUT", "/me/library/:gameId", async (c) => ({ entry: await lib.upsertEntry(c.user.id, gid(c), await body(c.req, lib.entryPatch)) }));
r.authed("DELETE", "/me/library/:gameId", async (c) => lib.removeEntry(c.user.id, gid(c)));
r.authed("POST", "/me/library/bulk", async (c) => lib.bulkUpdate(c.user.id, await body(c.req, lib.bulkSchema)));
r.authed("GET", "/me/library/export", async ({ user, q }) => {
  const rows = await lib.exportLibrary(user.id);
  const stamp = new Date().toISOString().slice(0, 10);
  if (q.get("format") === "csv") {
    return new Response(lib.toCsv(rows), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="krillion-library-${stamp}.csv"` },
    });
  }
  return new Response(JSON.stringify(rows, null, 2), {
    headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="krillion-library-${stamp}.json"` },
  });
});

r.authed("GET", "/me/wishlist", async ({ user }) => lib.listWishlist(user.id));
r.authed("PUT", "/me/wishlist/:gameId", async (c) => {
  const b = await body(c.req, z.object({ notifyRelease: z.boolean().default(true) }));
  await lib.setWishlist(c.user.id, gid(c), true, b.notifyRelease);
});
r.authed("DELETE", "/me/wishlist/:gameId", async (c) => lib.setWishlist(c.user.id, gid(c), false));

r.authed("PUT", "/me/ratings/:gameId", async (c) => lib.setRating(c.user.id, gid(c), await body(c.req, lib.ratingSchema)));
r.authed("DELETE", "/me/ratings/:gameId", async (c) => lib.clearRating(c.user.id, gid(c)));

r.authed("GET", "/me/sessions", async ({ user, q }) => lib.listPlaySessions(user.id, Number(q.get("gameId")) || undefined));
r.authed("POST", "/me/sessions", async (c) => lib.addPlaySession(c.user.id, await body(c.req, lib.sessionSchema)));
r.authed("DELETE", "/me/sessions/:id", async (c) => lib.deletePlaySession(c.user.id, int(c.params.id)));

r.authed("POST", "/me/backlog/reorder", async (c) => lib.reorderBacklog(c.user.id, (await body(c.req, z.object({ gameIds: z.array(z.number().int()).max(2000) }))).gameIds));
r.authed("GET", "/me/backlog/goal", async ({ user, q }) => lib.getGoal(user.id, monthParam(q.get("month"))));
r.authed("PUT", "/me/backlog/goal", async (c) => {
  const b = await body(c.req, z.object({ month: z.string().optional(), target: z.number().int().min(1).max(100).nullable() }));
  await lib.setGoal(c.user.id, monthParam(b.month ?? null), b.target);
});
r.authed("POST", "/me/backlog/pick", async (c) => lib.pickNext(c.user.id, await body(c.req, lib.pickerSchema)));
r.authed("GET", "/me/backlog/upcoming", async ({ user }) => {
  const rows = await sql<{ game_id: number }>(
    `select w.game_id from wishlists w join games g on g.id = w.game_id where w.user_id = $1 and (g.released > current_date or g.tba or g.released is null) order by g.released nulls last limit 30`,
    [user.id],
  );
  return catalog.cardsByIds(rows.map((r) => r.game_id));
});

function monthParam(m: string | null) {
  if (m && /^\d{4}-\d{2}$/.test(m)) return `${m}-01`;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

/* ═════════════ Me: reviews, stats, recs ═════════════ */
r.authed("PUT", "/me/reviews/:gameId", async (c) => ({ review: await rev.upsertReview(c.user.id, gid(c), await body(c.req, rev.reviewSchema)) }));
r.authed("GET", "/me/reviews", async ({ user }) => rev.userReviewsWithGames(user.id, user.id));
r.authed("GET", "/me/stats", async ({ user, q }) => stats.userStats(user.id, Number(q.get("year")) || undefined));
r.authed("GET", "/me/recap/:year", async (c) => stats.yearRecap(c.user.id, int(c.params.year, "year")));
r.authed("GET", "/me/recommendations", async ({ user }) => recs.recommendations(user.id));
r.authed("GET", "/me/recommendations/dismissed", async ({ user }) => recs.listDismissed(user.id));
r.authed("PUT", "/me/recommendations/dismissed/:gameId", async (c) => recs.dismiss(c.user.id, gid(c), true));
r.authed("DELETE", "/me/recommendations/dismissed/:gameId", async (c) => recs.dismiss(c.user.id, gid(c), false));

/* ═════════════ Me: account ═════════════ */
r.authed("GET", "/me/prefs", async ({ user }) => ({ prefs: await prof.getPrefs(user.id), notificationKinds: NOTIFICATION_KINDS }));
r.authed("PATCH", "/me/prefs", async (c) => prof.updatePrefs(c.user.id, await body(c.req, prof.prefsSchema)));
r.authed("GET", "/me/profile", async ({ user }) => {
  const p = await one(`select display_name as "displayName", bio, avatar_url as "avatarUrl", banner_url as "bannerUrl", accent_color as "accentColor", profile_theme as "profileTheme", favorite_game_ids as "favoriteGameIds" from user_profiles where user_id = $1`, [user.id]);
  return { ...p, favoriteGames: await catalog.cardsByIds(p?.favoriteGameIds ?? []) };
});
r.authed("PATCH", "/me/profile", async (c) => prof.updateProfile(c.user.id, await body(c.req, prof.profileSchema)));
r.authed("PATCH", "/me/account", async (c) => {
  const b = await body(c.req, z.object({ username: z.string() }));
  await prof.changeUsername(c.user.id, b.username.trim());
});
r.authed("GET", "/me/export", async ({ user }) =>
  new Response(JSON.stringify(await prof.exportAllData(user.id), null, 2), {
    headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="krillion-data-${new Date().toISOString().slice(0, 10)}.json"` },
  }),
);
r.authed("POST", "/me/onboarding", async ({ user }) => prof.completeOnboarding(user.id));
r.authed("GET", "/me/collections", async ({ user }) => col.myEditableCollections(user.id));
r.authed("GET", "/me/bookmarks", async ({ user }) => col.listCollections({ viewerId: user.id, bookmarkedBy: user.id }));

/* ═════════════ Reviews ═════════════ */
r.get("/reviews", async ({ user, q }) => rev.recentReviews(user?.id ?? null, Math.min(Number(q.get("limit")) || 30, 60)));
r.get("/reviews/:id", async ({ params, user }) => {
  const x = await rev.getReview(int(params.id), user?.id ?? null);
  if (!x) throw notFound("Review not found.");
  return x;
});
r.authed("DELETE", "/reviews/:id", async (c) => rev.deleteReview(c.user.id, int(c.params.id)));
r.authed("POST", "/reviews/:id/unpublish", async (c) => rev.unpublishReview(c.user.id, int(c.params.id)));
r.authed("PUT", "/reviews/:id/vote", async (c) => rev.voteHelpful(c.user.id, int(c.params.id), true));
r.authed("DELETE", "/reviews/:id/vote", async (c) => rev.voteHelpful(c.user.id, int(c.params.id), false));

/* ═════════════ Collections ═════════════ */
r.get("/collections", async ({ user, q }) => col.listCollections({ viewerId: user?.id ?? null, sort: q.get("sort") === "recent" ? "recent" : "popular", q: q.get("q") || undefined }));
r.authed("POST", "/collections", async (c) => ({ id: await col.createCollection(c.user.id, await body(c.req, col.collectionSchema)) }));
r.get("/collections/shared/:token", async ({ params }) => {
  const id = await col.collectionIdByToken(params.token);
  if (!id) throw notFound("Collection not found.");
  return { id };
});
r.get("/collections/:id", async ({ params, user, q }) => col.getCollection(int(params.id), user?.id ?? null, q.get("token")));
r.authed("PATCH", "/collections/:id", async (c) => col.updateCollection(c.user.id, int(c.params.id), await body(c.req, col.collectionSchema.partial())));
r.authed("DELETE", "/collections/:id", async (c) => col.deleteCollection(c.user.id, int(c.params.id)));
r.authed("POST", "/collections/:id/items", async (c) => {
  const b = await body(c.req, z.object({ gameId: z.number().int(), note: z.string().max(500).optional() }));
  await col.addItem(c.user.id, int(c.params.id), b.gameId, b.note);
});
r.authed("PATCH", "/collections/:id/items", async (c) => col.reorderItems(c.user.id, int(c.params.id), (await body(c.req, z.object({ gameIds: z.array(z.number().int()).max(500) }))).gameIds));
r.authed("PATCH", "/collections/:id/items/:gameId", async (c) => col.updateItemNote(c.user.id, int(c.params.id), gid(c), (await body(c.req, z.object({ note: z.string().max(500).nullable() }))).note));
r.authed("DELETE", "/collections/:id/items/:gameId", async (c) => col.removeItem(c.user.id, int(c.params.id), gid(c)));
r.authed("PUT", "/collections/:id/like", async (c) => col.toggleCollectionLike(c.user.id, int(c.params.id), true));
r.authed("DELETE", "/collections/:id/like", async (c) => col.toggleCollectionLike(c.user.id, int(c.params.id), false));
r.authed("PUT", "/collections/:id/bookmark", async (c) => col.toggleBookmark(c.user.id, int(c.params.id), true));
r.authed("DELETE", "/collections/:id/bookmark", async (c) => col.toggleBookmark(c.user.id, int(c.params.id), false));
r.authed("POST", "/collections/:id/collaborators", async (c) => col.inviteCollaborator(c.user.id, int(c.params.id), (await body(c.req, z.object({ username: z.string().min(1) }))).username));
r.authed("POST", "/collections/:id/invite", async (c) => col.respondInvite(c.user.id, int(c.params.id), (await body(c.req, z.object({ accept: z.boolean() }))).accept));
r.authed("DELETE", "/collections/:id/collaborators/:userId", async (c) => col.removeCollaborator(c.user.id, int(c.params.id), c.params.userId));

/* ═════════════ Users & social ═════════════ */
async function target(c: Ctx) {
  const u = await social.userByUsername(c.params.username);
  if (!u || u.status !== "active") throw notFound("User not found.");
  return u;
}

r.get("/users/:username", async (c) => prof.getProfile(c.params.username, c.user?.id ?? null));
r.get("/users/:username/activity", async (c) => {
  const u = await target(c);
  if (!c.user) {
    const prefs = await prefsOf(u.id);
    if (prefs.activity_visibility !== "public") return { items: [], nextCursor: null, restricted: true };
    const viewer = "00000000-0000-0000-0000-000000000000";
    return social.feed(viewer, "everyone", c.q.get("before") ?? undefined, 20, u.id);
  }
  return social.feed(c.user.id, "everyone", c.q.get("before") ?? undefined, 20, u.id);
});
r.get("/users/:username/library", async (c) => {
  const u = await target(c);
  const prefs = await prefsOf(u.id);
  if (!(await canView(c.user?.id ?? null, u.id, prefs.library_visibility))) throw forbidden("This library is private.");
  const l = await lib.listLibrary(u.id, { status: c.q.get("status") ? c.q.get("status")!.split(",") : undefined, sort: "updated", limit: 300 });
  return { entries: l.entries.map((e) => ({ ...e, notes: null })), counts: l.counts };
});
r.get("/users/:username/reviews", async (c) => {
  const u = await target(c);
  return rev.userReviewsWithGames(u.id, c.user?.id ?? null);
});
r.get("/users/:username/collections", async (c) => {
  const u = await target(c);
  return col.listCollections({ ownerId: u.id, viewerId: c.user?.id ?? null });
});
r.get("/users/:username/stats", async (c) => {
  const u = await target(c);
  const prefs = await prefsOf(u.id);
  if (!(await canView(c.user?.id ?? null, u.id, prefs.stats_visibility))) throw forbidden("These statistics are private.");
  return stats.userStats(u.id);
});
r.get("/users/:username/recap/:year", async (c) => {
  const u = await target(c);
  const prefs = await prefsOf(u.id);
  if (!(await canView(c.user?.id ?? null, u.id, prefs.stats_visibility))) throw forbidden("This recap is private.");
  return { user: { username: u.username }, recap: await stats.yearRecap(u.id, int(c.params.year, "year")) };
});
const rel = (fn: (me: string, them: string, on: boolean) => Promise<unknown>, on: boolean) => async (c: AuthedCtx) => {
  const u = await target(c);
  await fn(c.user.id, u.id, on);
};
r.authed("PUT", "/users/:username/follow", rel(social.follow, true));
r.authed("DELETE", "/users/:username/follow", rel(social.follow, false));
r.authed("PUT", "/users/:username/block", rel(social.block, true));
r.authed("DELETE", "/users/:username/block", rel(social.block, false));
r.authed("PUT", "/users/:username/mute", rel(social.mute, true));
r.authed("DELETE", "/users/:username/mute", rel(social.mute, false));
r.authed("POST", "/users/:username/friend", async (c) => social.sendFriendRequest(c.user.id, (await target(c)).id));
r.authed("DELETE", "/users/:username/friend", async (c) => {
  const u = await target(c);
  await social.unfriend(c.user.id, u.id);
  await social.cancelFriendRequest(c.user.id, u.id);
});

r.authed("GET", "/friends", async ({ user }) => social.friendsOverview(user.id));
r.authed("GET", "/friends/suggested", async ({ user }) => social.suggestedUsers(user.id));
r.authed("POST", "/friends/requests/:id", async (c) => social.respondFriendRequest(c.user.id, int(c.params.id), (await body(c.req, z.object({ accept: z.boolean() }))).accept));

r.authed("GET", "/feed", async ({ user, q }) => social.feed(user.id, (q.get("scope") as "following" | "everyone" | "me") ?? "following", q.get("before") ?? undefined));
r.authed("POST", "/posts", async (c) => {
  const b = await body(c.req, z.object({ body: z.string().trim().min(1).max(1000), gameId: z.number().int().optional() }));
  await social.createTextPost(c.user.id, b.body, b.gameId);
});
r.authed("DELETE", "/posts/:id", async (c) => social.deletePost(c.user.id, int(c.params.id)));
r.authed("PUT", "/posts/:id/like", async (c) => social.likePost(c.user.id, int(c.params.id), true));
r.authed("DELETE", "/posts/:id/like", async (c) => social.likePost(c.user.id, int(c.params.id), false));

const targetType = z.enum(social.commentTargets);
r.get("/comments", async ({ q, user }) => social.listComments(targetType.parse(q.get("type")), int(q.get("id")), user?.id ?? null));
r.authed("POST", "/comments", async (c) => {
  const b = await body(c.req, z.object({ type: targetType, id: z.number().int(), body: z.string().trim().min(1).max(4000) }));
  await social.addComment(c.user.id, b.type, b.id, b.body);
});
r.authed("DELETE", "/comments/:id", async (c) => social.deleteComment(c.user, int(c.params.id)));

r.get("/discussions", async ({ user, q }) => social.listDiscussions({ viewerId: user?.id ?? null, q: q.get("q") || undefined }));
r.get("/discussions/:id", async ({ params, user }) => social.getDiscussion(int(params.id), user?.id ?? null));
r.authed("DELETE", "/discussions/:id", async (c) => social.deleteDiscussion(c.user, int(c.params.id)));

r.authed("GET", "/notifications", async ({ user }) => {
  await lib.processReleaseReminders(user.id);
  return { items: await social.listNotifications(user.id), unread: await social.unreadCount(user.id) };
});
r.authed("GET", "/notifications/count", async ({ user }) => ({ unread: await social.unreadCount(user.id) }));
r.authed("POST", "/notifications/read", async (c) => {
  const b = await body(c.req, z.object({ ids: z.union([z.literal("all"), z.array(z.number().int()).max(200)]) }));
  await social.markRead(c.user.id, b.ids);
});

export const router = r;
