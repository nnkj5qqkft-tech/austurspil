import { hasRawgKey } from "./rawg";
import { discover } from "./catalog";
import { sql } from "./db";

/**
 * Global search across games (RAWG search + local cache), developers, publishers, franchises,
 * genres, users, collections and reviews. Local matching uses pg_trgm similarity for typo tolerance.
 */
export async function globalSearch(q: string, viewerId: string | null) {
  const term = q.trim().slice(0, 100);
  if (term.length < 2) return { games: [], developers: [], publishers: [], franchises: [], genres: [], users: [], collections: [], reviews: [], gameSource: "none" as const };

  const local = (table: string, extra = "") =>
    sql(
      `select id, slug, name, greatest(similarity(name, $1), case when name ilike $1 || '%' then 0.9 when name ilike '%' || $1 || '%' then 0.6 else 0 end) as score
         from ${table} where (name % $1 or name ilike '%' || $1 || '%') ${extra} order by score desc, name limit 5`,
      [term],
    );

  const [developers, publishers, franchises, genres, users, collections, reviews] = await Promise.all([
    local("developers"),
    local("publishers"),
    local("franchises"),
    sql(`select id, slug, name from genres where name ilike '%' || $1 || '%' or similarity(name, $1) > 0.35 order by similarity(name, $1) desc limit 5`, [term]),
    sql(
      `select u.username, coalesce(nullif(p.display_name, ''), u.username) as "displayName", p.avatar_url as "avatarUrl"
         from users u left join user_profiles p on p.user_id = u.id left join user_preferences pr on pr.user_id = u.id
        where u.status = 'active' and (u.username % $1 or u.username ilike '%' || $1 || '%' or p.display_name ilike '%' || $1 || '%'
               or (length($1) >= 4 and levenshtein(lower(u.username), lower($1)) <= greatest(2, length($1) / 4)))
          and (coalesce(pr.profile_visibility, 'public') <> 'private' or u.id = $2)
          and ($2::uuid is null or not exists (select 1 from blocks b where (b.blocker_id = $2 and b.blocked_id = u.id) or (b.blocker_id = u.id and b.blocked_id = $2)))
        order by levenshtein(lower(u.username), lower($1)), greatest(similarity(u.username, $1), similarity(coalesce(p.display_name, ''), $1)) desc limit 5`,
      [term, viewerId],
    ),
    sql(
      `select c.id, c.title, u.username from collections c join users u on u.id = c.user_id
        where c.visibility = 'public' and c.status = 'active' and (c.title % $1 or c.title ilike '%' || $1 || '%')
        order by similarity(c.title, $1) desc, c.like_count desc limit 5`,
      [term],
    ),
    sql(
      `select r.id, left(r.body, 140) as excerpt, r.has_spoilers as "hasSpoilers", g.name as "gameName", g.slug as "gameSlug", u.username
         from reviews r join games g on g.id = r.game_id join users u on u.id = r.user_id
        where r.status = 'published' and u.status = 'active' and (r.body ilike '%' || $1 || '%' or g.name ilike '%' || $1 || '%')
        order by r.helpful_count desc, r.published_at desc limit 5`,
      [term],
    ),
  ]);

  let games: unknown[] = [];
  let gameSource: "rawg" | "local" = "local";
  if (hasRawgKey()) {
    try {
      games = (await discover({ q: term, pageSize: 8 })).results;
      gameSource = "rawg";
    } catch {
      games = [];
    }
  }
  if (!games.length) {
    const rows = await sql(
      `select id, slug, name, released, background_image as image from games
        where name % $1 or name ilike '%' || $1 || '%' or levenshtein(lower(left(name, 255)), lower($1)) <= greatest(1, length($1) / 5)
        order by greatest(similarity(name, $1), case when name ilike $1 || '%' then 0.9 else 0 end) desc, added_count desc nulls last limit 8`,
      [term],
    );
    games = rows;
    gameSource = "local";
  }
  if (viewerId) sql(`insert into search_history (user_id, query) values ($1, $2)`, [viewerId, term]).catch(() => {});
  return { games, developers, publishers, franchises, genres, users, collections, reviews, gameSource };
}

export async function recentSearches(userId: string) {
  return sql<{ query: string }>(
    `select query from (select distinct on (lower(query)) query, created_at from search_history where user_id = $1 order by lower(query), created_at desc) x order by created_at desc limit 8`,
    [userId],
  );
}

export async function clearRecentSearches(userId: string) {
  await sql(`delete from search_history where user_id = $1`, [userId]);
}

/** Popular searches = the most frequent real queries from the last 30 days across Krillion users. */
export async function popularSearches() {
  return sql<{ query: string; n: number }>(
    `select min(query) as query, count(distinct user_id) as n from search_history where created_at > now() - interval '30 days'
      group by lower(query) having count(distinct user_id) >= 2 order by n desc limit 8`,
  );
}
