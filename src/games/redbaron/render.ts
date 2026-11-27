/** Canvas renderer for Red Baron. Reads engine state; owns only cosmetic particles. */
import { BEACON_R, GROUND_Y, WORLD_H, type GameState } from './engine';

export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; kind: 'smoke' | 'spark' | 'debris' }
export interface FX { particles: Particle[]; flash: number; shake: number; smokeAcc: number }
export const createFX = (): FX => ({ particles: [], flash: 0, shake: 0, smokeAcc: 0 });

// Biplane geometry shared with the SVG artwork (viewBox 0 0 130 80, centre ≈ 62,47)
const P = typeof Path2D !== 'undefined' ? {
  scarf: new Path2D('M60 33 C48 30 38 36 26 31 C34 36 44 37 58 37 Z'),
  upper: new Path2D('M47.5 18 h49 a3.5 3.5 0 0 1 0 7 h-49 a3.5 3.5 0 0 1 0 -7z'),
  lower: new Path2D('M45.2 55 h47.6 a3.2 3.2 0 0 1 0 6.5 h-47.6 a3.2 3.2 0 0 1 0 -6.5z'),
  tail: new Path2D('M16 45 L6 28 L20 30 L28 43 Z'),
  stab: new Path2D('M8 46 L26 45 L26 50 L10 50 Z'),
  body: new Path2D('M14 45 C30 38 70 36 101 38 L112 41.5 L112 53 L101 56 C70 58 30 56 14 50 Z'),
  insignia: new Path2D('M40 47 l5 -5 5 5 -5 5z'),
  canopy: new Path2D('M56 38 C58 31 70 31 72 37'),
  struts: new Path2D('M56 25 L54 57 M88 25 L86 57 M56 25 L86 57'),
  gear: new Path2D('M80 61 L84 70 M90 61 L86 70'),
} : null;

const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

function lerpColor(a: number[], b: number[], t: number) {
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`;
}

// Sky palettes darken as phases progress: dusk → deep twilight → storm night
// Austurspil night: charcoal zenith → crimson horizon glow, darkening phase by phase
const SKIES = [
  [[12, 13, 18], [24, 26, 34], [78, 14, 22], [168, 30, 34]],
  [[10, 11, 15], [20, 21, 28], [62, 11, 18], [134, 22, 28]],
  [[7, 8, 11], [15, 16, 21], [46, 8, 14], [100, 15, 20]],
  [[4, 4, 6], [10, 10, 13], [30, 5, 9], [66, 10, 14]],
];
const SILVER = '#dadde1';
const SILVER_HI = '#ffffff';
const CRIMSON = '#e3101c';

export interface View { w: number; h: number; scale: number; oy: number; planeX: number; accent: string }

export function computeView(cssW: number, cssH: number, dpr: number, accent: string): View {
  const w = cssW * dpr, h = cssH * dpr;
  const scale = Math.min(h / WORLD_H, w / 640);
  const oy = (h / scale - WORLD_H) / 2; // world units of letterbox above
  const viewW = w / scale;
  return { w, h, scale, oy, planeX: Math.min(viewW * 0.26, 260), accent };
}

function drawBiplane(ctx: CanvasRenderingContext2D, t: number, engineOn: boolean) {
  if (!P) return;
  ctx.fillStyle = SILVER; ctx.globalAlpha = 0.9; ctx.fill(P.scarf); ctx.globalAlpha = 1;
  const wing = ctx.createLinearGradient(0, 18, 0, 62);
  wing.addColorStop(0, '#ff5055'); wing.addColorStop(1, '#9a0a14');
  ctx.fillStyle = wing; ctx.fill(P.upper);
  ctx.strokeStyle = '#8a8f97'; ctx.lineWidth = 1.4; ctx.stroke(P.struts);
  ctx.fillStyle = CRIMSON; ctx.fill(P.tail);
  ctx.fillStyle = '#7a0710'; ctx.fill(P.stab);
  const body = ctx.createLinearGradient(0, 36, 0, 58);
  body.addColorStop(0, '#ff3a3f'); body.addColorStop(0.55, CRIMSON); body.addColorStop(1, '#7a0710');
  ctx.fillStyle = body; ctx.fill(P.body);
  ctx.fillStyle = '#0a0a0c'; ctx.fill(P.insignia);
  ctx.strokeStyle = SILVER; ctx.lineWidth = 1; ctx.stroke(P.insignia);
  ctx.fillStyle = SILVER_HI; star4(ctx, 45, 47, 3, 0);
  ctx.fillStyle = '#140608'; ctx.fill(P.canopy);
  ctx.beginPath(); ctx.arc(64, 31.5, 4.6, 0, Math.PI * 2); ctx.fillStyle = '#2a2b30'; ctx.fill();
  ctx.fillStyle = SILVER; ctx.fillRect(62, 29.5, 7, 2.6);
  ctx.fillStyle = wing; ctx.fill(P.lower);
  ctx.fillStyle = '#1c1d22'; ctx.beginPath(); ctx.roundRect(104, 39, 9, 16, 2.5); ctx.fill();
  ctx.strokeStyle = '#2a2b30'; ctx.lineWidth = 1.8; ctx.stroke(P.gear);
  ctx.beginPath(); ctx.arc(85, 71, 4, 0, Math.PI * 2); ctx.fillStyle = '#0b0b0d'; ctx.fill(); ctx.strokeStyle = '#8a8f97'; ctx.lineWidth = 1; ctx.stroke();
  // propeller
  const ry = engineOn ? 17 * Math.abs(Math.sin(t * 60)) + 3 : 15;
  ctx.beginPath(); ctx.ellipse(117, 47, 2, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = engineOn ? 'rgba(236,237,239,.3)' : 'rgba(236,237,239,.7)'; ctx.fill();
  ctx.beginPath(); ctx.arc(116, 47, 2.4, 0, Math.PI * 2); ctx.fillStyle = SILVER; ctx.fill();
}

function star4(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.3;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

function ridge(ctx: CanvasRenderingContext2D, v: View, camX: number, factor: number, base: number, amp: number, seed: number, color: string, worldTop: number, worldBottom: number, snow = 0) {
  const k = v.scale;
  const viewW = v.w / k;
  const off = camX * factor;
  ctx.beginPath();
  ctx.moveTo(0, (worldBottom + v.oy) * k);
  for (let sx = -20; sx <= viewW + 20; sx += 16) {
    const wx = sx + off;
    const y = base - amp * (0.55 * Math.sin(wx * 0.004 + seed) + 0.3 * Math.sin(wx * 0.011 + seed * 2) + 0.15 * Math.sin(wx * 0.027 + seed * 3));
    ctx.lineTo(sx * k, (Math.max(worldTop, y) + v.oy) * k);
  }
  ctx.lineTo(v.w, (worldBottom + v.oy) * k);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (snow > 0) {
    // snow caps on local peaks
    ctx.fillStyle = `rgba(218,221,225,${snow})`;
    const f = (wx: number) => base - amp * (0.55 * Math.sin(wx * 0.004 + seed) + 0.3 * Math.sin(wx * 0.011 + seed * 2) + 0.15 * Math.sin(wx * 0.027 + seed * 3));
    for (let sx = -20; sx <= viewW + 20; sx += 4) {
      const wx = sx + off;
      const y = f(wx);
      if (y < f(wx - 4) && y < f(wx + 4) && y < base - amp * 0.35) {
        const cap = Math.min(9, amp * 0.08);
        ctx.beginPath();
        ctx.moveTo((sx - cap * 1.3) * k, (y + cap + v.oy) * k);
        ctx.lineTo(sx * k, (y + v.oy) * k);
        ctx.lineTo((sx + cap * 1.3) * k, (y + cap + v.oy) * k);
        ctx.lineTo((sx + cap * 0.4) * k, (y + cap * 0.7 + v.oy) * k);
        ctx.lineTo((sx - cap * 0.2) * k, (y + cap * 1.05 + v.oy) * k);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

export function render(ctx: CanvasRenderingContext2D, s: GameState, fx: FX, v: View, reduced: boolean, dt: number) {
  const k = v.scale;
  const viewW = v.w / k;
  const camX = s.dist - v.planeX;
  const phaseT = Math.min(3, s.dist / 10 / 600); // smooth sky progression
  const i0 = Math.floor(phaseT), i1 = Math.min(3, i0 + 1), f = phaseT - i0;
  const sky = SKIES[i0].map((c, i) => lerpColor(c, SKIES[i1][i], f));

  ctx.save();
  if (fx.shake > 0 && !reduced) ctx.translate((Math.random() - 0.5) * fx.shake * k, (Math.random() - 0.5) * fx.shake * k);

  // Sky
  const g = ctx.createLinearGradient(0, 0, 0, v.h);
  g.addColorStop(0, sky[0]); g.addColorStop(0.42, sky[1]); g.addColorStop(0.78, sky[2]); g.addColorStop(1, sky[3]);
  ctx.fillStyle = g; ctx.fillRect(-20, -20, v.w + 40, v.h + 40);

  // Twinkling stars
  for (let i = 0; i < 70; i++) {
    const x = ((hash(i) * 2000 - camX * 0.02) % (viewW + 40) + viewW + 40) % (viewW + 40);
    const y = hash(i + 99) * 260 - v.oy * 0.6;
    const tw = reduced ? 0.6 : 0.4 + 0.6 * Math.abs(Math.sin(s.t * (0.5 + hash(i + 7)) + i));
    ctx.globalAlpha = (0.25 + 0.5 * hash(i + 3)) * tw * (0.4 + phaseT / 5);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x * k, (y + v.oy) * k, Math.max(1, 1.4 * k), Math.max(1, 1.4 * k));
  }
  ctx.globalAlpha = 1;

  // Aurora ribbons (atmospheric only) — fade as the storm front arrives
  const auroraA = (reduced ? 0.11 : 0.09 + 0.04 * Math.sin(s.t * 0.4)) * (1 - phaseT / 4.5);
  for (let band = 0; band < 2; band++) {
    ctx.beginPath();
    const off = camX * 0.015 + band * 300;
    for (let sxw = -40; sxw <= viewW + 40; sxw += 20) {
      const wy = 90 + band * 40 + Math.sin((sxw + off) * 0.006 + band) * 30 + Math.sin((sxw + off) * 0.017 + (reduced ? 0 : s.t * 0.3)) * 10;
      if (sxw === -40) ctx.moveTo(sxw * k, (wy + v.oy) * k); else ctx.lineTo(sxw * k, (wy + v.oy) * k);
    }
    ctx.strokeStyle = `rgba(38,214,120,${auroraA})`;
    ctx.lineWidth = (26 - band * 10) * k;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // The logo's crimson arc rising over the range, receding with distance
  ctx.beginPath();
  ctx.arc((viewW * 0.62) * k, (560 + v.oy) * k, 330 * k, Math.PI * 1.08, Math.PI * 1.92);
  ctx.strokeStyle = `rgba(227,16,28,${0.32 - phaseT * 0.06})`;
  ctx.lineWidth = 2.5 * k;
  ctx.stroke();

  // Far mountains, background clouds, hills, tree line
  ridge(ctx, v, camX, 0.06, 420, 110, 1.3, '#17181e', 200, WORLD_H + v.oy + 10, 0.55);
  // soft background clouds
  for (let i = 0; i < 9; i++) {
    const span = viewW + 400;
    const x = ((hash(i + 40) * 3000 - camX * 0.18) % span + span) % span - 200;
    const y = 90 + hash(i + 50) * 260;
    const w = 90 + hash(i + 60) * 160;
    ctx.fillStyle = `rgba(218,221,225,${0.012 + hash(i + 70) * 0.02})`;
    ctx.beginPath(); ctx.ellipse(x * k, (y + v.oy) * k, w * k, w * 0.14 * k, 0, 0, Math.PI * 2); ctx.fill();
  }
  ridge(ctx, v, camX, 0.22, 488, 60, 4.1, '#0f1014', 300, WORLD_H + v.oy + 10, 0.4);
  ridge(ctx, v, camX, 0.5, 528, 22, 7.7, '#09090b', 400, WORLD_H + v.oy + 10);

  // windows in the near hills
  for (let i = 0; i < 14; i++) {
    const span = viewW + 200;
    const x = ((hash(i + 200) * 4000 - camX * 0.5) % span + span) % span - 100;
    const y = 532 + hash(i + 210) * 10;
    ctx.fillStyle = `rgba(255,196,130,${0.35 + 0.3 * hash(i + 220)})`;
    ctx.fillRect(x * k, (y + v.oy) * k, 2.2 * k, 2.2 * k);
  }

  // World entities
  const sx = (wx: number) => (wx - camX) * k;
  const sy = (wy: number) => (wy + v.oy) * k;
  for (const e of s.entities) {
    const x = sx(e.x);
    if (x < -300 * k || x > v.w + 300 * k) continue;
    if (e.kind === 'gust') {
      const up = e.force < 0;
      ctx.save();
      const gg = ctx.createLinearGradient(sx(e.x - e.w / 2), 0, sx(e.x + e.w / 2), 0);
      gg.addColorStop(0, 'rgba(160,200,255,0)'); gg.addColorStop(0.5, 'rgba(160,200,255,.08)'); gg.addColorStop(1, 'rgba(160,200,255,0)');
      ctx.fillStyle = gg; ctx.fillRect(sx(e.x - e.w / 2), sy(0), e.w * k, (GROUND_Y) * k);
      ctx.strokeStyle = 'rgba(200,225,255,.28)'; ctx.lineWidth = 1.5 * k;
      for (let j = 0; j < 9; j++) {
        const lx = e.x - e.w / 2 + hash(e.id * 10 + j) * e.w;
        const speed = reduced ? 0 : s.t * 260 * (up ? -1 : 1);
        const ly = (((hash(e.id + j * 3) * 600 + speed) % 560) + 560) % 560;
        ctx.beginPath(); ctx.moveTo(sx(lx), sy(ly)); ctx.lineTo(sx(lx), sy(ly + (up ? -40 : 40))); ctx.stroke();
      }
      // chevron
      ctx.fillStyle = 'rgba(200,225,255,.5)';
      ctx.font = `${700} ${14 * k}px JetBrains Mono, monospace`; ctx.textAlign = 'center';
      ctx.fillText(up ? '▲ UPDRAFT' : '▼ DOWNDRAFT', x, sy(up ? GROUND_Y - 20 : 60));
      ctx.restore();
    } else if (e.kind === 'storm') {
      for (const pf of e.puffs) {
        const cg = ctx.createRadialGradient(sx(e.x + pf.dx), sy(e.y + pf.dy - pf.r * 0.3), 2, sx(e.x + pf.dx), sy(e.y + pf.dy), pf.r * k);
        cg.addColorStop(0, '#5a5d6a'); cg.addColorStop(0.75, '#3a3c46'); cg.addColorStop(1, 'rgba(58,60,70,0)');
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(sx(e.x + pf.dx), sy(e.y + pf.dy), pf.r * 1.12 * k, 0, Math.PI * 2); ctx.fill();
      }
      for (const pf of e.puffs) {
        ctx.fillStyle = '#34363f';
        ctx.beginPath(); ctx.arc(sx(e.x + pf.dx), sy(e.y + pf.dy), pf.r * 0.82 * k, 0, Math.PI * 2); ctx.fill();
      }
      // crimson rim light from below
      ctx.strokeStyle = 'rgba(227,16,28,.6)'; ctx.lineWidth = 2 * k;
      for (const pf of e.puffs) { ctx.beginPath(); ctx.arc(sx(e.x + pf.dx), sy(e.y + pf.dy), pf.r * 0.82 * k, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
      // lightning flicker
      if (!reduced && Math.sin(s.t * 3.1 + e.phase * 9) > 0.985) {
        ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2 * k;
        ctx.beginPath();
        let lx = e.x, ly = e.y + 20;
        ctx.moveTo(sx(lx), sy(ly));
        for (let j = 0; j < 4; j++) { lx += (hash(e.id + j + Math.floor(s.t * 10)) - 0.5) * 30; ly += 18; ctx.lineTo(sx(lx), sy(ly)); }
        ctx.stroke();
      }
    } else if (e.kind === 'star') {
      if (e.taken) continue;
      ctx.fillStyle = 'rgba(218,221,225,.16)';
      ctx.beginPath(); ctx.arc(x, sy(e.y), 16 * k, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = SILVER_HI;
      star4(ctx, x, sy(e.y), 11 * k, reduced ? 0 : s.t * 1.5 + e.phase);
    } else if (e.kind === 'ring') {
      const top = e.y - e.gap / 2, bot = e.y + e.gap / 2;
      const col = e.state === 'missed' ? 'rgba(120,124,134,.45)' : SILVER;
      // posts down/up to edges for readability
      ctx.strokeStyle = 'rgba(10,6,14,.7)'; ctx.lineWidth = 3 * k;
      ctx.beginPath(); ctx.moveTo(x, sy(top - BEACON_R)); ctx.lineTo(x, sy(top - 70)); ctx.moveTo(x, sy(bot + BEACON_R)); ctx.lineTo(x, sy(bot + 70)); ctx.stroke();
      // energy band
      ctx.save();
      ctx.globalAlpha = e.state === 'open' ? 0.35 + (reduced ? 0 : 0.15 * Math.sin(s.t * 6)) : e.state === 'passed' ? 0.15 : 0.08;
      ctx.strokeStyle = col; ctx.lineWidth = 2 * k; ctx.setLineDash([6 * k, 8 * k]);
      ctx.lineDashOffset = reduced ? 0 : -s.t * 40 * k;
      ctx.beginPath(); ctx.moveTo(x, sy(top)); ctx.lineTo(x, sy(bot)); ctx.stroke();
      ctx.restore();
      for (const by of [top, bot]) {
        ctx.fillStyle = '#0a0a0c'; ctx.beginPath(); ctx.arc(x, sy(by), BEACON_R * k, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 2.5 * k; ctx.stroke();
        ctx.fillStyle = e.state === 'open' ? CRIMSON : col; ctx.beginPath(); ctx.arc(x, sy(by), 4 * k, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // Particles
  for (const p of fx.particles) {
    const a = p.life / p.max;
    if (p.kind === 'smoke') { ctx.fillStyle = `rgba(230,220,235,${0.22 * a})`; ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), p.r * (1.8 - a) * k, 0, Math.PI * 2); ctx.fill(); }
    else if (p.kind === 'spark') { ctx.fillStyle = SILVER_HI; ctx.globalAlpha = a; star4(ctx, sx(p.x), sy(p.y), p.r * k, p.life * 6); ctx.globalAlpha = 1; }
    else { ctx.fillStyle = `rgba(227,16,28,${a})`; ctx.fillRect(sx(p.x), sy(p.y), p.r * k, p.r * k); }
  }

  // Plane
  if (!(s.status === 'crashed' && s.crash !== 'ground' && fx.flash < 0.3 && s.t % 0.2 < 0.1)) {
    ctx.save();
    ctx.translate(v.planeX * k, sy(s.plane.y));
    ctx.rotate(s.plane.pitch);
    const ps = 0.66 * k;
    ctx.scale(ps, ps);
    ctx.translate(-62, -47);
    drawBiplane(ctx, s.t, s.fuel > 0 && s.status !== 'crashed');
    ctx.restore();
  }

  // Ground strip (extends into letterbox)
  const gy = sy(GROUND_Y);
  const gg = ctx.createLinearGradient(0, gy, 0, v.h);
  gg.addColorStop(0, '#0c0c0f'); gg.addColorStop(1, '#040405');
  ctx.fillStyle = gg; ctx.fillRect(-20, gy, v.w + 40, v.h - gy + 20);
  // tree line on the ground edge
  ctx.fillStyle = '#060607';
  for (let sxw = -40; sxw < viewW + 40; sxw += 14) {
    const wx = sxw + camX;
    const sn = Math.floor(wx / 14);
    const h = 10 + hash(sn) * 16;
    const px = (sn * 14 - camX) * k;
    ctx.beginPath(); ctx.moveTo(px, gy + 1); ctx.lineTo(px + 7 * k, gy - h * k); ctx.lineTo(px + 14 * k, gy + 1); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(218,221,225,.22)'; ctx.lineWidth = Math.max(1, k); ctx.beginPath(); ctx.moveTo(0, gy + 1); ctx.lineTo(v.w, gy + 1); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const off = ((-camX * (1 + i * 0.3)) % 80 + 80) % 80;
    for (let x = off - 80; x < viewW; x += 80) { ctx.beginPath(); ctx.moveTo(x * k, gy + (8 + i * 9) * k); ctx.lineTo((x + 30) * k, gy + (8 + i * 9) * k); ctx.stroke(); }
  }

  // Flash
  if (fx.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${fx.flash * 0.35})`; ctx.fillRect(0, 0, v.w, v.h); }
  // Vignette
  const vg = ctx.createRadialGradient(v.w / 2, v.h / 2, Math.min(v.w, v.h) * 0.3, v.w / 2, v.h / 2, Math.max(v.w, v.h) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, v.w, v.h);
  ctx.restore();

  // update fx
  fx.flash = Math.max(0, fx.flash - dt * 2.5);
  fx.shake = Math.max(0, fx.shake - dt * 30);
  if (s.status === 'flying' && !reduced) {
    fx.smokeAcc += dt;
    while (fx.smokeAcc > 0.045) {
      fx.smokeAcc -= 0.045;
      fx.particles.push({ x: s.dist - 34, y: s.plane.y + 2, vx: -20, vy: -10 + Math.random() * 10, life: 0.9, max: 0.9, r: 4 + Math.random() * 2, kind: 'smoke' });
    }
  }
  for (const p of fx.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.kind === 'debris' ? 400 : 0) * dt; p.life -= dt; }
  fx.particles = fx.particles.filter((p) => p.life > 0);
}

export function burst(fx: FX, x: number, y: number, kind: 'spark' | 'debris', n: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 200;
    fx.particles.push({ x, y, vx: Math.cos(a) * sp + (kind === 'debris' ? 120 : 0), vy: Math.sin(a) * sp - (kind === 'debris' ? 100 : 0), life: 0.7, max: 0.7, r: kind === 'spark' ? 5 + Math.random() * 3 : 3 + Math.random() * 4, kind });
  }
}
