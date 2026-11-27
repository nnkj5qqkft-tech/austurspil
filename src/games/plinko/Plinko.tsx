import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { advance, clampDrop, CX, createBoard, createSim, drop, H, POCKET_POINTS, W, type Sim } from './engine';
import { computeView, createFX, render, toWorldX, type PlinkoFX, type PlinkoView } from './render';
import { targetWithin, useRaf, useReducedMotion } from '../../lib/hooks';
import { randomSeed } from '../../lib/rng';
import { play, playPeg } from '../../lib/sound';
import { recordPlay, touchRecent, updateRecords, updateSettings, useActiveProfile, useSettings } from '../../store/store';
import { Dialog, Segmented } from '../../components/ui';
import { IconInfo, IconMute, IconRestart, IconSound } from '../../components/Icons';

const CHALLENGE_BALLS = 10;
type Mode = 'challenge' | 'free';

export default function Plinko() {
  const profile = useActiveProfile();
  const rec = profile.records.plinko;
  const { sound } = useSettings();
  const reduced = useReducedMotion();
  const board = useMemo(createBoard, []);
  const sim = useRef<Sim>(createSim(board, randomSeed()));
  const fx = useRef<PlinkoFX>(createFX());
  const view = useRef<PlinkoView | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastPing = useRef(0);

  const [mode, setMode] = useState<Mode>('challenge');
  const [aim, setAim] = useState(CX);
  const aimRef = useRef(CX);
  aimRef.current = aim;
  const [falling, setFalling] = useState(false);
  const fallingRef = useRef(false);
  const [score, setScore] = useState(0);
  const [ballsLeft, setBallsLeft] = useState(CHALLENGE_BALLS);
  const [drops, setDrops] = useState<number[]>([]);
  const [result, setResult] = useState<{ points: number; id: number } | null>(null);
  const [finished, setFinished] = useState<{ score: number; record: boolean; prev: number | null } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  // refs mirror state the RAF loop needs
  const stateRef = useRef({ mode, score, ballsLeft });
  stateRef.current = { mode, score, ballsLeft };
  const bestRef = useRef(rec.bestChallenge);
  bestRef.current = rec.bestChallenge;

  useEffect(() => { touchRecent('plinko'); }, []);

  const reset = useCallback((m: Mode = stateRef.current.mode) => {
    sim.current = createSim(board, randomSeed());
    fx.current = createFX();
    fallingRef.current = false;
    setFalling(false);
    setScore(0);
    setBallsLeft(CHALLENGE_BALLS);
    setDrops([]);
    setResult(null);
    setFinished(null);
    setMode(m);
  }, [board]);

  const canDrop = !falling && !finished && (mode === 'free' || ballsLeft > 0);

  const doDrop = useCallback(() => {
    const st = stateRef.current;
    if (fallingRef.current || finished || (st.mode === 'challenge' && st.ballsLeft <= 0)) return;
    if (!drop(sim.current, aimRef.current)) return;
    fx.current.pocketFlash = null;
    fx.current.trail = [];
    fallingRef.current = true;
    setFalling(true);
    setResult(null);
    if (st.mode === 'challenge') setBallsLeft((b) => b - 1);
    play('tap');
  }, [finished]);

  const onLand = useCallback((points: number, pocket: number) => {
    fallingRef.current = false;
    setFalling(false);
    const st = stateRef.current;
    const newScore = st.score + points;
    setScore(newScore);
    setDrops((d) => [points, ...d].slice(0, 30));
    setResult({ points, id: Date.now() });
    fx.current.pocketFlash = { index: pocket, t: 1 };
    play(points >= 50 ? 'win' : 'land');
    updateRecords((r) => { r.plinko.drops++; if (points === 100) r.plinko.topPocketHits++; return r; });
    if (st.mode === 'challenge' && st.ballsLeft <= 0) {
      const prev = bestRef.current;
      const record = prev == null || newScore > prev;
      recordPlay('plinko', { summary: `10-ball challenge · ${newScore} pts`, value: newScore, outcome: record ? 'record' : 'complete' }, (r) => {
        r.plinko.challenges++;
        r.plinko.bestChallenge = r.plinko.bestChallenge == null ? newScore : Math.max(r.plinko.bestChallenge, newScore);
        return r;
      });
      setTimeout(() => setFinished({ score: newScore, record, prev }), reduced ? 150 : 700);
    }
  }, [reduced]);

  // Physics + render loop (stopped automatically on unmount by useRaf)
  useRaf((dt, now) => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const events = advance(sim.current, dt);
    for (const e of events) {
      if (e.type === 'peg') {
        fx.current.pegFlash.set(e.peg, 0.28);
        if (now - lastPing.current > 38 && e.impact > 30) {
          lastPing.current = now;
          playPeg(Math.min(1, e.impact / 420), board.pegs[e.peg].row / 11);
        }
      } else if (e.type === 'land') onLand(e.points, e.pocket);
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = c.getBoundingClientRect();
    const Wpx = Math.round(rect.width * dpr), Hpx = Math.round(rect.height * dpr);
    if (c.width !== Wpx || c.height !== Hpx) { c.width = Wpx; c.height = Hpx; }
    view.current = computeView(rect.width, rect.height, dpr);
    render(ctx, sim.current, fx.current, view.current, aimRef.current, !fallingRef.current, reduced, dt);
  }, true);

  // Keyboard: ←/→ aim (Shift = coarse), Space/Enter drop
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (helpOpen || targetWithin(e, 'input:not([type=range]), textarea, [role="dialog"]')) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (targetWithin(e, 'input[type=range]')) return; // the slider handles its own arrows
        e.preventDefault();
        const d = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 20 : 5);
        setAim((a) => clampDrop(board, a + d));
      } else if ((e.key === ' ' || e.key === 'Enter') && !targetWithin(e, 'button, a')) {
        e.preventDefault();
        doDrop();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [board, doDrop, helpOpen]);

  // Touch / mouse aiming on the board (drag anywhere; does not drop)
  const aimFromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (fallingRef.current || !view.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    setAim(clampDrop(board, toWorldX(view.current, e.clientX - rect.left, dpr)));
  };

  const best = rec.bestChallenge;
  const aimPct = Math.round(((aim - board.dropMin) / (board.dropMax - board.dropMin)) * 100);

  const Controls = (
    <div className="flex items-center gap-3">
      <label className="min-w-0 flex-1">
        <span className="sr-only">Drop position</span>
        <input
          type="range"
          min={Math.ceil(board.dropMin)}
          max={Math.floor(board.dropMax)}
          step={1}
          value={Math.round(aim)}
          disabled={falling || !!finished}
          onChange={(e) => setAim(clampDrop(board, Number(e.target.value)))}
          aria-valuetext={`${aimPct}% from left`}
          className="range-brand h-11 w-full cursor-pointer disabled:opacity-40"
        />
      </label>
      <button className="btn-primary h-12 min-w-[132px] px-5 text-base uppercase tracking-[0.1em]" onClick={doDrop} disabled={!canDrop}>
        {falling ? 'Falling…' : 'Drop ball'}
      </button>
    </div>
  );

  return (
    <div className="mx-auto grid max-w-7xl gap-4 px-3 pb-28 pt-4 sm:px-6 sm:pt-6 lg:grid-cols-[1fr_300px] lg:pb-6 3xl:max-w-[1600px]">
      <section aria-label="Plinko board" className="panel relative overflow-hidden p-3 sm:p-5">
        <div className="absolute inset-x-0 top-0 h-[2px] bg-crimson/80" />
        {/* HUD */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <Segmented<Mode>
            size="sm"
            label="Mode"
            value={mode}
            onChange={(m) => { if (!falling) reset(m); }}
            options={[{ value: 'challenge', label: '10-ball challenge', disabled: falling }, { value: 'free', label: 'Free play', disabled: falling }]}
          />
          <div className="flex items-center gap-4 sm:gap-6" aria-live="polite">
            <div className="text-right">
              <div className="eyebrow">Score</div>
              <div className="num text-xl font-bold leading-tight">{score}</div>
            </div>
            {mode === 'challenge' && (
              <div className="text-right">
                <div className="eyebrow">Balls</div>
                <div className="num text-xl font-bold leading-tight">{ballsLeft}<span className="text-fg-faint">/{CHALLENGE_BALLS}</span></div>
              </div>
            )}
            <div className="text-right">
              <div className="eyebrow">Best</div>
              <div className="num text-xl font-bold leading-tight text-silver">{best ?? '—'}</div>
            </div>
            <button
              className="grid h-9 w-9 place-items-center rounded-md border border-silver/15 text-fg-muted hover:text-fg"
              onClick={() => { updateSettings({ sound: !sound }); if (!sound) setTimeout(() => play('toggle'), 10); }}
              aria-label={sound ? 'Mute sound' : 'Unmute sound'}
              aria-pressed={!sound}
            >
              {sound ? <IconSound size={17} /> : <IconMute size={17} />}
            </button>
          </div>
        </div>

        {/* Board */}
        <div className="relative mx-auto w-full" style={{ maxWidth: `min(100%, calc((100dvh - 15rem) * ${W / H}))` }}>
          <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
            <canvas
              ref={canvasRef}
              className="absolute inset-0 h-full w-full touch-none select-none"
              onPointerDown={aimFromPointer}
              onPointerMove={(e) => { if (e.buttons || e.pointerType === 'mouse') aimFromPointer(e); }}
              role="img"
              aria-label={`Plinko board with 12 rows of pegs and 13 pockets worth ${POCKET_POINTS.join(', ')} points. ${falling ? 'Ball falling.' : `Aim at ${aimPct}% from left.`}`}
            />
            <AnimatePresence>
              {result && !falling && (
                <motion.div
                  key={result.id}
                  className="pointer-events-none absolute left-1/2 top-[30%] -translate-x-1/2 text-center"
                  initial={{ opacity: 0, y: 8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduced ? 0 : 0.25 }}
                >
                  <div className="title-brand text-metal text-5xl sm:text-6xl">+{result.points}</div>
                  <div className="eyebrow mt-1 text-silver/80">{result.points >= 100 ? 'Corner pocket' : result.points >= 50 ? 'Long shot' : 'Points'}</div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Final summary */}
            <AnimatePresence>
              {finished && (
                <motion.div className="absolute inset-0 grid place-items-center bg-ink-950/70 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <motion.div role="dialog" aria-label="Challenge complete" className="panel w-full max-w-xs overflow-hidden text-center" initial={{ y: 16 }} animate={{ y: 0 }}>
                    <div className="h-[2px] bg-crimson" />
                    <div className="p-5">
                      <div className="eyebrow">10-ball challenge</div>
                      {finished.record && <div className="cut cut-sm mx-auto mt-3 w-fit bg-crimson px-2.5 py-1 font-mono text-2xs font-bold uppercase tracking-widest text-white">Personal best</div>}
                      <div className="num text-metal mt-3 text-6xl font-bold">{finished.score}</div>
                      <div className="mt-1 text-sm text-fg-muted">points</div>
                      <p className="mt-3 text-xs text-fg-faint">
                        {finished.prev == null ? 'First challenge logged.' : finished.record ? `Previous best ${finished.prev}.` : `Best is ${finished.prev} — ${finished.prev - finished.score} to go.`}
                      </p>
                      <button className="btn-primary mt-5 w-full" onClick={() => reset('challenge')} autoFocus><IconRestart size={16} /> Play again</button>
                      <button className="btn-ghost mt-2 w-full" onClick={() => reset('free')}>Free play</button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Desktop/tablet controls under the board */}
        <div className="mt-4 hidden sm:block">{Controls}</div>
        <div className="mt-2 hidden items-center justify-between text-2xs text-fg-faint sm:flex">
          <span><span className="kbd">←</span> <span className="kbd">→</span> aim · <span className="kbd">Shift</span> faster · drag on the board · <span className="kbd">Space</span> drop</span>
          <button className="inline-flex items-center gap-1 font-semibold text-fg-muted hover:text-fg" onClick={() => setHelpOpen(true)}><IconInfo size={14} /> How to play</button>
        </div>
      </section>

      {/* Mobile: thumb-reach control bar, below the board, never over it */}
      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-silver/15 bg-ink-950/95 px-3 pb-3 pt-2 backdrop-blur sm:hidden">
        {Controls}
        <div className="mt-1 flex justify-between text-2xs text-fg-faint">
          <span>Drag the board or slider to aim</span>
          <button className="font-semibold text-fg-muted" onClick={() => setHelpOpen(true)}>How to play</button>
        </div>
      </div>

      <aside className="grid content-start gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <div className="panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="title-brand text-sm text-silver">This session</h2>
            <button className="text-xs font-semibold text-fg-muted hover:text-fg disabled:opacity-40" onClick={() => reset()} disabled={falling || (drops.length === 0 && !finished)}>Reset</button>
          </div>
          {drops.length === 0 ? (
            <p className="text-sm text-fg-muted">No balls dropped yet. Aim, then drop.</p>
          ) : (
            <ol className="flex flex-wrap gap-1.5" aria-label="Points per ball, newest first">
              {drops.map((p, i) => (
                <li key={drops.length - i} className={`num grid h-8 min-w-[2.5rem] place-items-center rounded-sm border px-1.5 text-xs font-bold ${i === 0 ? 'border-crimson/60 text-white' : 'border-silver/15 text-fg-muted'}`}>{p}</li>
              ))}
            </ol>
          )}
        </div>
        <div className="panel p-5">
          <h2 className="title-brand mb-3 text-sm text-silver">Records</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="eyebrow">Best 10-ball</dt><dd className="num mt-1 text-lg font-bold">{best ?? '—'}</dd></div>
            <div><dt className="eyebrow">Challenges</dt><dd className="num mt-1 text-lg font-bold">{rec.challenges}</dd></div>
            <div><dt className="eyebrow">Balls dropped</dt><dd className="num mt-1 text-lg font-bold">{rec.drops}</dd></div>
            <div><dt className="eyebrow">100-pt pockets</dt><dd className="num mt-1 text-lg font-bold">{rec.topPocketHits}</dd></div>
          </dl>
        </div>
        <div className="panel p-5 text-xs leading-relaxed text-fg-muted">
          <div className="eyebrow mb-2">Odds, honestly</div>
          Pockets are <strong className="text-fg">not</strong> equally likely. Most balls bounce toward the middle; the 100-point corners are rare (roughly 1 ball in 100 in testing). Where you aim nudges the odds, but every bounce is real physics.
        </div>
      </aside>

      <Dialog open={helpOpen} onClose={() => setHelpOpen(false)} title="How to play Plinko">
        <div className="space-y-3 text-sm leading-relaxed text-fg-muted">
          <p><strong className="text-fg">Aim.</strong> Move the drop point with the slider, the <span className="kbd">←</span>/<span className="kbd">→</span> keys (hold <span className="kbd">Shift</span> for big steps), or by dragging across the board.</p>
          <p><strong className="text-fg">Drop.</strong> Press <em>Drop ball</em>, <span className="kbd">Space</span> or <span className="kbd">Enter</span>. The ball falls through twelve rows of pegs; where it physically comes to rest is your score.</p>
          <p><strong className="text-fg">10-ball challenge.</strong> Ten drops, one total. Your best total is saved on this device. <strong className="text-fg">Free play</strong> has unlimited balls.</p>
          <p><strong className="text-fg">Pockets</strong> are worth {[...new Set(POCKET_POINTS)].sort((a, b) => a - b).join(', ')} points. Corners score highest because they&apos;re hardest to reach — the odds are not equal.</p>
          <p className="rounded-md border border-silver/15 bg-ink-850 p-3 text-xs">Free to play. Points are just a score — no stakes, balances, purchases or prizes.</p>
        </div>
      </Dialog>
    </div>
  );
}
