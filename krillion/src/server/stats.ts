import { one, sql } from "./db";

/** All statistics are computed from the user's own recorded data — nothing is estimated. */
export async function userStats(userId: string, year?: number) {
  const totals = await one(
    `select count(*) as tracked,
            count(*) filter (where status not in ('want', 'owned')) as played,
            count(*) filter (where status in ('completed', 'full_completed')) as completed,
            count(*) filter (where status = 'full_completed') as "fullyCompleted",
            count(*) filter (where status in ('playing', 'replaying')) as playing,
            count(*) filter (where status = 'dropped') as dropped,
            count(*) filter (where status = 'want') as backlog,
            coalesce(sum(hours_played), 0)::float8 as hours,
            count(*) filter (where status in ('completed','full_completed') and date_trunc('month', completed_at) = date_trunc('month', current_date)) as "completedThisMonth",
            count(*) filter (where status in ('completed','full_completed') and extract(year from completed_at) = extract(year from current_date)) as "completedThisYear"
       from user_library where user_id = $1`,
    [userId],
  );
  const rating = await one(`select round(avg(score)::numeric, 2)::float8 as avg, count(*) as n from ratings where user_id = $1`, [userId]);
  const startedOrDone = (totals?.played ?? 0) as number;
  const completionRate = startedOrDone ? Math.round((((totals?.completed ?? 0) as number) / startedOrDone) * 100) : null;

  const genres = await sql(
    `select ge.name, count(*) as games, coalesce(sum(l.hours_played), 0)::float8 as hours
       from user_library l join game_genres gg on gg.game_id = l.game_id join genres ge on ge.id = gg.genre_id
      where l.user_id = $1 and l.status not in ('want') group by ge.name order by games desc, hours desc limit 10`,
    [userId],
  );
  const platforms = await sql(
    `select p.name, count(*) as games, coalesce(sum(l.hours_played), 0)::float8 as hours
       from user_library l join platforms p on p.id = l.platform_id
      where l.user_id = $1 group by p.name order by games desc limit 10`,
    [userId],
  );
  const developers = await sql(
    `select d.name, count(*) as games, round(avg(r.score)::numeric, 1)::float8 as "avgRating"
       from user_library l join game_developers gd on gd.game_id = l.game_id join developers d on d.id = gd.developer_id
       left join ratings r on r.user_id = l.user_id and r.game_id = l.game_id
      where l.user_id = $1 and l.status not in ('want') group by d.name order by games desc, "avgRating" desc nulls last limit 8`,
    [userId],
  );
  const publishers = await sql(
    `select d.name, count(*) as games, round(avg(r.score)::numeric, 1)::float8 as "avgRating"
       from user_library l join game_publishers gd on gd.game_id = l.game_id join publishers d on d.id = gd.publisher_id
       left join ratings r on r.user_id = l.user_id and r.game_id = l.game_id
      where l.user_id = $1 and l.status not in ('want') group by d.name order by games desc, "avgRating" desc nulls last limit 8`,
    [userId],
  );
  const statuses = await sql(`select status, count(*) as n from user_library where user_id = $1 group by status`, [userId]);
  const ratingDist = await sql(`select ceil(score)::int as score, count(*) as n from ratings where user_id = $1 group by 1 order by 1`, [userId]);
  const releaseYears = await sql(
    `select extract(year from g.released)::int as year, count(*) as n from user_library l join games g on g.id = l.game_id
      where l.user_id = $1 and g.released is not null group by 1 order by 1`,
    [userId],
  );
  const monthly = await sql(
    `with months as (select generate_series(date_trunc('month', current_date) - interval '11 months', date_trunc('month', current_date), interval '1 month')::date as m)
     select to_char(m, 'YYYY-MM') as month,
            (select count(*) from user_library l where l.user_id = $1 and l.status in ('completed','full_completed') and date_trunc('month', l.completed_at) = m) as completed,
            (select count(*) from user_library l where l.user_id = $1 and date_trunc('month', l.started_at) = m) as started,
            (select coalesce(sum(minutes), 0) / 60.0 from play_sessions ps where ps.user_id = $1 and date_trunc('month', ps.played_on) = m)::float8 as hours
       from months order by m`,
    [userId],
  );
  // Heatmap: one cell per day for the last 365 days. A day counts activity from play sessions and library events.
  const heatmap = await sql(
    `with days as (select generate_series(current_date - 364, current_date, interval '1 day')::date as d)
     select to_char(d, 'YYYY-MM-DD') as date,
            (select coalesce(sum(minutes), 0) from play_sessions ps where ps.user_id = $1 and ps.played_on = d)::int as minutes,
            (select count(*) from posts p where p.user_id = $1 and p.created_at::date = d)::int as events
       from days order by d`,
    [userId],
  );
  const timeline = await sql(
    `select g.name, g.slug, l.status, l.started_at as "startedAt", l.completed_at as "completedAt", g.background_image as image
       from user_library l join games g on g.id = l.game_id
      where l.user_id = $1 and (l.started_at is not null or l.completed_at is not null)
      order by coalesce(l.completed_at, l.started_at) desc limit 40`,
    [userId],
  );
  const result = {
    totals: { ...(totals ?? {}), avgRating: rating?.avg ?? null, ratedCount: rating?.n ?? 0, completionRate } as Record<string, number | null>,
    genres,
    platforms,
    developers,
    publishers,
    statuses,
    ratingDistribution: Array.from({ length: 10 }, (_, i) => ({ score: i + 1, count: ratingDist.find((r) => r.score === i + 1)?.n ?? 0 })),
    releaseYears,
    monthly,
    heatmap,
    timeline,
  };
  if (year) return { ...result, recap: await yearRecap(userId, year) };
  return result;
}

export async function yearRecap(userId: string, year: number) {
  const from = `${year}-01-01`;
  const to = `${year + 1}-01-01`;
  const summary = await one(
    `select count(*) filter (where status in ('completed','full_completed') and completed_at >= $2 and completed_at < $3) as completed,
            count(*) filter (where started_at >= $2 and started_at < $3) as started,
            count(*) filter (where created_at >= $2 and created_at < $3) as added
       from user_library where user_id = $1`,
    [userId, from, to],
  );
  const hours = await one(`select coalesce(sum(minutes), 0) / 60.0 as h from play_sessions where user_id = $1 and played_on >= $2 and played_on < $3`, [userId, from, to]);
  const reviews = await one(`select count(*) as n from reviews where user_id = $1 and status = 'published' and published_at >= $2 and published_at < $3`, [userId, from, to]);
  const topRated = await sql(
    `select g.name, g.slug, g.background_image as image, r.score from ratings r join games g on g.id = r.game_id
      where r.user_id = $1 and r.updated_at >= $2 and r.updated_at < $3 order by r.score desc, r.updated_at desc limit 5`,
    [userId, from, to],
  );
  const topGenre = await one(
    `select ge.name, count(*) as n from user_library l join game_genres gg on gg.game_id = l.game_id join genres ge on ge.id = gg.genre_id
      where l.user_id = $1 and ((l.completed_at >= $2 and l.completed_at < $3) or (l.started_at >= $2 and l.started_at < $3)) group by ge.name order by n desc limit 1`,
    [userId, from, to],
  );
  const mostPlayed = await one(
    `select g.name, g.slug, g.background_image as image, sum(ps.minutes) / 60.0 as hours from play_sessions ps join games g on g.id = ps.game_id
      where ps.user_id = $1 and ps.played_on >= $2 and ps.played_on < $3 group by g.id order by hours desc limit 1`,
    [userId, from, to],
  );
  return {
    year,
    completed: summary?.completed ?? 0,
    started: summary?.started ?? 0,
    added: summary?.added ?? 0,
    sessionHours: Math.round(((hours?.h as number) ?? 0) * 10) / 10,
    reviews: reviews?.n ?? 0,
    topRated,
    topGenre: topGenre?.name ?? null,
    mostPlayed: mostPlayed ? { ...mostPlayed, hours: Math.round((mostPlayed.hours as number) * 10) / 10 } : null,
  };
}

export async function appStats() {
  return one(
    `select (select count(*) from users) as users,
            (select count(*) from users where created_at > now() - interval '7 days') as "newUsers7d",
            (select count(*) from users where last_seen_at > now() - interval '1 day') as "activeUsers24h",
            (select count(*) from games) as "cachedGames",
            (select count(*) from user_library) as "libraryEntries",
            (select count(*) from reviews where status = 'published') as reviews,
            (select count(*) from collections) as collections,
            (select count(*) from comments) as comments,
            (select count(*) from discussions) as discussions,
            (select count(*) from reports where status = 'open') as "openReports"`,
  );
}
