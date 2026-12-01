# Austurspil — Free Arcade

A cinematic, Icelandic-styled **free** arcade with five original games. No deposits, wagers, credits, prizes or gambling links — scores and themes are personal achievements with no monetary value. Everything runs locally; nothing is sent to a server.

## Run it

Requires Node 18+ (this machine has Node 22 at `~/.local/node/bin`).

```bash
export PATH="$HOME/.local/node/bin:$PATH"   # only if node isn't on your PATH
npm install
npm run dev        # http://localhost:5173
npm test           # 125 unit tests (game rules, physics, persistence, unlocks)
npm run typecheck
npm run build && npm run preview
```

The localStorage key is still `onyx.save.v1`, so data saved before the rebrand is preserved. Uses `BrowserRouter`; on static hosting, rewrite unknown paths to `index.html`.

## Live site & deploying
Live at **https://nnkj5qqkft-tech.github.io/austurspil/**. It's free and needs no login.

To publish changes, run this. It tests, builds, and pushes `dist/` to the `gh-pages` branch:
```bash
npm run deploy
```
The source lives on `main` (`git push`), and GitHub Pages serves the `gh-pages` branch. Updates usually appear within a minute.

## Games

| Game | Highlights |
|---|---|
| **Red Baron** (flagship) | Canvas side-scroller. Hold Space/↑/touch to climb, release to glide, ↓ to dive. Fly between beacon gates to refuel, collect stars, avoid storm cells and the treeline. Four phases (Calm Air → Cloud Bank → Crosswinds → Storm Front) add drifting storms, moving gates and up/downdrafts. Parallax twilight that darkens as you fly, pause (P/Esc, auto-pause on tab blur), restart (R), distance record, flight summary. |
| **Plinko** | Canvas peg board (12 rows, 13 pockets, 5–100 points). Aim with the slider, ←/→ (Shift for big steps) or by dragging on the board, then drop with the button or Space/Enter. Custom fixed-timestep physics, so the ball you see decides the score. 10-ball challenge with a saved personal best, plus free play. |
| **Texas Hold’em** | A poker hand-learning game in Icelandic (default) or English. **Practice Table:** name your best hand at each street. **Hand Challenge:** who wins, or is it a split (easy/medium/hard)? **Poker Academy:** three levels (learn the rankings with examples, recognise hands, compare hands with kickers). **Showdown:** 2–6 players; predict the winner before the river. Includes a ranking reference, highlighted winning cards, accuracy, streaks, round history, and an animation-speed setting. No chips or betting. |
| **Ride the Bus** | Four calls in a row from a fresh shuffled 52-card deck (no replacement): Red/Black → Higher/Lower → Inside/Outside → Suit. Ace is high, and an equal rank loses rounds 2 and 3. Flip reveals, a custom silver-A card back, a count of how many unseen cards make each option correct, a victory sequence, and stats (rides completed, completion streak, rounds reached). Keys R/B, H/L or ↑/↓, I/O, H/D/S/C or 1–4, N new ride. |
| **Blackjack** | One shuffled 52-card deck (crypto RNG, reshuffle under 15 cards), custom SVG cards, animated deal and hole-card flip, dealer stands on all 17s, soft-hand display, turn indicator, record + round history, accessible rules dialog. Keys: H / S / D. |
| **Reaction** | Random 1.2–4.2 s delay, false-start + anticipation (<80 ms) detection, frame-accurate signal time, 5-shot series with average, personal bests. |
| **Probability Lab** | Adjustable 4-colour spinner (validated colour-blind-safe palette), presets, ×1/×10/×100 spins, predicted-vs-observed chart with table view, convergence plot, chi-square and distance-from-prediction. |
| **Memory** | 12 original sigils, Easy/Medium/Hard (12/16/24 cards), move counter, optional timer, per-difficulty bests. |

## Product features
- Local player profiles (up to 6): create, rename, switch, delete.
- Records page + filterable history; theme unlocks earned by play (Ember, Glacier, Royal, Aurora, Nocturne).
- Sound toggle + volume (Web Audio synth, no files), reduced-motion setting (System / Reduce / Full).
- Compact header with primary nav, a game strip, search (`/` shortcut) and player switcher. On mobile, a slide-out menu (focus-trapped, Esc to close). 360px → ultrawide.
- Empty, loading (lazy routes + skeleton), error (boundary per route), disabled and focus states; corrupted saves are backed up and recovered with a banner.

## Brand & design system (Austurspil)
The attached logo is the visual source of truth.

**Assets**
- `public/brand/austurspil-logo.webp` is the **original logo, unaltered** (1774×887). It's used at its native 2:1 proportions in the homepage hero, with only a soft radial mask so its black backdrop blends into the page.
- `src/components/Brand.tsx` → `BrandMark` + `Wordmark` are **an adaptation, not the logo**. The full artwork doesn't read at header size, so for compact spots (header, mobile menu, footer, favicon) I redrew the star-over-peaks emblem as a simple vector and set "AUSTUR"/"SPIL" in Exo 2 Black Italic, silver and crimson.
- `public/favicon.svg` is the same adapted mark.
- `SpadeRule` (the crimson rule broken by a spade) and `Peaks` (a snow-capped horizon) are motifs taken from the logo.
- All game artwork in `src/components/GameArt.tsx` and the Red Baron canvas (`render.ts`) was redrawn in the brand palette.

**Tokens** (`src/index.css` + `tailwind.config.js`)
- Surfaces: `ink-950…600`, near-black to charcoal.
- Crimson `#e3101c`: primary actions and key highlights only. `crimson-fg` is a fixed legible variant for losses and errors.
- Silver `#dadde1`: titles, metallic edges and secondary controls. `.text-metal` is used on large type only.
- Aurora `#26d678`: atmosphere only (hero, the Red Baron sky, Memory art), never UI state.
- Steel: neutral cold grey.
- Type: Exo 2 (display, italic uppercase via `.title-brand`), Barlow (body), JetBrains Mono (numbers).
- Shape: radii of 2–8px, `.cut` chamfered corners, and `.panel`/`.metal-edge` fine metallic gradient borders.
- Motion: `duration-fast/base/slow` (120/200/420ms) with `ease-brand`.
- Contrast: body ≥ 7:1, faint text ≈ 4.8:1, white on crimson ≈ 4.8:1, crimson text ≈ 6.5:1.

Cosmetic themes (Austur, Eldfjall, Jökull, Gull, Norðurljós, Miðnætti) only tint highlights. Crimson primary actions and the brand surfaces never change. Theme IDs are unchanged, so existing saves keep working.

## Architecture
```
src/
  lib/        types, storage (typed, validated localStorage layer), themes, sound, rng, hooks
  store/      useSyncExternalStore app store (profiles, records, history, settings, toasts)
  games/<g>/  logic.ts / engine.ts (pure rules, unit-tested) + React/Canvas renderer
  components/ Shell (nav), ui primitives, icons, original SVG artwork
  pages/      Home, Records, Themes, Players, Settings
```
Design tokens are CSS variables in `src/index.css` (RGB triplets → Tailwind colours); themes override only accent/atmosphere variables.

## Not finished / known limitations
- **Texas Hold’em:**
  - Icelandic text should be checked by a native speaker. Poker terms (litaröð, ferna, þrenna, hliðarspil…) and rank names are used in simple forms to avoid grammatical-case errors.
  - Card faces use English indices (A K Q J) in both languages.
  - It's a learning game with no betting rounds: there are no opponents' decisions, folding or pot odds.
  - The Showdown deals every hand face-up so you can study them.
  - Round history covers this game only: the last 25 rounds, stored in your player's records.
- **Ride the Bus rule choices** (inspired by the pacing of Ride the Bus in Schedule I, not checked against that game's exact rules):
  - Round 3 compares *ranks*. A card matching either of the first two ranks loses, even if the suit differs.
  - When the first two cards are adjacent ranks, nothing is inside; the hint and the counts say so before you choose.
  - Each round is a single attempt, with no "second chance" or tie push.
  - "Best streak" means completed rides in a row. Abandoning a ride with *New ride* isn't recorded as a run.
  - The flip and victory animations were checked only in a throttled preview pane, so the timing hasn't been seen at full frame rate.
- **Plinko physics notes:**
  - It uses its own physics, not Matter.js: a 1/240 s fixed timestep, circle-vs-circle for pegs and circle-vs-capsule for walls.
  - The ball can move at most ~1.9 units per step, much less than the 14-unit ball+peg contact distance, so it can't pass through a peg.
  - Each peg hit adds a small seeded random sideways kick (±18 u/s), standing in for imperfect peg surfaces. This is what makes drops unpredictable, and it also stops a ball balancing forever on a peg top.
  - If a ball makes no downward progress for 0.8 s, it gets a small nudge. There's also a 20 s hard timeout that scores the ball by its actual x position; across ~200 test drops it never triggered.
  - In tests (600 drops) the outcomes form a bell curve: the three centre pockets get about 43%, each 100-point corner about 1%. The game says the pockets aren't equally likely and doesn't promise exact odds.
  - Rotation/spin isn't simulated; the ball is a sliding disc.
  - The game hasn't been watched at a real 60 fps: the preview pane was hidden and ran about one frame a second. A drop ran to completion and scored correctly, but the full 10-ball end screen wasn't played through in a browser. Its logic is simple and reviewed, but it has no automated UI test.
- The rebrand was checked in a browser pane that throttles animation frames. Still layouts at 375px and 1440px were reviewed, but motion timing (card flights, the menu slide, Red Baron at 60fps) wasn't watched live.
- Probability Lab keeps its validated colour-blind-safe data palette (crimson, teal, violet, amber) instead of brand colours, so chart categories stay distinguishable.
- **Red Baron hasn't been hand-played in a real browser yet.** The preview pane was hidden during development, so animation frames were throttled. Physics and course generation are covered by unit tests, and a headless autopilot reaches the 2-minute cap on most seeds. I also checked still renders. Difficulty and feel still need a human playtest.
- There are no component or end-to-end tests. The tests cover game logic, persistence and unlocks only.
- There's no music or engine loop, only short sound effects.
- Memory uses Tab/Enter keyboard play; there's no arrow-key grid navigation.
- On portrait phones Red Baron is letterboxed and small. It shows a tip to rotate the phone.
- Fonts load from Google Fonts. Offline, the system fonts are used instead.
- Profiles can't be exported or imported.
- Blackjack has Hit and Stand only. Split, double and insurance were out of scope.
