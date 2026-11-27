import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { createBoard, DIFFICULTIES, elapsed, flip, isComplete, isFaceUp, isResolving, resolve, type Board } from './logic';
import { fmtMs } from '../registry';
import { play } from '../../lib/sound';
import { useReducedMotion } from '../../lib/hooks';
import { recordPlay, touchRecent, useActiveProfile } from '../../store/store';
import { Dialog, Segmented, Stat, Toggle } from '../../components/ui';
import { IconRestart } from '../../components/Icons';
import type { MemoryDifficulty } from '../../lib/types';

const GRID: Record<MemoryDifficulty, string> = { easy: 'grid-cols-4', medium: 'grid-cols-4', hard: 'grid-cols-4 sm:grid-cols-6' };
const rand = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 2 ** 32; };

/** Twelve original sigils — each distinct in both shape and colour. viewBox -20 -20 40 40 */
const SIGILS: { name: string; color: string; el: JSX.Element }[] = [
  { name: 'Crescent', color: '#dadde1', el: <path d="M6 -15 A15 15 0 1 0 6 15 A11 11 0 1 1 6 -15Z" /> },
  { name: 'Comet', color: '#8ccdf0', el: <g><circle cx="8" cy="-8" r="6" /><path d="M3 -4 L-16 15 L-1 -9Z" opacity=".55" /></g> },
  { name: 'Crown', color: '#deba5c', el: <path d="M-15 10 L-15 -8 -7 1 0 -13 7 1 15 -8 15 10Z" /> },
  { name: 'Gem', color: '#26d678', el: <path d="M-14 -5 L-7 -13 H7 L14 -5 L0 15Z M-14 -5 H14" stroke="#0a0a0c" strokeWidth="1.5" strokeLinejoin="round" /> },
  { name: 'Eye', color: '#9aa3b2', el: <g><path d="M-17 0 Q0 -16 17 0 Q0 16 -17 0Z" /><circle r="5.5" fill="#0a0a0c" /><circle r="2.2" /></g> },
  { name: 'Bolt', color: '#e3101c', el: <path d="M3 -17 L-10 3 H-1 L-4 17 L10 -4 H1Z" /> },
  { name: 'Flame', color: '#ff6a1a', el: <path d="M0 -17 C10 -6 13 0 13 6 A13 11 0 0 1 -13 6 C-13 0 -8 -4 -5 -10 C-4 -4 -1 -2 0 -1 C2 -6 2 -11 0 -17Z" /> },
  { name: 'Tide', color: '#4f9fd8', el: <path d="M-17 -2 Q-11 -10 -5 -2 T7 -2 T17 -4 V6 Q11 -2 5 6 T-7 6 T-17 8Z" /> },
  { name: 'Spiral', color: '#ff5a64', el: <path d="M0 0 m0 -2 a2 2 0 1 1 -2 2 a5 5 0 0 1 5 -5 a8 8 0 0 1 8 8 a11 11 0 0 1 -11 11 a14 14 0 0 1 -14 -14 a16 16 0 0 1 2 -8" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" /> },
  { name: 'Planet', color: '#ffffff', el: <g><circle r="9" /><ellipse rx="18" ry="5" fill="none" stroke="currentColor" strokeWidth="2.5" transform="rotate(-20)" /></g> },
  { name: 'Sparkle', color: '#b8f0d0', el: <path d="M0 -17 L4 -4 17 0 4 4 0 17 -4 4 -17 0 -4 -4Z" /> },
  { name: 'Triad', color: '#c27c18', el: <g><circle cx="0" cy="-10" r="6" /><circle cx="-10" cy="8" r="6" /><circle cx="10" cy="8" r="6" /><path d="M0 -10 L-10 8 L10 8Z" fill="none" stroke="currentColor" strokeWidth="2" /></g> },
];

function Sigil({ i }: { i: number }) {
  const s = SIGILS[i];
  return (
    <svg viewBox="-24 -24 48 48" className="h-[58%] w-[58%]" style={{ color: s.color }} fill="currentColor" aria-hidden>
      <circle r="22" fill={s.color} opacity=".1" />
      {s.el}
    </svg>
  );
}

function Tile({ sigil, up, matched, onClick, disabled, label, reduced, index }: { sigil: number; up: boolean; matched: boolean; onClick: () => void; disabled: boolean; label: string; reduced: boolean; index: number }) {
  return (
    <motion.button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={up}
      className="relative aspect-[4/5] w-full rounded-md [perspective:700px] focus-visible:outline-offset-4 disabled:cursor-default"
      initial={reduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: reduced ? 0 : index * 0.02 }}
      data-tile={index}
    >
      <motion.div className="relative h-full w-full [transform-style:preserve-3d]" animate={{ rotateY: up ? 180 : 0 }} transition={{ duration: reduced ? 0 : 0.4, ease: [0.3, 0.7, 0.2, 1] }}>
        {/* back */}
        <div className="absolute inset-0 grid place-items-center overflow-hidden rounded-md border border-silver/10 bg-gradient-to-br from-ink-800 to-ink-900 shadow-card transition-colors [backface-visibility:hidden] hover:border-silver/35">
          <svg viewBox="0 0 40 50" className="h-full w-full" aria-hidden>
            <path d="M9 33 L16 24 L19 27 L24 20 L31 33Z" fill="none" stroke="rgb(var(--silver))" strokeOpacity=".35" strokeWidth=".9" strokeLinejoin="round" />
            <path d="M20 10 l.9 3.1 3.1 .9 -3.1 .9 -.9 3.1 -.9 -3.1 -3.1 -.9 3.1 -.9z" fill="rgb(var(--silver))" fillOpacity=".55" />
            <path d="M11 30 A10 10 0 0 1 29 30" fill="none" stroke="rgb(var(--crimson))" strokeOpacity=".5" strokeWidth=".9" />
            <path d="M0 0 L40 50 M40 0 L0 50" stroke="rgb(255 255 255 / .03)" />
          </svg>
        </div>
        {/* face */}
        <div className={`absolute inset-0 grid place-items-center rounded-md border [backface-visibility:hidden] [transform:rotateY(180deg)] ${matched ? 'border-silver/40 bg-ink-850' : 'border-line/20 bg-ink-700'}`}>
          <Sigil i={sigil} />
          {matched && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rotate-45 bg-crimson" />}
        </div>
      </motion.div>
    </motion.button>
  );
}

export default function Memory() {
  const profile = useActiveProfile();
  const reduced = useReducedMotion();
  const [difficulty, setDifficulty] = useState<MemoryDifficulty>('easy');
  const [timerOn, setTimerOn] = useState(true);
  const [board, setBoard] = useState<Board>(() => createBoard(DIFFICULTIES.easy.pairs, rand));
  const [now, setNow] = useState(() => performance.now());
  const [doneOpen, setDoneOpen] = useState(false);
  const [wasRecord, setWasRecord] = useState(false);
  const resolveT = useRef<number>();
  const cfg = DIFFICULTIES[difficulty];
  const rec = profile.records.memory[difficulty];

  useEffect(() => { touchRecent('memory'); return () => clearTimeout(resolveT.current); }, []);

  useEffect(() => {
    if (!timerOn || board.startedAt == null || board.finishedAt != null) return;
    const id = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(id);
  }, [timerOn, board.startedAt, board.finishedAt]);

  const newGame = useCallback((d: MemoryDifficulty = difficulty) => {
    clearTimeout(resolveT.current);
    setBoard(createBoard(DIFFICULTIES[d].pairs, rand));
    setDoneOpen(false);
  }, [difficulty]);

  const onFlip = (i: number) => {
    const t = performance.now();
    const next = flip(board, i, t);
    if (next === board) return;
    play('flip');
    setBoard(next);
    if (next.matches > board.matches) {
      setTimeout(() => play('match'), 120);
      if (isComplete(next)) {
        const ms = next.finishedAt! - next.startedAt!;
        const isRecord = rec.bestMoves == null || next.moves < rec.bestMoves || (timerOn && (rec.bestTimeMs == null || ms < rec.bestTimeMs));
        setWasRecord(isRecord);
        recordPlay('memory', { summary: `${cfg.label} · ${next.moves} moves${timerOn ? ` · ${fmtMs(ms)}` : ''}`, value: next.moves, outcome: isRecord ? 'record' : 'complete' }, (r) => {
          const m = r.memory[difficulty];
          m.completed++;
          m.bestMoves = m.bestMoves == null ? next.moves : Math.min(m.bestMoves, next.moves);
          if (timerOn) m.bestTimeMs = m.bestTimeMs == null ? Math.round(ms) : Math.min(m.bestTimeMs, Math.round(ms));
          return r;
        });
        setTimeout(() => { play('win'); setDoneOpen(true); }, reduced ? 100 : 650);
      }
    } else if (isResolving(next)) {
      resolveT.current = window.setTimeout(() => { play('miss'); setBoard((b) => resolve(b)); }, 850);
    }
  };

  const time = elapsed(board, now);
  const inProgress = board.startedAt != null && board.finishedAt == null;

  return (
    <div className="mx-auto grid max-w-7xl gap-4 px-3 py-4 sm:px-6 sm:py-6 lg:grid-cols-[1fr_300px] 3xl:max-w-[1600px]">
      <section className="panel relative overflow-hidden p-3 sm:p-6" aria-label="Memory board">
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(80% 60% at 50% 0%, rgb(var(--crimson) / .07), transparent 70%)' }} />
        <div className="relative mb-4 flex flex-wrap items-center justify-between gap-3">
          <Segmented
            label="Difficulty"
            value={difficulty}
            onChange={(d) => { setDifficulty(d); newGame(d); }}
            options={(Object.keys(DIFFICULTIES) as MemoryDifficulty[]).map((d) => ({ value: d, label: `${DIFFICULTIES[d].label} · ${DIFFICULTIES[d].pairs * 2}` }))}
          />
          <div className="flex items-center gap-5">
            <div className="text-right">
              <div className="eyebrow">Moves</div>
              <div className="num text-xl font-bold">{board.moves}</div>
            </div>
            <div className="text-right">
              <div className="eyebrow">Pairs</div>
              <div className="num text-xl font-bold">{board.matches}<span className="text-fg-faint">/{board.pairs}</span></div>
            </div>
            {timerOn && (
              <div className="w-16 text-right">
                <div className="eyebrow">Time</div>
                <div className="num text-xl font-bold">{fmtMs(time)}</div>
              </div>
            )}
          </div>
        </div>
        <div className={`relative mx-auto grid gap-2 sm:gap-3 ${GRID[difficulty]}`} style={{ maxWidth: difficulty === 'hard' ? 820 : 560 }}>
          {board.tiles.map((t, i) => (
            <Tile
              key={`${board.pairs}-${t.id}-${board.tiles.length}`}
              index={i}
              sigil={t.sigil}
              up={isFaceUp(board, i)}
              matched={t.matched}
              disabled={t.matched || board.open.includes(i) || isResolving(board)}
              onClick={() => onFlip(i)}
              reduced={reduced}
              label={isFaceUp(board, i) ? `${SIGILS[t.sigil].name}${t.matched ? ', matched' : ''}` : `Hidden card ${i + 1}`}
            />
          ))}
        </div>
        <div className="relative mt-5 flex justify-center">
          <button className="btn-ghost" onClick={() => newGame()}><IconRestart size={16} /> {inProgress ? 'Restart board' : 'New board'}</button>
        </div>
      </section>

      <aside className="grid content-start gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <div className="panel space-y-4 p-5">
          <h2 className="title-brand text-sm text-silver">Options</h2>
          <Toggle id="mem-timer" label="Show timer" description="Off means a relaxed game; best time only records with it on." checked={timerOn} onChange={(v) => { setTimerOn(v); setNow(performance.now()); }} />
        </div>
        <div className="panel p-5">
          <h2 className="mb-4 title-brand text-sm text-silver">Personal bests</h2>
          <div className="space-y-3">
            {(Object.keys(DIFFICULTIES) as MemoryDifficulty[]).map((d) => {
              const r = profile.records.memory[d];
              return (
                <div key={d} className={`grid grid-cols-3 gap-2 rounded-xl p-2.5 ${d === difficulty ? 'bg-ink-800' : ''}`}>
                  <Stat label={DIFFICULTIES[d].label} value={r.completed} sub="cleared" />
                  <Stat label="Moves" value={r.bestMoves ?? '—'} />
                  <Stat label="Time" value={r.bestTimeMs ? fmtMs(r.bestTimeMs) : '—'} />
                </div>
              );
            })}
          </div>
        </div>
        <div className="panel p-5 text-xs leading-relaxed text-fg-muted">
          <div className="eyebrow mb-2">How to play</div>
          Turn over two cards per move. Matching sigils stay face up; others flip back. Clear the board in as few moves as you can. Use <span className="kbd">Tab</span> and <span className="kbd">Enter</span> to play by keyboard.
        </div>
      </aside>

      <Dialog open={doneOpen} onClose={() => setDoneOpen(false)} title="Board cleared">
        <div className="text-center">
          {wasRecord && <span className="mb-3 inline-block cut cut-sm bg-crimson px-2.5 py-1 font-mono text-2xs font-bold uppercase tracking-widest text-white">Personal best</span>}
          <div className="grid grid-cols-3 gap-3 rounded-xl bg-ink-850 p-4 text-left">
            <Stat label="Difficulty" value={cfg.label} />
            <Stat label="Moves" value={board.moves} sub={`Perfect is ${board.pairs}`} accent />
            <Stat label="Time" value={timerOn ? fmtMs(time) : 'Off'} />
          </div>
          <p className="mt-3 text-sm text-fg-muted">Accuracy {Math.round((board.pairs / Math.max(1, board.moves)) * 100)}% — one in every {(board.moves / board.pairs).toFixed(1)} moves found a pair.</p>
          <div className="mt-5 flex gap-2">
            <button className="btn-primary flex-1" onClick={() => newGame()} data-autofocus>Play again</button>
            {difficulty !== 'hard' && <button className="btn-ghost" onClick={() => { const d = difficulty === 'easy' ? 'medium' : 'hard'; setDifficulty(d); newGame(d); }}>Try {difficulty === 'easy' ? 'Medium' : 'Hard'}</button>}
          </div>
        </div>
      </Dialog>
    </div>
  );
}
