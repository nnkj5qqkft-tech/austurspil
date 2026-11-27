/**
 * Red Baron — pure flight simulation. No DOM, no canvas.
 * World units: the playfield is 600 units tall; x grows to the right.
 * 10 world units = 1 metre of distance.
 */
import { mulberry32 } from '../../lib/rng';

export const WORLD_H = 600;
export const GROUND_Y = 548;
export const CEILING_Y = 36;
export const UNITS_PER_METRE = 10;

export const PHYS = {
  gravity: 940,
  lift: 1980, // upward accel while holding
  dive: 700,
  maxUp: -330,
  maxDown: 420,
  damping: 2.6,
  baseSpeed: 230,
  maxSpeedBonus: 170,
  fuelDrain: 1 / 21, // full tank ≈ 21 s
  ringRefuel: 0.5,
};

export interface Plane { y: number; vy: number; pitch: number }
export interface StarE { kind: 'star'; id: number; x: number; y: number; baseY: number; amp: number; phase: number; taken: boolean }
export interface Puff { dx: number; dy: number; r: number }
export interface StormE { kind: 'storm'; id: number; x: number; y: number; baseY: number; amp: number; freq: number; phase: number; puffs: Puff[]; w: number }
export interface RingE { kind: 'ring'; id: number; x: number; y: number; baseY: number; gap: number; amp: number; freq: number; phase: number; state: 'open' | 'passed' | 'missed' }
export interface GustE { kind: 'gust'; id: number; x: number; w: number; force: number }
export type Entity = StarE | StormE | RingE | GustE;

export type CrashCause = 'ground' | 'storm' | 'beacon';
export type GameEvent =
  | { type: 'star'; x: number; y: number }
  | { type: 'ring'; x: number; y: number }
  | { type: 'ring-missed' }
  | { type: 'crash'; cause: CrashCause }
  | { type: 'phase'; phase: number }
  | { type: 'fuel-low' }
  | { type: 'fuel-empty' };

export const PHASES = [
  { name: 'Calm Air', from: 0, blurb: 'Gentle winds. Learn the stick.' },
  { name: 'Cloud Bank', from: 300, blurb: 'Storm cells ahead — keep clear of the dark.' },
  { name: 'Crosswinds', from: 900, blurb: 'Drifting cells, roaming gates, gusts.' },
  { name: 'Storm Front', from: 1800, blurb: 'Tight gates. Fast air. Good luck.' },
] as const;

export interface GameState {
  status: 'ready' | 'flying' | 'crashed';
  t: number;
  dist: number; // world x of the plane
  speed: number;
  plane: Plane;
  fuel: number;
  stars: number;
  rings: number;
  ringsMissed: number;
  maxPhase: number;
  phase: number;
  entities: Entity[];
  nextSpawnX: number;
  lastRingY: number;
  crash: CrashCause | null;
  events: GameEvent[];
  rand: () => number;
  nextId: number;
  fuelWarned: boolean;
}

export interface Input { lift: boolean; dive: boolean }

/** Plane hitbox: two circles relative to plane centre (unrotated, forgiving). */
export const HITBOX = [
  { dx: -6, dy: 0, r: 15 },
  { dx: 22, dy: 0, r: 10 },
];

export const metres = (s: Pick<GameState, 'dist'>) => s.dist / UNITS_PER_METRE;
export const phaseAt = (m: number) => {
  let p = 0;
  PHASES.forEach((ph, i) => { if (m >= ph.from) p = i; });
  return p;
};

export function createGame(seed: number): GameState {
  const s: GameState = {
    status: 'ready',
    t: 0,
    dist: 0,
    speed: PHYS.baseSpeed,
    plane: { y: 250, vy: 0, pitch: 0 },
    fuel: 1,
    stars: 0,
    rings: 0,
    ringsMissed: 0,
    maxPhase: 0,
    phase: 0,
    entities: [],
    nextSpawnX: 520,
    lastRingY: 260,
    crash: null,
    events: [],
    rand: mulberry32(seed),
    nextId: 1,
    fuelWarned: false,
  };
  ensureSpawned(s);
  return s;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Generate one "chunk" of course: star pattern, optional storms/gust, and a checkpoint ring at its end. */
function spawnChunk(s: GameState) {
  const r = s.rand;
  const x0 = s.nextSpawnX;
  const m = x0 / UNITS_PER_METRE;
  const phase = phaseAt(m);
  const len = lerp(1050, 1250, r()) + phase * 40;
  const ringX = x0 + len;

  const gap = [178, 158, 142, 128][phase];
  const ringY = Math.round(lerp(130, GROUND_Y - 130, r()));
  const ringAmp = phase >= 2 ? lerp(20, phase === 3 ? 70 : 45, r()) : 0;
  const prevY = s.lastRingY;

  // Stars: a gentle arc along the corridor between rings, sometimes a bonus line off-corridor
  const starCount = 4 + Math.floor(r() * 3);
  const sx0 = x0 + 160;
  for (let i = 0; i < starCount; i++) {
    const t = i / (starCount - 1);
    const x = sx0 + t * (len * 0.55);
    const y = lerp(prevY, ringY, (x - x0) / len) + Math.sin(t * Math.PI) * (r() < 0.5 ? -60 : 60);
    s.entities.push({ kind: 'star', id: s.nextId++, x, y, baseY: y, amp: phase >= 2 ? 10 : 0, phase: r() * 6, taken: false });
  }

  // Storm cells — kept away from the straight corridor so the course is always flyable
  const stormCount = phase === 0 ? 0 : phase === 1 ? 1 + Math.floor(r() * 2) : phase === 2 ? 2 : 2 + Math.floor(r() * 2);
  for (let i = 0; i < stormCount; i++) {
    const x = x0 + len * lerp(0.35, 0.85, (i + r()) / Math.max(1, stormCount));
    const corridorY = lerp(prevY, ringY, (x - x0) / len);
    const puffs: Puff[] = [];
    const n = 3 + Math.floor(r() * 3);
    let w = 0;
    for (let k = 0; k < n; k++) {
      const pr = lerp(26, 46, r());
      puffs.push({ dx: k * 34 - (n * 34) / 2, dy: (r() - 0.5) * 30, r: pr });
      w = Math.max(w, Math.abs(k * 34 - (n * 34) / 2) + pr);
    }
    const amp = phase >= 2 ? lerp(25, phase === 3 ? 70 : 50, r()) : 0;
    const clearance = 60 + 125 + amp; // cloud body + plane-sized gap + drift
    const above = r() < 0.5;
    let y = above ? corridorY - clearance : corridorY + clearance;
    if (y < CEILING_Y + 40 || y > GROUND_Y - 60) y = above ? corridorY + clearance : corridorY - clearance;
    if (y < CEILING_Y + 40 || y > GROUND_Y - 60) continue; // no safe placement — skip
    s.entities.push({ kind: 'storm', id: s.nextId++, x, y, baseY: y, amp, freq: lerp(0.5, 1.1, r()), phase: r() * 6, puffs, w });
  }

  // Gusts (vertical wind columns) from Crosswinds onward
  if (phase >= 2 && r() < 0.55) {
    const dir = r() < 0.5 ? -1 : 1;
    s.entities.push({ kind: 'gust', id: s.nextId++, x: x0 + len * lerp(0.15, 0.5, r()), w: lerp(120, 200, r()), force: dir * lerp(380, phase === 3 ? 720 : 560, r()) });
  }

  s.entities.push({ kind: 'ring', id: s.nextId++, x: ringX, y: ringY, baseY: ringY, gap, amp: ringAmp, freq: lerp(0.6, 1, r()), phase: r() * 6, state: 'open' });
  s.lastRingY = ringY;
  s.nextSpawnX = ringX;
}

function ensureSpawned(s: GameState) {
  while (s.nextSpawnX < s.dist + 2200) spawnChunk(s);
  s.entities = s.entities.filter((e) => e.x > s.dist - 600);
}

const circleHit = (ax: number, ay: number, ar: number, bx: number, by: number, br: number) => {
  const dx = ax - bx, dy = ay - by;
  return dx * dx + dy * dy < (ar + br) * (ar + br);
};

export function planeHits(s: GameState, cx: number, cy: number, r: number) {
  return HITBOX.some((h) => circleHit(s.dist + h.dx, s.plane.y + h.dy, h.r, cx, cy, r));
}

export const BEACON_R = 11;

/** Advance the simulation by dt seconds. Mutates and returns state. */
export function step(s: GameState, input: Input, dt: number): GameState {
  s.events = [];
  if (s.status === 'crashed') return s;
  s.t += dt;

  if (s.status === 'ready') {
    // idle bob, waiting for first input
    s.plane.y = 250 + Math.sin(s.t * 2) * 8;
    s.plane.pitch = Math.cos(s.t * 2) * 0.04;
    if (input.lift) s.status = 'flying';
    else return s;
  }

  const m = metres(s);
  s.speed = PHYS.baseSpeed + Math.min(PHYS.maxSpeedBonus, m * 0.07);
  const p = s.plane;

  // forces
  let ay = PHYS.gravity;
  const engine = s.fuel > 0;
  if (input.lift && engine) ay -= PHYS.lift;
  if (input.dive) ay += PHYS.dive;
  for (const e of s.entities) {
    if (e.kind === 'gust' && Math.abs(e.x - s.dist) < e.w / 2) ay += e.force;
  }
  p.vy += ay * dt;
  p.vy -= p.vy * PHYS.damping * dt;
  p.vy = Math.max(PHYS.maxUp, Math.min(PHYS.maxDown, p.vy));
  p.y += p.vy * dt;
  if (p.y < CEILING_Y) { p.y = CEILING_Y; p.vy = Math.max(0, p.vy); }
  const targetPitch = Math.atan2(p.vy, s.speed * 1.4);
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 10);

  s.dist += s.speed * dt;

  // fuel
  s.fuel = Math.max(0, s.fuel - PHYS.fuelDrain * dt);
  if (s.fuel < 0.25 && !s.fuelWarned) { s.fuelWarned = true; s.events.push({ type: 'fuel-low' }); }
  if (s.fuel === 0 && engine) s.events.push({ type: 'fuel-empty' });

  // phase
  const ph = phaseAt(metres(s));
  if (ph !== s.phase) { s.phase = ph; s.maxPhase = Math.max(s.maxPhase, ph); s.events.push({ type: 'phase', phase: ph }); }

  // entities
  for (const e of s.entities) {
    if (e.kind === 'star') {
      e.y = e.baseY + Math.sin(s.t * 2 + e.phase) * e.amp;
      if (!e.taken && planeHits(s, e.x, e.y, 14)) {
        e.taken = true;
        s.stars++;
        s.events.push({ type: 'star', x: e.x, y: e.y });
      }
    } else if (e.kind === 'storm') {
      e.y = e.baseY + Math.sin(s.t * e.freq + e.phase) * e.amp;
      if (Math.abs(e.x - s.dist) < e.w + 40) {
        for (const pf of e.puffs) {
          if (planeHits(s, e.x + pf.dx, e.y + pf.dy, pf.r * 0.8)) { crash(s, 'storm'); return s; }
        }
      }
    } else if (e.kind === 'ring') {
      e.y = e.baseY + Math.sin(s.t * e.freq + e.phase) * e.amp;
      const top = e.y - e.gap / 2, bot = e.y + e.gap / 2;
      if (planeHits(s, e.x, top, BEACON_R) || planeHits(s, e.x, bot, BEACON_R)) { crash(s, 'beacon'); return s; }
      if (e.state === 'open' && s.dist >= e.x) {
        if (p.y > top && p.y < bot) {
          e.state = 'passed';
          s.rings++;
          s.fuel = Math.min(1, s.fuel + PHYS.ringRefuel);
          if (s.fuel >= 0.25) s.fuelWarned = false;
          s.events.push({ type: 'ring', x: e.x, y: e.y });
        } else {
          e.state = 'missed';
          s.ringsMissed++;
          s.events.push({ type: 'ring-missed' });
        }
      }
    }
  }

  if (p.y + 14 >= GROUND_Y) { p.y = GROUND_Y - 14; crash(s, 'ground'); return s; }

  ensureSpawned(s);
  return s;
}

function crash(s: GameState, cause: CrashCause) {
  s.status = 'crashed';
  s.crash = cause;
  s.events.push({ type: 'crash', cause });
}

export const CRASH_COPY: Record<CrashCause, string> = {
  ground: 'Touched down in the treeline.',
  storm: 'Flew into a storm cell.',
  beacon: 'Clipped a checkpoint beacon.',
};

export interface FlightSummary { metres: number; stars: number; rings: number; ringsMissed: number; phase: number; seconds: number; cause: CrashCause | null }
export const summarize = (s: GameState): FlightSummary => ({
  metres: Math.floor(metres(s)), stars: s.stars, rings: s.rings, ringsMissed: s.ringsMissed, phase: s.maxPhase, seconds: s.t, cause: s.crash,
});
