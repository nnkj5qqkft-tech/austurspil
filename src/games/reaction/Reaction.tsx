import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import * as R from './logic';
import { play } from '../../lib/sound';
import { targetWithin, useReducedMotion } from '../../lib/hooks';
import { recordPlay, touchRecent, updateRecords, useActiveProfile } from '../../store/store';
import { EmptyState, Stat } from '../../components/ui';
import { GlyphReaction } from '../../components/Icons';

const rand = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 2 ** 32; };

export default function Reaction() {
  const profile = useActiveProfile();
  const rec = profile.records.reaction;
  const reduced = useReducedMotion();
  const [s, setS] = useState<R.ReactionState>(R.initial);
  const sRef = useRef(s);
  sRef.current = s;
  const timer = useRef<number>();
  const padRef = useRef<HTMLButtonElement>(null);
  const [newBest, setNewBest] = useState(false);

  useEffect(() => { touchRecent('reaction'); return () => clearTimeout(timer.current); }, []);

  const commit = useCallback((next: R.ReactionState) => { sRef.current = next; setS(next); }, []);

  const start = useCallback((now: number) => {
    const next = R.arm(sRef.current, now, rand());
    commit(next);
    setNewBest(false);
    play('ready');
    if (next.phase.kind === 'waiting') {
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        requestAnimationFrame((ts) => {
          commit(R.signal(sRef.current, Math.max(ts, (sRef.current.phase as { goAt?: number }).goAt ?? ts)));
          play('go');
        });
      }, next.phase.goAt - now);
    }
  }, [commit]);

  const onPress = useCallback((ts: number) => {
    const cur = sRef.current;
    const k = cur.phase.kind;
    if (k === 'idle' || k === 'result' || k === 'false-start' || k === 'series-done') { start(ts); return; }
    clearTimeout(timer.current);
    const next = R.press(cur, ts);
    commit(next);
    const last = next.attempts[next.attempts.length - 1];
    if (last.falseStart) { play('false'); return; }
    const ms = last.ms as number;
    play(ms < 250 ? 'win' : 'land');
    const isBest = rec.best == null || ms < rec.best;
    setNewBest(isBest);
    updateRecords((r) => { r.reaction.attempts++; r.reaction.best = r.reaction.best == null ? ms : Math.min(r.reaction.best, ms); return r; });
    if (next.phase.kind === 'series-done') {
      const avg = R.average(next.attempts)!;
      const fs = next.attempts.filter((a) => a.falseStart).length;
      recordPlay('reaction', { summary: `Series avg ${avg} ms · best ${R.best(next.attempts)} ms${fs ? ` · ${fs} false start${fs > 1 ? 's' : ''}` : ''}`, value: avg, outcome: rec.bestAverage == null || avg < rec.bestAverage ? 'record' : 'complete' }, (r) => {
        r.reaction.bestAverage = r.reaction.bestAverage == null ? avg : Math.min(r.reaction.bestAverage, avg);
        return r;
      });
    }
  }, [commit, start, rec.best, rec.bestAverage]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.repeat || targetWithin(e, 'input, textarea, a, button:not([data-pad])')) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onPress(e.timeStamp || performance.now()); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onPress]);

  const resetSeries = () => { clearTimeout(timer.current); commit(R.initial()); setNewBest(false); };

  const ph = s.phase;
  const valid = R.validTimes(s.attempts);
  const seriesAvg = R.average(s.attempts);
  const lastMs = ph.kind === 'result' ? ph.ms : ph.kind === 'series-done' ? valid[valid.length - 1] : null;

  const padStyle =
    ph.kind === 'waiting' ? 'bg-[radial-gradient(80%_80%_at_50%_50%,rgb(var(--crimson-deep)/.55),rgb(var(--ink-950))_75%)] border-crimson/50'
    : ph.kind === 'go' ? 'bg-[linear-gradient(180deg,#ffffff,#d4d7db_55%,#eceef0)] border-white'
    : ph.kind === 'false-start' ? 'bg-[radial-gradient(80%_80%_at_50%_50%,rgb(var(--warn)/.14),rgb(var(--ink-950))_75%)] border-warn/40'
    : 'bg-gradient-to-br from-ink-800 to-ink-950 border-line/10';

  return (
    <div className="mx-auto grid max-w-7xl gap-4 px-3 py-4 sm:px-6 sm:py-6 lg:grid-cols-[1fr_320px] 3xl:max-w-[1600px]">
      <div className="flex flex-col gap-3">
        <button
          ref={padRef}
          data-pad
          onPointerDown={(e) => { e.preventDefault(); onPress(e.timeStamp || performance.now()); }}
          onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); }}
          className={`relative flex min-h-[min(62dvh,560px)] w-full select-none flex-col items-center justify-center overflow-hidden rounded-md border p-6 text-center shadow-lift outline-none transition-colors duration-75 focus-visible:ring-2 focus-visible:ring-silver ${padStyle}`}
          style={{ touchAction: 'manipulation' }}
          aria-live="assertive"
          aria-label={ph.kind === 'go' ? 'Now! Press' : ph.kind === 'waiting' ? 'Wait for the signal' : 'Reaction pad — press to start'}
        >
          {/* concentric dial */}
          <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-60" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" aria-hidden>
            {[170, 130, 90].map((r, i) => <circle key={r} cx="200" cy="200" r={r} fill="none" stroke={ph.kind === 'go' ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.05)'} strokeWidth={1 + i} />)}
            {Array.from({ length: 60 }).map((_, i) => {
              const a = (i / 60) * Math.PI * 2;
              return <line key={i} x1={200 + Math.cos(a) * 182} y1={200 + Math.sin(a) * 182} x2={200 + Math.cos(a) * (i % 5 ? 188 : 194)} y2={200 + Math.sin(a) * (i % 5 ? 188 : 194)} stroke={ph.kind === 'go' ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.12)'} />;
            })}
          </svg>
          <AnimatePresence mode="popLayout">
            <motion.div
              key={ph.kind + (lastMs ?? '')}
              initial={{ opacity: 0, scale: ph.kind === 'go' ? 1.1 : 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: ph.kind === 'go' ? 0.05 : 0.18 }}
              className="relative"
            >
              {ph.kind === 'idle' && (
                <>
                  <div className="eyebrow">Precision timing</div>
                  <div className="title-brand text-metal mt-3 text-4xl sm:text-6xl">Tap to begin</div>
                  <p className="mx-auto mt-3 max-w-sm text-sm text-fg-muted">The pad glows crimson — wait. When it flashes <span className="font-semibold text-white">silver-white</span>, hit it as fast as you can. Five clean attempts make a series.</p>
                  <div className="mt-5 text-xs text-fg-faint">Click, tap, <span className="kbd">Space</span> or <span className="kbd">Enter</span></div>
                </>
              )}
              {ph.kind === 'waiting' && (
                <>
                  <div className={`mx-auto mb-5 h-3 w-3 rotate-45 bg-crimson ${reduced ? '' : 'animate-ping'}`} />
                  <div className="title-brand mt-1 text-4xl text-white sm:text-6xl">Wait for it…</div>
                  <p className="mt-3 text-sm text-white/50">Don&apos;t jump early.</p>
                </>
              )}
              {ph.kind === 'go' && <div className="title-brand text-7xl text-ink-950 sm:text-9xl">NOW</div>}
              {(ph.kind === 'result' || ph.kind === 'series-done') && lastMs != null && (
                <>
                  <div className="eyebrow">{ph.kind === 'series-done' ? 'Series complete' : `Attempt ${valid.length} of ${R.SERIES_LEN}`}</div>
                  <div className="num mt-2 text-6xl font-bold tracking-tight sm:text-8xl">{lastMs}<span className="ml-2 text-2xl text-fg-muted sm:text-3xl">ms</span></div>
                  <div className="mt-2 flex items-center justify-center gap-2 text-sm">
                    <span className="font-semibold text-fg">{R.rating(lastMs).label}</span>
                    {newBest && <span className="cut cut-sm bg-crimson px-2 py-0.5 font-mono text-2xs font-bold uppercase tracking-wider text-white">Personal best</span>}
                  </div>
                  {ph.kind === 'series-done' && <div className="mt-4 text-base text-fg-muted">Average <span className="num font-bold text-fg">{seriesAvg} ms</span></div>}
                  <div className="mt-5 text-xs text-fg-faint">{ph.kind === 'series-done' ? 'Tap to start a new series' : 'Tap for the next attempt'}</div>
                </>
              )}
              {ph.kind === 'false-start' && (
                <>
                  <div className="eyebrow text-warn">False start</div>
                  <div className="title-brand mt-2 text-4xl text-white sm:text-6xl">Too soon</div>
                  <p className="mt-3 text-sm text-fg-muted">{ph.early > 0 ? `You jumped ${ph.early} ms before the signal.` : 'That was faster than humanly possible — an anticipation.'} It doesn&apos;t count.</p>
                  <div className="mt-5 text-xs text-fg-faint">Tap to try again</div>
                </>
              )}
            </motion.div>
          </AnimatePresence>
          {/* series progress */}
          <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 gap-2" aria-label={`${valid.length} of ${R.SERIES_LEN} attempts`}>
            {Array.from({ length: R.SERIES_LEN }).map((_, i) => (
              <span key={i} className={`h-1 w-6 rounded-sm ${i < valid.length ? (ph.kind === 'go' ? 'bg-ink-950/70' : 'bg-silver') : ph.kind === 'go' ? 'bg-black/15' : 'bg-white/10'}`} />
            ))}
          </div>
        </button>
      </div>

      <aside className="grid content-start gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <div className="panel p-5">
          <h2 className="mb-4 title-brand text-sm text-silver">Personal records</h2>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Best" value={rec.best != null ? `${rec.best}` : '—'} sub="ms" accent />
            <Stat label="Best avg" value={rec.bestAverage != null ? `${rec.bestAverage}` : '—'} sub="ms · 5 shots" />
            <Stat label="Attempts" value={rec.attempts} />
          </div>
        </div>
        <div className="panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="title-brand text-sm text-silver">This series</h2>
            <button className="text-xs font-semibold text-fg-muted hover:text-fg disabled:opacity-40" onClick={resetSeries} disabled={s.attempts.length === 0}>Reset</button>
          </div>
          {s.attempts.length === 0 ? (
            <EmptyState icon={<GlyphReaction size={24} />} title="No attempts yet" body="Each attempt is plotted here, false starts included." />
          ) : (
            <ol className="space-y-2">
              {s.attempts.map((a, i) => (
                <li key={i} className="flex items-center gap-3 text-sm">
                  <span className="num w-5 text-2xs text-fg-faint">{i + 1}</span>
                  {a.falseStart ? (
                    <span className="flex-1 text-xs font-semibold text-warn">False start</span>
                  ) : (
                    <>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-700">
                        <motion.div className={`h-full rounded-full ${(a.ms as number) < 250 ? 'bg-silver' : 'bg-steel'}`} initial={{ width: 0 }} animate={{ width: `${Math.min(100, ((a.ms as number) / 500) * 100)}%` }} />
                      </div>
                      <span className="num w-16 text-right font-semibold">{a.ms} ms</span>
                    </>
                  )}
                </li>
              ))}
            </ol>
          )}
          {seriesAvg != null && <div className="mt-4 flex justify-between border-t hairline pt-3 text-sm"><span className="text-fg-muted">Average</span><span className="num font-bold">{seriesAvg} ms</span></div>}
        </div>
        <div className="panel p-5 text-xs leading-relaxed text-fg-muted">
          <div className="eyebrow mb-2">How it&apos;s measured</div>
          The signal time is taken from the frame it was painted on, and your press from the input event&apos;s own timestamp. Delays are random between {R.MIN_DELAY / 1000} and {R.MAX_DELAY / 1000} s. Responses under {R.ANTICIPATION_MS} ms count as anticipations. Display and input latency vary by device.
        </div>
      </aside>
    </div>
  );
}
