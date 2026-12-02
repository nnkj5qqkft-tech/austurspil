# Krillion — Gaming Edition

A gaming life tracker: discover games, track your library and backlog, rate and review, build collections, follow friends, and see your statistics. It's built with Next.js 16, TypeScript, Tailwind CSS 4, TanStack Query, Radix UI, Framer Motion and Recharts, on PostgreSQL.

## Quick start

Requires Node 20+. On this machine Node lives at `~/.local/node/bin`.

```bash
cd krillion
cp .env.example .env.local      # then set RAWG_API_KEY (free key: https://rawg.io/apidocs)
npm install
npm run dev                     # http://localhost:3000
```

**The first account you register becomes the administrator.** The database is created and migrated automatically on first request.

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build && npm start` | Production build and server |
| `npm test` | Integration tests (in-memory Postgres, real migrations) |
| `npm run typecheck` / `npm run lint` | Static checks |

## Configuration

| Variable | Required | Purpose |
|---|---|---|
| `RAWG_API_KEY` | **Yes, for game data** | Games, artwork, screenshots, trailers, platforms, genres, release dates. Without it, everything still works except game data, and the UI explains what's missing. |
| `DATABASE_URL` | No | Use a real Postgres (e.g. Supabase). When unset, an embedded Postgres (PGlite) is stored in `./.data/pglite`. |
| `DATABASE_SSL`, `DATABASE_POOL_MAX` | No | Connection tuning for `DATABASE_URL`. |

All keys are read server-side only. Nothing is exposed to the browser.

### Moving to Supabase or any Postgres

1. Create a project and copy its connection string (Settings → Database).
2. Set `DATABASE_URL` in `.env.local` and restart. The migrations in `db/migrations/` run automatically. They need the `pg_trgm` and `fuzzystrmatch` extensions, which Supabase provides.
3. Deploy anywhere that runs Node (Vercel, Fly, Render…). With PGlite, run a single instance with a persistent disk.

## Data sources and honesty rules

- **RAWG** supplies catalog data, and every page that shows it credits RAWG with a link. Responses are cached in Postgres (`api_cache`), concurrent identical requests are deduplicated, and stale cache is served if RAWG is down. Every upstream call is logged for the admin **API usage** screen. The free tier allows 20k calls a month.
- **Steam store** (public `appdetails`, no key) supplies the price, supported languages, controller support, Steam's accessibility categories and PC requirements, but only for games RAWG links to a Steam page. Prices are labelled "Steam, US" with the fetch time.
- **News** comes from publishers' own RSS feeds: PlayStation Blog, Xbox Wire, Steam News, GamesIndustry.biz, Eurogamer, Rock Paper Shotgun and Gematsu. Each item shows the headline, a short excerpt of 220 characters or less, the source and date, and links to the original article.
- **Community numbers come from Krillion members only:** ratings, reviews, "tracking", wishlist counts and Popular This Week. No reviews, ratings or activity are generated.
- Missing information shows "Not available". Filters that RAWG can't support are shown disabled with an explanation: AAA, Steam Deck, accessibility and languages.

### Not integrated

| Feature | Why |
|---|---|
| IGDB | Needs Twitch client credentials. RAWG covers the same fields; add `src/server/igdb.ts` next to `rawg.ts` if you get keys. |
| HowLongToBeat | No permitted public API. Krillion uses RAWG's *average playtime* instead and labels it that way. |
| Connected accounts (Steam/PSN/Xbox/Nintendo) | Each needs platform partner approval. Settings shows them as unavailable. |
| Email (password reset, verification) | No mail service is configured. Help explains that an admin restores access. |

## What's included

- **Shell:** collapsible sidebar (icon rail), top bar with ⌘K search, quick add, friend activity, notifications and account menu, mobile bottom nav, offline banner, back-to-top, and keyboard shortcuts (`/`, `[`, `g` + `h/d/l/b/w/s/a/c/n`).
- **Home:** featured/trending hero carousel with a trailer modal, 13 sections, and per-user customization (reorder and hide). Admins set the defaults.
- **Discovery:** filters for platform, genre, modes, features, year, critic score, developer and publisher, all stored in the URL. Nine sorts, including Krillion-only "most reviewed/wishlisted". Grid, compact and list views with infinite scroll. Also Trending, New Releases, Upcoming, Top Rated and Random.
- **Game pages:** Overview, Media (fullscreen viewer, trailers), Reviews (distribution chart, sorting, helpful votes, spoiler protection), Details (credits, Steam price, languages, accessibility, requirements), Related (sequels, prequels, DLC, series, same developer, similar) and Discussions.
- **Library:** 8 statuses, hours, dates, platform, notes, completion %, playthroughs, favorites. Search, filters, sort, grid/compact/list/table views, saved views, bulk edit and remove, CSV and JSON export, and play sessions.
- **Backlog:** drag-and-drop order, priorities, categories, monthly goal, playtime estimates, a weighted random picker (genre, platform, time, priority) and upcoming wishlist releases.
- **Reviews:** 1–10 in half points with optional category scores. Rich text (bold, italic, quotes, lists, `||spoilers||`) with preview, drafts, edit, unpublish, delete, recommended flag, platform, playtime, helpful votes and comments.
- **Collections:** ranked or unranked, public/unlisted/private, share links, drag ordering, notes, cover choice, likes, bookmarks, comments, and collaboration with friends.
- **Social:** follows, friend requests, activity feed, posts, likes, comments, discussions, notifications with per-category settings, block, mute and report.
- **Stats:** totals, completion rate, a 365-day heatmap, monthly activity, status, genres, platforms, rating distribution, release years, developers, publishers and a timeline. The yearly recap can be saved as a PNG or shared as a page.
- **Also:** release calendar (month/week/timeline, filters, wishlist-only, TBA and placeholder dates marked, reminders), recommendations (six explained categories, dismiss and restore, genre exclusions), compare up to 4 games, news, settings, 6-step onboarding, admin, and help/404/error pages.

## Security model

- Sessions are random 256-bit tokens in an `httpOnly`, `SameSite=Lax` cookie. Only a SHA-256 hash is stored. Passwords use scrypt. Changing your password signs out other devices. Suspended and banned users lose all sessions.
- All mutations go through `src/server/router.ts`, which rejects cross-site requests by checking `Origin` and `Sec-Fetch-Site` and enforces auth and roles (`user` / `moderator` / `admin`).
- **Authorization is enforced in the data layer.** Every query on personal data is scoped by the session user's id, and visibility goes through `canView()` (public / friends / private) plus block checks. This replaces Supabase RLS, because the app connects as one database role. If you expose Supabase's client API directly, add RLS policies as well.
- Anti-spam: rate limits on sign-up, login, reviews, comments, posts, follows, friend requests, reports and uploads, plus duplicate-comment detection.
- Uploads accept images only. They're checked by magic bytes, capped at 3 MB, stored in Postgres and served with `Content-Security-Policy: default-src 'none'`.
- Age-appropriate defaults: accounts for people under 18 start with a friends-only profile, followers-only friend requests and blurred adults-only art. Under-13 sign-ups are refused.
- User text is never injected as HTML. Rich text is parsed into React elements, and CSV exports are guarded against formula injection.

## Project layout

```
db/migrations/        SQL schema (40+ tables, FKs, unique constraints, trigram indexes)
src/server/           db, auth, router + api routes, catalog (RAWG/Steam), library, reviews,
                      collections, social, profiles, stats, recommendations, search, news, admin
src/app/(app)/        all app pages (inside the shell)
src/app/(bare)/       login, register, onboarding
src/components/       ui primitives, shell, command palette, game cards, dialogs, social, stats
tests/                integration tests against in-memory Postgres
```
