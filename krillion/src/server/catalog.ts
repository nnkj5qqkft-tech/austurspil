/**
 * Game catalog: normalizes RAWG data, caches it in our relational tables, and answers
 * discovery / detail queries. Nothing here invents data — missing fields stay null.
 */
import type { GameCard, Paged, Ref } from "@/lib/types";
import { parentOf, PLATFORM_FILTERS } from "@/lib/platforms";
import { one, sql } from "./db";
import { HttpError, notFound } from "./http";
import { cached, rawg, rawgFetch, resized } from "./rawg";

/* ───────────── RAWG shapes (subset) ───────────── */
interface RawgRef { id: number; slug: string; name: string }
interface RawgGame {
  id: number;
  slug: string;
  name: string;
  released: string | null;
  tba: boolean;
  background_image: string | null;
  background_image_additional?: string | null;
  rating: number;
  ratings_count: number;
  metacritic: number | null;
  playtime: number;
  added: number;
  esrb_rating: RawgRef | null;
  platforms: { platform: RawgRef; released_at: string | null; requirements?: { minimum?: string; recommended?: string } | null }[] | null;
  genres: RawgRef[] | null;
  tags?: (RawgRef & { language?: string })[] | null;
  stores?: { store: RawgRef; url?: string }[] | null;
  developers?: RawgRef[];
  publishers?: RawgRef[];
  description_raw?: string;
  website?: string;
  alternative_names?: string[];
}
interface RawgList<T> { count: number; next: string | null; results: T[] }

const DAY = 86400;

/* ───────────── Upserts ───────────── */
async function upsertRefs(table: "platforms" | "genres" | "tags" | "developers" | "publishers", refs: RawgRef[]) {
  if (!refs.length) return;
  const uniq = [...new Map(refs.map((r) => [r.id, r])).values()];
  if (table === "platforms") {
    await sql(
      `insert into platforms (id, slug, name, parent)
       select * from unnest($1::int[], $2::text[], $3::text[], $4::text[])
       on conflict (id) do update set name = excluded.name, parent = excluded.parent`,
      [uniq.map((r) => r.id), uniq.map((r) => r.slug), uniq.map((r) => r.name), uniq.map((r) => parentOf(r.slug))],
    );
    return;
  }
  await sql(
    `insert into ${table} (id, slug, name)
     select * from unnest($1::int[], $2::text[], $3::text[])
     on conflict (id) do update set name = excluded.name`,
    [uniq.map((r) => r.id), uniq.map((r) => r.slug), uniq.map((r) => r.name)],
  ).catch(async (e) => {
    // A different RAWG id already owns this slug (rare; e.g. renamed tags). Insert one by one, skipping clashes.
    if ((e as { code?: string }).code !== "23505") throw e;
    for (const r of uniq) {
      await sql(`insert into ${table} (id, slug, name) values ($1, $2, $3) on conflict do nothing`, [r.id, r.slug, r.name]);
    }
  });
}

async function upsertGameRow(g: RawgGame, full: boolean): Promise<number> {
  const cols = {
    slug: g.slug,
    name: g.name,
    released: g.released,
    tba: !!g.tba,
    bg: g.background_image,
    rating: g.rating || null,
    rcount: g.ratings_count ?? null,
    meta: g.metacritic ?? null,
    playtime: g.playtime || null,
    esrb: g.esrb_rating?.name ?? null,
    added: g.added ?? null,
  };
  const params = [g.id, cols.slug, cols.name, cols.released, cols.tba, cols.bg, cols.rating, cols.rcount, cols.meta, cols.playtime, cols.esrb, cols.added];
  const base = `insert into games (rawg_id, slug, name, released, tba, background_image, rawg_rating, rawg_ratings_count, metacritic, playtime_hours, esrb, added_count`;
  const upd = `on conflict (rawg_id) do update set name = excluded.name, released = excluded.released, tba = excluded.tba,
      background_image = excluded.background_image, rawg_rating = excluded.rawg_rating, rawg_ratings_count = excluded.rawg_ratings_count,
      metacritic = excluded.metacritic, playtime_hours = excluded.playtime_hours, esrb = excluded.esrb, added_count = excluded.added_count, updated_at = now()`;
  let q: string;
  let p: unknown[];
  if (full) {
    q = `${base}, description, background_image_additional, website, alternative_names, details_fetched_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16, now())
         ${upd}, description = excluded.description, background_image_additional = excluded.background_image_additional,
         website = excluded.website, alternative_names = excluded.alternative_names, details_fetched_at = now()
         returning id`;
    p = [...params, g.description_raw ?? null, g.background_image_additional ?? null, g.website || null, g.alternative_names ?? []];
  } else {
    q = `${base}) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ${upd} returning id`;
    p = params;
  }
  try {
    return (await sql<{ id: number }>(q, p))[0].id;
  } catch (e) {
    if ((e as { code?: string }).code !== "23505") throw e;
    p[1] = `${g.slug}-${g.id}`; // slug taken by a different RAWG entry
    return (await sql<{ id: number }>(q, p))[0].id;
  }
}

async function upsertGame(g: RawgGame, full = false): Promise<number> {
  const id = await upsertGameRow(g, full);
  const plats = (g.platforms ?? []).map((p) => p.platform);
  await upsertRefs("platforms", plats);
  await upsertRefs("genres", g.genres ?? []);
  if (plats.length) {
    await sql(
      `insert into game_platforms (game_id, platform_id, released_at, requirements)
       select $1, * from unnest($2::int[], $3::date[], $4::jsonb[])
       on conflict (game_id, platform_id) do update set released_at = excluded.released_at,
         requirements = coalesce(excluded.requirements, game_platforms.requirements)`,
      [
        id,
        plats.map((p) => p.id),
        (g.platforms ?? []).map((p) => p.released_at || null),
        (g.platforms ?? []).map((p) => (p.requirements && (p.requirements.minimum || p.requirements.recommended) ? JSON.stringify(p.requirements) : null)),
      ],
    );
    await sql(
      `insert into game_releases (game_id, platform_id, release_date, precision)
       select $1, * from unnest($2::int[], $3::date[], $4::text[])
       on conflict (game_id, platform_id) do update set release_date = excluded.release_date, precision = excluded.precision`,
      [id, plats.map((p) => p.id), (g.platforms ?? []).map((p) => p.released_at || g.released || null), plats.map(() => (g.tba ? "tba" : "day"))],
    );
  }
  if (g.genres?.length) {
    await sql(`insert into game_genres (game_id, genre_id) select $1, unnest($2::int[]) on conflict do nothing`, [id, g.genres.map((x) => x.id)]);
  }
  if (full) {
    const tags = (g.tags ?? []).filter((t) => !t.language || t.language === "eng");
    await upsertRefs("tags", tags);
    await upsertRefs("developers", g.developers ?? []);
    await upsertRefs("publishers", g.publishers ?? []);
    await sql(`delete from game_tags where game_id = $1`, [id]);
    if (tags.length) await sql(`insert into game_tags select $1, unnest($2::int[]) on conflict do nothing`, [id, tags.map((t) => t.id)]);
    await sql(`delete from game_developers where game_id = $1`, [id]);
    if (g.developers?.length) await sql(`insert into game_developers select $1, unnest($2::int[]) on conflict do nothing`, [id, g.developers.map((t) => t.id)]);
    await sql(`delete from game_publishers where game_id = $1`, [id]);
    if (g.publishers?.length) await sql(`insert into game_publishers select $1, unnest($2::int[]) on conflict do nothing`, [id, g.publishers.map((t) => t.id)]);
  }
  return id;
}

function rawgToCard(g: RawgGame, id: number): GameCard {
  const plats = (g.platforms ?? []).map((p) => ({ id: p.platform.id, slug: p.platform.slug, name: p.platform.name }));
  return {
    id,
    slug: g.slug,
    name: g.name,
    released: g.released,
    tba: !!g.tba,
    image: resized(g.background_image, 640),
    rawgRating: g.rating || null,
    metacritic: g.metacritic ?? null,
    playtime: g.playtime || null,
    esrb: g.esrb_rating?.name ?? null,
    genres: (g.genres ?? []).map(({ id, slug, name }) => ({ id, slug, name })),
    platforms: plats,
    parents: [...new Set(plats.map((p) => parentOf(p.slug)))],
  };
}

async function listToCards(raw: unknown, page: number): Promise<Paged<GameCard>> {
  const r = raw as RawgList<RawgGame>;
  const results: GameCard[] = [];
  for (const g of r.results ?? []) {
    const id = await upsertGame(g);
    results.push(rawgToCard(g, id));
  }
  return { results, count: r.count ?? results.length, page, hasMore: Boolean(r.next) };
}

/* ───────────── Local card queries ───────────── */
export const CARD_SELECT = `
  g.id, g.slug, g.name, g.released, g.tba, g.background_image as image, g.rawg_rating, g.metacritic, g.playtime_hours, g.esrb,
  coalesce((select json_agg(json_build_object('id', ge.id, 'slug', ge.slug, 'name', ge.name) order by ge.name)
              from game_genres gg join genres ge on ge.id = gg.genre_id where gg.game_id = g.id), '[]'::json) as genres,
  coalesce((select json_agg(json_build_object('id', p.id, 'slug', p.slug, 'name', p.name, 'parent', p.parent) order by p.id)
              from game_platforms gp join platforms p on p.id = gp.platform_id where gp.game_id = g.id), '[]'::json) as platforms`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function rowToCard(r: any): GameCard {
  const plats = (r.platforms ?? []) as (Ref & { parent: string })[];
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    released: r.released,
    tba: r.tba,
    image: resized(r.image, 640),
    rawgRating: r.rawg_rating,
    metacritic: r.metacritic,
    playtime: r.playtime_hours,
    esrb: r.esrb,
    genres: r.genres ?? [],
    platforms: plats.map(({ id, slug, name }) => ({ id, slug, name })),
    parents: [...new Set(plats.map((p) => p.parent || parentOf(p.slug)))],
  };
}

export async function cardsByIds(ids: number[]): Promise<GameCard[]> {
  if (!ids.length) return [];
  const rows = await sql(`select ${CARD_SELECT} from games g where g.id = any($1::bigint[])`, [ids]);
  const byId = new Map(rows.map((r) => [r.id as number, rowToCard(r)]));
  return ids.map((id) => byId.get(id)).filter(Boolean) as GameCard[];
}

/* ───────────── Reference data ───────────── */
export async function rawgPlatforms(): Promise<{ id: number; slug: string; name: string }[]> {
  return rawg("/platforms", { page_size: 60 }, 7 * DAY, async (raw) => {
    const r = raw as RawgList<RawgRef>;
    // RAWG paginates platforms; grab the second page too so retro systems are included.
    let all = r.results;
    if (r.next) {
      const more = await rawgFetch<RawgList<RawgRef>>("/platforms", { page_size: 60, page: 2 });
      all = all.concat(more.results);
    }
    const list = all.map(({ id, slug, name }) => ({ id, slug, name }));
    await upsertRefs("platforms", list);
    return list;
  });
}

export async function rawgGenres(): Promise<Ref[]> {
  return rawg("/genres", { page_size: 40 }, 7 * DAY, async (raw) => {
    const list = (raw as RawgList<RawgRef>).results.map(({ id, slug, name }) => ({ id, slug, name }));
    await upsertRefs("genres", list);
    return list;
  });
}

export async function platformFilterOptions() {
  const plats = await rawgPlatforms();
  const bySlug = new Map(plats.map((p) => [p.slug, p.id]));
  return PLATFORM_FILTERS.map((f) => {
    const ids = f.slugs.map((s) => bySlug.get(s)).filter((x): x is number => typeof x === "number");
    return {
      key: f.key,
      label: f.label,
      ids,
      available: ids.length > 0,
      note: f.note ?? (ids.length ? undefined : "RAWG doesn't list this platform yet."),
    };
  });
}

/* ───────────── Discovery ───────────── */
export interface DiscoverParams {
  q?: string;
  genres?: string[];
  platforms?: string[]; // filter keys from PLATFORM_FILTERS
  platformIds?: number[]; // raw RAWG platform ids (used by recommendations)
  yearFrom?: number;
  yearTo?: number;
  developer?: string;
  publisher?: string;
  metacriticMin?: number;
  tags?: string[];
  sort?: string;
  page?: number;
  pageSize?: number;
  dates?: string; // raw RAWG "from,to"
}

export const SORTS = [
  { key: "popular", label: "Most Popular" },
  { key: "rating", label: "Highest Rated" },
  { key: "metacritic", label: "Critic Score" },
  { key: "recent", label: "Recently Released" },
  { key: "upcoming", label: "Upcoming" },
  { key: "trending", label: "Trending" },
  { key: "alpha", label: "Alphabetical" },
  { key: "most_reviewed", label: "Most Reviewed on Krillion" },
  { key: "most_wishlisted", label: "Most Wishlisted on Krillion" },
] as const;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (n: number) => new Date(Date.now() + n * DAY * 1000);

export async function discover(p: DiscoverParams): Promise<Paged<GameCard>> {
  const page = p.page ?? 1;
  const pageSize = Math.min(p.pageSize ?? 24, 40);
  if (p.sort === "most_reviewed" || p.sort === "most_wishlisted") return localSorted(p, page, pageSize);

  const params: Record<string, string | number | boolean | undefined> = { page, page_size: pageSize, exclude_additions: true };
  if (p.q) {
    params.search = p.q.slice(0, 100);
  }
  if (p.genres?.length) params.genres = p.genres.join(",");
  if (p.tags?.length) params.tags = p.tags.join(",");
  if (p.developer) params.developers = p.developer;
  if (p.publisher) params.publishers = p.publisher;
  if (p.metacriticMin) params.metacritic = `${p.metacriticMin},100`;
  if (p.platforms?.length) {
    const opts = await platformFilterOptions();
    const ids = opts.filter((o) => p.platforms!.includes(o.key)).flatMap((o) => o.ids);
    if (ids.length) params.platforms = ids.join(",");
  }
  if (p.platformIds?.length && !params.platforms) params.platforms = p.platformIds.join(",");
  if (p.page && p.page > 1 && !params.page) params.page = p.page;
  let dates = p.dates;
  if (!dates && (p.yearFrom || p.yearTo)) {
    dates = `${p.yearFrom ?? 1970}-01-01,${p.yearTo ?? new Date().getFullYear() + 5}-12-31`;
  }
  switch (p.sort) {
    case "rating":
      params.ordering = "-rating";
      break;
    case "metacritic":
      params.ordering = "-metacritic";
      break;
    case "recent":
      params.ordering = "-released";
      dates ??= `1970-01-01,${iso(new Date())}`;
      break;
    case "upcoming":
      params.ordering = "released";
      dates ??= `${iso(addDays(1))},${iso(addDays(730))}`;
      break;
    case "trending":
      params.ordering = "-added";
      dates ??= `${iso(addDays(-180))},${iso(new Date())}`;
      break;
    case "alpha":
      params.ordering = "name";
      break;
    default:
      if (!p.q) params.ordering = "-added";
  }
  if (dates) params.dates = dates;
  const ttl = p.sort === "upcoming" || p.sort === "trending" || p.sort === "recent" ? 6 * 3600 : DAY;
  return rawg("/games", params, ttl, (raw) => listToCards(raw, page));
}

async function localSorted(p: DiscoverParams, page: number, size: number): Promise<Paged<GameCard>> {
  const where: string[] = [];
  const args: unknown[] = [];
  if (p.q) {
    args.push(p.q);
    where.push(`(g.name ilike '%' || $${args.length} || '%' or similarity(g.name, $${args.length}) > 0.3)`);
  }
  if (p.genres?.length) {
    args.push(p.genres);
    where.push(`exists (select 1 from game_genres gg join genres ge on ge.id = gg.genre_id where gg.game_id = g.id and ge.slug = any($${args.length}))`);
  }
  if (p.yearFrom) {
    args.push(`${p.yearFrom}-01-01`);
    where.push(`g.released >= $${args.length}::date`);
  }
  if (p.yearTo) {
    args.push(`${p.yearTo}-12-31`);
    where.push(`g.released <= $${args.length}::date`);
  }
  if (p.metacriticMin) {
    args.push(p.metacriticMin);
    where.push(`g.metacritic >= $${args.length}`);
  }
  const metric =
    p.sort === "most_reviewed"
      ? `(select count(*) from reviews r where r.game_id = g.id and r.status = 'published')`
      : `(select count(*) from wishlists w where w.game_id = g.id)`;
  where.push(`${metric} > 0`);
  args.push(size + 1, (page - 1) * size);
  const rows = await sql(
    `select ${CARD_SELECT}, ${metric} as metric from games g
      ${where.length ? "where " + where.join(" and ") : ""}
      order by metric desc, g.name limit $${args.length - 1} offset $${args.length}`,
    args,
  );
  const total = await one<{ n: number }>(
    `select count(*) as n from games g ${where.length ? "where " + where.join(" and ") : ""}`,
    args.slice(0, -2),
  );
  return { results: rows.slice(0, size).map(rowToCard), count: total?.n ?? 0, page, hasMore: rows.length > size };
}

/* Curated RAWG queries for homepage rows. Each one says how it's computed. */
export const SECTION_QUERIES: Record<string, { params: () => Record<string, string | number | boolean>; explain: string }> = {
  trending: {
    params: () => ({ dates: `${iso(addDays(-180))},${iso(new Date())}`, ordering: "-added" }),
    explain: "Released in the last 6 months, ordered by how many RAWG users have added them.",
  },
  recent: {
    params: () => ({ dates: `${iso(addDays(-45))},${iso(new Date())}`, ordering: "-added" }),
    explain: "Released in the last 45 days.",
  },
  coming: {
    params: () => ({ dates: `${iso(addDays(1))},${iso(addDays(90))}`, ordering: "-added" }),
    explain: "Scheduled for the next 90 days.",
  },
  anticipated: {
    params: () => ({ dates: `${iso(addDays(1))},${iso(addDays(540))}`, ordering: "-added" }),
    explain: "Unreleased games most added to RAWG wishlists and libraries.",
  },
  hidden_gems: {
    params: () => ({ metacritic: "80,100", dates: `${iso(addDays(-365 * 8))},${iso(new Date())}`, ordering: "-metacritic", page: 4 }),
    explain: "Critic scores of 80+ from the last eight years, beyond the headline hits.",
  },
  top_rated: {
    params: () => ({ metacritic: "90,100", ordering: "-metacritic" }),
    explain: "Highest Metacritic scores of all time.",
  },
  indie: {
    params: () => ({ genres: "indie", dates: `${iso(addDays(-730))},${iso(new Date())}`, ordering: "-added" }),
    explain: "Indie games from the last two years, by popularity.",
  },
};

export async function sectionGames(key: keyof typeof SECTION_QUERIES, pageSize = 20) {
  const def = SECTION_QUERIES[key];
  const params = { page_size: pageSize, exclude_additions: true, page: 1, ...def.params() };
  return rawg("/games", params, 6 * 3600, (raw) => listToCards(raw, Number(params.page)));
}

/* ───────────── Game detail ───────────── */
export async function resolveGameId(slugOrId: string | number): Promise<number> {
  const row =
    typeof slugOrId === "number" || /^\d+$/.test(String(slugOrId))
      ? await one<{ id: number }>(`select id from games where id = $1`, [Number(slugOrId)])
      : await one<{ id: number }>(`select id from games where slug = $1`, [slugOrId]);
  if (row) return row.id;
  if (typeof slugOrId === "string" && !/^\d+$/.test(slugOrId)) {
    const g = await rawgFetch<RawgGame>(`/games/${encodeURIComponent(slugOrId)}`);
    return upsertGame(g, true);
  }
  throw notFound("That game isn't in the catalog.");
}

export async function ensureDetails(gameId: number) {
  const g = await one<{ rawg_id: number | null; details_fetched_at: Date | null }>(`select rawg_id, details_fetched_at from games where id = $1`, [gameId]);
  if (!g) throw notFound("That game isn't in the catalog.");
  if (g.rawg_id && (!g.details_fetched_at || Date.now() - new Date(g.details_fetched_at).getTime() > 7 * DAY * 1000)) {
    try {
      const raw = await rawgFetch<RawgGame>(`/games/${g.rawg_id}`);
      await upsertGame(raw, true);
    } catch (e) {
      if (!g.details_fetched_at) throw e; // nothing cached to show
    }
  }
}

export async function gameDetail(slug: string) {
  const id = await resolveGameId(slug);
  await ensureDetails(id);
  const g = await one(
    `select ${CARD_SELECT}, g.rawg_id, g.description, g.background_image as bg_full, g.background_image_additional, g.website,
            g.rawg_ratings_count, g.added_count, g.alternative_names, g.details_fetched_at,
            coalesce((select json_agg(json_build_object('id', d.id, 'slug', d.slug, 'name', d.name)) from game_developers gd join developers d on d.id = gd.developer_id where gd.game_id = g.id), '[]'::json) as developers,
            coalesce((select json_agg(json_build_object('id', d.id, 'slug', d.slug, 'name', d.name)) from game_publishers gd join publishers d on d.id = gd.publisher_id where gd.game_id = g.id), '[]'::json) as publishers,
            coalesce((select json_agg(json_build_object('id', t.id, 'slug', t.slug, 'name', t.name) order by t.name) from game_tags gt join tags t on t.id = gt.tag_id where gt.game_id = g.id), '[]'::json) as tags,
            coalesce((select json_agg(json_build_object('id', p.id, 'slug', p.slug, 'name', p.name, 'releasedAt', gp.released_at, 'requirements', gp.requirements) order by p.name) from game_platforms gp join platforms p on p.id = gp.platform_id where gp.game_id = g.id), '[]'::json) as platform_details,
            coalesce((select json_agg(json_build_object('id', f.id, 'slug', f.slug, 'name', f.name)) from game_franchises gf join franchises f on f.id = gf.franchise_id where gf.game_id = g.id), '[]'::json) as franchises,
            (select data from metadata_overrides m where m.game_id = g.id) as overrides
       from games g where g.id = $1`,
    [id],
  );
  if (!g) throw notFound();
  const community = await communityStats(id);
  const card = rowToCard(g);
  const o = (g.overrides ?? {}) as Record<string, unknown>;
  return {
    ...card,
    ...(o.name ? { name: String(o.name) } : {}),
    ...(o.released ? { released: String(o.released) } : {}),
    rawgId: g.rawg_id as number | null,
    description: (o.description as string) ?? (g.description as string | null),
    backdrop: resized((o.backdrop as string) ?? g.background_image_additional ?? g.bg_full, 1920),
    cover: resized(g.bg_full, 1280),
    website: (o.website as string) ?? g.website,
    rawgRatingsCount: g.rawg_ratings_count as number | null,
    developers: g.developers as Ref[],
    publishers: g.publishers as Ref[],
    tags: g.tags as Ref[],
    franchises: g.franchises as Ref[],
    platformDetails: g.platform_details as (Ref & { releasedAt: string | null; requirements: { minimum?: string; recommended?: string } | null })[],
    alternativeNames: g.alternative_names as string[],
    engine: (o.engine as string) ?? null,
    corrected: Object.keys(o).length > 0,
    community,
  };
}

export async function communityStats(gameId: number) {
  const r = await one<{ avg: number | null; n: number; reviews: number; tracking: number; wishlists: number; playing: number; completed: number }>(
    `select (select round(avg(score)::numeric, 1)::float8 from ratings where game_id = $1) as avg,
            (select count(*) from ratings where game_id = $1) as n,
            (select count(*) from reviews where game_id = $1 and status = 'published') as reviews,
            (select count(*) from user_library where game_id = $1) as tracking,
            (select count(*) from wishlists where game_id = $1) as wishlists,
            (select count(*) from user_library where game_id = $1 and status in ('playing','replaying')) as playing,
            (select count(*) from user_library where game_id = $1 and status in ('completed','full_completed')) as completed`,
    [gameId],
  );
  const dist = await sql<{ bucket: number; n: number }>(
    `select ceil(score)::int as bucket, count(*) as n from ratings where game_id = $1 group by 1 order by 1`,
    [gameId],
  );
  const distribution = Array.from({ length: 10 }, (_, i) => ({ score: i + 1, count: dist.find((d) => d.bucket === i + 1)?.n ?? 0 }));
  return { averageRating: r?.avg ?? null, ratingCount: r?.n ?? 0, reviewCount: r?.reviews ?? 0, tracking: r?.tracking ?? 0, wishlists: r?.wishlists ?? 0, playing: r?.playing ?? 0, completed: r?.completed ?? 0, distribution };
}

/* ───────────── Media & relations ───────────── */
export async function gameMedia(gameId: number) {
  const g = await one<{ rawg_id: number | null }>(`select rawg_id from games where id = $1`, [gameId]);
  if (!g?.rawg_id) return { screenshots: [], trailers: [] };
  const rawgId = g.rawg_id;
  const shots = await rawg(`/games/${rawgId}/screenshots`, { page_size: 30 }, 7 * DAY, async (raw) => {
    const list = (raw as RawgList<{ id: number; image: string; hidden?: boolean }>).results.filter((s) => !s.hidden);
    for (const [i, s] of list.entries()) {
      await sql(`insert into game_media (game_id, kind, url, position) values ($1, 'screenshot', $2, $3) on conflict do nothing`, [gameId, s.image, i]);
    }
    return list.map((s) => ({ id: s.id, url: resized(s.image, 1920)!, thumb: resized(s.image, 640)! }));
  });
  const trailers = await rawg(`/games/${rawgId}/movies`, {}, 7 * DAY, async (raw) => {
    const list = (raw as RawgList<{ id: number; name: string; preview: string; data: { 480?: string; max?: string } }>).results;
    for (const [i, m] of list.entries()) {
      const url = m.data.max || m.data[480];
      if (url) await sql(`insert into game_media (game_id, kind, url, preview_url, name, position) values ($1, 'trailer', $2, $3, $4, $5) on conflict do nothing`, [gameId, url, m.preview, m.name, i]);
    }
    return list.map((m) => ({ id: m.id, name: m.name, preview: m.preview, url: m.data.max || m.data[480] || null })).filter((m) => m.url);
  });
  return { screenshots: shots, trailers };
}

async function relationList(gameId: number, rawgId: number, path: string, kind: "dlc" | "series" | "parent") {
  return rawg(`/games/${rawgId}/${path}`, { page_size: 20 }, 7 * DAY, async (raw) => {
    const r = raw as RawgList<RawgGame>;
    const cards: GameCard[] = [];
    for (const item of r.results ?? []) {
      const id = await upsertGame(item);
      await sql(`insert into game_relations (game_id, related_game_id, kind) values ($1, $2, $3) on conflict do nothing`, [gameId, id, kind]);
      cards.push(rawgToCard(item, id));
    }
    return cards;
  });
}

export async function gameRelated(gameId: number) {
  const g = await one<{ rawg_id: number | null; released: string | null }>(`select rawg_id, released from games where id = $1`, [gameId]);
  if (!g?.rawg_id) return { series: [], dlc: [], parents: [], sameDeveloper: [], similar: [] };
  const [series, dlc, parents] = await Promise.all([
    relationList(gameId, g.rawg_id, "game-series", "series"),
    relationList(gameId, g.rawg_id, "additions", "dlc"),
    relationList(gameId, g.rawg_id, "parent-games", "parent"),
  ]);
  const dev = await one<{ slug: string; name: string }>(
    `select d.slug, d.name from game_developers gd join developers d on d.id = gd.developer_id where gd.game_id = $1 limit 1`,
    [gameId],
  );
  const sameDeveloper = dev
    ? (await discover({ developer: dev.slug, sort: "popular", pageSize: 12 })).results.filter((x) => x.id !== gameId)
    : [];
  const similar = await similarGames(gameId);
  // Sequels/prequels: RAWG "game-series" lists other entries; split by release date relative to this game.
  const sequels = g.released ? series.filter((s) => s.released && s.released > g.released!) : [];
  const prequels = g.released ? series.filter((s) => s.released && s.released < g.released!) : [];
  return { series, sequels, prequels, dlc, parents, sameDeveloper, sameDeveloperName: dev?.name ?? null, similar };
}

/** Similar = shares the game's main genres and its most distinctive gameplay tags. */
export async function similarGames(gameId: number, limit = 12) {
  const genres = await sql<{ slug: string }>(`select ge.slug from game_genres gg join genres ge on ge.id = gg.genre_id where gg.game_id = $1 limit 2`, [gameId]);
  const tags = await sql<{ slug: string }>(
    `select t.slug from game_tags gt join tags t on t.id = gt.tag_id where gt.game_id = $1
       and t.slug not in ('singleplayer','multiplayer','steam-achievements','full-controller-support','steam-cloud','steam-trading-cards','partial-controller-support','controller-support','great-soundtrack','atmospheric','2d','3d','first-person','third-person','fantasy','exploration')
     limit 2`,
    [gameId],
  );
  if (!genres.length) return [];
  const res = await discover({ genres: genres.map((x) => x.slug), tags: tags.map((t) => t.slug), sort: "popular", pageSize: limit + 1 });
  return res.results.filter((x) => x.id !== gameId).slice(0, limit);
}

/* ───────────── Steam store data (prices, languages, requirements, accessibility) ───────────── */
const STEAM_ACCESSIBILITY = new Set([
  "Adjustable Text Size", "Subtitle Options", "Color Alternatives", "Camera Comfort", "Custom Volume Controls",
  "Stereo Sound", "Surround Sound", "Playable without Timed Input", "Keyboard Only Option", "Mouse Only Option",
  "Touch Only Option", "Adjustable Difficulty", "Save Anytime",
]);

const stripHtml = (s: string) =>
  s.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(li|p|ul|strong)>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{2,}/g, "\n").trim();

export interface SteamInfo {
  appId: number;
  url: string;
  price: { final: string; initial: string | null; discountPct: number; currency: string } | null;
  isFree: boolean;
  languages: string[];
  fullAudioLanguages: string[];
  controllerSupport: string | null;
  accessibility: string[];
  categories: string[];
  requirements: { minimum: string | null; recommended: string | null };
  fetchedAt: string;
}

export async function steamInfo(gameId: number): Promise<SteamInfo | null> {
  const g = await one<{ rawg_id: number | null; steam_app_id: number | null }>(`select rawg_id, steam_app_id from games where id = $1`, [gameId]);
  if (!g?.rawg_id) return null;
  let appId = g.steam_app_id;
  if (!appId) {
    const stores = await rawg(`/games/${g.rawg_id}/stores`, {}, 7 * DAY, (raw) => (raw as RawgList<{ store_id: number; url: string }>).results);
    const steam = stores.find((s) => /store\.steampowered\.com\/app\/(\d+)/.test(s.url));
    appId = steam ? Number(/app\/(\d+)/.exec(steam.url)![1]) : null;
    if (!appId) return null;
    await sql(`update games set steam_app_id = $2 where id = $1`, [gameId, appId]);
  }
  return cached(`steam:appdetails:${appId}`, DAY, async () => {
    const started = Date.now();
    let status = 0;
    try {
      const res = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appId}&cc=us&l=english`, { signal: AbortSignal.timeout(10_000) });
      status = res.status;
      if (!res.ok) throw new HttpError(502, "Steam store is unavailable.", "STEAM_ERROR");
      const j = (await res.json()) as Record<string, { success: boolean; data?: Record<string, unknown> }>;
      const d = j[String(appId)]?.data as
        | { is_free: boolean; supported_languages?: string; controller_support?: string; categories?: { description: string }[]; pc_requirements?: { minimum?: string; recommended?: string } | []; price_overview?: { currency: string; initial_formatted: string; final_formatted: string; discount_percent: number } }
        | undefined;
      if (!d) return null;
      const langsRaw = d.supported_languages ?? "";
      const langs = stripHtml(langsRaw.split("<br>")[0]).split(",").map((s) => s.replace(/\*/g, "").trim()).filter(Boolean);
      const audio = langsRaw.split(",").filter((s) => s.includes("<strong>*</strong>")).map((s) => stripHtml(s).replace(/\*/g, "").trim());
      const cats = (d.categories ?? []).map((c) => c.description);
      const req = Array.isArray(d.pc_requirements) ? {} : d.pc_requirements ?? {};
      const info: SteamInfo = {
        appId: appId!,
        url: `https://store.steampowered.com/app/${appId}/`,
        price: d.price_overview
          ? { final: d.price_overview.final_formatted, initial: d.price_overview.discount_percent ? d.price_overview.initial_formatted : null, discountPct: d.price_overview.discount_percent, currency: d.price_overview.currency }
          : null,
        isFree: d.is_free,
        languages: langs,
        fullAudioLanguages: audio,
        controllerSupport: d.controller_support ?? (cats.includes("Full controller support") ? "full" : cats.includes("Partial Controller Support") ? "partial" : null),
        accessibility: cats.filter((c) => STEAM_ACCESSIBILITY.has(c)),
        categories: cats.filter((c) => !STEAM_ACCESSIBILITY.has(c)),
        requirements: { minimum: req.minimum ? stripHtml(req.minimum) : null, recommended: req.recommended ? stripHtml(req.recommended) : null },
        fetchedAt: new Date().toISOString(),
      };
      return info;
    } finally {
      sql(`insert into api_requests (provider, endpoint, status, duration_ms) values ('steam', '/appdetails', $1, $2)`, [status || null, Date.now() - started]).catch(() => {});
    }
  });
}
