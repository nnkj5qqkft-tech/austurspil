/**
 * Texas Hold'em — pure card logic. No rendering, RNG injected.
 *
 * Hands are scored as [category, ...tiebreak ranks] and compared lexicographically.
 * Categories: 0 High Card … 8 Straight Flush, 9 Royal Flush (an ace-high straight flush,
 * kept separate only so it can be named; it still compares correctly above every other SF).
 * Ranks: 2–14 (Ace high). The wheel A-2-3-4-5 is a five-high straight (ace plays low).
 */
import { createDeck, shuffle, type Card, type Rank, type Suit } from '../blackjack/logic';

export type { Card, Rank, Suit };

export const CATEGORY_KEYS = [
  'highCard', 'onePair', 'twoPair', 'threeKind', 'straight', 'flush', 'fullHouse', 'fourKind', 'straightFlush', 'royalFlush',
] as const;
export type CategoryKey = (typeof CATEGORY_KEYS)[number];
export type Category = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

const RV: Record<Rank, number> = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14 };
export const rv = (c: Card) => RV[c.rank];
export const RANK_BY_VALUE: Record<number, Rank> = Object.fromEntries(Object.entries(RV).map(([k, v]) => [v, k])) as Record<number, Rank>;

export interface HandValue {
  category: Category;
  /** Category first, then tiebreak values. Compare lexicographically. */
  score: number[];
  /** The five cards that make the hand, ordered by importance (e.g. pair cards first, then kickers). */
  cards: Card[];
}

/** Lexicographic compare of two scores: >0 if a wins, <0 if b wins, 0 tie. */
export function compareScores(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
export const compareHands = (a: HandValue, b: HandValue) => compareScores(a.score, b.score);

/** High card of a straight in these 5 distinct values, or 0. Handles the wheel (A-2-3-4-5 → 5). */
function straightHigh(valsDesc: number[]): number {
  const u = [...new Set(valsDesc)];
  if (u.length !== 5) return 0;
  if (u[0] - u[4] === 4) return u[0];
  if (u[0] === 14 && u[1] === 5 && u[4] === 2) return 5;
  return 0;
}

/** Evaluate exactly five cards. */
export function evaluate5(cards: Card[]): HandValue {
  if (cards.length !== 5) throw new Error('evaluate5 needs exactly 5 cards');
  const sorted = [...cards].sort((a, b) => rv(b) - rv(a));
  const vals = sorted.map(rv);
  const flush = cards.every((c) => c.suit === cards[0].suit);
  const sHigh = straightHigh(vals);

  // group by rank: [value, count], ordered by count desc then value desc
  const counts = new Map<number, number>();
  vals.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const ordered = groups.flatMap(([v]) => sorted.filter((c) => rv(c) === v));

  if (flush && sHigh) {
    const cardsOrdered = sHigh === 5 ? [...sorted.slice(1), sorted[0]] : sorted; // wheel: ace goes last
    return { category: sHigh === 14 ? 9 : 8, score: [sHigh === 14 ? 9 : 8, sHigh], cards: cardsOrdered };
  }
  if (groups[0][1] === 4) return { category: 7, score: [7, groups[0][0], groups[1][0]], cards: ordered };
  if (groups[0][1] === 3 && groups[1][1] === 2) return { category: 6, score: [6, groups[0][0], groups[1][0]], cards: ordered };
  if (flush) return { category: 5, score: [5, ...vals], cards: sorted };
  if (sHigh) return { category: 4, score: [4, sHigh], cards: sHigh === 5 ? [...sorted.slice(1), sorted[0]] : sorted };
  if (groups[0][1] === 3) return { category: 3, score: [3, groups[0][0], groups[1][0], groups[2][0]], cards: ordered };
  if (groups[0][1] === 2 && groups[1][1] === 2) return { category: 2, score: [2, groups[0][0], groups[1][0], groups[2][0]], cards: ordered };
  if (groups[0][1] === 2) return { category: 1, score: [1, groups[0][0], groups[1][0], groups[2][0], groups[3][0]], cards: ordered };
  return { category: 0, score: [0, ...vals], cards: sorted };
}

/** Best five-card hand from 5–7 cards (all C(n,5) combinations). */
export function bestHand(cards: Card[]): HandValue {
  if (cards.length < 5 || cards.length > 7) throw new Error('bestHand needs 5–7 cards');
  assertUnique(cards);
  let best: HandValue | null = null;
  const n = cards.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++)
    for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
      const h = evaluate5([cards[a], cards[b], cards[c], cards[d], cards[e]]);
      if (!best || compareHands(h, best) > 0) best = h;
    }
  return best!;
}

/**
 * Best *category* available from fewer than five cards (pre-flop: 2 cards).
 * With < 5 cards only High Card or pairs/trips/quads are possible.
 */
export function bestCategory(cards: Card[]): Category {
  if (cards.length >= 5) return bestHand(cards).category;
  const counts = new Map<number, number>();
  cards.forEach((c) => counts.set(rv(c), (counts.get(rv(c)) ?? 0) + 1));
  const g = [...counts.values()].sort((a, b) => b - a);
  if (g[0] === 4) return 7;
  if (g[0] === 3) return 3;
  if (g[0] === 2 && g[1] === 2) return 2;
  if (g[0] === 2) return 1;
  return 0;
}

export interface SeatResult { index: number; hand: HandValue }
/** Indices of the winning seat(s); more than one means a split. */
export function winners(hands: HandValue[]): number[] {
  let best: number[] = [];
  hands.forEach((h, i) => {
    if (best.length === 0) { best = [i]; return; }
    const c = compareHands(h, hands[best[0]]);
    if (c > 0) best = [i];
    else if (c === 0) best.push(i);
  });
  return best;
}

/** Which score element first separates a and b (0 = category; ≥1 = kicker/tiebreak index), or -1 if tied. */
export function decidingIndex(a: HandValue, b: HandValue): number {
  for (let i = 0; i < Math.max(a.score.length, b.score.length); i++) if ((a.score[i] ?? 0) !== (b.score[i] ?? 0)) return i;
  return -1;
}

export function assertUnique(cards: Card[]) {
  const ids = new Set<string>();
  for (const c of cards) {
    if (ids.has(c.id)) throw new Error(`Duplicate card ${c.id}`);
    ids.add(c.id);
  }
}

/* ─────────────── dealing ─────────────── */

export interface Deal { holes: Card[][]; board: Card[]; deck: Card[] }

/** Deal `players` two-card hands and a five-card board from one shuffled deck — never duplicates. */
export function deal(players: number, rand: () => number): Deal {
  if (players < 1 || players > 10) throw new Error('1–10 players');
  const deck = shuffle(createDeck(), rand);
  const holes: Card[][] = Array.from({ length: players }, () => []);
  let i = 0;
  for (let r = 0; r < 2; r++) for (let p = 0; p < players; p++) holes[p].push(deck[i++]);
  i++; // burn
  const board = [deck[i++], deck[i++], deck[i++]];
  i++; board.push(deck[i++]); // burn, turn
  i++; board.push(deck[i++]); // burn, river
  return { holes, board, deck: deck.slice(i) };
}

/* ─────────────── example generator (for the academy) ─────────────── */

const SUITS: Suit[] = ['S', 'H', 'D', 'C'];
const mk = (v: number, s: Suit): Card => ({ rank: RANK_BY_VALUE[v], suit: s, id: `${RANK_BY_VALUE[v]}${s}` });
const pickN = <T,>(arr: T[], n: number, rand: () => number) => shuffle(arr, rand).slice(0, n);
const ri = (lo: number, hi: number, rand: () => number) => lo + Math.floor(rand() * (hi - lo + 1));

/** A random five-card hand of exactly the given category (verified by the evaluator). */
export function exampleOf(category: Category, rand: () => number): Card[] {
  for (let attempt = 0; attempt < 200; attempt++) {
    const cards = build(category, rand);
    if (cards && new Set(cards.map((c) => c.id)).size === 5 && evaluate5(cards).category === category) return shuffle(cards, rand);
  }
  throw new Error(`Could not build category ${category}`);
}

function build(cat: Category, rand: () => number): Card[] | null {
  const suit = () => SUITS[ri(0, 3, rand)];
  const values = (n: number, exclude: number[] = []) => pickN([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].filter((v) => !exclude.includes(v)), n, rand);
  const mixedSuits = (vals: number[]) => vals.map((v) => mk(v, suit()));
  switch (cat) {
    case 9: { const s = suit(); return [14, 13, 12, 11, 10].map((v) => mk(v, s)); }
    case 8: { const s = suit(); const h = ri(5, 13, rand); return [0, 1, 2, 3, 4].map((k) => mk(h - k === 1 ? 14 : h - k, s)); }
    case 7: { const [q, k] = values(2); return [...SUITS.map((s) => mk(q, s)), mk(k, suit())]; }
    case 6: { const [t, p] = values(2); return [...pickN(SUITS, 3, rand).map((s) => mk(t, s)), ...pickN(SUITS, 2, rand).map((s) => mk(p, s))]; }
    case 5: { const s = suit(); return values(5).map((v) => mk(v, s)); }
    case 4: { const h = ri(5, 14, rand); return mixedSuits([0, 1, 2, 3, 4].map((k) => (h - k === 1 ? 14 : h - k))); }
    case 3: { const [t, a, b] = values(3); return [...pickN(SUITS, 3, rand).map((s) => mk(t, s)), mk(a, suit()), mk(b, suit())]; }
    case 2: { const [p, q, k] = values(3); return [...pickN(SUITS, 2, rand).map((s) => mk(p, s)), ...pickN(SUITS, 2, rand).map((s) => mk(q, s)), mk(k, suit())]; }
    case 1: { const [p, ...ks] = values(4); return [...pickN(SUITS, 2, rand).map((s) => mk(p, s)), ...ks.map((v) => mk(v, suit()))]; }
    case 0: return mixedSuits(values(5));
  }
}

/* ─────────────── challenge generator ─────────────── */

export interface Matchup { holes: Card[][]; board: Card[]; hands: HandValue[]; winners: number[] }

/**
 * Random heads-up (or n-way) spot with a full board.
 * difficulty 'easy': hands differ in category. 'hard': same category, so kickers/tiebreaks decide (ties allowed).
 */
export function matchup(players: number, difficulty: 'easy' | 'medium' | 'hard', rand: () => number): Matchup {
  for (let attempt = 0; attempt < 400; attempt++) {
    const d = deal(players, rand);
    const hands = d.holes.map((h) => bestHand([...h, ...d.board]));
    const cats = new Set(hands.map((h) => h.category));
    const ok = difficulty === 'medium' || (difficulty === 'easy' ? cats.size === hands.length : cats.size === 1);
    if (ok) return { holes: d.holes, board: d.board, hands, winners: winners(hands) };
  }
  const d = deal(players, rand);
  const hands = d.holes.map((h) => bestHand([...h, ...d.board]));
  return { holes: d.holes, board: d.board, hands, winners: winners(hands) };
}
