/** Memory — pure board + turn logic. */
import type { MemoryDifficulty } from '../../lib/types';

export const DIFFICULTIES: Record<MemoryDifficulty, { pairs: number; label: string }> = {
  easy: { pairs: 6, label: 'Easy' },
  medium: { pairs: 8, label: 'Medium' },
  hard: { pairs: 12, label: 'Hard' },
};

export interface Tile { id: number; sigil: number; matched: boolean }
export interface Board {
  tiles: Tile[];
  open: number[]; // indices currently face up and unresolved (0–2)
  moves: number; // a move = turning over a pair
  matches: number;
  pairs: number;
  startedAt: number | null;
  finishedAt: number | null;
}

export function createBoard(pairs: number, rand: () => number, sigilCount = 12): Board {
  // choose which sigils to use, then duplicate and shuffle
  const pool = Array.from({ length: sigilCount }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const chosen = pool.slice(0, pairs);
  const deck = [...chosen, ...chosen];
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return { tiles: deck.map((sigil, id) => ({ id, sigil, matched: false })), open: [], moves: 0, matches: 0, pairs, startedAt: null, finishedAt: null };
}

export const isComplete = (b: Board) => b.matches === b.pairs;
/** True while two unmatched tiles are face up and waiting to be turned back. */
export const isResolving = (b: Board) => b.open.length === 2;

export function flip(b: Board, index: number, now: number): Board {
  const t = b.tiles[index];
  if (!t || t.matched || b.open.includes(index) || isResolving(b) || isComplete(b)) return b;
  const startedAt = b.startedAt ?? now;
  if (b.open.length === 0) return { ...b, startedAt, open: [index] };
  const first = b.tiles[b.open[0]];
  const moves = b.moves + 1;
  if (first.sigil === t.sigil) {
    const tiles = b.tiles.map((x, i) => (i === index || i === b.open[0] ? { ...x, matched: true } : x));
    const matches = b.matches + 1;
    return { ...b, startedAt, tiles, open: [], moves, matches, finishedAt: matches === b.pairs ? now : null };
  }
  return { ...b, startedAt, open: [b.open[0], index], moves };
}

/** Turn back a mismatched pair. */
export function resolve(b: Board): Board {
  return isResolving(b) ? { ...b, open: [] } : b;
}

export const isFaceUp = (b: Board, i: number) => b.tiles[i].matched || b.open.includes(i);
export const elapsed = (b: Board, now: number) => (b.startedAt == null ? 0 : (b.finishedAt ?? now) - b.startedAt);
