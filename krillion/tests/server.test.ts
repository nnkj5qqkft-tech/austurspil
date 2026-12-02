/**
 * Integration tests for the server data layer, run against an in-memory PostgreSQL (PGlite)
 * with the real migrations. Game rows here are test fixtures only — the app itself never
 * inserts games that didn't come from RAWG.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

process.env.PGLITE_DIR = "memory://";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set() {}, delete() {} }) }));

const { sql, one } = await import("@/server/db");
const auth = await import("@/server/auth");
const lib = await import("@/server/library");
const rev = await import("@/server/reviews");
const col = await import("@/server/collections");
const social = await import("@/server/social");
const core = await import("@/server/social-core");
const stats = await import("@/server/stats");
const catalog = await import("@/server/catalog");
const http = await import("@/server/http");
const search = await import("@/server/search");

let alice: string, bob: string, carol: string;
let g1: number, g2: number, g3: number;

async function user(name: string) {
  const u = await one<{ id: string }>(`insert into users (email, username, password_hash) values ($1, $2, $3) returning id`, [`${name}@example.test`, name, await auth.hashPassword("correct horse battery")]);
  await sql(`insert into user_profiles (user_id, display_name) values ($1, $2)`, [u!.id, name]);
  await sql(`insert into user_preferences (user_id) values ($1)`, [u!.id]);
  return u!.id;
}

async function game(rawgId: number, name: string, genre: number, playtime: number | null, released = "2020-05-01") {
  const g = await one<{ id: number }>(
    `insert into games (rawg_id, slug, name, released, playtime_hours, metacritic) values ($1, $2, $3, $4, $5, 85) returning id`,
    [rawgId, name.toLowerCase().replace(/\W+/g, "-"), name, released, playtime],
  );
  await sql(`insert into game_genres values ($1, $2)`, [g!.id, genre]);
  await sql(`insert into game_platforms (game_id, platform_id) values ($1, 4)`, [g!.id]);
  return g!.id;
}

beforeAll(async () => {
  await sql(`insert into platforms (id, slug, name, parent) values (4, 'pc', 'PC', 'pc'), (187, 'playstation5', 'PlayStation 5', 'playstation')`);
  await sql(`insert into genres (id, slug, name) values (4, 'action', 'Action'), (5, 'role-playing-games-rpg', 'RPG')`);
  alice = await user("alice");
  bob = await user("bob");
  carol = await user("carol");
  g1 = await game(9001, "Fixture Quest", 5, 40);
  g2 = await game(9002, "Fixture Racer", 4, 8);
  g3 = await game(9003, "Fixture Saga", 5, null);
});

describe("auth", () => {
  it("hashes and verifies passwords", async () => {
    const h = await auth.hashPassword("hunter2hunter2");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await auth.verifyPassword("hunter2hunter2", h)).toBe(true);
    expect(await auth.verifyPassword("wrong-password", h)).toBe(false);
  });
});

describe("library", () => {
  it("fills start date when playing and completion details when completed", async () => {
    const e1 = await lib.upsertEntry(alice, g1, { status: "playing", platformId: 4 });
    expect(e1!.startedAt).toBe(new Date().toISOString().slice(0, 10));
    const e2 = await lib.upsertEntry(alice, g1, { status: "completed", hoursPlayed: 42.5 });
    expect(e2!.completedAt).toBe(new Date().toISOString().slice(0, 10));
    expect(e2!.playthroughs).toBe(1);
    expect(e2!.hoursPlayed).toBe(42.5);
    expect(e2!.game.name).toBe("Fixture Quest");
    const row = await one<{ id: number }>(`select id from user_library where user_id = $1 and game_id = $2`, [alice, g1]);
    expect(e2!.id).toBe(row!.id); // entry id, not the game id
  });

  it("records activity and a first-completion milestone notification", async () => {
    const posts = await sql(`select kind, data from posts where user_id = $1 order by id`, [alice]);
    expect(posts.some((p) => p.kind === "status" && p.data.status === "completed")).toBe(true);
    expect(posts.some((p) => p.kind === "milestone")).toBe(true);
    const n = await sql(`select kind from notifications where user_id = $1`, [alice]);
    expect(n.map((x) => x.kind)).toContain("milestone");
  });

  it("rejects completion before start and unknown games", async () => {
    await expect(lib.upsertEntry(alice, g2, { status: "playing", startedAt: "2024-05-10", completedAt: "2024-05-01" })).rejects.toThrow(/before the start/);
    await expect(lib.upsertEntry(alice, 999999, { status: "playing" })).rejects.toThrow(/catalog/);
  });

  it("supports filtering, bulk edits and export", async () => {
    await lib.upsertEntry(alice, g2, { status: "want" });
    await lib.upsertEntry(alice, g3, { status: "want" });
    const backlog = await lib.listLibrary(alice, { status: ["want"] });
    expect(backlog.entries.map((e) => e.gameId).sort()).toEqual([g2, g3].sort());
    expect(backlog.counts.completed).toBe(1);
    const r = await lib.bulkUpdate(alice, { gameIds: [g2, g3], action: "set", patch: { priority: "high" } });
    expect(r.updated).toBe(2);
    const rows = await lib.exportLibrary(alice);
    expect(rows).toHaveLength(3);
    const csv = lib.toCsv(rows);
    expect(csv.split("\n")[0]).toContain("game,slug,released,status");
  });

  it("guards CSV exports against formula injection", () => {
    const csv = lib.toCsv([{ note: "=HYPERLINK(\"x\")", plain: "a,b" }]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain(`"a,b"`);
  });

  it("picks a backlog game within the time budget", async () => {
    const r = await lib.pickNext(alice, { maxHours: 10 });
    expect(r.candidates).toBe(1);
    expect(r.pick?.gameId).toBe(g2);
    const none = await lib.pickNext(alice, { maxHours: 10, exclude: [g2] });
    expect(none.pick).toBeNull();
  });

  it("adds play sessions to hours played and removes them again", async () => {
    await lib.addPlaySession(alice, { gameId: g2, playedOn: new Date().toISOString().slice(0, 10), minutes: 90 });
    expect((await lib.getEntry(alice, g2))!.hoursPlayed).toBe(1.5);
    const [s] = await lib.listPlaySessions(alice, g2);
    await lib.deletePlaySession(alice, s.id);
    expect((await lib.getEntry(alice, g2))!.hoursPlayed).toBe(0);
    await expect(lib.deletePlaySession(bob, s.id)).rejects.toThrow();
  });

  it("builds the per-card index from library, wishlist and ratings", async () => {
    await lib.setWishlist(alice, g3, true);
    await lib.setRating(alice, g1, { score: 9.5 });
    const idx = await lib.libraryIndex(alice);
    expect(idx[g1]).toMatchObject({ status: "completed", rating: 9.5 });
    expect(idx[g3]).toMatchObject({ status: "want", wishlisted: true });
  });
});

describe("ratings", () => {
  it("only accepts 1–10 in half-point steps", () => {
    expect(lib.ratingSchema.safeParse({ score: 7.5 }).success).toBe(true);
    expect(lib.ratingSchema.safeParse({ score: 7.3 }).success).toBe(false);
    expect(lib.ratingSchema.safeParse({ score: 0.5 }).success).toBe(false);
    expect(lib.ratingSchema.safeParse({ score: 10.5 }).success).toBe(false);
  });

  it("computes the community average and distribution from real ratings", async () => {
    await lib.setRating(bob, g1, { score: 6, story: 8 });
    const c = await catalog.communityStats(g1);
    expect(c.averageRating).toBe(7.8); // (9.5 + 6) / 2 = 7.75 → 7.8
    expect(c.ratingCount).toBe(2);
    expect(c.distribution.find((d) => d.score === 10)!.count).toBe(1);
    expect(c.distribution.find((d) => d.score === 6)!.count).toBe(1);
  });
});

describe("reviews", () => {
  it("keeps drafts private and requires length to publish", async () => {
    await expect(rev.upsertReview(bob, g1, { body: "too short", hasSpoilers: false, publish: true })).rejects.toThrow(/20 characters/);
    const draft = await rev.upsertReview(bob, g1, { body: "Draft thoughts", hasSpoilers: false, publish: false });
    expect(draft!.status).toBe("draft");
    expect(await rev.getReview(draft!.id, alice)).toBeNull();
    const pub = await rev.upsertReview(bob, g1, { body: "A thoughtful review with ||a spoiler|| inside it.", hasSpoilers: true, recommended: true, publish: true });
    expect(pub!.status).toBe("published");
    expect((await rev.gameReviews(g1, alice, "helpful", 1)).results).toHaveLength(1);
  });

  it("counts helpful votes once, never on your own review, and notifies the author", async () => {
    const r = (await rev.myReview(bob, g1))!;
    await expect(rev.voteHelpful(bob, r.id, true)).rejects.toThrow(/own review/);
    await rev.voteHelpful(alice, r.id, true);
    await rev.voteHelpful(alice, r.id, true);
    expect((await rev.getReview(r.id, alice))!.helpfulCount).toBe(1);
    const n = await sql(`select kind from notifications where user_id = $1`, [bob]);
    expect(n.map((x) => x.kind)).toContain("review_interaction");
  });
});

describe("privacy & blocking", () => {
  it("respects public / friends / private visibility", async () => {
    expect(await core.canView(carol, alice, "public")).toBe(true);
    expect(await core.canView(carol, alice, "friends")).toBe(false);
    expect(await core.canView(alice, alice, "private")).toBe(true);
    expect(await core.canView(null, alice, "friends")).toBe(false);
    await social.sendFriendRequest(alice, bob);
    const req = await one<{ id: number }>(`select id from friend_requests where from_user = $1 and to_user = $2`, [alice, bob]);
    await social.respondFriendRequest(bob, req!.id, true);
    expect(await core.areFriends(alice, bob)).toBe(true);
    expect(await core.canView(bob, alice, "friends")).toBe(true);
    expect(await core.canView(bob, alice, "private")).toBe(false);
  });

  it("honours friend-request permissions", async () => {
    await sql(`update user_preferences set friend_requests_from = 'nobody' where user_id = $1`, [carol]);
    await expect(social.sendFriendRequest(alice, carol)).rejects.toThrow(/isn't accepting/);
    await sql(`update user_preferences set friend_requests_from = 'everyone' where user_id = $1`, [carol]);
  });

  it("blocking removes follows and prevents interaction", async () => {
    await social.follow(carol, alice, true);
    await social.block(alice, carol, true);
    expect(await one(`select 1 from followers where follower_id = $1 and followee_id = $2`, [carol, alice])).toBeNull();
    await expect(social.follow(carol, alice, true)).rejects.toThrow();
    expect(await core.canView(carol, alice, "public")).toBe(false);
    await social.block(alice, carol, false);
  });

  it("hides private activity from strangers' feeds", async () => {
    await sql(`update user_preferences set activity_visibility = 'private' where user_id = $1`, [alice]);
    const f = await social.feed(carol, "everyone");
    expect(f.items.some((i) => i.user.id === alice)).toBe(false);
    await sql(`update user_preferences set activity_visibility = 'friends' where user_id = $1`, [alice]);
    const f2 = await social.feed(bob, "following");
    expect(f2.items.some((i) => i.user.id === alice)).toBe(true);
  });
});

describe("collections", () => {
  it("enforces visibility, share tokens and collaborator rules", async () => {
    const id = await col.createCollection(alice, { title: "Co-op Nights", description: "", ranked: true, visibility: "unlisted" });
    await col.addItem(alice, id, g1);
    await col.addItem(alice, id, g2);
    const own = await col.getCollection(id, alice);
    await expect(col.getCollection(id, carol)).rejects.toThrow(/not found/);
    expect((await col.getCollection(id, carol, own.shareToken)).items).toHaveLength(2);

    await expect(col.addItem(carol, id, g3)).rejects.toThrow();
    await expect(col.inviteCollaborator(alice, id, "carol")).rejects.toThrow(/only invite friends/);
    await col.inviteCollaborator(alice, id, "bob");
    await expect(col.addItem(bob, id, g3)).rejects.toThrow(); // invited, not yet accepted
    await col.respondInvite(bob, id, true);
    await col.addItem(bob, id, g3);
    await col.reorderItems(bob, id, [g3, g1, g2]);
    const after = await col.getCollection(id, alice);
    expect(after.items.map((i: { game: { id: number } }) => i.game.id)).toEqual([g3, g1, g2]);

    await col.updateCollection(alice, id, { visibility: "private" });
    await expect(col.getCollection(id, carol, own.shareToken)).rejects.toThrow(/not found/);
    await expect(col.deleteCollection(bob, id)).rejects.toThrow();
  });
});

describe("stats & search", () => {
  it("computes statistics only from recorded data", async () => {
    const s = await stats.userStats(alice);
    expect(s.totals.tracked).toBe(3);
    expect(s.totals.completed).toBe(1);
    expect(s.totals.avgRating).toBe(9.5);
    expect(s.genres.find((g) => g.name === "RPG")).toBeTruthy();
    expect(s.heatmap).toHaveLength(365);
  });

  it("finds users and reviews with typo tolerance", async () => {
    const r = await search.globalSearch("alcie", null);
    expect(r.users.map((u) => u.username)).toContain("alice");
    expect(r.gameSource).toBe("local"); // no RAWG key in tests
    const g = await search.globalSearch("Fixture Quets", null);
    expect((g.games as { name: string }[]).map((x) => x.name)).toContain("Fixture Quest");
  });
});

describe("anti-spam", () => {
  it("rate limits after the allowed count", async () => {
    for (let i = 0; i < 3; i++) await http.rateLimit("test:key", 3, 60);
    await expect(http.rateLimit("test:key", 3, 60)).rejects.toThrow(/too often/);
  });
});

describe("RAWG integration (fetch stubbed)", () => {
  it("normalizes, caches and deduplicates list responses", async () => {
    const payload = {
      count: 1,
      next: null,
      results: [
        {
          id: 3498, slug: "stub-game", name: "Stub Game", released: "2013-09-17", tba: false,
          background_image: "https://media.rawg.io/media/games/abc/def.jpg", rating: 4.47, ratings_count: 100, metacritic: 92, playtime: 74, added: 20000,
          esrb_rating: { id: 4, slug: "mature", name: "Mature" },
          platforms: [{ platform: { id: 4, slug: "pc", name: "PC" }, released_at: "2015-04-14", requirements: { minimum: "Minimum: 4GB" } }, { platform: { id: 187, slug: "playstation5", name: "PlayStation 5" }, released_at: "2022-03-15" }],
          genres: [{ id: 4, slug: "action", name: "Action" }],
        },
      ],
    };
    process.env.RAWG_API_KEY = "test-key";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const [a, b] = await Promise.all([catalog.discover({ q: "stub", pageSize: 5 }), catalog.discover({ q: "stub", pageSize: 5 })]);
      expect(fetchMock).toHaveBeenCalledTimes(1); // concurrent identical requests deduplicated
      const card = a.results[0];
      expect(card).toMatchObject({ name: "Stub Game", metacritic: 92, playtime: 74, esrb: "Mature", parents: ["pc", "playstation"] });
      expect(card.image).toBe("https://media.rawg.io/media/resize/640/-/games/abc/def.jpg");
      expect(b.results[0].id).toBe(card.id);
      await catalog.discover({ q: "stub", pageSize: 5 });
      expect(fetchMock).toHaveBeenCalledTimes(1); // served from the Postgres cache
      const url = String((fetchMock.mock.calls[0] as unknown[])[0]);
      expect(url).toContain("search=stub");
      expect(url).toContain("key=test-key");
      const row = await one(`select rawg_id, released from games where id = $1`, [card.id]);
      expect(row).toMatchObject({ rawg_id: 3498, released: "2013-09-17" });
      const req = await one(`select requirements from game_platforms where game_id = $1 and platform_id = 4`, [card.id]);
      expect(req!.requirements.minimum).toBe("Minimum: 4GB");
    } finally {
      vi.unstubAllGlobals();
      delete process.env.RAWG_API_KEY;
    }
  });

  it("reports a missing key clearly instead of inventing data", async () => {
    await expect(catalog.discover({ q: "something else" })).rejects.toMatchObject({ code: "RAWG_KEY_MISSING" });
  });
});
