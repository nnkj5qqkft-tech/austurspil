/**
 * Ride the Bus — pure rules. No rendering, no randomness of its own (RNG is injected).
 *
 * One freshly shuffled 52-card deck per run, dealt without replacement.
 * Four predictions in a row:
 *   1. Red or Black      — colour of card 1
 *   2. Higher or Lower   — card 2 vs card 1 (equal rank loses)
 *   3. Inside or Outside — card 3 vs the range of cards 1 & 2
 *                          (strictly between = inside; strictly beyond = outside; matching either edge loses)
 *   4. Pick a Suit       — suit of card 4
 * Ranks 2…10, J=11, Q=12, K=13, A=14 (Ace high).
 */
import { createDeck, shuffle, type Card, type Rank, type Suit } from '../blackjack/logic';

export type { Card, Rank, Suit };

export type Color = 'red' | 'black';
export type Guess =
  | { round: 1; pick: Color }
  | { round: 2; pick: 'higher' | 'lower' }
  | { round: 3; pick: 'inside' | 'outside' }
  | { round: 4; pick: Suit };
export type RoundNo = 1 | 2 | 3 | 4;

export const ROUND_NAMES: Record<RoundNo, string> = { 1: 'Red or Black', 2: 'Higher or Lower', 3: 'Inside or Outside', 4: 'Pick a Suit' };
export const SUIT_NAMES: Record<Suit, string> = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };
export const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };

const RANK_VALUE: Record<Rank, number> = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14 };
export const rankValue = (r: Rank) => RANK_VALUE[r];
export const colorOf = (s: Suit): Color => (s === 'H' || s === 'D' ? 'red' : 'black');
export const rankName = (r: Rank) => ({ J: 'Jack', Q: 'Queen', K: 'King', A: 'Ace' } as Partial<Record<Rank, string>>)[r] ?? r;
export const cardName = (c: Card) => `${rankName(c.rank)} of ${SUIT_NAMES[c.suit]}`;
export const shortName = (c: Card) => `${c.rank}${SUIT_SYMBOL[c.suit]}`;

/* ─────────────── comparisons ─────────────── */

export type Compare = 'higher' | 'lower' | 'equal';
export function compareRank(next: Card, prev: Card): Compare {
  const a = rankValue(next.rank), b = rankValue(prev.rank);
  return a > b ? 'higher' : a < b ? 'lower' : 'equal';
}

export type Position = 'inside' | 'outside' | 'edge';
/** Where `c` falls relative to the two earlier cards' ranks. Matching either bound is 'edge'. */
export function positionOf(c: Card, a: Card, b: Card): Position {
  const lo = Math.min(rankValue(a.rank), rankValue(b.rank));
  const hi = Math.max(rankValue(a.rank), rankValue(b.rank));
  const v = rankValue(c.rank);
  if (v === lo || v === hi) return 'edge';
  return v > lo && v < hi ? 'inside' : 'outside';
}

/* ─────────────── evaluation ─────────────── */

export interface Verdict { correct: boolean; actual: string; reason: string }

/** Judge a guess given the cards already showing (`prior`) and the newly revealed card. */
export function evaluate(guess: Guess, prior: Card[], revealed: Card): Verdict {
  switch (guess.round) {
    case 1: {
      const col = colorOf(revealed.suit);
      return { correct: col === guess.pick, actual: col, reason: `${cardName(revealed)} is ${col}.` };
    }
    case 2: {
      const cmp = compareRank(revealed, prior[0]);
      if (cmp === 'equal') return { correct: false, actual: 'equal', reason: `${cardName(revealed)} matches the ${rankName(prior[0].rank)} — an equal rank loses.` };
      return { correct: cmp === guess.pick, actual: cmp, reason: `${rankName(revealed.rank)} is ${cmp} than ${rankName(prior[0].rank)}.` };
    }
    case 3: {
      const pos = positionOf(revealed, prior[0], prior[1]);
      const lo = rankValue(prior[0].rank) <= rankValue(prior[1].rank) ? prior[0] : prior[1];
      const hi = lo === prior[0] ? prior[1] : prior[0];
      const range = `${rankName(lo.rank)}–${rankName(hi.rank)}`;
      if (pos === 'edge') return { correct: false, actual: 'edge', reason: `${rankName(revealed.rank)} matches an edge of ${range} — that loses.` };
      return { correct: pos === guess.pick, actual: pos, reason: `${rankName(revealed.rank)} is ${pos === 'inside' ? 'between' : 'outside'} ${range}.` };
    }
    case 4:
      return { correct: revealed.suit === guess.pick, actual: revealed.suit, reason: `${cardName(revealed)} — ${SUIT_NAMES[revealed.suit].toLowerCase()}.` };
  }
}

/* ─────────────── run state machine ─────────────── */

export interface Run {
  deck: Card[]; // remaining, top = deck[0]
  revealed: Card[]; // cards turned so far (0–4)
  guesses: Guess[];
  verdicts: Verdict[];
  status: 'playing' | 'won' | 'lost';
}

/** Current round (1–4) while playing; the round the run ended on otherwise. */
export const currentRound = (r: Run): RoundNo => Math.min(4, r.revealed.length + (r.status === 'playing' ? 1 : 0)) as RoundNo;
/** Highest round the player reached (1–4). A completed ride reached 4 and won it. */
export const roundReached = (r: Run): RoundNo => Math.max(1, r.revealed.length) as RoundNo;

export function newRun(rand: () => number): Run {
  return { deck: shuffle(createDeck(), rand), revealed: [], guesses: [], verdicts: [], status: 'playing' };
}

/**
 * Lock in a guess and reveal the next card. Pure.
 * Ignored (returns the same object) if the run is over or the guess is for a different
 * round than the current one — this is what makes double-clicks harmless.
 */
export function play(run: Run, guess: Guess): Run {
  if (run.status !== 'playing' || guess.round !== run.revealed.length + 1 || run.deck.length === 0) return run;
  const [card, ...deck] = run.deck;
  const verdict = evaluate(guess, run.revealed, card);
  const revealed = [...run.revealed, card];
  const status = !verdict.correct ? 'lost' : revealed.length === 4 ? 'won' : 'playing';
  return { deck, revealed, guesses: [...run.guesses, guess], verdicts: [...run.verdicts, verdict], status };
}

/* ─────────────── helpers for the UI ─────────────── */

/** Rule reminder shown before the player chooses. */
export function roundHint(run: Run): string {
  const r = run.revealed;
  switch (currentRound(run)) {
    case 1: return 'Hearts and diamonds are red; spades and clubs are black.';
    case 2: return `Will the next card rank above or below the ${rankName(r[0].rank)}? Ace is high. An equal rank loses.`;
    case 3: {
      const lo = Math.min(rankValue(r[0].rank), rankValue(r[1].rank));
      const hi = Math.max(rankValue(r[0].rank), rankValue(r[1].rank));
      const name = (v: number) => rankName((Object.keys(RANK_VALUE) as Rank[]).find((k) => RANK_VALUE[k] === v)!);
      const gap = hi - lo - 1;
      return `Inside means strictly between ${name(lo)} and ${name(hi)}${gap === 0 ? ' — there are no ranks between them' : ''}. Matching ${name(lo)} or ${name(hi)} loses.`;
    }
    case 4: return 'Name the suit of the last card.';
  }
}

/**
 * How many of the *unseen* cards would make each option correct. Based only on cards
 * the player can see (not the hidden order), so it's information, not a peek.
 */
export function outs(run: Run): Record<string, number> {
  const seen = new Set(run.revealed.map((c) => c.id));
  const unseen = createDeck().filter((c) => !seen.has(c.id));
  const count = (f: (c: Card) => boolean) => unseen.filter(f).length;
  const r = run.revealed;
  switch (currentRound(run)) {
    case 1: return { red: count((c) => colorOf(c.suit) === 'red'), black: count((c) => colorOf(c.suit) === 'black') };
    case 2: return { higher: count((c) => compareRank(c, r[0]) === 'higher'), lower: count((c) => compareRank(c, r[0]) === 'lower') };
    case 3: return { inside: count((c) => positionOf(c, r[0], r[1]) === 'inside'), outside: count((c) => positionOf(c, r[0], r[1]) === 'outside') };
    case 4: return Object.fromEntries((['S', 'H', 'D', 'C'] as Suit[]).map((s) => [s, count((c) => c.suit === s)]));
  }
}
export const unseenCount = (run: Run) => 52 - run.revealed.length;
