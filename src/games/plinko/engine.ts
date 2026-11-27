/**
 * Austurspil Plinko — pure 2D physics, no DOM.
 *
 * The visible ball decides the result: there is no pre-chosen pocket. The ball is
 * integrated with a fixed 1/240 s timestep (independent of frame rate), collides with
 * circular pegs and capsule-shaped wall/divider segments, and the pocket is read from
 * where it physically comes to rest.
 *
 * Unpredictability comes from tiny seeded perturbations on each peg contact (modelling
 * imperfect peg surfaces), which also prevents a ball balancing forever on a peg top.
 *
 * World units: board is 680 × 660.
 */
import { mulberry32 } from '../../lib/rng';

export const W = 680;
export const H = 660;
export const CX = W / 2;
export const ROWS = 12;
export const DX = 46; // horizontal peg spacing
export const DY = 42; // vertical row spacing
export const TOP_Y = 112;
export const BOTTOM_Y = TOP_Y + (ROWS - 1) * DY; // 574
export const FLOOR_Y = BOTTOM_Y + 62;
export const DROP_Y = 46;
export const PEG_R = 5;
export const BALL_R = 9;
export const WALL_R = 2; // segment half-thickness
export const STEP = 1 / 240;

export const PHYS = {
  gravity: 1500,
  maxSpeed: 450, // max travel per step = 450/240 ≈ 1.9u, far below BALL_R + PEG_R = 14u → no tunnelling
  pegRestitution: 0.35,
  tangentialKeep: 0.7, // pegs absorb sideways energy, so the ball steps ~half a gap per row
  wallRestitution: 0.9, // side walls kick the ball back into the field…
  wallKeep: 0.1, // …instead of letting it slide down into the corner pockets
  jitter: 18, // max random tangential kick per peg contact (u/s) — imperfect peg surfaces
  airDrag: 0.04,
};

/** Points per pocket, left → right. Edges are hard to reach, centre is most common. */
export const POCKET_POINTS = [100, 50, 30, 20, 15, 10, 5, 10, 15, 20, 30, 50, 100] as const;

export interface Vec { x: number; y: number }
export interface Peg extends Vec { row: number; i: number }
export interface Segment { a: Vec; b: Vec; kind: 'wall' | 'divider' | 'floor' }
export interface Pocket { index: number; x0: number; x1: number; points: number }

export interface Board {
  pegs: Peg[];
  segments: Segment[];
  pockets: Pocket[];
  dropMin: number;
  dropMax: number;
  entryHalf: number;
}

export function createBoard(): Board {
  const pegs: Peg[] = [];
  for (let r = 0; r < ROWS; r++) {
    const n = r + 3;
    for (let i = 0; i < n; i++) pegs.push({ x: CX + (i - (n - 1) / 2) * DX, y: TOP_Y + r * DY, row: r, i });
  }
  const topHalf = DX; // top row outer pegs at CX ± 46
  const bottomHalf = ((ROWS + 2) - 1) / 2 * DX; // 299
  const entryHalf = 70;
  const segments: Segment[] = [];
  for (const s of [-1, 1]) {
    // vertical entry chute → angled shoulder → wall through the outer pegs → pocket side wall
    segments.push({ a: { x: CX + s * entryHalf, y: 0 }, b: { x: CX + s * entryHalf, y: TOP_Y - 30 }, kind: 'wall' });
    segments.push({ a: { x: CX + s * entryHalf, y: TOP_Y - 30 }, b: { x: CX + s * topHalf, y: TOP_Y }, kind: 'wall' });
    segments.push({ a: { x: CX + s * topHalf, y: TOP_Y }, b: { x: CX + s * bottomHalf, y: BOTTOM_Y }, kind: 'wall' });
    segments.push({ a: { x: CX + s * bottomHalf, y: BOTTOM_Y }, b: { x: CX + s * bottomHalf, y: FLOOR_Y }, kind: 'wall' });
  }
  const bottom = pegs.filter((p) => p.row === ROWS - 1);
  for (let i = 1; i < bottom.length - 1; i++) {
    segments.push({ a: { x: bottom[i].x, y: bottom[i].y }, b: { x: bottom[i].x, y: FLOOR_Y }, kind: 'divider' });
  }
  segments.push({ a: { x: CX - bottomHalf, y: FLOOR_Y }, b: { x: CX + bottomHalf, y: FLOOR_Y }, kind: 'floor' });
  const pockets: Pocket[] = [];
  for (let i = 0; i < bottom.length - 1; i++) {
    pockets.push({ index: i, x0: bottom[i].x, x1: bottom[i + 1].x, points: POCKET_POINTS[i] });
  }
  return { pegs, segments, pockets, dropMin: CX - entryHalf + BALL_R + WALL_R + 1, dropMax: CX + entryHalf - BALL_R - WALL_R - 1, entryHalf };
}

export interface Ball extends Vec { vx: number; vy: number }

export type SimEvent =
  | { type: 'peg'; peg: number; impact: number }
  | { type: 'wall'; impact: number }
  | { type: 'land'; pocket: number; points: number; forced: boolean }
  | { type: 'nudge' };

export interface Sim {
  board: Board;
  ball: Ball | null;
  status: 'idle' | 'falling' | 'landed';
  rand: () => number;
  acc: number;
  t: number; // time since drop
  progressY: number;
  progressT: number;
  restT: number;
  nudges: number;
  landed: { pocket: number; points: number; forced: boolean } | null;
  minClearance: number; // smallest ball–peg surface gap seen (diagnostics/tests)
}

export function createSim(board: Board, seed: number): Sim {
  return { board, ball: null, status: 'idle', rand: mulberry32(seed), acc: 0, t: 0, progressY: 0, progressT: 0, restT: 0, nudges: 0, landed: null, minClearance: Infinity };
}

export const clampDrop = (b: Board, x: number) => Math.max(b.dropMin, Math.min(b.dropMax, x));

/** Release a ball at x (clamped into the entry chute). No-op while a ball is in play. */
export function drop(sim: Sim, x: number): boolean {
  if (sim.status === 'falling') return false;
  sim.ball = { x: clampDrop(sim.board, x), y: DROP_Y, vx: 0, vy: 0 };
  sim.status = 'falling';
  sim.acc = 0;
  sim.t = 0;
  sim.progressY = DROP_Y;
  sim.progressT = 0;
  sim.restT = 0;
  sim.nudges = 0;
  sim.landed = null;
  return true;
}

function closestOnSegment(p: Vec, s: Segment): Vec {
  const abx = s.b.x - s.a.x, aby = s.b.y - s.a.y;
  const t = Math.max(0, Math.min(1, ((p.x - s.a.x) * abx + (p.y - s.a.y) * aby) / (abx * abx + aby * aby)));
  return { x: s.a.x + abx * t, y: s.a.y + aby * t };
}

/** Resolve a circle-vs-point contact. Returns impact speed along the normal (0 if none). */
function collide(ball: Ball, cx: number, cy: number, minDist: number, restitution: number, jitter: number, keep = PHYS.tangentialKeep): number {
  const dx = ball.x - cx, dy = ball.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= minDist * minDist) return 0;
  let d = Math.sqrt(d2);
  let nx: number, ny: number;
  if (d < 1e-6) { nx = 0; ny = -1; d = 0; } else { nx = dx / d; ny = dy / d; }
  // positional correction: never leave the ball overlapping
  ball.x = cx + nx * minDist;
  ball.y = cy + ny * minDist;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn >= 0) return 0; // already separating
  const tx = -ny, ty = nx;
  let vt = (ball.vx * tx + ball.vy * ty) * keep + jitter;
  const outN = -vn * restitution;
  ball.vx = nx * outN + tx * vt;
  ball.vy = ny * outN + ty * vt;
  vt = 0;
  return -vn;
}

function substep(sim: Sim, events: SimEvent[]) {
  const ball = sim.ball!;
  const { board } = sim;
  ball.vy += PHYS.gravity * STEP;
  ball.vx *= 1 - PHYS.airDrag * STEP;
  const sp = Math.hypot(ball.vx, ball.vy);
  if (sp > PHYS.maxSpeed) { ball.vx *= PHYS.maxSpeed / sp; ball.vy *= PHYS.maxSpeed / sp; }
  ball.x += ball.vx * STEP;
  ball.y += ball.vy * STEP;

  for (let k = 0; k < board.pegs.length; k++) {
    const p = board.pegs[k];
    if (Math.abs(p.y - ball.y) > BALL_R + PEG_R || Math.abs(p.x - ball.x) > BALL_R + PEG_R) continue;
    const j = (sim.rand() - 0.5) * 2 * PHYS.jitter;
    const impact = collide(ball, p.x, p.y, BALL_R + PEG_R, PHYS.pegRestitution, j);
    if (impact > 0) events.push({ type: 'peg', peg: k, impact });
  }
  for (const s of board.segments) {
    const c = closestOnSegment(ball, s);
    const impact = collide(ball, c.x, c.y, BALL_R + WALL_R, s.kind === 'wall' ? PHYS.wallRestitution : 0.25, 0, s.kind === 'wall' ? PHYS.wallKeep : 0.6);
    if (impact > 40) events.push({ type: 'wall', impact });
  }
  for (const p of board.pegs) {
    const gap = Math.hypot(ball.x - p.x, ball.y - p.y) - (BALL_R + PEG_R);
    if (gap < sim.minClearance) sim.minClearance = gap;
  }
}

function pocketAt(board: Board, x: number): Pocket {
  return board.pockets.find((p) => x >= p.x0 && x < p.x1) ?? (x < CX ? board.pockets[0] : board.pockets[board.pockets.length - 1]);
}

function land(sim: Sim, events: SimEvent[], forced: boolean) {
  const p = pocketAt(sim.board, sim.ball!.x);
  sim.status = 'landed';
  sim.landed = { pocket: p.index, points: p.points, forced };
  events.push({ type: 'land', pocket: p.index, points: p.points, forced });
}

/** Advance by a real frame delta (seconds). Runs as many fixed substeps as fit. */
export function advance(sim: Sim, frameDt: number): SimEvent[] {
  const events: SimEvent[] = [];
  if (sim.status !== 'falling' || !sim.ball) return events;
  sim.acc += Math.min(frameDt, 0.1); // cap long stalls (tab switch) at 0.1 s
  while (sim.acc >= STEP && sim.status === 'falling') {
    sim.acc -= STEP;
    sim.t += STEP;
    substep(sim, events);
    const b = sim.ball;

    // Safety net: if numerical trouble ever puts the ball outside the board, put it back.
    if (!Number.isFinite(b.x) || !Number.isFinite(b.y) || b.y > FLOOR_Y || b.x < 0 || b.x > W) {
      b.x = Math.max(CX - 290, Math.min(CX + 290, Number.isFinite(b.x) ? b.x : CX));
      b.y = Math.min(FLOOR_Y - BALL_R - WALL_R, Number.isFinite(b.y) ? b.y : BOTTOM_Y + 20);
      b.vx = 0; b.vy = 0;
    }

    // Stuck detection: no downward progress for 0.8 s outside the pockets → small nudge
    if (b.y > sim.progressY + 1) { sim.progressY = b.y; sim.progressT = sim.t; }
    const inPocket = b.y > BOTTOM_Y + PEG_R + BALL_R;
    if (!inPocket && sim.t - sim.progressT > 0.8) {
      b.vx += (sim.rand() < 0.5 ? -1 : 1) * 90;
      b.vy -= 40;
      sim.progressT = sim.t;
      sim.nudges++;
      events.push({ type: 'nudge' });
    }

    // Landing: at rest inside a pocket
    if (inPocket) {
      const speed = Math.hypot(b.vx, b.vy);
      const onFloor = b.y >= FLOOR_Y - BALL_R - WALL_R - 0.5;
      sim.restT = speed < 35 || (onFloor && Math.abs(b.vy) < 70) ? sim.restT + STEP : 0;
      if (sim.restT > 0.08) land(sim, events, false);
    }
    // Absolute timeout (should never trigger in practice): resolve by physical x position
    if (sim.status === 'falling' && sim.t > 20) land(sim, events, true);
  }
  return events;
}

export const totalPockets = POCKET_POINTS.length;
