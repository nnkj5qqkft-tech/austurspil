import { describe, expect, it } from 'vitest';
import { advance, BALL_R, CX, createBoard, createSim, drop, FLOOR_Y, POCKET_POINTS, type Sim } from './engine';

const board = createBoard();

function runToLand(sim: Sim, frameDt = 1 / 60, maxSeconds = 30) {
  let landed = null as null | { pocket: number; points: number; forced: boolean };
  let maxY = -Infinity, minX = Infinity, maxX = -Infinity;
  for (let t = 0; t < maxSeconds && !landed; t += frameDt) {
    for (const e of advance(sim, frameDt)) if (e.type === 'land') landed = e;
    if (sim.ball) { maxY = Math.max(maxY, sim.ball.y); minX = Math.min(minX, sim.ball.x); maxX = Math.max(maxX, sim.ball.x); }
  }
  return { landed, maxY, minX, maxX };
}

describe('Plinko board', () => {
  it('has a triangle of pegs and one pocket per gap in the bottom row', () => {
    expect(board.pegs.filter((p) => p.row === 0)).toHaveLength(3);
    expect(board.pegs.filter((p) => p.row === 11)).toHaveLength(14);
    expect(board.pockets).toHaveLength(13);
    expect(board.pockets.map((p) => p.points)).toEqual([...POCKET_POINTS]);
  });
  it('clamps the drop position into the entry chute', () => {
    const sim = createSim(board, 1);
    drop(sim, -999);
    expect(sim.ball!.x).toBe(board.dropMin);
    sim.status = 'idle';
    drop(sim, 9999);
    expect(sim.ball!.x).toBe(board.dropMax);
  });
  it('refuses a second drop while a ball is falling', () => {
    const sim = createSim(board, 1);
    expect(drop(sim, CX)).toBe(true);
    expect(drop(sim, CX)).toBe(false);
  });
});

describe('Plinko physics', () => {
  it('every drop across the chute lands in a pocket without escaping, clipping, or timing out', () => {
    let seed = 1;
    for (let x = board.dropMin; x <= board.dropMax; x += 4) {
      for (let k = 0; k < 3; k++) {
        const sim = createSim(board, seed++);
        drop(sim, x);
        const r = runToLand(sim);
        expect(r.landed, `x=${x} seed=${seed}`).not.toBeNull();
        expect(r.landed!.forced).toBe(false);
        expect(r.maxY).toBeLessThanOrEqual(FLOOR_Y - BALL_R + 0.01);
        expect(r.minX).toBeGreaterThan(CX - 300);
        expect(r.maxX).toBeLessThan(CX + 300);
        // never overlaps a peg by more than float noise
        expect(sim.minClearance).toBeGreaterThan(-0.01);
      }
    }
  });

  it('a perfectly centred drop onto the top peg does not balance there forever', () => {
    const sim = createSim(board, 99);
    drop(sim, CX);
    const r = runToLand(sim);
    expect(r.landed).not.toBeNull();
    expect(sim.t).toBeLessThan(8);
  });

  it('is frame-rate independent: same seed and drop give the same pocket at 30, 60 and 144 fps', () => {
    for (const seed of [3, 7, 11, 21, 42]) {
      const pockets = [1 / 30, 1 / 60, 1 / 144].map((dt) => {
        const sim = createSim(board, seed);
        drop(sim, CX + 17);
        return runToLand(sim, dt).landed!.pocket;
      });
      expect(new Set(pockets).size, `seed ${seed}: ${pockets}`).toBe(1);
    }
  });

  it('pockets are not equally likely — centre pockets land far more often than edges', () => {
    const counts = new Array(13).fill(0);
    for (let seed = 1; seed <= 600; seed++) {
      const sim = createSim(board, seed * 7919);
      drop(sim, board.dropMin + ((seed * 37) % 100) / 100 * (board.dropMax - board.dropMin));
      counts[runToLand(sim, 1 / 60).landed!.pocket]++;
    }
    const centre = counts[5] + counts[6] + counts[7];
    const edges = counts[0] + counts[12];
    expect(centre).toBeGreaterThan(edges * 5);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(600);
  });

  it('awards the points of the pocket the ball physically rests in', () => {
    const sim = createSim(board, 5);
    drop(sim, CX - 30);
    const r = runToLand(sim);
    const p = board.pockets[r.landed!.pocket];
    expect(sim.ball!.x).toBeGreaterThanOrEqual(p.x0);
    expect(sim.ball!.x).toBeLessThan(p.x1);
    expect(r.landed!.points).toBe(p.points);
  });
});
