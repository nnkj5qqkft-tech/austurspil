import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  cardName, currentRound, newRun, outs, play as playRound, ROUND_NAMES, roundHint, roundReached, SUIT_NAMES, SUIT_SYMBOL,
  unseenCount, type Guess, type RoundNo, type Run, type Suit,
} from './logic';
import { CardFace } from '../blackjack/PlayingCard';
import { BusCardBack } from '../../components/GameArt';
import { Peaks } from '../../components/Brand';
import { targetWithin, useReducedMotion } from '../../lib/hooks';
import { play, type Cue } from '../../lib/sound';
import { recordPlay, touchRecent, updateSettings, useActiveProfile, useSettings } from '../../store/store';
import { Dialog } from '../../components/ui';
import { IconCheck, IconClose, IconInfo, IconMute, IconRestart, IconSound } from '../../components/Icons';

const rand = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 2 ** 32; };
const ROUNDS: RoundNo[] = [1, 2, 3, 4];
const SHORT_NAMES: Record<RoundNo, string> = { 1: 'Colour', 2: 'Hi / Lo', 3: 'In / Out', 4: 'Suit' };

interface Choice { guess: Guess; label: string; keys: string[]; keyLabel: string; glyph?: string; tone?: 'red' | 'black' }

function choicesFor(round: RoundNo): Choice[] {
  switch (round) {
    case 1: return [
      { guess: { round: 1, pick: 'red' }, label: 'Red', keys: ['r'], keyLabel: 'R', glyph: '♥♦', tone: 'red' },
      { guess: { round: 1, pick: 'black' }, label: 'Black', keys: ['b'], keyLabel: 'B', glyph: '♠♣', tone: 'black' },
    ];
    case 2: return [
      { guess: { round: 2, pick: 'higher' }, label: 'Higher', keys: ['h', 'arrowup'], keyLabel: 'H', glyph: '▲' },
      { guess: { round: 2, pick: 'lower' }, label: 'Lower', keys: ['l', 'arrowdown'], keyLabel: 'L', glyph: '▼' },
    ];
    case 3: return [
      { guess: { round: 3, pick: 'inside' }, label: 'Inside', keys: ['i'], keyLabel: 'I', glyph: '→←' },
      { guess: { round: 3, pick: 'outside' }, label: 'Outside', keys: ['o'], keyLabel: 'O', glyph: '←→' },
    ];
    case 4: return (['H', 'D', 'S', 'C'] as Suit[]).map((s, i) => ({
      guess: { round: 4, pick: s } as Guess, label: SUIT_NAMES[s], keys: [s.toLowerCase(), String(i + 1)], keyLabel: s, glyph: SUIT_SYMBOL[s], tone: s === 'H' || s === 'D' ? 'red' : 'black',
    }));
  }
}

const guessLabel = (g: Guess) => (g.round === 4 ? `${SUIT_SYMBOL[g.pick]} ${SUIT_NAMES[g.pick]}` : g.pick[0].toUpperCase() + g.pick.slice(1));

/* ───────── Card slot with flip ───────── */
function Slot({ run, index, settled, reduced, current }: { run: Run; index: number; settled: number; reduced: boolean; current: boolean }) {
  const card = run.revealed[index];
  const faceUp = !!card;
  const verdict = index < settled ? run.verdicts[index] : undefined;
  const guess = index < settled ? run.guesses[index] : undefined;
  return (
    <div className="flex min-w-0 flex-col items-center">
      <div className={`mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] sm:text-2xs ${current ? 'text-fg' : 'text-fg-faint'}`}>
        <span className={`h-1.5 w-1.5 rotate-45 ${current ? 'bg-crimson' : verdict ? (verdict.correct ? 'bg-silver' : 'bg-crimson/60') : 'bg-fg-faint/40'}`} />
        <span className="hidden xs:inline">Round</span> {index + 1}
      </div>
      <motion.div
        className="relative aspect-[5/7] w-full max-w-[150px] [perspective:900px]"
        animate={{ y: current && !reduced ? -6 : 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      >
        {current && <div className="pointer-events-none absolute -inset-1.5 rounded-[9%] ring-1 ring-silver/50 [box-shadow:0_14px_40px_-12px_rgb(var(--crimson)/.55)]" aria-hidden />}
        <motion.div
          className="relative h-full w-full [transform-style:preserve-3d]"
          initial={false}
          animate={{ rotateY: faceUp ? 0 : 180 }}
          transition={{ duration: reduced ? 0 : 0.55, ease: [0.3, 0.7, 0.2, 1] }}
        >
          <div className="absolute inset-0 overflow-hidden rounded-[6%] shadow-[0_16px_34px_-14px_rgba(0,0,0,.9)] [backface-visibility:hidden]">
            {card && <CardFace card={card} />}
          </div>
          <div className="absolute inset-0 overflow-hidden rounded-[6%] shadow-[0_16px_34px_-14px_rgba(0,0,0,.9)] [backface-visibility:hidden] [transform:rotateY(180deg)]">
            <BusCardBack className="h-full w-full" />
          </div>
        </motion.div>
        {verdict && (
          <span
            className={`absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full border-2 border-ink-900 ${verdict.correct ? 'bg-silver text-ink-950' : 'bg-crimson text-white'}`}
            aria-hidden
          >
            {verdict.correct ? <IconCheck size={13} strokeWidth={3} /> : <IconClose size={12} strokeWidth={3} />}
          </span>
        )}
      </motion.div>
      <div className="mt-2 h-9 w-full min-w-0 text-center text-[11px] leading-tight sm:text-xs">
        <div className="truncate font-semibold text-fg-muted">
          <span className="sm:hidden">{SHORT_NAMES[(index + 1) as RoundNo]}</span>
          <span className="hidden sm:inline">{ROUND_NAMES[(index + 1) as RoundNo]}</span>
        </div>
        {guess && <div className={`truncate ${verdict?.correct ? 'text-silver' : 'text-crimson-fg'}`}>{guessLabel(guess)}</div>}
      </div>
    </div>
  );
}

/* ───────── Victory overlay ───────── */
function Victory({ reduced }: { reduced: boolean }) {
  const stars = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2;
    return { x: Math.cos(a) * (140 + (i % 3) * 40), y: Math.sin(a) * (70 + (i % 2) * 30), s: 6 + (i % 3) * 3, d: 0.15 + (i % 5) * 0.04 };
  });
  return (
    <motion.div className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center overflow-hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-hidden>
      <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_50%,rgb(var(--crimson-deep)/.55),transparent_70%)]" />
      <svg className="absolute left-1/2 top-1/2 h-[70%] w-[min(900px,95%)] -translate-x-1/2 -translate-y-1/2" viewBox="0 0 900 400" fill="none">
        <path d="M90 330 A360 300 0 0 1 810 330" stroke="#e3101c" strokeWidth="3" strokeLinecap="round" pathLength={1} className="draw-in" style={{ animationDuration: '0.9s' }} />
        <path d="M160 330 A290 240 0 0 1 740 330" stroke="#dadde1" strokeOpacity=".5" strokeWidth="1" pathLength={1} className="draw-in" style={{ animationDuration: '1.1s', animationDelay: '.15s' }} />
      </svg>
      {!reduced && stars.map((s, i) => (
        <motion.svg key={i} viewBox="-10 -10 20 20" width={s.s * 2} height={s.s * 2} className="absolute left-1/2 top-[62%]"
          initial={{ x: -s.s, y: -s.s, scale: 0, opacity: 0 }}
          animate={{ x: s.x - s.s, y: s.y - s.s, scale: [0, 1.2, 1], opacity: [0, 1, 0] }}
          transition={{ duration: 1.4, delay: s.d, ease: 'easeOut' }}>
          <path d="M0 -10 L2 -2 10 0 2 2 0 10 -2 2 -10 0 -2 -2Z" fill={i % 4 === 0 ? '#e3101c' : '#ffffff'} />
        </motion.svg>
      ))}
      <motion.div className="relative mt-1 text-center sm:mt-4" initial={{ scale: reduced ? 1 : 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: reduced ? 0 : 0.25, type: 'spring', stiffness: 220, damping: 18 }}>
        <div className="eyebrow text-silver/90">Four for four</div>
        <div className="title-brand text-metal mt-1 whitespace-nowrap text-3xl sm:text-5xl">Ride complete</div>
        <div className="mx-auto mt-3 h-[2px] w-24 bg-crimson" />
      </motion.div>
    </motion.div>
  );
}

function Rules({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Ride the Bus — rules" wide>
      <div className="space-y-4 text-sm leading-relaxed text-fg-muted">
        <p>Each ride uses a <strong className="text-fg">freshly shuffled 52-card deck</strong>, dealt without replacement. Make four correct calls in a row to finish the ride. One wrong call ends it.</p>
        <ol className="space-y-2.5">
          <li><strong className="text-fg">1 · Red or Black.</strong> Call the first card&apos;s colour. Hearts and diamonds are red; spades and clubs are black.</li>
          <li><strong className="text-fg">2 · Higher or Lower.</strong> Will card two rank above or below card one? Ranks run 2 → 10, J, Q, K, A (Ace high). <span className="text-crimson-fg">An equal rank loses.</span></li>
          <li><strong className="text-fg">3 · Inside or Outside.</strong> Inside means strictly between the first two ranks; outside means beyond them. <span className="text-crimson-fg">Matching either rank loses.</span> If the first two are adjacent (say 5 and 6), nothing is inside.</li>
          <li><strong className="text-fg">4 · Pick a Suit.</strong> Name the fourth card&apos;s suit.</li>
        </ol>
        <p>Under each choice you&apos;ll see how many of the unseen cards would make it correct. That only counts cards you can see — it never peeks at the deck order.</p>
        <div>
          <div className="eyebrow mb-2">Keyboard</div>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
            <span><span className="kbd">R</span>/<span className="kbd">B</span> red/black</span>
            <span><span className="kbd">H</span>/<span className="kbd">L</span> or <span className="kbd">↑</span>/<span className="kbd">↓</span> higher/lower</span>
            <span><span className="kbd">I</span>/<span className="kbd">O</span> inside/outside</span>
            <span><span className="kbd">H</span> <span className="kbd">D</span> <span className="kbd">S</span> <span className="kbd">C</span> or <span className="kbd">1</span>–<span className="kbd">4</span> suit</span>
            <span><span className="kbd">N</span> new ride</span>
          </div>
        </div>
        <p className="rounded-md border border-silver/15 bg-ink-850 p-3 text-xs">Free to play. No stakes, chips, payouts or purchasable attempts — your stats are just a record.</p>
      </div>
    </Dialog>
  );
}

export default function RideTheBus() {
  const reduced = useReducedMotion();
  const profile = useActiveProfile();
  const stats = profile.records.rideTheBus;
  const { sound } = useSettings();
  const [run, setRun] = useState<Run>(() => newRun(rand));
  const [settled, setSettled] = useState(0); // verdicts shown so far (after each flip completes)
  const [rulesOpen, setRulesOpen] = useState(false);
  const lock = useRef(false);
  const runRef = useRef(run);
  runRef.current = run;
  const timers = useRef<number[]>([]);
  useEffect(() => { touchRecent('ride-the-bus'); const t = timers.current; return () => t.forEach(clearTimeout); }, []);

  const flipMs = reduced ? 60 : 600;
  const revealing = settled < run.revealed.length;
  const over = run.status !== 'playing' && !revealing;
  const round = currentRound(run);
  const lastVerdict = settled > 0 ? run.verdicts[settled - 1] : null;

  const newRide = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    lock.current = false;
    setRun(newRun(rand));
    setSettled(0);
    play('deal');
  }, []);

  const choose = useCallback((guess: Guess) => {
    if (lock.current) return; // a flip is in progress — ignore extra clicks/keys
    const cur = runRef.current;
    const next = playRound(cur, guess);
    if (next === cur) return; // wrong round or run over
    lock.current = true;
    runRef.current = next;
    setRun(next);
    play('flip');
    timers.current.push(window.setTimeout(() => {
      setSettled(next.revealed.length);
      lock.current = false;
      const v = next.verdicts[next.verdicts.length - 1];
      const cue: Cue = next.status === 'won' ? 'unlock' : v.correct ? 'match' : 'lose';
      play(cue);
      if (next.status !== 'playing') {
        const reached = roundReached(next);
        const won = next.status === 'won';
        recordPlay(
          'ride-the-bus',
          { summary: won ? 'Ride complete · 4 for 4' : `Out on round ${reached} · ${ROUND_NAMES[reached]}`, value: won ? 4 : reached - 1, outcome: won ? 'win' : 'loss' },
          (r) => {
            const b = r.rideTheBus;
            b.runs++;
            b.reached = [...b.reached] as typeof b.reached;
            b.reached[won ? 4 : reached - 1]++;
            if (won) { b.completed++; b.currentStreak++; b.bestStreak = Math.max(b.bestStreak, b.currentStreak); } else b.currentStreak = 0;
            return r;
          },
        );
      }
    }, flipMs));
  }, [flipMs]);

  const choices = useMemo(() => choicesFor(round), [round]);
  const odds = useMemo(() => (run.status === 'playing' ? outs(run) : {}), [run]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (rulesOpen || e.metaKey || e.ctrlKey || e.altKey || targetWithin(e, 'input, textarea, [role="dialog"]')) return;
      const key = e.key.toLowerCase();
      if (key === '?') { setRulesOpen(true); return; }
      if (over && (key === 'n' || (key === 'enter' && !targetWithin(e, 'button, a')))) { e.preventDefault(); newRide(); return; }
      if (over || revealing) return;
      const c = choicesFor(currentRound(runRef.current)).find((x) => x.keys.includes(key));
      if (c) { e.preventDefault(); choose(c.guess); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [choose, newRide, over, revealing, rulesOpen]);

  const unseen = unseenCount(run);
  const reachedHist = stats.reached;
  const maxBar = Math.max(1, ...reachedHist);

  return (
    <div className="mx-auto grid max-w-7xl gap-4 px-3 py-4 sm:px-6 sm:py-6 lg:grid-cols-[1fr_300px] 3xl:max-w-[1600px]">
      <section
        aria-label="Ride the Bus table"
        className="relative overflow-hidden rounded-md border border-silver/15"
        style={{
          background: 'radial-gradient(120% 90% at 50% 100%, #23242a 0%, #121316 50%, #060607 100%)',
          boxShadow: 'inset 0 0 0 1px rgb(227 16 28 / .28), inset 0 0 70px -28px rgb(227 16 28 / .55), 0 30px 60px -30px rgb(0 0 0 / .95)',
        }}
      >
        <div className="absolute inset-x-0 top-0 h-[2px] bg-crimson/80" />
        <Peaks className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full opacity-40" snow={false} />

        <div className="relative flex min-h-[min(calc(100dvh-10rem),760px)] flex-col gap-5 p-3 pb-6 sm:p-6 lg:min-h-[620px]">
          {/* Header: progress + actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ol className="flex items-center gap-1" aria-label="Rounds">
              {ROUNDS.map((r) => {
                const v = r <= settled ? run.verdicts[r - 1] : undefined;
                const cur = !over && !revealing && r === round;
                return (
                  <li key={r} aria-current={cur ? 'step' : undefined} className={`flex h-8 items-center gap-1.5 rounded-sm border px-2 text-[11px] font-semibold sm:px-2.5 ${
                    cur ? 'border-crimson/70 bg-crimson/10 text-white' : v ? (v.correct ? 'border-silver/30 text-silver' : 'border-crimson/40 text-crimson-fg') : 'border-line/10 text-fg-faint'
                  }`}>
                    <span className="num">{r}</span>
                    <span className="hidden md:inline">{ROUND_NAMES[r]}</span>
                    {v && (v.correct ? <IconCheck size={12} /> : <IconClose size={12} />)}
                  </li>
                );
              })}
            </ol>
            <div className="flex items-center gap-1.5">
              <button className="grid h-9 w-9 place-items-center rounded-md border border-silver/15 text-fg-muted hover:text-fg" onClick={() => setRulesOpen(true)} aria-label="Rules"><IconInfo size={17} /></button>
              <button className="grid h-9 w-9 place-items-center rounded-md border border-silver/15 text-fg-muted hover:text-fg" onClick={() => { updateSettings({ sound: !sound }); if (!sound) setTimeout(() => play('toggle'), 10); }} aria-label={sound ? 'Mute sound' : 'Unmute sound'} aria-pressed={!sound}>
                {sound ? <IconSound size={17} /> : <IconMute size={17} />}
              </button>
              <button className="btn-ghost h-9 px-3 text-xs" onClick={newRide} title="Shuffle a fresh deck and start over"><IconRestart size={14} /> New ride</button>
            </div>
          </div>

          {/* Cards */}
          <div className="relative flex flex-1 items-center pt-24 sm:pt-28">
            <div className="relative z-10 mx-auto grid w-full max-w-[720px] grid-cols-4 gap-2.5 sm:gap-6">
              {[0, 1, 2, 3].map((i) => (
                <Slot key={`${i}`} run={run} index={i} settled={settled} reduced={reduced} current={!over && !revealing && i === run.revealed.length} />
              ))}
            </div>
            <AnimatePresence>{over && run.status === 'won' && <Victory key="v" reduced={reduced} />}</AnimatePresence>
          </div>

          {/* Status line */}
          <div className="min-h-[3.25rem] text-center" aria-live="polite">
            {revealing ? (
              <p className="text-sm text-fg-muted">Revealing…</p>
            ) : over ? (
              run.status === 'won' ? (
                <p className="text-sm text-fg-muted"><span className="font-semibold text-white">Four correct calls.</span> {lastVerdict?.reason}</p>
              ) : (
                <>
                  <p className="text-sm"><span className="font-semibold text-crimson-fg">Not this time.</span> <span className="text-fg-muted">{lastVerdict?.reason}</span></p>
                  <p className="mt-1 text-xs text-fg-faint">The ride ended on round {roundReached(run)} — {ROUND_NAMES[roundReached(run)]}.</p>
                </>
              )
            ) : (
              <>
                {lastVerdict && <p className="text-sm"><span className="font-semibold text-silver">Correct.</span> <span className="text-fg-muted">{lastVerdict.reason}</span></p>}
                <p className={`text-xs text-fg-faint ${lastVerdict ? 'mt-1' : 'text-sm text-fg-muted'}`}>{roundHint(run)}</p>
              </>
            )}
          </div>

          {/* Choices / end actions */}
          <div className="mx-auto w-full max-w-[620px]">
            {over ? (
              <div className="flex justify-center gap-2">
                <button className={run.status === 'won' ? 'btn-primary h-12 px-6' : 'btn-ghost h-12 px-6'} onClick={newRide}>
                  <IconRestart size={16} /> New ride <span className="kbd ml-1 border-current/30 bg-transparent opacity-70">N</span>
                </button>
              </div>
            ) : (
              <>
                <div className="mb-2 flex items-baseline justify-between">
                  <span className="title-brand text-sm text-silver">Round {round} · {ROUND_NAMES[round]}</span>
                  <span className="num text-2xs text-fg-faint">{unseen} unseen</span>
                </div>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={round}
                    className={`grid gap-2 ${choices.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2'}`}
                    initial={{ opacity: 0, y: reduced ? 0 : 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: reduced ? 0 : -6 }}
                    transition={{ duration: reduced ? 0 : 0.18 }}
                  >
                    {choices.map((c) => {
                      const n = odds[String(c.guess.pick)] ?? 0;
                      return (
                        <button
                          key={c.label}
                          onClick={() => choose(c.guess)}
                          disabled={revealing}
                          className="group relative flex h-[68px] flex-col items-center justify-center gap-0.5 rounded-md border border-silver/20 bg-ink-850 px-2 transition-colors duration-fast hover:border-crimson hover:bg-ink-800 disabled:opacity-40"
                          aria-label={`${c.label}. ${n} of ${unseen} unseen cards make this correct. Key ${c.keyLabel}.`}
                        >
                          <span className="flex items-center gap-2">
                            {c.glyph && <span className={`text-base leading-none ${c.tone === 'red' ? 'text-crimson' : c.tone === 'black' ? 'text-silver' : 'text-fg-muted'}`} aria-hidden>{c.glyph}</span>}
                            <span className="title-brand text-base text-fg sm:text-lg">{c.label}</span>
                            <span className="kbd hidden sm:inline-flex">{c.keyLabel}</span>
                          </span>
                          <span className="num text-[10px] text-fg-faint">{n}/{unseen} cards</span>
                          <span className="absolute inset-x-3 bottom-0 h-[2px] origin-center scale-x-0 bg-crimson transition-transform duration-base group-hover:scale-x-100" />
                        </button>
                      );
                    })}
                  </motion.div>
                </AnimatePresence>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Stats */}
      <aside className="grid content-start gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <div className="panel p-5">
          <h2 className="title-brand mb-4 text-sm text-silver">Your rides</h2>
          <dl className="grid grid-cols-3 gap-3">
            <div><dt className="eyebrow">Completed</dt><dd className="num mt-1 text-xl font-bold text-white">{stats.completed}</dd></div>
            <div><dt className="eyebrow">Streak</dt><dd className="num mt-1 text-xl font-bold">{stats.currentStreak}</dd></div>
            <div><dt className="eyebrow">Best</dt><dd className="num mt-1 text-xl font-bold">{stats.bestStreak}</dd></div>
          </dl>
          <p className="mt-2 text-[11px] text-fg-faint">Streak = completed rides in a row. {stats.runs} finished run{stats.runs === 1 ? '' : 's'}; restarts mid-ride aren&apos;t counted.</p>
        </div>
        <div className="panel p-5">
          <h2 className="title-brand mb-3 text-sm text-silver">Rounds reached</h2>
          {stats.runs === 0 ? (
            <p className="text-sm text-fg-muted">Finish a ride — win or lose — to start the chart.</p>
          ) : (
            <ul className="space-y-2" aria-label="How far each run got">
              {['Out on round 1', 'Out on round 2', 'Out on round 3', 'Out on round 4', 'Completed'].map((label, i) => (
                <li key={label} className="grid grid-cols-[7.5rem_1fr_2rem] items-center gap-2 text-xs">
                  <span className="text-fg-muted">{label}</span>
                  <span className="h-2 overflow-hidden rounded-sm bg-ink-700">
                    <span className={`block h-full ${i === 4 ? 'bg-crimson' : 'bg-silver/60'}`} style={{ width: `${(reachedHist[i] / maxBar) * 100}%` }} />
                  </span>
                  <span className="num text-right text-fg">{reachedHist[i]}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="panel p-5 text-xs leading-relaxed text-fg-muted">
          <div className="eyebrow mb-2">Before you call</div>
          Ace is high. A matching rank loses on Higher/Lower and on Inside/Outside. Each ride shuffles a fresh 52-card deck — no card repeats within a ride.
          <button className="mt-3 inline-flex items-center gap-1 font-semibold text-fg hover:text-silver" onClick={() => setRulesOpen(true)}><IconInfo size={14} /> Full rules</button>
        </div>
      </aside>

      <span className="sr-only" aria-live="assertive">{settled > 0 && run.revealed[settled - 1] ? `Revealed ${cardName(run.revealed[settled - 1])}.` : ''}</span>
      <Rules open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
