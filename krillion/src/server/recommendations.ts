/**
 * Recommendations built only from the user's own signals (ratings, library, favourites, wishlist,
 * preferences) and their friends' ratings. Every suggestion carries a human-readable reason.
 */
import type { GameCard } from "@/lib/types";
import { cardsByIds, discover, similarGames } from "./catalog";
import { one, sql } from "./db";

export interface RecRow {
  key: string;
  title: string;
  reason: string;
  games: { game: GameCard; why: string }[];
}

async function signals(userId: string) {
  const prefs = await one<{ favorite_genres: number[]; preferred_platforms: number[]; recommendation_prefs: { excludeGenres?: number[]; includeOwned?: boolean } }>(
    `select favorite_genres, preferred_platforms, recommendation_prefs from user_preferences where user_id = $1`,
    [userId],
  );
  // Weighted genre affinity: ratings ≥7 count most, then completed/playing/favourites, then wishlist.
  const genres = await sql<{ id: number; slug: string; name: string; w: number }>(
    `select ge.id, ge.slug, ge.name, sum(w) as w from (
        select gg.genre_id, case when r.score >= 8 then 3 when r.score >= 7 then 2 when r.score is not null and r.score < 5 then -2 else 0 end
             + case when l.status in ('completed','full_completed','playing','replaying') then 1 else 0 end
             + case when l.is_favorite then 2 else 0 end as w
          from user_library l join game_genres gg on gg.game_id = l.game_id
          left join ratings r on r.user_id = l.user_id and r.game_id = l.game_id
         where l.user_id = $1
        union all
        select gg.genre_id, 1 from wishlists w join game_genres gg on gg.game_id = w.game_id where w.user_id = $1
        union all
        select unnest(coalesce((select favorite_genres from user_preferences where user_id = $1), '{}')), 3
     ) x join genres ge on ge.id = x.genre_id group by ge.id order by w desc`,
    [userId],
  );
  const excluded = new Set(prefs?.recommendation_prefs?.excludeGenres ?? []);
  const seen = await sql<{ game_id: number }>(
    `select game_id from user_library where user_id = $1 union select game_id from wishlists where user_id = $1 union select game_id from recommendation_dismissals where user_id = $1`,
    [userId],
  );
  return {
    genres: genres.filter((g) => g.w > 0 && !excluded.has(g.id)),
    excludedGenres: excluded,
    platforms: prefs?.preferred_platforms ?? [],
    seen: new Set(seen.map((s) => s.game_id)),
  };
}

export async function recommendations(userId: string): Promise<{ rows: RecRow[]; hasSignals: boolean }> {
  const s = await signals(userId);
  const fresh = (cards: GameCard[], n = 12) => cards.filter((c) => !s.seen.has(c.id) && !c.genres.some((g) => s.excludedGenres.has(g.id))).slice(0, n);
  const rows: RecRow[] = [];
  const platformIds = s.platforms.length ? s.platforms : undefined;

  // Because You Played — most recently completed or played game you rated well (or didn't rate).
  const recent = await one<{ game_id: number; name: string }>(
    `select l.game_id, g.name from user_library l join games g on g.id = l.game_id left join ratings r on r.user_id = l.user_id and r.game_id = l.game_id
      where l.user_id = $1 and l.status in ('completed','full_completed','playing','replaying') and coalesce(r.score, 7) >= 6
      order by l.updated_at desc limit 1`,
    [userId],
  );
  if (recent) {
    const sim = fresh(await similarGames(recent.game_id, 24));
    if (sim.length) {
      rows.push({
        key: "because",
        title: `Because you played ${recent.name}`,
        reason: `Shares genres and gameplay tags with ${recent.name}.`,
        games: sim.map((g) => ({ game: g, why: `Similar to ${recent.name}${g.genres[0] ? ` · ${g.genres[0].name}` : ""}` })),
      });
    }
  }

  // Similar to Your Highest Rated Games
  const best = await one<{ game_id: number; name: string; score: number }>(
    `select r.game_id, g.name, r.score from ratings r join games g on g.id = r.game_id where r.user_id = $1 and r.score >= 8 and r.game_id <> coalesce($2, 0) order by r.score desc, r.updated_at desc limit 1`,
    [userId, recent?.game_id ?? null],
  );
  if (best) {
    const sim = fresh(await similarGames(best.game_id, 24));
    if (sim.length) {
      rows.push({
        key: "highest_rated",
        title: "Similar to your highest rated",
        reason: `You rated ${best.name} ${best.score}/10.`,
        games: sim.map((g) => ({ game: g, why: `Like ${best.name}, which you rated ${best.score}` })),
      });
    }
  }

  // Based on Your Favorites — top genre affinities
  if (s.genres.length) {
    const top = s.genres.slice(0, 2);
    const res = await discover({ genres: top.map((g) => g.slug), sort: "rating", metacriticMin: 75, platformIds, pageSize: 40 });
    const games = fresh(res.results);
    if (games.length) {
      rows.push({
        key: "favorites",
        title: "Based on your favorites",
        reason: `You play and rate a lot of ${top.map((g) => g.name).join(" and ")} games.`,
        games: games.map((g) => ({ game: g, why: `Highly rated ${g.genres.find((x) => top.some((t) => t.id === x.id))?.name ?? top[0].name}` })),
      });
    }
    // Hidden Gems You Might Enjoy — your top genre, strong critic score, beyond page one of popularity.
    const gems = await discover({ genres: [top[0].slug], metacriticMin: 78, sort: "metacritic", page: 3, platformIds, pageSize: 40 });
    const gemGames = fresh(gems.results);
    if (gemGames.length) {
      rows.push({
        key: "gems",
        title: "Hidden gems you might enjoy",
        reason: `Well-reviewed ${top[0].name} games outside the most-played list.`,
        games: gemGames.map((g) => ({ game: g, why: g.metacritic ? `Metacritic ${g.metacritic} · ${top[0].name}` : top[0].name })),
      });
    }
  }

  // Popular Among Your Friends — rated 8+ by friends, sorted by how many friends loved it.
  const friendPicks = await sql<{ game_id: number; n: number; names: string[] }>(
    `select r.game_id, count(*) as n, array_agg(u.username order by r.score desc) as names
       from ratings r join users u on u.id = r.user_id
      where r.score >= 8 and r.user_id in (select case when user_a = $1 then user_b else user_a end from friendships where user_a = $1 or user_b = $1)
        and coalesce((select library_visibility from user_preferences p where p.user_id = r.user_id), 'public') <> 'private'
      group by r.game_id order by n desc limit 30`,
    [userId],
  );
  if (friendPicks.length) {
    const cards = fresh(await cardsByIds(friendPicks.map((f) => f.game_id)));
    if (cards.length) {
      rows.push({
        key: "friends",
        title: "Popular among your friends",
        reason: "Games your friends rated 8 or higher.",
        games: cards.map((g) => {
          const f = friendPicks.find((x) => x.game_id === g.id)!;
          return { game: g, why: f.n > 1 ? `Loved by ${f.names[0]} and ${f.n - 1} other friend${f.n > 2 ? "s" : ""}` : `Loved by ${f.names[0]}` };
        }),
      });
    }
  }

  // Discover a New Genre — a major genre with no games in your library.
  const unplayed = await one<{ slug: string; name: string }>(
    `select ge.slug, ge.name from genres ge
      where ge.slug in ('role-playing-games-rpg','strategy','puzzle','racing','sports','platformer','fighting','simulation','adventure','shooter','action','indie','arcade','card','board-games','family','casual','massively-multiplayer','educational')
        and not exists (select 1 from user_library l join game_genres gg on gg.game_id = l.game_id where l.user_id = $1 and gg.genre_id = ge.id)
        and not (ge.id = any($2::int[]))
      order by random() limit 1`,
    [userId, [...s.excludedGenres]],
  );
  if (unplayed) {
    const res = await discover({ genres: [unplayed.slug], sort: "metacritic", metacriticMin: 85, platformIds, pageSize: 30 });
    const games = fresh(res.results);
    if (games.length) {
      rows.push({
        key: "new_genre",
        title: `Discover a new genre: ${unplayed.name}`,
        reason: `You haven't tracked any ${unplayed.name} games yet. These are its most acclaimed.`,
        games: games.map((g) => ({ game: g, why: `Acclaimed ${unplayed.name}${g.metacritic ? ` · Metacritic ${g.metacritic}` : ""}` })),
      });
    }
  }

  return { rows, hasSignals: s.genres.length > 0 || Boolean(recent) };
}

export async function dismiss(userId: string, gameId: number, on = true) {
  if (on) await sql(`insert into recommendation_dismissals (user_id, game_id) values ($1, $2) on conflict do nothing`, [userId, gameId]);
  else await sql(`delete from recommendation_dismissals where user_id = $1 and game_id = $2`, [userId, gameId]);
}

export async function listDismissed(userId: string) {
  const rows = await sql<{ game_id: number }>(`select game_id from recommendation_dismissals where user_id = $1 order by created_at desc`, [userId]);
  return cardsByIds(rows.map((r) => r.game_id));
}
