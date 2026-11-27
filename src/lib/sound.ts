/**
 * Synthesised sound effects (Web Audio). No audio files, no network.
 * Each cue is short and purposeful; all respect the global sound toggle + volume.
 */
export type Cue =
  | 'tap' | 'toggle' | 'deal' | 'flip' | 'match' | 'miss' | 'win' | 'lose' | 'push'
  | 'star' | 'checkpoint' | 'crash' | 'ready' | 'go' | 'false' | 'tick' | 'spin' | 'land' | 'unlock';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;
let volume = 0.6;

export function configureSound(opts: { enabled: boolean; volume: number }) {
  enabled = opts.enabled;
  volume = opts.volume;
  if (master) master.gain.value = volume * 0.5;
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = volume * 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; delay?: number; slideTo?: number; attack?: number } = {}) {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + (opts.delay ?? 0);
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (opts.slideTo) o.frequency.exponentialRampToValueAtTime(opts.slideTo, t + dur);
  const peak = opts.gain ?? 0.3;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + (opts.attack ?? 0.008));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, opts: { gain?: number; delay?: number; freq?: number; q?: number } = {}) {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + (opts.delay ?? 0);
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = opts.freq ?? 2000;
  f.Q.value = opts.q ?? 1;
  const g = c.createGain();
  g.gain.value = opts.gain ?? 0.3;
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

export function play(cue: Cue) {
  if (!enabled) return;
  switch (cue) {
    case 'tap': tone(880, 0.05, { type: 'triangle', gain: 0.12 }); break;
    case 'toggle': tone(660, 0.06, { type: 'triangle', gain: 0.15 }); tone(990, 0.06, { type: 'triangle', gain: 0.12, delay: 0.05 }); break;
    case 'deal': noise(0.09, { freq: 3200, q: 0.8, gain: 0.35 }); break;
    case 'flip': noise(0.06, { freq: 2400, q: 1.2, gain: 0.25 }); tone(520, 0.05, { type: 'triangle', gain: 0.06 }); break;
    case 'match': tone(784, 0.12, { type: 'triangle', gain: 0.2 }); tone(1175, 0.18, { type: 'triangle', gain: 0.18, delay: 0.08 }); break;
    case 'miss': tone(220, 0.12, { type: 'sine', gain: 0.15, slideTo: 180 }); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', gain: 0.18, delay: i * 0.07 })); break;
    case 'lose': tone(330, 0.3, { type: 'sawtooth', gain: 0.06, slideTo: 160 }); break;
    case 'push': tone(440, 0.14, { type: 'triangle', gain: 0.14 }); tone(440, 0.14, { type: 'triangle', gain: 0.12, delay: 0.14 }); break;
    case 'star': tone(1320, 0.09, { type: 'sine', gain: 0.18 }); tone(1760, 0.12, { type: 'sine', gain: 0.14, delay: 0.05 }); break;
    case 'checkpoint': [660, 880, 1320].forEach((f, i) => tone(f, 0.16, { type: 'triangle', gain: 0.16, delay: i * 0.06 })); break;
    case 'crash': noise(0.6, { freq: 400, q: 0.5, gain: 0.6 }); tone(120, 0.5, { type: 'sawtooth', gain: 0.12, slideTo: 40 }); break;
    case 'ready': tone(440, 0.08, { type: 'sine', gain: 0.12 }); break;
    case 'go': tone(1046, 0.12, { type: 'square', gain: 0.08 }); break;
    case 'false': tone(180, 0.25, { type: 'square', gain: 0.08, slideTo: 120 }); break;
    case 'tick': tone(2000, 0.015, { type: 'square', gain: 0.04 }); break;
    case 'spin': noise(0.3, { freq: 1200, q: 2, gain: 0.12 }); break;
    case 'land': tone(988, 0.1, { type: 'triangle', gain: 0.16 }); break;
    case 'unlock': [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.3, { type: 'sine', gain: 0.14, delay: i * 0.09 })); break;
  }
}

/** Subtle peg contact: short glassy ping. strength 0..1, pitch 0..1 (e.g. row depth). */
export function playPeg(strength: number, pitch: number) {
  if (!enabled) return;
  const s = Math.max(0, Math.min(1, strength));
  tone(1500 + pitch * 900, 0.05, { type: 'sine', gain: 0.025 + s * 0.06 });
  tone(3000 + pitch * 1800, 0.025, { type: 'sine', gain: 0.01 + s * 0.02 });
}
