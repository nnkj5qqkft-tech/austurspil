import { useId } from 'react';
import type { GameId } from '../lib/types';

/* Austurspil art palette — charcoal night, crimson, icy silver, a little aurora. */
const C = {
  night0: '#040405', night1: '#0d0e12', night2: '#16171c',
  crimson: '#e3101c', crimsonHi: '#ff3a3f', crimsonLo: '#7a0710', crimsonDeep: '#3a0306',
  silver: '#dadde1', silverHi: '#ffffff', silverLo: '#8a8f97',
  aurora: '#26d678', auroraLo: '#0f6a3e',
  rock: '#0a0a0c', rock2: '#121216',
};

/** Original stylised biplane, facing right. viewBox 0 0 130 80. Crimson airframe, silver trim. */
export function BiplaneSVG({ className, width, height }: { className?: string; width?: number; height?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 130 80" width={width} height={height} className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.crimsonHi} />
          <stop offset=".55" stopColor={C.crimson} />
          <stop offset="1" stopColor={C.crimsonLo} />
        </linearGradient>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff5055" />
          <stop offset="1" stopColor="#9a0a14" />
        </linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.silverHi} />
          <stop offset="1" stopColor={C.silverLo} />
        </linearGradient>
      </defs>
      <path d="M60 33 C48 30 38 36 26 31 C34 36 44 37 58 37 Z" fill={`url(#${id}s)`} opacity=".9" />
      <rect x="44" y="18" width="56" height="7" rx="2" fill={`url(#${id}w)`} />
      <path d="M44 21.5 H100" stroke={C.silver} strokeOpacity=".35" strokeWidth=".8" />
      <path d="M56 25 L54 57 M88 25 L86 57 M56 25 L86 57" stroke={C.silverLo} strokeWidth="1.4" opacity=".9" />
      <path d="M16 45 L6 28 L20 30 L28 43 Z" fill={C.crimson} />
      <path d="M8 46 L26 45 L26 50 L10 50 Z" fill={C.crimsonLo} />
      <path d="M14 45 C30 38 70 36 101 38 L112 41.5 L112 53 L101 56 C70 58 30 56 14 50 Z" fill={`url(#${id}f)`} />
      <path d="M22 44 C45 40 80 39 104 41" stroke={C.silverHi} strokeWidth=".9" opacity=".45" fill="none" />
      {/* insignia: silver four-point star in a black diamond (from the logo's star) */}
      <path d="M40 47 l5.5 -5.5 5.5 5.5 -5.5 5.5z" fill={C.rock} stroke={C.silver} strokeWidth="1" />
      <path d="M45.5 43.5 l.9 2.6 2.6 .9 -2.6 .9 -.9 2.6 -.9 -2.6 -2.6 -.9 2.6 -.9z" fill={C.silverHi} />
      <path d="M56 38 C58 31 70 31 72 37" fill="#140608" />
      <circle cx="64" cy="31.5" r="4.6" fill="#2a2b30" />
      <rect x="62" y="29.5" width="7" height="2.6" rx="1.3" fill={C.silver} />
      <rect x="42" y="55" width="54" height="6.5" rx="2" fill={`url(#${id}w)`} />
      <rect x="104" y="39" width="9" height="16" rx="2.5" fill="#1c1d22" stroke={C.silverLo} strokeWidth=".6" />
      <circle cx="116" cy="47" r="2.4" fill={C.silver} />
      <ellipse cx="117" cy="47" rx="2" ry="17" fill={C.silverHi} opacity=".16" />
      <path d="M80 61 L84 70 M90 61 L86 70" stroke="#2a2b30" strokeWidth="1.8" />
      <circle cx="85" cy="71" r="4" fill="#0b0b0d" stroke={C.silverLo} strokeWidth="1" />
    </svg>
  );
}

/** Snow-capped peak range for illustrations (viewBox 800 wide). */
function Range({ y, fill, snow, seed = 0, amp = 1 }: { y: number; fill: string; snow?: boolean; seed?: number; amp?: number }) {
  const pts = [0, 70, 140, 230, 310, 400, 470, 560, 650, 730, 800].map((x, i) => [x, y - (((i * 37 + seed * 53) % 90) + (i % 2 ? 10 : 50)) * amp]);
  const d = `M0 400 L${pts.map(([x, yy]) => `${x} ${yy}`).join(' L')} L800 400Z`;
  return (
    <g>
      <path d={d} fill={fill} />
      {snow && pts.filter((_, i) => i % 2 === 0 && i > 0 && i < 10).map(([x, yy], i) => (
        <path key={i} d={`M${x} ${yy} l14 13 -6 -1 -8 7 -7 -6 -7 2 z`} fill={C.silver} opacity=".72" />
      ))}
    </g>
  );
}

function Aurora({ id, x = 520, y = 40, w = 360, opacity = 0.55 }: { id: string; x?: number; y?: number; w?: number; opacity?: number }) {
  return (
    <g opacity={opacity}>
      <defs>
        <linearGradient id={`${id}au`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.aurora} stopOpacity="0" />
          <stop offset=".55" stopColor={C.aurora} stopOpacity=".55" />
          <stop offset="1" stopColor={C.aurora} stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}blur`}><feGaussianBlur stdDeviation="6" /></filter>
      </defs>
      <path d={`M${x} ${y + 60} C ${x + w * 0.3} ${y - 20}, ${x + w * 0.6} ${y + 90}, ${x + w} ${y + 10} L ${x + w} ${y + 70} C ${x + w * 0.6} ${y + 150}, ${x + w * 0.3} ${y + 40}, ${x} ${y + 120} Z`} fill={`url(#${id}au)`} filter={`url(#${id}blur)`} />
    </g>
  );
}

function Star4({ x, y, r, fill = C.silverHi, opacity = 1 }: { x: number; y: number; r: number; fill?: string; opacity?: number }) {
  return <path transform={`translate(${x} ${y})`} d={`M0 ${-r} L${r * 0.18} ${-r * 0.18} ${r} 0 ${r * 0.18} ${r * 0.18} 0 ${r} ${-r * 0.18} ${r * 0.18} ${-r} 0 ${-r * 0.18} ${-r * 0.18}Z`} fill={fill} opacity={opacity} />;
}

function RedBaronArt({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.night0} />
          <stop offset=".5" stopColor={C.night2} />
          <stop offset=".82" stopColor={C.crimsonDeep} />
          <stop offset="1" stopColor={C.crimsonLo} />
        </linearGradient>
      </defs>
      <rect width="800" height="400" fill={`url(#${id}sky)`} />
      <Aurora id={id} x={380} y={10} w={440} />
      {Array.from({ length: 46 }).map((_, i) => (
        <circle key={i} cx={(i * 197) % 800} cy={(i * 53) % 200} r={i % 7 === 0 ? 1.3 : 0.7} fill={C.silverHi} opacity={0.25 + ((i * 7) % 10) / 22} />
      ))}
      <path d="M90 330 A330 330 0 0 1 710 330" fill="none" stroke={C.crimson} strokeWidth="2.5" opacity=".55" />
      <Range y={330} fill={C.rock2} seed={2} amp={1.1} />
      <Range y={372} fill={C.rock} snow seed={5} amp={0.9} />
      {/* storm cell */}
      <g fill="#1d1e24" transform="translate(-40 30)">
        <circle cx="690" cy="190" r="30" /><circle cx="728" cy="182" r="38" /><circle cx="768" cy="194" r="26" /><rect x="690" y="194" width="92" height="24" rx="12" />
      </g>
      {/* beacon gate */}
      <g>
        <path d="M705 70 V128 M705 248 V320" stroke="#000" strokeWidth="4" opacity=".6" />
        <circle cx="705" cy="132" r="10" fill={C.rock} stroke={C.silver} strokeWidth="2.5" /><circle cx="705" cy="132" r="3.5" fill={C.crimson} />
        <circle cx="705" cy="244" r="10" fill={C.rock} stroke={C.silver} strokeWidth="2.5" /><circle cx="705" cy="244" r="3.5" fill={C.crimson} />
        <path d="M705 142 V234" stroke={C.silver} strokeDasharray="4 6" opacity=".45" />
      </g>
      <Star4 x={620} y={180} r={9} /><Star4 x={655} y={160} r={7} opacity={0.8} /><Star4 x={380} y={225} r={8} opacity={0.9} />
      <path d="M260 262 C 320 252, 380 268, 440 238" stroke={C.silver} strokeOpacity=".25" strokeWidth="2" fill="none" strokeDasharray="2 8" strokeLinecap="round" />
      <g transform="translate(430 120) rotate(-8) scale(1.55)"><BiplaneSVG width={130} height={80} /></g>
    </>
  );
}

/** Suit glyphs drawn in a 0..20 box. */
export const SUIT_PATHS = {
  H: 'M10 18.5 C3 13 0.5 9.6 0.5 6.2 0.5 3.2 2.8 1 5.6 1 7.6 1 9.2 2.2 10 3.8 10.8 2.2 12.4 1 14.4 1 17.2 1 19.5 3.2 19.5 6.2 19.5 9.6 17 13 10 18.5Z',
  D: 'M10 0.5 L18 10 10 19.5 2 10Z',
  S: 'M10 0.8 C16 6.4 19.5 9.2 19.5 12.2 19.5 14.8 17.5 16.6 15.2 16.6 13.6 16.6 12.2 15.8 11.3 14.6 11.6 16.6 12.6 18 14 19.3 H6 C7.4 18 8.4 16.6 8.7 14.6 7.8 15.8 6.4 16.6 4.8 16.6 2.5 16.6 0.5 14.8 0.5 12.2 0.5 9.2 4 6.4 10 0.8Z',
  C: 'M10 1 A4.4 4.4 0 0 1 13.6 8 A4.4 4.4 0 1 1 11.4 14.6 C11.7 16.6 12.6 18 14 19.3 H6 C7.4 18 8.3 16.6 8.6 14.6 A4.4 4.4 0 1 1 6.4 8 A4.4 4.4 0 0 1 10 1Z',
} as const;

function SuitPath({ suit, x, y, s, fill }: { suit: 'S' | 'H' | 'D' | 'C'; x: number; y: number; s: number; fill: string }) {
  return <path d={SUIT_PATHS[suit]} fill={fill} transform={`translate(${x} ${y}) scale(${s})`} />;
}

function BlackjackArt({ id }: { id: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${id}felt`} cx=".5" cy="1" r=".95">
          <stop offset="0" stopColor="#24252b" />
          <stop offset=".6" stopColor="#121317" />
          <stop offset="1" stopColor={C.night0} />
        </radialGradient>
      </defs>
      <rect width="800" height="400" fill={`url(#${id}felt)`} />
      <path d="M-40 430 A440 300 0 0 1 840 430" fill="none" stroke={C.crimson} strokeOpacity=".8" strokeWidth="2.5" />
      <path d="M10 430 A390 255 0 0 1 790 430" fill="none" stroke={C.silver} strokeOpacity=".12" strokeWidth="1" strokeDasharray="3 7" />
      <g transform="translate(300 90) rotate(-12)">
        <rect width="150" height="210" rx="9" fill="#f3f4f5" />
        <text x="16" y="42" fontFamily="'Exo 2', sans-serif" fontStyle="italic" fontWeight="800" fontSize="32" fill="#111216">A</text>
        <SuitPath suit="S" x={50} y={70} s={2.6} fill="#111216" />
        <rect x="8" y="8" width="134" height="194" rx="6" fill="none" stroke="#111216" strokeOpacity=".12" />
      </g>
      <g transform="translate(410 80) rotate(10)">
        <rect width="150" height="210" rx="9" fill="#f3f4f5" />
        <text x="16" y="42" fontFamily="'Exo 2', sans-serif" fontStyle="italic" fontWeight="800" fontSize="32" fill={C.crimson}>K</text>
        <path d="M45 120 l10 -34 20 20 20 -20 10 34z" fill="none" stroke={C.crimson} strokeWidth="3" strokeLinejoin="round" />
        <SuitPath suit="H" x={60} y={132} s={1.5} fill={C.crimson} />
        <rect x="8" y="8" width="134" height="194" rx="6" fill="none" stroke="#111216" strokeOpacity=".12" />
      </g>
      <g transform="translate(170 150) rotate(-24)">
        <rect width="120" height="168" rx="8" fill="#121317" stroke={C.silver} strokeOpacity=".45" />
        <path d="M14 120 L44 80 L56 92 L74 64 L106 120Z" fill="none" stroke={C.silver} strokeOpacity=".5" />
        <Star4 x={60} y={44} r={12} fill={C.silver} />
        <path d="M22 108 A44 44 0 0 1 98 108" fill="none" stroke={C.crimson} strokeWidth="2" />
      </g>
      <text x="630" y="352" fontFamily="'Exo 2', sans-serif" fontStyle="italic" fontWeight="900" fontSize="70" fill="#fff" fillOpacity=".05">21</text>
    </>
  );
}

function ReactionArt({ id }: { id: string }) {
  return (
    <>
      <defs>
        <radialGradient id={`${id}r`} cx=".5" cy=".5" r=".6">
          <stop offset="0" stopColor="#1a0507" />
          <stop offset="1" stopColor={C.night0} />
        </radialGradient>
      </defs>
      <rect width="800" height="400" fill={`url(#${id}r)`} />
      {[150, 115, 80].map((r, i) => (
        <circle key={r} cx="400" cy="200" r={r} fill="none" stroke={C.silver} strokeOpacity={0.08 + i * 0.07} strokeWidth="1.5" />
      ))}
      <circle cx="400" cy="200" r="45" fill="none" stroke={C.crimson} strokeWidth="3" />
      {Array.from({ length: 60 }).map((_, i) => {
        const a = (i / 60) * Math.PI * 2;
        const r1 = i % 5 === 0 ? 166 : 174;
        return <line key={i} x1={400 + Math.cos(a) * r1} y1={200 + Math.sin(a) * r1} x2={400 + Math.cos(a) * 182} y2={200 + Math.sin(a) * 182} stroke={C.silver} strokeOpacity={i % 5 === 0 ? 0.6 : 0.2} strokeWidth="1.5" />;
      })}
      <path d="M400 200 L400 32" stroke={C.crimson} strokeWidth="3" strokeLinecap="round" transform="rotate(38 400 200)" />
      <circle cx="400" cy="200" r="7" fill={C.silver} />
      <text x="400" y="372" textAnchor="middle" fontFamily="JetBrains Mono" fontWeight="700" fontSize="26" fill={C.silver} fillOpacity=".6">214 ms</text>
    </>
  );
}

function ProbabilityArt({ id }: { id: string }) {
  const segs = [{ a: 0.4, c: '#e0204a' }, { a: 0.25, c: '#1f9e8a' }, { a: 0.2, c: '#8a5cff' }, { a: 0.15, c: '#c27c18' }];
  let acc = -Math.PI / 2;
  return (
    <>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={C.night2} />
          <stop offset="1" stopColor={C.night0} />
        </linearGradient>
      </defs>
      <rect width="800" height="400" fill={`url(#${id}b)`} />
      <g opacity=".12" stroke={C.silver}>
        {Array.from({ length: 9 }).map((_, i) => <line key={i} x1="0" x2="800" y1={i * 50} y2={i * 50} strokeWidth=".5" />)}
      </g>
      <g transform="translate(250 205)">
        <circle r="152" fill="none" stroke={C.silver} strokeOpacity=".25" />
        {segs.map((s, i) => {
          const a0 = acc; const a1 = acc + s.a * Math.PI * 2; acc = a1;
          const r = 140; const large = a1 - a0 > Math.PI ? 1 : 0;
          return <path key={i} d={`M0 0 L${Math.cos(a0) * r} ${Math.sin(a0) * r} A${r} ${r} 0 ${large} 1 ${Math.cos(a1) * r} ${Math.sin(a1) * r}Z`} fill={s.c} opacity=".92" stroke={C.night0} strokeWidth="3" />;
        })}
        <circle r="34" fill={C.night0} />
        <circle r="6" fill={C.silver} />
        <path d="M0 -158 l-10 -18 h20z" fill={C.silver} />
      </g>
      {segs.map((s, i) => (
        <g key={i} transform={`translate(${470 + i * 74} 0)`}>
          <rect x="0" y={330 - s.a * 600} width="26" height={s.a * 600} rx="2" fill="none" stroke={s.c} strokeWidth="2" />
          <rect x="30" y={330 - (s.a + (i % 2 ? 0.03 : -0.02)) * 600} width="26" height={(s.a + (i % 2 ? 0.03 : -0.02)) * 600} rx="2" fill={s.c} />
        </g>
      ))}
      <line x1="460" x2="770" y1="331" y2="331" stroke={C.silver} strokeOpacity=".35" />
    </>
  );
}

function MemoryArt({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={C.night2} />
          <stop offset="1" stopColor={C.night0} />
        </linearGradient>
      </defs>
      <rect width="800" height="400" fill={`url(#${id}m)`} />
      <Aurora id={id} x={-40} y={-30} w={420} opacity={0.35} />
      <g transform="translate(160 40)">
        {Array.from({ length: 15 }).map((_, i) => {
          const x = (i % 5) * 100; const y = Math.floor(i / 5) * 110;
          const up = i === 1 || i === 8 || i === 12;
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <path d="M0 0 H74 L86 12 V96 H12 L0 84Z" fill={up ? '#24252b' : '#121317'} stroke={up ? C.silver : '#ffffff'} strokeOpacity={up ? 0.5 : 0.08} />
              {up ? (
                i === 12 ? <circle cx="43" cy="48" r="18" fill="none" stroke={C.silver} strokeWidth="4" />
                  : <g transform="translate(43 48)"><Star4 x={0} y={0} r={22} fill={C.crimson} /></g>
              ) : (
                <path d="M22 66 L36 46 L44 54 L54 38 L66 66Z" fill="none" stroke={C.silver} strokeOpacity=".22" strokeWidth="1.2" />
              )}
            </g>
          );
        })}
      </g>
      <path d="M303 64 C 380 10, 560 40, 603 172" stroke={C.crimson} strokeOpacity=".55" strokeDasharray="3 6" fill="none" />
    </>
  );
}

function PlinkoArt({ id }: { id: string }) {
  const pegs: [number, number][] = [];
  for (let r = 0; r < 8; r++) for (let i = 0; i < r + 3; i++) pegs.push([400 + (i - (r + 2) / 2) * 34, 70 + r * 32]);
  const pts = [50, 20, 10, 5, 10, 20, 50];
  return (
    <>
      <defs>
        <radialGradient id={`${id}bg`} cx=".5" cy=".35" r=".8">
          <stop offset="0" stopColor="#1b1c21" />
          <stop offset="1" stopColor={C.night0} />
        </radialGradient>
        <radialGradient id={`${id}peg`} cx=".35" cy=".35" r=".7">
          <stop offset="0" stopColor={C.silverHi} />
          <stop offset="1" stopColor={C.silverLo} />
        </radialGradient>
        <radialGradient id={`${id}ball`} cx=".35" cy=".35" r=".7">
          <stop offset="0" stopColor="#ff6a6f" />
          <stop offset=".6" stopColor={C.crimson} />
          <stop offset="1" stopColor={C.crimsonLo} />
        </radialGradient>
      </defs>
      <rect width="800" height="400" fill={`url(#${id}bg)`} />
      <Range y={400} fill="#0d0d10" seed={3} amp={0.7} />
      <path d={`M${400 - 34 * 1.5} 52 L${400 - 34 * 5} 300 V350 M${400 + 34 * 1.5} 52 L${400 + 34 * 5} 300 V350`} fill="none" stroke={C.crimson} strokeOpacity=".7" strokeWidth="1.5" />
      {pegs.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" fill={`url(#${id}peg)`} />)}
      <path d="M400 30 C 404 60, 392 90, 383 118 S 372 160, 384 186 S 412 220, 400 246" fill="none" stroke={C.crimson} strokeOpacity=".35" strokeWidth="2" strokeDasharray="2 5" />
      <circle cx="400" cy="246" r="9" fill={`url(#${id}ball)`} />
      {pts.map((p, i) => {
        const x = 400 + (i - 3) * 48;
        return (
          <g key={i}>
            <path d={`M${x - 22} 318 H${x + 22} V352 H${x - 22}Z`} fill={i === 3 ? C.crimsonDeep : '#121317'} stroke={C.silver} strokeOpacity=".2" />
            <text x={x} y="341" textAnchor="middle" fontFamily="JetBrains Mono" fontWeight="700" fontSize="13" fill={i === 3 ? '#fff' : C.silver} fillOpacity={i === 3 ? 1 : 0.7}>{p}</text>
          </g>
        );
      })}
    </>
  );
}

/** Ride the Bus card back: angular silver A under a crimson arc. viewBox 0 0 100 140. */
export function BusCardBack({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 100 140" className={className} role="img" aria-label="Face-down card">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1d1e23" />
          <stop offset="1" stopColor="#09090b" />
        </linearGradient>
        <linearGradient id={`${id}ag`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".45" stopColor="#d4d7db" />
          <stop offset=".55" stopColor="#8f949b" />
          <stop offset="1" stopColor="#e6e8ea" />
        </linearGradient>
        <pattern id={`${id}hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
          <path d="M0 3 H6" stroke="#ffffff" strokeOpacity=".035" strokeWidth="1" />
        </pattern>
      </defs>
      <rect x=".5" y=".5" width="99" height="139" rx="6" fill={`url(#${id}bg)`} stroke="#dadde1" strokeOpacity=".28" />
      <rect x="6" y="6" width="88" height="128" rx="3" fill={`url(#${id}hatch)`} stroke="#dadde1" strokeOpacity=".12" />
      {/* peaks along the bottom */}
      <path d="M6 124 L22 110 L30 116 L42 100 L56 114 L66 106 L80 118 L94 110 V134 H6Z" fill="#000" fillOpacity=".35" />
      {/* crimson arc */}
      <path d="M18 92 A34 34 0 0 1 82 92" fill="none" stroke="#e3101c" strokeWidth="2.2" strokeLinecap="round" />
      {/* angular italic A */}
      <g transform="skewX(-10) translate(12 0)">
        <path d="M50 30 L72 102 H61 L50 63 L39 102 H28 Z" fill={`url(#${id}ag)`} />
        <path d="M39.5 84 H61 L58.6 92 H37.2 Z" fill={`url(#${id}ag)`} />
      </g>
      <path d="M50 16 l1.2 4.2 4.2 1.2 -4.2 1.2 -1.2 4.2 -1.2 -4.2 -4.2 -1.2 4.2 -1.2z" fill="#dadde1" opacity=".8" />
    </svg>
  );
}

function RideTheBusArt({ id }: { id: string }) {
  const cards: { x: number; rank?: string; suit?: keyof typeof SUIT_PATHS; red?: boolean }[] = [
    { x: 130, rank: '7', suit: 'H', red: true }, { x: 270, rank: 'J', suit: 'S' }, { x: 410, rank: '9', suit: 'D', red: true }, { x: 550 },
  ];
  return (
    <>
      <defs>
        <radialGradient id={`${id}t`} cx=".5" cy=".55" r=".8">
          <stop offset="0" stopColor="#202127" />
          <stop offset="1" stopColor={C.night0} />
        </radialGradient>
      </defs>
      <rect width="800" height="400" fill={`url(#${id}t)`} />
      <Range y={400} fill="#0e0e11" seed={4} amp={0.6} />
      <rect x="8" y="8" width="784" height="384" fill="none" stroke={C.crimson} strokeOpacity=".5" />
      {cards.map((c, i) => (
        <g key={i} transform={`translate(${c.x} ${110 + (i === 3 ? -10 : 0)})`}>
          {c.rank ? (
            <>
              <rect width="120" height="168" rx="7" fill="#f3f4f5" />
              <text x="12" y="34" fontFamily="'Exo 2', sans-serif" fontStyle="italic" fontWeight="800" fontSize="28" fill={c.red ? C.crimson : '#111216'}>{c.rank}</text>
              <SuitPath suit={c.suit!} x={40} y={64} s={2} fill={c.red ? C.crimson : '#111216'} />
              <rect x="0" y="176" width="120" height="3" fill={C.silver} opacity=".6" />
            </>
          ) : (
            <>
              <svg width="120" height="168" viewBox="0 0 100 140"><BusCardBack /></svg>
              <rect x="-4" y="-4" width="128" height="176" rx="9" fill="none" stroke={C.crimson} strokeWidth="2" />
            </>
          )}
        </g>
      ))}
    </>
  );
}

function HoldemArt({ id }: { id: string }) {
  const board = [{ r: 'A', s: 'S' }, { r: 'K', s: 'S' }, { r: 'Q', s: 'S' }, { r: 'J', s: 'S' }, { r: '10', s: 'S' }] as const;
  return (
    <>
      <defs>
        <radialGradient id={`${id}felt`} cx=".5" cy=".5" r=".6">
          <stop offset="0" stopColor="#25262c" />
          <stop offset="1" stopColor="#0c0c0f" />
        </radialGradient>
      </defs>
      <rect width="800" height="400" fill={C.night0} />
      <Range y={330} fill="#111116" snow seed={6} amp={0.9} />
      <ellipse cx="400" cy="215" rx="360" ry="150" fill="#1c1d22" stroke={C.silver} strokeOpacity=".45" strokeWidth="3" />
      <ellipse cx="400" cy="215" rx="340" ry="132" fill={`url(#${id}felt)`} stroke={C.crimson} strokeOpacity=".75" strokeWidth="2" />
      <path d="M220 270 A190 120 0 0 1 580 270" fill="none" stroke={C.crimson} strokeOpacity=".25" strokeWidth="2" />
      {board.map((c, i) => (
        <g key={i} transform={`translate(${222 + i * 74} 160)`}>
          <rect width="62" height="88" rx="5" fill="#f3f4f5" stroke={i < 5 ? C.silver : 'none'} strokeWidth={2} />
          <text x="7" y="22" fontFamily="'Exo 2', sans-serif" fontStyle="italic" fontWeight="800" fontSize="18" fill="#111216">{c.r}</text>
          <SuitPath suit={c.s} x={20} y={38} s={1.1} fill="#111216" />
        </g>
      ))}
      <rect x="216" y="154" width="368" height="100" rx="8" fill="none" stroke={C.crimson} strokeWidth="2" strokeDasharray="5 5" opacity=".8" />
      <text x="400" y="290" textAnchor="middle" fontFamily="'Exo 2', sans-serif" fontStyle="italic" fontWeight="800" fontSize="16" letterSpacing="3" fill={C.silver} fillOpacity=".8">KONUNGLEG LITARÖÐ</text>
    </>
  );
}

const ART: Record<GameId, (p: { id: string }) => JSX.Element> = {
  'red-baron': RedBaronArt,
  blackjack: BlackjackArt,
  reaction: ReactionArt,
  probability: ProbabilityArt,
  memory: MemoryArt,
  plinko: PlinkoArt,
  'ride-the-bus': RideTheBusArt,
  holdem: HoldemArt,
};

export function GameArt({ game, className }: { game: GameId; className?: string }) {
  const id = useId().replace(/:/g, '');
  const A = ART[game];
  return (
    <svg viewBox="0 0 800 400" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <A id={id} />
    </svg>
  );
}
