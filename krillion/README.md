# Krillion — Gaming Edition

Track your gaming life: discover games, keep a library and backlog, rate and review, build collections, and see your statistics.

**Play it:** https://nnkj5qqkft-tech.github.io/austurspil/krillion/

Krillion is a fully static site. There's no server and no account. Your profile and everything you track live in your own browser, in a PostgreSQL database (PGlite, compiled to WebAssembly) stored in IndexedDB. Clearing site data or switching browsers starts fresh, so use **Settings → Game data → Export** to keep a copy.

## Game data

Games, artwork, screenshots, trailers and release dates come from [RAWG](https://rawg.io). Each player pastes their own free key (from rawg.io/apidocs) during setup or in **Settings → Game data**. The key is stored only in that browser and sent only to RAWG. Responses are cached in the local database, and identical requests made at the same time are only sent once.

Krillion never makes up game information. When RAWG doesn't have something, the page says "Not available".

## What's included

- **Discovery:** filters (platform, genre, modes, features, year, critic score, developer, publisher) that are kept in the URL, sorting, grid/compact/list views, infinite scroll, Trending / New / Upcoming / Top Rated, and a random game.
- **Game pages:** overview, media (fullscreen viewer, trailers), your review, details, and related games (sequels, DLC, series, same developer, similar).
- **Library:** 8 statuses, hours, dates, platform, notes, completion %, playthroughs and favorites; filters, saved views, bulk edit, table view, CSV/JSON export, and play sessions.
- **Backlog:** drag-and-drop priority, monthly goal, a weighted "what next?" picker, and wishlist release reminders.
- **Reviews:** 1–10 ratings in half points with optional categories; rich text with `||spoilers||`; drafts.
- **Collections:** ranked or unranked, drag to reorder, notes, cover choice.
- **Also:** statistics (heatmap, charts, yearly recap image), release calendar, explained recommendations, compare up to 4 games, ⌘K search, themes and accent colours, and keyboard shortcuts.

**Not in the static version:** accounts, friends, social feeds, discussions, shared or public reviews, moderation, news, and Steam prices/languages. Those need a server, and Steam's store API doesn't allow requests from browsers. The server-based version is in the git history (commit `e1463ba`).

## Develop

Requires Node 20+.

```bash
cd krillion
npm install
npm run dev        # http://localhost:3000
npm test           # integration tests against an in-memory PGlite with the real migrations
npm run typecheck
NEXT_PUBLIC_BASE_PATH=/austurspil/krillion npm run build   # static site in out/
```

`db/migrations/*.sql` are bundled into `src/server/migrations.gen.ts` by `scripts/gen-migrations.mjs`, which runs automatically before `dev`, `build` and `test`. The "server" code in `src/server/` runs in the browser: `src/lib/client.ts` passes each `api()` call to `src/server/router.ts`, with no network involved.

## Deploy

The site is served from the `krillion/` folder of the repository's `gh-pages` branch, next to the arcade. To publish an update:

```bash
NEXT_PUBLIC_BASE_PATH=/austurspil/krillion npm run build
# then copy out/ into krillion/ on the gh-pages branch and push
```
