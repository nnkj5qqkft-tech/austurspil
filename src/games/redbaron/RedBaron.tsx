import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { createGame, CRASH_COPY, metres, PHASES, step, summarize, type FlightSummary, type GameState } from './engine';
import { burst, computeView, createFX, render, type FX } from './render';
import { targetWithin, useRaf, usePageVisible, useReducedMotion } from '../../lib/hooks';
import { randomSeed } from '../../lib/rng';
import { play } from '../../lib/sound';
import { recordPlay, touchRecent, useActiveProfile } from '../../store/store';
import { IconBack, IconPause, IconPlay, IconRestart } from '../../components/Icons';

type UI = 'ready' | 'flying' | 'paused' | 'over';

function accentColor() {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  return v ? `rgb(${v.split(/\s+/).join(',')})` : '#e3101c';
}

interface Hud { m: number; stars: number; rings: number; fuel: number; phase: number }

export default function RedBaron() {
  const profile = useActiveProfile();
  const best = profile.records.redBaron.bestDistance;
  const reduced = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const game = useRef<GameState>(createGame(randomSeed()));
  const fx = useRef<FX>(createFX());
  const input = useRef({ lift: false, dive: false });
  const accent = useRef('#e3101c');
  const [ui, setUi] = useState<UI>('ready');
  const uiRef = useRef<UI>('ready');
  const [hud, setHud] = useState<Hud>({ m: 0, stars: 0, rings: 0, fuel: 1, phase: 0 });
  const [banner, setBanner] = useState<number | null>(null);
  const [summary, setSummary] = useState<(FlightSummary & { record: boolean; prevBest: number }) | null>(null);
  const [fuelLow, setFuelLow] = useState(false);
  const hudAcc = useRef(0);
  const bestRef = useRef(best);
  bestRef.current = best;

  const setUiBoth = (u: UI) => { uiRef.current = u; setUi(u); };

  useEffect(() => { touchRecent('red-baron'); accent.current = accentColor(); }, []);
  useEffect(() => { accent.current = accentColor(); }, [profile.theme]);

  const restart = useCallback(() => {
    game.current = createGame(randomSeed());
    fx.current = createFX();
    input.current = { lift: false, dive: false };
    setSummary(null);
    setBanner(null);
    setFuelLow(false);
    setHud({ m: 0, stars: 0, rings: 0, fuel: 1, phase: 0 });
    setUiBoth('ready');
    stageRef.current?.focus();
  }, []);

  const pause = useCallback(() => { if (uiRef.current === 'flying') { setUiBoth('paused'); input.current = { lift: false, dive: false }; } }, []);
  const resume = useCallback(() => { if (uiRef.current === 'paused') { setUiBoth('flying'); stageRef.current?.focus(); } }, []);

  usePageVisible(pause);

  const finish = useCallback((s: GameState) => {
    const sum = summarize(s);
    const prevBest = bestRef.current;
    const record = sum.metres > prevBest;
    setSummary({ ...sum, record, prevBest });
    recordPlay(
      'red-baron',
      { summary: `${sum.metres.toLocaleString()} m · ${sum.stars} ★ · ${sum.rings} gates`, value: sum.metres, outcome: record ? 'record' : 'neutral' },
      (r) => {
        r.redBaron.flights++;
        r.redBaron.totalCheckpoints += sum.rings;
        r.redBaron.bestDistance = Math.max(r.redBaron.bestDistance, sum.metres);
        r.redBaron.bestStars = Math.max(r.redBaron.bestStars, sum.stars);
        return r;
      },
    );
    setTimeout(() => setUiBoth('over'), 900);
  }, []);

  useRaf((dt) => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const s = game.current;
    const u = uiRef.current;
    const running = u === 'ready' || u === 'flying' || (u === 'over' && s.status === 'crashed');
    if (running && u !== 'over') {
      const wasReady = s.status === 'ready';
      step(s, input.current, dt);
      if (wasReady && s.status === 'flying') { setUiBoth('flying'); play('ready'); }
      for (const e of s.events) {
        if (e.type === 'star') { play('star'); burst(fx.current, e.x, e.y, 'spark', reduced ? 0 : 6); }
        else if (e.type === 'ring') { play('checkpoint'); fx.current.flash = reduced ? 0 : 0.5; setFuelLow(false); }
        else if (e.type === 'ring-missed') play('miss');
        else if (e.type === 'fuel-low') { setFuelLow(true); play('tick'); }
        else if (e.type === 'phase') { setBanner(e.phase); play('unlock'); setTimeout(() => setBanner((b) => (b === e.phase ? null : b)), 2600); }
        else if (e.type === 'crash') {
          play('crash');
          fx.current.shake = reduced ? 0 : 14;
          fx.current.flash = reduced ? 0 : 1;
          burst(fx.current, s.dist, s.plane.y, 'debris', reduced ? 0 : 18);
          finish(s);
        }
      }
    }
    // canvas sizing
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = c.getBoundingClientRect();
    const W = Math.round(rect.width * dpr), H = Math.round(rect.height * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const view = computeView(rect.width, rect.height, dpr, accent.current);
    render(ctx, s, fx.current, view, reduced, u === 'paused' ? 0 : dt);

    hudAcc.current += dt;
    if (hudAcc.current > 0.08) {
      hudAcc.current = 0;
      setHud({ m: Math.floor(metres(s)), stars: s.stars, rings: s.rings, fuel: s.fuel, phase: s.phase });
    }
  }, true);

  // Keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (targetWithin(e, 'input, textarea, [role="dialog"]')) return;
      const k = e.key;
      if ([' ', 'ArrowUp', 'w', 'W'].includes(k)) {
        e.preventDefault();
        if (uiRef.current === 'paused') return;
        if (uiRef.current === 'over') return;
        input.current.lift = true;
      } else if (['ArrowDown', 's', 'S'].includes(k)) {
        e.preventDefault();
        input.current.dive = true;
      } else if (k === 'p' || k === 'P' || k === 'Escape') {
        if (uiRef.current === 'flying') pause(); else if (uiRef.current === 'paused') resume();
      } else if (k === 'r' || k === 'R') {
        restart();
      } else if (k === 'Enter' && uiRef.current === 'over') {
        restart();
      }
    };
    const up = (e: KeyboardEvent) => {
      if ([' ', 'ArrowUp', 'w', 'W'].includes(e.key)) input.current.lift = false;
      if (['ArrowDown', 's', 'S'].includes(e.key)) input.current.dive = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [pause, resume, restart]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (uiRef.current === 'paused' || uiRef.current === 'over') return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    input.current.lift = true;
  };
  const release = () => { input.current.lift = false; };

  const phase = PHASES[hud.phase];

  return (
    <div className="mx-auto flex max-w-[1800px] flex-col px-2 pt-2 sm:px-4 sm:pt-4">
      <div
        ref={stageRef}
        tabIndex={0}
        aria-label="Red Baron flight stage. Hold Space or touch to climb, release to descend."
        className="relative h-[calc(100dvh-5.5rem)] min-h-[300px] select-none overflow-hidden rounded-md border border-silver/15 bg-ink-950 shadow-lift outline-none focus-visible:border-silver/50 sm:h-[calc(100dvh-7rem)] lg:h-[calc(100dvh-10rem)]"
        style={{ touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
        onContextMenu={(e) => e.preventDefault()}
      >
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

        {/* HUD */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3 sm:p-5">
          <div className="flex items-start gap-4 sm:gap-6">
            <div>
              <div className="eyebrow text-white/50">Distance</div>
              <div className="num text-2xl font-bold leading-none text-white sm:text-4xl">{hud.m.toLocaleString()}<span className="ml-1 text-sm text-white/50 sm:text-base">m</span></div>
              <div className="num mt-1 text-2xs text-white/45">Best {Math.max(best, 0).toLocaleString()} m</div>
            </div>
            <div className="hidden xs:block">
              <div className="eyebrow text-white/50">Stars</div>
              <div className="num text-lg font-bold leading-none text-white sm:text-2xl"><span className="text-silver">✦</span> {hud.stars}</div>
            </div>
            <div className="hidden xs:block">
              <div className="eyebrow text-white/50">Gates</div>
              <div className="num text-lg font-bold leading-none text-white sm:text-2xl">{hud.rings}</div>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <div className="w-24 sm:w-40">
              <div className="flex justify-between">
                <span className="eyebrow text-white/50">Fuel</span>
                <span className={`num text-2xs ${fuelLow ? 'text-crimson' : 'text-white/50'}`}>{Math.round(hud.fuel * 100)}%</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-sm bg-white/10">
                <div
                  className={`h-full transition-[width] duration-100 ${hud.fuel < 0.25 ? 'bg-crimson' : 'bg-gradient-to-r from-silver-deep to-silver'} ${fuelLow && !reduced ? 'animate-pulse' : ''}`}
                  style={{ width: `${hud.fuel * 100}%` }}
                />
              </div>
              <div className="mt-1 truncate text-2xs text-white/45">{hud.fuel === 0 ? 'Engine out — glide to a gate' : phase.name}</div>
            </div>
            <button
              className="pointer-events-auto grid h-10 w-10 place-items-center rounded-md border border-silver/20 bg-black/40 text-white backdrop-blur transition-colors hover:bg-black/50 disabled:opacity-30"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => (ui === 'paused' ? resume() : pause())}
              disabled={ui !== 'flying' && ui !== 'paused'}
              aria-label={ui === 'paused' ? 'Resume' : 'Pause'}
            >
              {ui === 'paused' ? <IconPlay size={18} /> : <IconPause size={18} />}
            </button>
          </div>
        </div>

        {/* Phase banner */}
        <AnimatePresence>
          {banner !== null && ui === 'flying' && (
            <motion.div
              key={banner}
              className="pointer-events-none absolute inset-x-0 top-[22%] flex flex-col items-center text-center"
              initial={{ opacity: 0, y: 10, letterSpacing: '0.5em' }}
              animate={{ opacity: 1, y: 0, letterSpacing: '0.2em' }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6 }}
            >
              <div className="eyebrow text-accent-fg">Phase {banner + 1}</div>
              <div className="title-brand text-metal mt-1 text-2xl sm:text-4xl">{PHASES[banner].name}</div>
              <div className="mt-1 text-xs tracking-normal text-white/60 sm:text-sm">{PHASES[banner].blurb}</div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Ready */}
        <AnimatePresence>
          {ui === 'ready' && (
            <motion.div className="pointer-events-none absolute inset-0 flex items-end justify-center p-4 md:items-center md:justify-end md:pr-[7%]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
              <div className="cut w-full max-w-md border border-silver/15 bg-ink-950/80 p-5 text-center backdrop-blur-md sm:p-6">
                <div className="eyebrow text-accent-fg">Ready for take-off</div>
                <h1 className="title-brand text-metal mt-2 text-3xl sm:text-4xl">Red Baron</h1>
                <div className="mx-auto mt-4 grid max-w-xs grid-cols-2 gap-2 text-left text-xs text-fg-muted">
                  <div className="rounded-md border border-white/[0.06] bg-white/[0.03] p-2.5"><span className="kbd mr-1">Space</span> or hold screen to climb</div>
                  <div className="rounded-md border border-white/[0.06] bg-white/[0.03] p-2.5">Release to glide down · <span className="kbd">↓</span> dive</div>
                  <div className="rounded-md border border-white/[0.06] bg-white/[0.03] p-2.5"><span className="text-crimson">◆</span> Fly between beacons to refuel</div>
                  <div className="rounded-md border border-white/[0.06] bg-white/[0.03] p-2.5">Avoid storm cells and the treeline</div>
                </div>
                <div className={`mt-5 text-sm font-semibold text-fg ${reduced ? '' : 'animate-pulse'}`}>Hold to take off</div>
                <div className="mt-1 hidden text-2xs text-fg-faint sm:block"><span className="kbd">P</span> pause · <span className="kbd">R</span> restart</div>
                <div className="mt-2 text-2xs text-fg-faint landscape:hidden sm:hidden">Tip: turn your phone sideways for a wider view.</div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Pause */}
        <AnimatePresence>
          {ui === 'paused' && (
            <motion.div className="absolute inset-0 grid place-items-center bg-ink-950/60 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onPointerDown={(e) => e.stopPropagation()}>
              <div role="dialog" aria-label="Paused" className="panel w-full max-w-xs p-5 text-center">
                <div className="eyebrow">Paused</div>
                <div className="num mt-2 text-3xl font-bold">{hud.m.toLocaleString()} m</div>
                <div className="mt-5 flex flex-col gap-2">
                  <button className="btn-primary" onClick={resume} autoFocus><IconPlay size={16} /> Resume</button>
                  <button className="btn-ghost" onClick={restart}><IconRestart size={16} /> Restart flight</button>
                  <Link to="/" className="btn-ghost"><IconBack size={16} /> Back to lobby</Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Summary */}
        <AnimatePresence>
          {ui === 'over' && summary && (
            <motion.div className="absolute inset-0 grid place-items-center overflow-y-auto bg-ink-950/65 p-3 backdrop-blur-sm sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onPointerDown={(e) => e.stopPropagation()}>
              <motion.div
                role="dialog"
                aria-label="Flight summary"
                className="panel w-full max-w-lg overflow-hidden"
                initial={{ y: 30, scale: 0.97 }}
                animate={{ y: 0, scale: 1 }}
                transition={{ type: 'spring', damping: 24, stiffness: 260 }}
              >
                <div className="relative border-b border-silver/10 bg-[radial-gradient(120%_120%_at_0%_0%,rgb(var(--crimson-deep)/.7),transparent_60%)] p-5 sm:p-6">
                  <div className="absolute inset-x-0 top-0 h-[2px] bg-crimson" />
                  <div className="flex items-center justify-between">
                    <div className="eyebrow text-silver/80">Flight log</div>
                    {summary.record && <span className="cut cut-sm bg-crimson px-2.5 py-1 font-mono text-2xs font-bold uppercase tracking-widest text-white">New record</span>}
                  </div>
                  <div className="num text-metal mt-3 text-5xl font-bold tracking-tight sm:text-6xl">{summary.metres.toLocaleString()}<span className="ml-1.5 text-xl text-fg-muted">m</span></div>
                  <p className="mt-2 text-sm text-fg-muted">
                    {summary.cause ? CRASH_COPY[summary.cause] : ''}{' '}
                    {summary.record
                      ? summary.prevBest > 0 ? `Beat your best by ${(summary.metres - Math.floor(summary.prevBest)).toLocaleString()} m.` : 'First logged flight.'
                      : `${(Math.floor(summary.prevBest) - summary.metres).toLocaleString()} m short of your best.`}
                  </p>
                </div>
                <dl className="grid grid-cols-2 gap-px bg-silver/10 sm:grid-cols-4">
                  {[
                    ['Stars', `✦ ${summary.stars}`],
                    ['Gates', `${summary.rings}/${summary.rings + summary.ringsMissed}`],
                    ['Airtime', `${Math.floor(summary.seconds)}s`],
                    ['Reached', PHASES[summary.phase].name],
                  ].map(([k, v]) => (
                    <div key={k} className="bg-ink-900 p-4">
                      <dt className="eyebrow">{k}</dt>
                      <dd className="num mt-1 truncate text-base font-bold">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="px-5 pb-1 pt-4 sm:px-6">
                  <div className="eyebrow mb-2">Course progress</div>
                  <div className="relative h-1.5 rounded-sm bg-white/10">
                    {PHASES.map((p, i) => i > 0 && (
                      <span key={p.name} className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-white/30" style={{ left: `${(p.from / 2400) * 100}%` }} title={p.name} />
                    ))}
                    <motion.div className="h-full rounded-sm bg-gradient-to-r from-crimson-deep to-crimson" initial={{ width: 0 }} animate={{ width: `${Math.min(100, (summary.metres / 2400) * 100)}%` }} transition={{ duration: 0.9, delay: 0.2 }} />
                  </div>
                  <div className="mt-1.5 flex justify-between text-2xs text-fg-faint">{PHASES.map((p) => <span key={p.name}>{p.name}</span>)}</div>
                </div>
                <div className="flex flex-col gap-2 p-5 sm:flex-row sm:p-6">
                  <button className="btn-primary flex-1" onClick={restart} autoFocus><IconRestart size={16} /> Fly again <span className="kbd ml-1 border-white/25 bg-transparent text-white/80">↵</span></button>
                  <Link to="/records" className="btn-ghost">Records</Link>
                  <Link to="/" className="btn-ghost">Lobby</Link>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="mt-2 hidden px-1 text-center text-2xs text-fg-faint sm:block">
        <span className="kbd">Space</span>/<span className="kbd">↑</span> climb · <span className="kbd">↓</span> dive · <span className="kbd">P</span> pause · <span className="kbd">R</span> restart — fly through beacon gates to refuel.
      </p>
    </div>
  );
}
