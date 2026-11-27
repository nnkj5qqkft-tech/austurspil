import { describe, expect, it } from 'vitest';
import { createGame, GROUND_Y, metres, phaseAt, PHYS, step, type RingE, type StarE } from './engine';

const idle = { lift: false, dive: false };
const climb = { lift: true, dive: false };

function run(s: ReturnType<typeof createGame>, seconds: number, input = idle) {
  for (let t = 0; t < seconds && s.status !== 'crashed'; t += 1 / 60) step(s, input, 1 / 60);
  return s;
}

describe('Red Baron engine', () => {
  it('waits in ready state until the first lift input', () => {
    const s = createGame(1);
    run(s, 2);
    expect(s.status).toBe('ready');
    expect(s.dist).toBe(0);
    step(s, climb, 1 / 60);
    expect(s.status).toBe('flying');
  });

  it('climbs while lift is held and falls without it', () => {
    const s = createGame(2);
    step(s, climb, 1 / 60);
    const y0 = s.plane.y;
    run(s, 0.4, climb);
    expect(s.plane.y).toBeLessThan(y0);
    const y1 = s.plane.y;
    run(s, 0.6, idle);
    expect(s.plane.y).toBeGreaterThan(y1);
  });

  it('crashes into the ground when the pilot lets go', () => {
    const s = createGame(3);
    step(s, climb, 1 / 60);
    run(s, 10, idle);
    expect(s.status).toBe('crashed');
    expect(s.crash).toBe('ground');
    expect(s.plane.y).toBeLessThanOrEqual(GROUND_Y);
  });

  it('never flies above the ceiling', () => {
    const s = createGame(4);
    run(s, 3, climb);
    expect(s.plane.y).toBeGreaterThanOrEqual(36);
  });

  it('drains fuel, and without fuel lift no longer works', () => {
    const s = createGame(5);
    step(s, climb, 1 / 60);
    s.fuel = 0.001;
    run(s, 0.1, climb);
    expect(s.fuel).toBe(0);
    const y = s.plane.y;
    run(s, 0.5, climb);
    expect(s.plane.y).toBeGreaterThan(y);
  });

  it('collects a star the plane flies through', () => {
    const s = createGame(6);
    step(s, climb, 1 / 60);
    s.entities = s.entities.filter((e) => e.kind !== 'storm' && e.kind !== 'ring');
    const star: StarE = { kind: 'star', id: 999, x: s.dist + 30, y: s.plane.y, baseY: s.plane.y, amp: 0, phase: 0, taken: false };
    s.entities.push(star);
    step(s, idle, 1 / 60);
    expect(star.taken).toBe(true);
    expect(s.stars).toBe(1);
  });

  it('passing between beacons counts a gate and refuels', () => {
    const s = createGame(7);
    step(s, climb, 1 / 60);
    s.entities = [];
    s.nextSpawnX = 1e9; // stop spawning
    s.fuel = 0.3;
    const ring: RingE = { kind: 'ring', id: 1, x: s.dist + 2, y: s.plane.y, baseY: s.plane.y, gap: 160, amp: 0, freq: 0, phase: 0, state: 'open' };
    s.entities.push(ring);
    step(s, { lift: true, dive: false }, 1 / 60);
    expect(ring.state).toBe('passed');
    expect(s.rings).toBe(1);
    expect(s.fuel).toBeGreaterThan(0.3 + PHYS.ringRefuel - 0.01);
  });

  it('flying past a gate outside the beacons marks it missed', () => {
    const s = createGame(8);
    step(s, climb, 1 / 60);
    s.entities = [];
    s.nextSpawnX = 1e9;
    const ring: RingE = { kind: 'ring', id: 1, x: s.dist + 2, y: s.plane.y + 300, baseY: s.plane.y + 300, gap: 120, amp: 0, freq: 0, phase: 0, state: 'open' };
    s.entities.push(ring);
    step(s, climb, 1 / 60);
    expect(ring.state).toBe('missed');
    expect(s.ringsMissed).toBe(1);
  });

  it('progresses through difficulty phases by distance', () => {
    expect(phaseAt(0)).toBe(0);
    expect(phaseAt(350)).toBe(1);
    expect(phaseAt(1000)).toBe(2);
    expect(phaseAt(2500)).toBe(3);
  });

  it('generates the same course for the same seed', () => {
    const a = createGame(42), b = createGame(42);
    expect(a.entities.map((e) => [e.kind, Math.round(e.x)])).toEqual(b.entities.map((e) => [e.kind, Math.round(e.x)]));
    expect(metres(a)).toBe(0);
  });

  it('only spawns storm cells after Calm Air', () => {
    const s = createGame(9);
    const early = s.entities.filter((e) => e.kind === 'storm' && e.x < 3000);
    expect(early.length).toBe(0);
  });
});

describe('course fairness', () => {
  it('a simple autopilot that aims at the next gate can fly deep into the course', () => {
    const results: number[] = [];
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const s = createGame(seed);
      step(s, climb, 1 / 60);
      for (let i = 0; i < 60 * 120 && s.status !== 'crashed'; i++) {
        const next = s.entities.filter((e): e is RingE => e.kind === 'ring' && e.state === 'open' && e.x > s.dist).sort((a, b) => a.x - b.x)[0];
        const target = next ? next.y : 300;
        const predicted = s.plane.y + s.plane.vy * 0.12;
        step(s, { lift: predicted > target, dive: false }, 1 / 60);
      }
      results.push(Math.floor(metres(s)));
    }
    const median = [...results].sort((a, b) => a - b)[Math.floor(results.length / 2)];
    expect(median, `distances ${results.join(', ')}`).toBeGreaterThan(900);
  });
});
