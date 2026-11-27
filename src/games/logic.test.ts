import { describe, expect, it } from 'vitest';
import * as R from './reaction/logic';
import * as P from './probability/logic';
import * as M from './memory/logic';
import { mulberry32 } from '../lib/rng';
import { emptyRecords, parseSave, defaultSave, loadSave, writeSave, STORAGE_KEY, type KV } from '../lib/storage';
import { earnedThemes } from '../lib/themes';

describe('Reaction', () => {
  it('measures milliseconds from the signal', () => {
    let s = R.arm(R.initial(), 1000, 0); // delay = MIN_DELAY
    const goAt = 1000 + R.MIN_DELAY;
    s = R.signal(s, goAt);
    expect(s.phase.kind).toBe('go');
    s = R.press(s, goAt + 231);
    expect(s.phase).toEqual({ kind: 'result', ms: 231 });
  });
  it('detects false starts before the signal', () => {
    let s = R.arm(R.initial(), 0, 0.5);
    s = R.press(s, 500);
    expect(s.phase.kind).toBe('false-start');
    expect(s.attempts[0].falseStart).toBe(true);
    expect(R.validCount(s.attempts)).toBe(0);
  });
  it('treats impossibly fast responses as anticipation', () => {
    let s = R.arm(R.initial(), 0, 0);
    s = R.signal(s, R.MIN_DELAY);
    s = R.press(s, R.MIN_DELAY + 40);
    expect(s.phase.kind).toBe('false-start');
  });
  it('randomised delay stays within bounds', () => {
    expect(R.randomDelay(0)).toBe(R.MIN_DELAY);
    expect(R.randomDelay(0.9999)).toBeLessThanOrEqual(R.MAX_DELAY);
  });
  it('completes a series after five valid attempts and averages them', () => {
    let s = R.initial();
    let t = 0;
    for (const ms of [200, 250, 300, 220, 230]) {
      s = R.arm(s, t, 0); t += R.MIN_DELAY; s = R.signal(s, t); s = R.press(s, t + ms); t += 1000;
    }
    expect(s.phase.kind).toBe('series-done');
    expect(R.average(s.attempts)).toBe(240);
    expect(R.best(s.attempts)).toBe(200);
  });
});

describe('Probability Lab', () => {
  const segs = [1, 1, 2].map((w, i) => ({ id: String(i), label: String(i), color: '#000', weight: w }));
  it('normalises weights', () => expect(P.probabilities(segs)).toEqual([0.25, 0.25, 0.5]));
  it('picks by cumulative probability', () => {
    const p = [0.25, 0.25, 0.5];
    expect(P.pick(p, 0)).toBe(0);
    expect(P.pick(p, 0.3)).toBe(1);
    expect(P.pick(p, 0.99)).toBe(2);
  });
  it('never picks a zero-weight segment', () => {
    const p = [0.5, 0.5, 0, 0];
    for (let r = 0; r < 1; r += 0.01) expect(P.pick(p, r)).toBeLessThan(2);
    expect(P.pick(p, 1)).toBe(1);
  });
  it('lands the pointer inside the chosen segment', () => {
    const p = [0.1, 0.2, 0.3, 0.4];
    const a = P.arcs(p);
    for (let idx = 0; idx < 4; idx++) {
      const rot = P.targetRotation(p, idx, 123, 0.5);
      const pointerAngle = ((360 - (rot % 360)) % 360); // wheel angle under 12 o'clock
      expect(pointerAngle).toBeGreaterThanOrEqual(a[idx].start);
      expect(pointerAngle).toBeLessThan(a[idx].end);
      expect(rot).toBeGreaterThan(123);
    }
  });
  it('observed frequencies converge on predictions', () => {
    const p = P.probabilities(segs);
    const rand = mulberry32(11);
    const counts = [0, 0, 0];
    for (let i = 0; i < 20000; i++) counts[P.pick(p, rand())]++;
    expect(P.tvd(counts, p)).toBeLessThan(0.02);
    expect(P.chiSquare(counts, p)).toBeLessThan(13.8); // p > 0.001 at 2 dof
  });
});

describe('Memory', () => {
  it('creates a board with each sigil exactly twice', () => {
    const b = M.createBoard(8, mulberry32(1));
    expect(b.tiles).toHaveLength(16);
    const counts = new Map<number, number>();
    b.tiles.forEach((t) => counts.set(t.sigil, (counts.get(t.sigil) ?? 0) + 1));
    expect([...counts.values()].every((c) => c === 2)).toBe(true);
  });
  it('matches pairs, counts moves, and blocks a third flip while resolving', () => {
    let b = M.createBoard(2, mulberry32(2));
    const first = 0;
    const pair = b.tiles.findIndex((t, i) => i !== first && t.sigil === b.tiles[first].sigil);
    const other = b.tiles.findIndex((t) => t.sigil !== b.tiles[first].sigil);
    b = M.flip(b, first, 10);
    b = M.flip(b, other, 20);
    expect(b.moves).toBe(1);
    expect(M.isResolving(b)).toBe(true);
    const blocked = M.flip(b, pair, 30);
    expect(blocked).toBe(b);
    b = M.resolve(b);
    b = M.flip(b, first, 40);
    b = M.flip(b, pair, 50);
    expect(b.matches).toBe(1);
    expect(b.moves).toBe(2);
    expect(b.tiles[first].matched && b.tiles[pair].matched).toBe(true);
  });
  it('records finish time when the last pair is found', () => {
    let b = M.createBoard(1, mulberry32(3));
    b = M.flip(b, 0, 100);
    b = M.flip(b, 1, 1600);
    expect(M.isComplete(b)).toBe(true);
    expect(M.elapsed(b, 99999)).toBe(1500);
  });
  it('ignores flipping the same tile twice', () => {
    let b = M.createBoard(2, mulberry32(4));
    b = M.flip(b, 0, 0);
    expect(M.flip(b, 0, 1)).toBe(b);
  });
});

describe('persistence', () => {
  const mem = (): KV & { data: Map<string, string> } => {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
  };
  it('round-trips a save', () => {
    const kv = mem();
    const s = defaultSave();
    s.profiles[0].records.redBaron.bestDistance = 1234;
    expect(writeSave(kv, s)).toBeNull();
    const back = loadSave(kv);
    expect(back.status).toBe('loaded');
    expect(back.data.profiles[0].records.redBaron.bestDistance).toBe(1234);
  });
  it('recovers from corrupted data and keeps a backup', () => {
    const kv = mem();
    kv.setItem(STORAGE_KEY, '{not json');
    const r = loadSave(kv);
    expect(r.status).toBe('recovered');
    expect(r.data.profiles).toHaveLength(1);
    expect(kv.data.get(`${STORAGE_KEY}.corrupt`)).toBe('{not json');
  });
  it('fills in missing record fields from older saves', () => {
    const r = parseSave(JSON.stringify({ version: 1, activeProfileId: 'a', settings: {}, profiles: [{ id: 'a', name: 'Ada', records: { redBaron: { bestDistance: 5 } } }] }));
    expect(r.data.profiles[0].records.redBaron.bestDistance).toBe(5);
    expect(r.data.profiles[0].records.memory.hard.completed).toBe(0);
    expect(r.data.settings.sound).toBe(true);
  });
  it('rejects locked themes in a tampered save', () => {
    const r = parseSave(JSON.stringify({ version: 1, activeProfileId: 'a', settings: {}, profiles: [{ id: 'a', name: 'Ada', theme: 'royal', unlockedThemes: [] }] }));
    expect(r.data.profiles[0].theme).toBe('onyx');
  });
});

describe('theme unlocks', () => {
  it('unlocks from personal records only', () => {
    const r = emptyRecords();
    expect(earnedThemes(r)).toEqual(['onyx']);
    r.redBaron.bestDistance = 1500;
    r.reaction.best = 240;
    r.blackjack.wins = 10;
    expect(earnedThemes(r)).toEqual(['onyx', 'ember', 'glacier', 'royal']);
  });
});
