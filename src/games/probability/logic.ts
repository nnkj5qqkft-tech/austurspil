/** Probability Lab — pure helpers for a weighted spinner experiment. */

export interface Segment { id: string; label: string; color: string; weight: number }

export function probabilities(segs: Segment[]): number[] {
  const total = segs.reduce((s, x) => s + Math.max(0, x.weight), 0);
  return segs.map((x) => (total > 0 ? Math.max(0, x.weight) / total : 0));
}

/** Map a uniform r in [0,1) to a segment index by cumulative probability. */
export function pick(probs: number[], r: number): number {
  let acc = 0;
  for (let i = 0; i < probs.length; i++) {
    acc += probs[i];
    if (r < acc) return i;
  }
  // floating-point slack: return last non-zero segment
  for (let i = probs.length - 1; i >= 0; i--) if (probs[i] > 0) return i;
  return 0;
}

/** Angular span [start, end) in degrees, clockwise from 12 o'clock. */
export function arcs(probs: number[]): { start: number; end: number }[] {
  let a = 0;
  return probs.map((p) => { const s = a; a += p * 360; return { start: s, end: a }; });
}

/**
 * Rotation so the pointer (at 12 o'clock) lands inside segment `idx`.
 * `jitter` in [0,1) chooses a spot inside the segment (kept away from edges).
 */
export function targetRotation(probs: number[], idx: number, current: number, jitter: number, turns = 5): number {
  const { start, end } = arcs(probs)[idx];
  const within = start + (end - start) * (0.15 + 0.7 * jitter);
  const base = current - (current % 360);
  // wheel rotates clockwise by R: the point at angle θ ends at θ+R; we need θ+R ≡ 0 (mod 360)
  return base + turns * 360 + ((360 - within) % 360);
}

export function expected(probs: number[], n: number) { return probs.map((p) => p * n); }

/** Pearson chi-square statistic for observed counts vs expected probabilities. */
export function chiSquare(counts: number[], probs: number[]): number {
  const n = counts.reduce((s, x) => s + x, 0);
  if (n === 0) return 0;
  return counts.reduce((s, o, i) => {
    const e = probs[i] * n;
    return e > 0 ? s + ((o - e) ** 2) / e : s;
  }, 0);
}

/** Total variation distance between observed frequencies and predictions (0 = identical). */
export function tvd(counts: number[], probs: number[]): number {
  const n = counts.reduce((s, x) => s + x, 0);
  if (n === 0) return 0;
  return 0.5 * counts.reduce((s, c, i) => s + Math.abs(c / n - probs[i]), 0);
}

export const PRESETS: { id: string; name: string; weights: number[] }[] = [
  { id: 'even', name: 'Even split', weights: [1, 1, 1, 1] },
  { id: 'tilted', name: 'Tilted', weights: [4, 3, 2, 1] },
  { id: 'rare', name: 'Rare event', weights: [33, 33, 33, 1] },
  { id: 'coin', name: 'Coin flip', weights: [1, 1, 0, 0] },
];
