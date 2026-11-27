/** Canvas renderer for Austurspil Plinko. Reads sim state; owns only cosmetic effects. */
import { BALL_R, BOTTOM_Y, CX, DROP_Y, FLOOR_Y, H, PEG_R, TOP_Y, W, type Sim } from './engine';

const SILVER = '#dadde1';
const SILVER_LO = '#8a8f97';
const CRIMSON = '#e3101c';

export interface PlinkoFX {
  pegFlash: Map<number, number>; // peg index → seconds remaining
  pocketFlash: { index: number; t: number } | null;
  trail: { x: number; y: number }[];
}
export const createFX = (): PlinkoFX => ({ pegFlash: new Map(), pocketFlash: null, trail: [] });

export interface PlinkoView { scale: number; ox: number; oy: number; w: number; h: number; dpr: number }

export function computeView(cssW: number, cssH: number, dpr: number): PlinkoView {
  const w = cssW * dpr, h = cssH * dpr;
  const scale = Math.min(w / W, h / H);
  return { scale, ox: (w - W * scale) / 2, oy: (h - H * scale) / 2, w, h, dpr };
}

/** Convert a CSS-pixel x inside the canvas to world x. */
export const toWorldX = (v: PlinkoView, cssX: number, dpr: number) => (cssX * dpr - v.ox) / v.scale;

let pegSprite: HTMLCanvasElement | null = null;
function getPegSprite(px: number) {
  const size = Math.ceil(px * 2 + 4);
  if (pegSprite && pegSprite.width === size) return pegSprite;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const r = px;
  const m = size / 2;
  const grad = g.createRadialGradient(m - r * 0.35, m - r * 0.4, r * 0.1, m, m, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.45, SILVER);
  grad.addColorStop(1, '#5d6168');
  g.fillStyle = grad;
  g.beginPath(); g.arc(m, m, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = Math.max(1, r * 0.12); g.stroke();
  pegSprite = c;
  return c;
}

export function render(ctx: CanvasRenderingContext2D, sim: Sim, fx: PlinkoFX, v: PlinkoView, aimX: number, showAim: boolean, reduced: boolean, dt: number) {
  const k = v.scale;
  const X = (x: number) => v.ox + x * k;
  const Y = (y: number) => v.oy + y * k;
  const { board } = sim;

  // Background
  ctx.clearRect(0, 0, v.w, v.h); // transparent: the panel behind is the backdrop
  const bg = ctx.createRadialGradient(X(CX), Y(H * 0.42), 0, X(CX), Y(H * 0.42), W * 0.75 * k);
  bg.addColorStop(0, 'rgba(34,35,42,.9)');
  bg.addColorStop(1, 'rgba(5,5,6,0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, v.w, v.h);

  // Faint crimson arc (from the logo) and Icelandic peak silhouette behind the board
  ctx.beginPath();
  ctx.arc(X(CX), Y(300), 285 * k, Math.PI * 1.12, Math.PI * 1.88);
  ctx.strokeStyle = 'rgba(227,16,28,.22)';
  ctx.lineWidth = 2 * k;
  ctx.stroke();
  ctx.beginPath();
  const peaks: [number, number][] = [[0, 360], [80, 300], [150, 330], [230, 250], [300, 290], [360, 210], [420, 262], [500, 230], [580, 300], [640, 280], [680, 320]];
  ctx.moveTo(X(0), Y(420));
  peaks.forEach(([x, y]) => ctx.lineTo(X(x), Y(y)));
  ctx.lineTo(X(680), Y(420));
  ctx.closePath();
  const mg = ctx.createLinearGradient(0, Y(210), 0, Y(420));
  mg.addColorStop(0, 'rgba(30,31,37,.55)');
  mg.addColorStop(1, 'rgba(5,5,6,0)');
  ctx.fillStyle = mg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(218,221,225,.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  peaks.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
  ctx.stroke();

  // Pockets
  const flash = fx.pocketFlash;
  for (const p of board.pockets) {
    const x0 = X(p.x0), x1 = X(p.x1), y0 = Y(BOTTOM_Y + 6), y1 = Y(FLOOR_Y);
    const lit = flash && flash.index === p.index ? flash.t : 0;
    ctx.fillStyle = '#0d0d10';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (lit > 0) {
      const gr = ctx.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, `rgba(227,16,28,${0.15 * lit})`);
      gr.addColorStop(1, `rgba(227,16,28,${0.55 * lit})`);
      ctx.fillStyle = gr;
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    const high = p.points >= 50;
    ctx.fillStyle = lit > 0.2 ? '#ffffff' : high ? SILVER : 'rgba(218,221,225,.55)';
    ctx.font = `700 ${Math.max(10 * v.dpr, 12.5 * k)}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.points), (x0 + x1) / 2, Y(FLOOR_Y + 16));
  }

  // Walls & dividers
  for (const s of board.segments) {
    ctx.beginPath();
    ctx.moveTo(X(s.a.x), Y(s.a.y));
    ctx.lineTo(X(s.b.x), Y(s.b.y));
    if (s.kind === 'wall') { ctx.strokeStyle = CRIMSON; ctx.lineWidth = Math.max(1, 2 * k); ctx.globalAlpha = 0.85; }
    else if (s.kind === 'divider') { ctx.strokeStyle = SILVER_LO; ctx.lineWidth = Math.max(1, 2 * k); ctx.globalAlpha = 0.7; }
    else { ctx.strokeStyle = SILVER_LO; ctx.lineWidth = Math.max(1, 1.5 * k); ctx.globalAlpha = 0.5; }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Pegs
  const sprite = getPegSprite(PEG_R * k);
  const half = sprite.width / 2;
  board.pegs.forEach((p, i) => {
    ctx.drawImage(sprite, X(p.x) - half, Y(p.y) - half);
    const f = fx.pegFlash.get(i);
    if (f && f > 0) {
      ctx.beginPath();
      ctx.arc(X(p.x), Y(p.y), (PEG_R + 3 + (reduced ? 0 : (1 - f / 0.28) * 4)) * k, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(227,16,28,${Math.min(1, f / 0.28)})`;
      ctx.lineWidth = Math.max(1, 1.6 * k);
      ctx.stroke();
    }
  });

  // Aim guide
  if (showAim) {
    const ax = X(aimX);
    ctx.setLineDash([3 * k, 6 * k]);
    ctx.strokeStyle = 'rgba(218,221,225,.35)';
    ctx.lineWidth = Math.max(1, k);
    ctx.beginPath(); ctx.moveTo(ax, Y(DROP_Y + BALL_R + 4)); ctx.lineTo(ax, Y(TOP_Y - 18)); ctx.stroke();
    ctx.setLineDash([]);
    drawBall(ctx, ax, Y(DROP_Y), BALL_R * k, 0.55, false);
    // chevron marker at chute top
    ctx.fillStyle = SILVER;
    ctx.beginPath(); ctx.moveTo(ax - 5 * k, Y(12)); ctx.lineTo(ax + 5 * k, Y(12)); ctx.lineTo(ax, Y(19)); ctx.closePath(); ctx.fill();
  }

  // Trail + ball
  const b = sim.ball;
  if (b && (sim.status === 'falling' || sim.status === 'landed')) {
    if (!reduced && sim.status === 'falling') {
      fx.trail.push({ x: b.x, y: b.y });
      if (fx.trail.length > 10) fx.trail.shift();
      fx.trail.forEach((p, i) => {
        ctx.beginPath();
        ctx.arc(X(p.x), Y(p.y), BALL_R * k * (0.3 + (i / fx.trail.length) * 0.5), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(227,16,28,${(i / fx.trail.length) * 0.18})`;
        ctx.fill();
      });
    } else fx.trail = [];
    drawBall(ctx, X(b.x), Y(b.y), BALL_R * k, 1, !reduced);
  }

  // Decay effects
  for (const [i, t] of fx.pegFlash) { const n = t - dt; if (n <= 0) fx.pegFlash.delete(i); else fx.pegFlash.set(i, n); }
  if (fx.pocketFlash) { fx.pocketFlash.t -= dt * (reduced ? 1.2 : 0.9); if (fx.pocketFlash.t <= 0.25) fx.pocketFlash.t = Math.max(fx.pocketFlash.t, 0.25); }
}

function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number, glow: boolean) {
  ctx.save();
  ctx.globalAlpha = alpha;
  if (glow) { ctx.shadowColor = 'rgba(227,16,28,.75)'; ctx.shadowBlur = r * 1.6; }
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, '#ff7a7e');
  g.addColorStop(0.55, CRIMSON);
  g.addColorStop(1, '#6e050c');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.38, r * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255,255,255,${0.55 * alpha})`; ctx.fill();
}
