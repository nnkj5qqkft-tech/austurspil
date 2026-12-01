/** Shared Hold'em UI: context, cards, table, seats, answer grid, reference and stats. */
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { CardFace } from '../blackjack/PlayingCard';
import { BusCardBack } from '../../components/GameArt';
import { LogoImage, Peaks } from '../../components/Brand';
import { play } from '../../lib/sound';
import { updateRecords, useActiveProfile } from '../../store/store';
import type { Accuracy, HoldemRound } from '../../lib/types';
import { IconCheck, IconClose } from '../../components/Icons';
import type { Card, Category } from './engine';
import { categoryName, strings, type Lang } from './i18n';

/* ───────── context ───────── */
import { Ctx, SPEED_FACTOR, useH, type HoldemCtx } from './context';
export { Ctx, SPEED_FACTOR, useH, type HoldemCtx };

type Mode = HoldemRound['mode'];
const bump = (a: Accuracy, ok: boolean): Accuracy => {
  const streak = ok ? a.streak + 1 : 0;
  return { correct: a.correct + (ok ? 1 : 0), total: a.total + 1, streak, best: Math.max(a.best, streak) };
};

/** Record one answered question (or an unscored round when ok === null). */
export function recordRound(mode: Mode, ok: boolean | null, text: string, level = 0) {
  if (ok !== null) play(ok ? 'match' : 'miss');
  updateRecords((r) => {
    const h = r.holdem;
    if (ok !== null) {
      if (mode === 'practice') h.practice = bump(h.practice, ok);
      if (mode === 'challenge') h.challenge = bump(h.challenge, ok);
      if (mode === 'academy') h.academy[level] = bump(h.academy[level], ok);
      if (mode === 'showdown') h.showdown = { ...bump(h.showdown, ok), played: h.showdown.played };
    }
    h.recent = [{ mode, ok, text, at: Date.now() }, ...h.recent].slice(0, 25);
    return r;
  });
}
export function recordShowdownPlayed() {
  updateRecords((r) => { r.holdem.showdown.played++; return r; });
}

/* ───────── cards ───────── */
const SIZE = {
  lg: 'w-[clamp(44px,10.5vw,84px)]',
  md: 'w-[clamp(38px,8.6vw,66px)]',
  sm: 'w-[clamp(32px,7.4vw,52px)]',
};

export function HCard({ card, faceUp = true, delay = 0, size = 'md', state = 'none' }: {
  card?: Card; faceUp?: boolean; delay?: number; size?: keyof typeof SIZE; state?: 'win' | 'dim' | 'none';
}) {
  const { speed, reduced } = useH();
  const f = reduced ? 0 : speed;
  const show = faceUp && !!card;
  return (
    <motion.div
      className={`relative aspect-[5/7] shrink-0 [perspective:700px] ${SIZE[size]}`}
      initial={f ? { opacity: 0, y: -26, rotate: -6, scale: 0.92 } : false}
      animate={{ opacity: state === 'dim' ? 0.38 : 1, y: state === 'win' && !reduced ? -6 : 0, rotate: 0, scale: 1 }}
      transition={{ duration: 0.32 * f, delay: delay * 0.11 * f, ease: [0.2, 0.7, 0.2, 1] }}
    >
      <motion.div
        className="relative h-full w-full [transform-style:preserve-3d]"
        initial={false}
        animate={{ rotateY: show ? 0 : 180 }}
        transition={{ duration: 0.42 * f, delay: delay * 0.11 * f + 0.08 * f }}
      >
        <div className="absolute inset-0 overflow-hidden rounded-[7%] shadow-[0_10px_24px_-12px_rgba(0,0,0,.9)] [backface-visibility:hidden]">
          {card && <CardFace card={card} />}
        </div>
        <div className="absolute inset-0 overflow-hidden rounded-[7%] shadow-[0_10px_24px_-12px_rgba(0,0,0,.9)] [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <BusCardBack className="h-full w-full" />
        </div>
      </motion.div>
      {state === 'win' && <div className="pointer-events-none absolute -inset-[3px] rounded-[9%] ring-2 ring-crimson [box-shadow:0_0_18px_-4px_rgb(var(--crimson)/.8)]" aria-hidden />}
    </motion.div>
  );
}

/** Placeholder slot for a board card not dealt yet. */
export function EmptySlot({ size = 'md' }: { size?: keyof typeof SIZE }) {
  return <div className={`aspect-[5/7] shrink-0 rounded-[7%] border border-dashed border-silver/15 ${SIZE[size]}`} aria-hidden />;
}

/** Board row: 5 slots, shows `count` cards. `win` = ids to highlight (others dim) when set. */
export function Board({ cards, count, win, size = 'md' }: { cards: Card[]; count: number; win?: Set<string> | null; size?: keyof typeof SIZE }) {
  const { t } = useH();
  return (
    <div className="flex flex-col items-center gap-1.5" aria-label={t.board}>
      <div className="flex gap-1 sm:gap-2">
        {[0, 1, 2, 3, 4].map((i) => (i < count ? (
          <HCard key={cards[i].id} card={cards[i]} delay={i < 3 ? i : 0} size={size} state={win ? (win.has(cards[i].id) ? 'win' : 'dim') : 'none'} />
        ) : <EmptySlot key={`e${i}`} size={size} />))}
      </div>
    </div>
  );
}

/* ───────── table ───────── */
export function Table({ top, center, bottom, label }: { top?: ReactNode; center: ReactNode; bottom?: ReactNode; label: string }) {
  return (
    <div className="relative" aria-label={label} role="group">
      {/* scenery behind the table */}
      <div className="pointer-events-none absolute inset-x-0 -top-2 bottom-0 overflow-hidden rounded-md" aria-hidden>
        <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_80%_0%,rgb(var(--aurora)/.07),transparent_70%)]" />
        <Peaks className="absolute inset-x-0 top-6 h-24 w-full opacity-70 sm:top-2 sm:h-32" />
      </div>
      {/* brushed-silver rail */}
      <div
        className="relative mx-auto mt-10 max-w-[980px] rounded-[44px] p-[7px] sm:mt-14 sm:rounded-[999px] sm:p-[9px]"
        style={{
          background: 'repeating-linear-gradient(90deg, rgba(255,255,255,.05) 0 1px, transparent 1px 3px), linear-gradient(180deg, #6f747c, #2c2e34 45%, #9aa0a8 52%, #3a3d44 60%, #1c1d22)',
          boxShadow: '0 40px 70px -40px rgba(0,0,0,.95), 0 0 0 1px rgba(255,255,255,.08)',
        }}
      >
        {/* felt with crimson edge lighting */}
        <div
          className="relative overflow-hidden rounded-[38px] px-3 py-6 sm:rounded-[999px] sm:px-16 sm:py-10"
          style={{
            background: 'radial-gradient(70% 70% at 50% 50%, #26272d 0%, #17181c 60%, #0c0c0f 100%)',
            boxShadow: 'inset 0 0 0 2px rgb(227 16 28 / .55), inset 0 0 50px -12px rgb(227 16 28 / .55), inset 0 10px 40px -10px rgba(0,0,0,.8)',
          }}
        >
          <div className="pointer-events-none absolute inset-0 grid place-items-center opacity-[.09]" aria-hidden>
            <LogoImage className="w-[min(520px,70%)]" />
          </div>
          <div className="pointer-events-none absolute inset-[14px] rounded-[30px] border border-dashed border-silver/10 sm:inset-[22px] sm:rounded-[999px]" aria-hidden />
          <div className="relative flex min-h-[300px] flex-col items-center justify-between gap-5 sm:min-h-[340px]">
            <div className="w-full">{top}</div>
            <div className="w-full">{center}</div>
            <div className="w-full">{bottom}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A player's spot: label, two cards, and (optionally) their made hand. */
export function Seat({ name, cards, faceUp = true, win, highlight, desc, onPick, picked, size = 'md', dealDelay = 0 }: {
  name: string; cards: Card[]; faceUp?: boolean; win?: Set<string> | null; highlight?: 'winner' | 'loser' | null; desc?: string; onPick?: () => void; picked?: boolean; size?: 'lg' | 'md' | 'sm'; dealDelay?: number;
}) {
  const inner = (
    <>
      <div className={`flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] ${highlight === 'winner' ? 'text-white' : 'text-fg-muted'}`}>
        {highlight === 'winner' && <span className="h-1.5 w-1.5 rotate-45 bg-crimson" />}
        {name}
        {picked && <span className="rounded-sm border border-silver/40 px-1 text-[9px] tracking-wider text-silver">✓</span>}
      </div>
      <div className="flex gap-1">
        {cards.map((c, i) => <HCard key={c.id} card={c} faceUp={faceUp} size={size} delay={dealDelay + i} state={win ? (win.has(c.id) ? 'win' : 'dim') : 'none'} />)}
      </div>
      {desc && <div className={`max-w-[200px] text-center text-[11px] leading-tight ${highlight === 'winner' ? 'font-semibold text-white' : 'text-fg-muted'}`}>{desc}</div>}
    </>
  );
  const cls = `flex flex-col items-center gap-1.5 rounded-md px-2 py-1.5 transition-colors ${highlight === 'winner' ? 'bg-crimson/10 ring-1 ring-crimson/60' : ''}`;
  return onPick ? (
    <button type="button" onClick={onPick} className={`${cls} ring-1 ring-silver/20 hover:bg-white/[0.04] hover:ring-crimson/70 ${picked ? '!ring-silver/70 bg-white/[0.05]' : ''}`}>{inner}</button>
  ) : <div className={cls}>{inner}</div>;
}

/* ───────── answer grid ───────── */
export function CategoryGrid({ onPick, answer, picked, disabled }: { onPick: (c: Category) => void; answer?: Category | null; picked?: Category | null; disabled?: boolean }) {
  const { lang } = useH();
  const order: Category[] = [9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
  return (
    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5" role="group">
      {order.map((c) => {
        const isAns = answer != null && c === answer;
        const isWrongPick = answer != null && picked === c && c !== answer;
        return (
          <button
            key={c}
            type="button"
            disabled={disabled || answer != null}
            onClick={() => onPick(c)}
            className={`flex h-11 items-center justify-between gap-1 rounded-md border px-2.5 text-left text-xs font-semibold transition-colors duration-fast disabled:cursor-default sm:text-[13px] ${
              isAns ? 'border-silver bg-silver/15 text-white' : isWrongPick ? 'border-crimson bg-crimson/15 text-crimson-fg' : 'border-silver/15 bg-ink-850 text-fg hover:border-crimson enabled:hover:bg-ink-800'
            } ${answer != null && !isAns && !isWrongPick ? 'opacity-40' : ''}`}
          >
            <span className="truncate">{categoryName(lang, c)}</span>
            {isAns && <IconCheck size={14} />}
            {isWrongPick && <IconClose size={14} />}
          </button>
        );
      })}
    </div>
  );
}

/** Two/three-way choice buttons (A / B / Split). */
export function ChoiceRow({ options, onPick, answer, picked }: { options: { id: string; label: string }[]; onPick: (id: string) => void; answer?: string[] | null; picked?: string | null }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o, i) => {
        const isAns = answer?.includes(o.id);
        const wrong = answer && picked === o.id && !isAns;
        return (
          <button key={o.id} type="button" disabled={!!answer} onClick={() => onPick(o.id)}
            className={`flex h-12 items-center justify-center gap-2 rounded-md border text-sm font-semibold transition-colors disabled:cursor-default ${
              isAns ? 'border-silver bg-silver/15 text-white' : wrong ? 'border-crimson bg-crimson/15 text-crimson-fg' : 'border-silver/20 bg-ink-850 text-fg hover:border-crimson enabled:hover:bg-ink-800'
            } ${answer && !isAns && !wrong ? 'opacity-40' : ''}`}>
            <span className="kbd hidden sm:inline-flex">{i + 1}</span>{o.label}{isAns && <IconCheck size={14} />}{wrong && <IconClose size={14} />}
          </button>
        );
      })}
    </div>
  );
}

/** Result banner: correct / wrong + explanation. */
export function Verdict({ ok, children }: { ok: boolean | null; children: ReactNode }) {
  const { t } = useH();
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`rounded-md border px-3 py-2.5 text-sm ${ok === null ? 'border-silver/20 bg-ink-850' : ok ? 'border-silver/40 bg-silver/[0.07]' : 'border-crimson/50 bg-crimson/[0.08]'}`} role="status">
      {ok !== null && <span className={`mr-1.5 font-semibold ${ok ? 'text-white' : 'text-crimson-fg'}`}>{ok ? t.correct : t.wrong}</span>}
      <span className="text-fg-muted">{children}</span>
    </motion.div>
  );
}

/* ───────── reference ───────── */
const REF_EXAMPLES: Record<Category, string> = {
  9: 'A♠ K♠ Q♠ J♠ 10♠', 8: '9♥ 8♥ 7♥ 6♥ 5♥', 7: 'Q♣ Q♦ Q♥ Q♠ 3♦', 6: 'K♣ K♦ K♥ 4♠ 4♦', 5: 'A♦ J♦ 8♦ 5♦ 2♦',
  4: '10♣ 9♦ 8♥ 7♠ 6♣', 3: '7♣ 7♦ 7♥ K♠ 2♦', 2: 'J♣ J♦ 4♥ 4♠ A♠', 1: '9♣ 9♦ K♥ 7♠ 2♦', 0: 'A♣ J♦ 8♥ 5♠ 3♦',
};
export function ReferenceList({ highlight }: { highlight?: Category | null }) {
  const { lang, t } = useH();
  return (
    <ol className="space-y-1.5">
      {([9, 8, 7, 6, 5, 4, 3, 2, 1, 0] as Category[]).map((c, i) => (
        <li key={c} className={`rounded-md border px-2.5 py-2 ${highlight === c ? 'border-crimson/70 bg-crimson/10' : 'border-line/[0.07]'}`}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[13px] font-semibold text-fg"><span className="num mr-1.5 text-fg-faint">{i + 1}</span>{categoryName(lang, c)}</span>
            <span className="num whitespace-nowrap text-[11px]">
              {REF_EXAMPLES[c].split(' ').map((x, j) => {
                const red = x.includes('♥') || x.includes('♦');
                const r = x.slice(0, -1);
                return <span key={j} className={`ml-1 ${red ? 'text-crimson-fg' : 'text-silver'}`}>{r}{x.slice(-1)}</span>;
              })}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-fg-faint">{t.categoryInfo[c]}</p>
        </li>
      ))}
    </ol>
  );
}

/* ───────── stats ───────── */
const rel = (lang: Lang, at: number) => {
  const sec = Math.round((at - Date.now()) / 1000);
  const f = new Intl.RelativeTimeFormat(lang, { numeric: 'auto', style: 'short' });
  const a = Math.abs(sec);
  return a < 60 ? f.format(sec, 'second') : a < 3600 ? f.format(Math.round(sec / 60), 'minute') : a < 86400 ? f.format(Math.round(sec / 3600), 'hour') : f.format(Math.round(sec / 86400), 'day');
};

export function StatsPanel() {
  const { t, lang } = useH();
  const h = useActiveProfile().records.holdem;
  const rows: [string, Accuracy][] = [
    [t.modes.practice, h.practice], [t.modes.challenge, h.challenge],
    ...h.academy.map((a, i) => [`${t.modes.academy} · ${t.levels[i]}`, a] as [string, Accuracy]),
    [t.modes.showdown, h.showdown],
  ];
  const modeName = (m: HoldemRound['mode']) => t.modes[m];
  return (
    <div className="space-y-4">
      <table className="w-full text-xs">
        <thead><tr className="text-left text-fg-faint"><th className="pb-1.5 font-semibold">{t.stats}</th><th className="pb-1.5 text-right font-semibold">{t.accuracy}</th><th className="pb-1.5 text-right font-semibold">{t.bestStreak}</th></tr></thead>
        <tbody className="num">
          {rows.map(([name, a]) => (
            <tr key={name} className="border-t hairline">
              <td className="py-1.5 pr-2 font-sans text-fg-muted">{name}</td>
              <td className="py-1.5 text-right text-fg">{a.total ? `${Math.round((a.correct / a.total) * 100)}%` : '—'}<span className="ml-1 text-fg-faint">{a.total ? `${a.correct}/${a.total}` : ''}</span></td>
              <td className="py-1.5 text-right text-fg">{a.best}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div>
        <div className="eyebrow mb-2">{t.history}</div>
        {h.recent.length === 0 ? <p className="text-xs text-fg-faint">{t.noHistory}</p> : (
          <ol className="space-y-1">
            {h.recent.slice(0, 10).map((r, i) => (
              <li key={i} className="flex items-start gap-2 text-[11px] leading-snug">
                <span className={`mt-1 h-1.5 w-1.5 shrink-0 rotate-45 ${r.ok === null ? 'bg-steel' : r.ok ? 'bg-silver' : 'bg-crimson'}`} />
                <span className="min-w-0 flex-1 text-fg-muted"><span className="text-fg-faint">{modeName(r.mode)} · </span>{r.text}</span>
                <span className="shrink-0 text-fg-faint">{rel(lang, r.at)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

export { strings };
