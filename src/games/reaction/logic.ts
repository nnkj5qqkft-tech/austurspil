/** Reaction timer rules — pure state machine. Times in ms (performance.now()). */

export const MIN_DELAY = 1200;
export const MAX_DELAY = 4200;
export const SERIES_LEN = 5;
/** Anything faster than this after the signal is treated as an anticipation, not a reaction. */
export const ANTICIPATION_MS = 80;

export type Phase =
  | { kind: 'idle' }
  | { kind: 'waiting'; startedAt: number; goAt: number }
  | { kind: 'go'; goAt: number }
  | { kind: 'result'; ms: number }
  | { kind: 'false-start'; early: number }
  | { kind: 'series-done' };

export interface Attempt { ms: number | null; falseStart: boolean }
export interface ReactionState { phase: Phase; attempts: Attempt[] }

export const initial = (): ReactionState => ({ phase: { kind: 'idle' }, attempts: [] });

export const randomDelay = (r: number) => Math.round(MIN_DELAY + r * (MAX_DELAY - MIN_DELAY));

export function arm(s: ReactionState, now: number, r: number): ReactionState {
  const attempts = s.phase.kind === 'series-done' ? [] : s.attempts;
  return { attempts, phase: { kind: 'waiting', startedAt: now, goAt: now + randomDelay(r) } };
}

/** Called by the UI timer when the signal should show. */
export function signal(s: ReactionState, now: number): ReactionState {
  if (s.phase.kind !== 'waiting' || now < s.phase.goAt) return s;
  // goAt becomes the moment the signal was actually shown
  return { ...s, phase: { kind: 'go', goAt: now } };
}

/** Player input. During 'waiting' (or impossibly fast after go) this is a false start. */
export function press(s: ReactionState, now: number): ReactionState {
  const p = s.phase;
  if (p.kind === 'waiting') {
    if (now >= p.goAt) return press({ ...s, phase: { kind: 'go', goAt: p.goAt } }, now);
    return { attempts: [...s.attempts, { ms: null, falseStart: true }], phase: { kind: 'false-start', early: Math.round(p.goAt - now) } };
  }
  if (p.kind === 'go') {
    const ms = Math.round(now - p.goAt);
    if (ms < ANTICIPATION_MS) return { attempts: [...s.attempts, { ms: null, falseStart: true }], phase: { kind: 'false-start', early: 0 } };
    const attempts = [...s.attempts, { ms, falseStart: false }];
    return { attempts, phase: validCount(attempts) >= SERIES_LEN ? { kind: 'series-done' } : { kind: 'result', ms } };
  }
  return s;
}

export const validCount = (a: Attempt[]) => a.filter((x) => !x.falseStart).length;
export const validTimes = (a: Attempt[]) => a.filter((x) => !x.falseStart).map((x) => x.ms as number);
export function average(a: Attempt[]): number | null {
  const t = validTimes(a);
  return t.length ? Math.round(t.reduce((s, x) => s + x, 0) / t.length) : null;
}
export function best(a: Attempt[]): number | null {
  const t = validTimes(a);
  return t.length ? Math.min(...t) : null;
}

export function rating(ms: number): { label: string; tier: 0 | 1 | 2 | 3 } {
  if (ms < 200) return { label: 'Lightning', tier: 3 };
  if (ms < 260) return { label: 'Sharp', tier: 2 };
  if (ms < 340) return { label: 'Steady', tier: 1 };
  return { label: 'Warming up', tier: 0 };
}
