/** The four Hold'em modes. Each owns its round state; all card logic comes from engine.ts. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { bestCategory, bestHand, compareHands, deal, evaluate5, exampleOf, matchup, rv as rvOf, winners, type Card, type Category, type Deal, type HandValue, type Matchup } from './engine';
import { categoryName, describe, explainComparison } from './i18n';
import { Board, CategoryGrid, ChoiceRow, HCard, recordRound, recordShowdownPlayed, ReferenceList, Seat, Table, useH, Verdict } from './parts';
import { play } from '../../lib/sound';
import { randomSeed, mulberry32 } from '../../lib/rng';
import { useActiveProfile, updateRecords } from '../../store/store';
import { Segmented } from '../../components/ui';
import { IconRestart } from '../../components/Icons';

const newRand = () => mulberry32(randomSeed());
const idSet = (cards: Card[]) => new Set(cards.map((c) => c.id));

/** Enter / N triggers the primary "next" action when it's available. */
function useNextKey(enabled: boolean, fn: () => void) {
  useEffect(() => {
    if (!enabled) return;
    const k = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof Element && t.closest('input, textarea, [role="dialog"], button, a')) return;
      if (e.key === 'Enter' || e.key.toLowerCase() === 'n') { e.preventDefault(); fn(); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [enabled, fn]);
}
/** Number keys 1..n pick an option when enabled. */
function useNumberKeys(enabled: boolean, n: number, fn: (i: number) => void) {
  useEffect(() => {
    if (!enabled) return;
    const k = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof Element && t.closest('input, textarea, [role="dialog"]')) return;
      const i = Number(e.key) - 1;
      if (Number.isInteger(i) && i >= 0 && i < n) { e.preventDefault(); fn(i); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [enabled, n, fn]);
}

/* ═════════════ Practice Table ═════════════ */
const STAGES = ['preflop', 'flop', 'turn', 'river'] as const;
const BOARD_COUNT = [0, 3, 4, 5];

export function Practice() {
  const { t, lang } = useH();
  const [d, setD] = useState<Deal>(() => deal(1, newRand()));
  const [stage, setStage] = useState(0);
  const [picked, setPicked] = useState<Category | null>(null);
  const hole = d.holes[0];
  const visible = d.board.slice(0, BOARD_COUNT[stage]);
  const all = [...hole, ...visible];
  const answer = bestCategory(all);
  const made: HandValue | null = all.length >= 5 ? bestHand(all) : null;
  const answered = picked !== null;
  // Pre-flop there are only two cards: highlight the pair, or the higher card.
  const preflopBest = answer > 0 ? hole : [[...hole].sort((x, y) => rvOf(y) - rvOf(x))[0]];
  const win = answered ? idSet(made ? made.cards : preflopBest) : null;

  const pick = (c: Category) => {
    if (answered) return;
    setPicked(c);
    const ok = c === answer;
    recordRound('practice', ok, `${t.stages[STAGES[stage]]}: ${made ? describe(lang, made) : categoryName(lang, answer)}`);
  };
  const next = useCallback(() => {
    if (!answered) return;
    if (stage < 3) { setStage((s) => s + 1); setPicked(null); play('deal'); }
    else { setD(deal(1, newRand())); setStage(0); setPicked(null); play('deal'); }
  }, [answered, stage]);
  useNextKey(answered, next);

  const nextLabel = stage === 0 ? t.next.flop : stage === 1 ? t.next.turn : stage === 2 ? t.next.river : t.next.done;

  return (
    <div className="space-y-4">
      <Table
        label={t.modes.practice}
        top={<div className="flex justify-center"><span className="rounded-sm border border-crimson/50 bg-crimson/10 px-2.5 py-1 font-mono text-2xs uppercase tracking-[0.2em] text-white">{t.stages[STAGES[stage]]}</span></div>}
        center={<Board key={`${d.board[0].id}`} cards={d.board} count={BOARD_COUNT[stage]} win={win} size="lg" />}
        bottom={<div className="flex justify-center"><Seat name={t.you} cards={hole} size="lg" win={win} desc={answered ? (made ? describe(lang, made) : categoryName(lang, answer)) : undefined} highlight={answered ? 'winner' : null} /></div>}
      />
      <div className="space-y-3">
        <div className="title-brand text-sm text-silver">{t.yourBest}</div>
        <CategoryGrid onPick={pick} answer={answered ? answer : null} picked={picked} />
        {answered && (
          <Verdict ok={picked === answer}>
            {t.answer}: <strong className="text-fg">{made ? describe(lang, made) : categoryName(lang, answer)}</strong>. {made ? t.winningCards : ''}
          </Verdict>
        )}
        <div className="flex justify-end">
          <button className="btn-primary" onClick={next} disabled={!answered}>{nextLabel} <span className="kbd border-white/25 bg-transparent text-white/80">↵</span></button>
        </div>
      </div>
    </div>
  );
}

/* ═════════════ Hand Challenge ═════════════ */
type Diff = 'easy' | 'medium' | 'hard';
export function Challenge() {
  const { t, lang } = useH();
  const [diff, setDiff] = useState<Diff>('medium');
  const [m, setM] = useState<Matchup>(() => matchup(2, 'medium', newRand()));
  const [picked, setPicked] = useState<string | null>(null);
  const answer = m.winners.length > 1 ? ['split'] : [m.winners[0] === 0 ? 'a' : 'b'];
  const answered = picked !== null;
  const labels = [t.handA, t.handB];

  const nextSpot = useCallback((d: Diff = diff) => { setM(matchup(2, d, newRand())); setPicked(null); play('deal'); }, [diff]);
  const pick = useCallback((id: string) => {
    if (picked) return;
    setPicked(id);
    const ok = answer.includes(id);
    recordRound('challenge', ok, `${describe(lang, m.hands[0])} vs ${describe(lang, m.hands[1])}`);
  }, [picked, answer, lang, m]);
  const opts = [{ id: 'a', label: t.handA }, { id: 'split', label: t.split }, { id: 'b', label: t.handB }];
  useNumberKeys(!answered, 3, (i) => pick(opts[i].id));
  useNextKey(answered, () => nextSpot());

  const winSet = (i: number) => (answered ? idSet(m.hands[i].cards) : null);
  const boardWin = answered ? idSet(m.winners.flatMap((w) => m.hands[w].cards)) : null;
  const role = (i: number) => (answered ? (m.winners.includes(i) ? 'winner' as const : 'loser' as const) : null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<Diff> size="sm" label={t.difficulty} value={diff} onChange={(d) => { setDiff(d); nextSpot(d); }} options={(['easy', 'medium', 'hard'] as Diff[]).map((d) => ({ value: d, label: t.diff[d] }))} />
        <span className="text-xs text-fg-faint">{t.diffHint[diff]}</span>
      </div>
      <Table
        label={t.modes.challenge}
        top={<div className="flex justify-center gap-6 sm:justify-between sm:px-6">
          <Seat name={t.handA} cards={m.holes[0]} win={winSet(0)} highlight={role(0)} desc={answered ? describe(lang, m.hands[0]) : undefined} />
          <Seat name={t.handB} cards={m.holes[1]} win={winSet(1)} highlight={role(1)} desc={answered ? describe(lang, m.hands[1]) : undefined} />
        </div>}
        center={<Board key={m.board[0].id} cards={m.board} count={5} win={boardWin} size="lg" />}
      />
      <div className="space-y-3">
        <div className="title-brand text-sm text-silver">{t.whoWins}</div>
        <ChoiceRow options={opts} onPick={pick} answer={answered ? answer : null} picked={picked} />
        {answered && <Verdict ok={answer.includes(picked!)}>{explainComparison(lang, m.hands[0], m.hands[1], labels[0], labels[1])}</Verdict>}
        <div className="flex justify-end">
          <button className="btn-primary" onClick={() => nextSpot()} disabled={!answered}>{t.nextSpot} <span className="kbd border-white/25 bg-transparent text-white/80">↵</span></button>
        </div>
      </div>
    </div>
  );
}

/* ═════════════ Poker Academy ═════════════ */
export function Academy() {
  const { t } = useH();
  const rec = useActiveProfile().records.holdem;
  const [level, setLevel] = useState(0);
  const mastered = (i: number) => (i === 0 ? rec.explored.length >= 10 : rec.academy[i].best >= 5);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2" role="tablist">
        {t.levels.map((name, i) => (
          <button key={name} role="tab" aria-selected={level === i} onClick={() => setLevel(i)}
            className={`rounded-md border px-2 py-2 text-left transition-colors ${level === i ? 'border-crimson bg-crimson/10' : 'border-silver/15 bg-ink-850 hover:border-silver/40'}`}>
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-xs font-semibold text-fg sm:text-sm">{i + 1}. {name}</span>
              {mastered(i) && <span className="text-silver" aria-label="mastered">★</span>}
            </div>
            <div className="mt-0.5 hidden text-[11px] text-fg-faint sm:block">{t.levelBlurb[i]}</div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-sm bg-ink-700">
              <div className="h-full bg-silver" style={{ width: `${i === 0 ? (rec.explored.length / 10) * 100 : Math.min(100, (rec.academy[i].streak / 5) * 100)}%` }} />
            </div>
          </button>
        ))}
      </div>
      {level === 0 ? <Learn /> : level === 1 ? <Recognize /> : <Compare />}
      <p className="text-[11px] text-fg-faint">{level === 0 ? `${rec.explored.length}/10` : `${t.streak}: ${rec.academy[level].streak}/5`} · {t.masteredHint}</p>
    </div>
  );
}

function Learn() {
  const { t, lang } = useH();
  const [cat, setCat] = useState<Category>(9);
  const [seed, setSeed] = useState(randomSeed);
  const cards = useMemo(() => exampleOf(cat, mulberry32(seed)), [cat, seed]);
  const hv = evaluate5(cards);
  const open = (c: Category) => {
    setCat(c); setSeed(randomSeed()); play('flip');
    updateRecords((r) => { if (!r.holdem.explored.includes(c)) r.holdem.explored = [...r.holdem.explored, c]; return r; });
  };
  useEffect(() => { updateRecords((r) => { if (!r.holdem.explored.includes(9)) r.holdem.explored = [...r.holdem.explored, 9]; return r; }); }, []);
  return (
    <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
      <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
        {([9, 8, 7, 6, 5, 4, 3, 2, 1, 0] as Category[]).map((c, i) => (
          <button key={c} onClick={() => open(c)} className={`flex items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs font-semibold transition-colors ${cat === c ? 'border-crimson bg-crimson/10 text-white' : 'border-silver/15 bg-ink-850 text-fg-muted hover:text-fg'}`}>
            <span className="num text-fg-faint">{i + 1}</span>{categoryName(lang, c)}
          </button>
        ))}
      </div>
      <div className="space-y-3">
        <Table label={categoryName(lang, cat)} center={<div className="flex justify-center gap-1 sm:gap-2">{hv.cards.map((c, i) => <HCard key={`${seed}-${c.id}`} card={c} size="lg" delay={i} state="win" />)}</div>}
          top={<div className="title-brand text-metal text-center text-2xl sm:text-3xl">{categoryName(lang, cat)}</div>}
          bottom={<p className="mx-auto max-w-md text-center text-sm text-fg-muted">{t.categoryInfo[cat]}<br /><span className="text-fg">{describe(lang, hv)}</span></p>} />
        <div className="flex justify-end"><button className="btn-ghost" onClick={() => { setSeed(randomSeed()); play('deal'); }}><IconRestart size={15} /> {t.anotherExample}</button></div>
      </div>
    </div>
  );
}

function Recognize() {
  const { t, lang } = useH();
  const [cards, setCards] = useState<Card[]>(() => exampleOf(Math.floor(Math.random() * 10) as Category, newRand()));
  const [picked, setPicked] = useState<Category | null>(null);
  const hv = evaluate5(cards);
  const next = useCallback(() => { const r = newRand(); setCards(exampleOf(Math.floor(r() * 10) as Category, r)); setPicked(null); play('deal'); }, []);
  useNextKey(picked !== null, next);
  return (
    <div className="space-y-3">
      <Table label={t.whichHand} center={<div className="flex justify-center gap-1 sm:gap-2">{cards.map((c, i) => <HCard key={c.id} card={c} size="lg" delay={i} state={picked !== null ? (idSet(hv.cards).has(c.id) ? 'win' : 'dim') : 'none'} />)}</div>}
        top={<div className="title-brand text-center text-sm text-silver">{t.whichHand}</div>} />
      <CategoryGrid onPick={(c) => { if (picked !== null) return; setPicked(c); recordRound('academy', c === hv.category, describe(lang, hv), 1); }} answer={picked !== null ? hv.category : null} picked={picked} />
      {picked !== null && <Verdict ok={picked === hv.category}><strong className="text-fg">{describe(lang, hv)}</strong> — {t.categoryInfo[hv.category]}</Verdict>}
      <div className="flex justify-end"><button className="btn-primary" onClick={next} disabled={picked === null}>{t.nextSpot} <span className="kbd border-white/25 bg-transparent text-white/80">↵</span></button></div>
    </div>
  );
}

function makePair(r: () => number): [Card[], Card[]] {
  // Same category half the time (kicker battles), otherwise neighbouring categories.
  for (let i = 0; i < 200; i++) {
    const a = Math.floor(r() * 10) as Category;
    const b = (r() < 0.5 ? a : Math.max(0, Math.min(9, a + (r() < 0.5 ? -1 : 1)))) as Category;
    if (a === 9 && b === 9) continue; // two royals in one deck is impossible
    const x = exampleOf(a, r), y = exampleOf(b, r);
    if (new Set([...x, ...y].map((c) => c.id)).size === 10) return [x, y];
  }
  return [exampleOf(1, r), exampleOf(0, r)];
}

function Compare() {
  const { t, lang } = useH();
  const [pair, setPair] = useState<[Card[], Card[]]>(() => makePair(newRand()));
  const [picked, setPicked] = useState<string | null>(null);
  const [a, b] = [evaluate5(pair[0]), evaluate5(pair[1])];
  const cmp = compareHands(a, b);
  const answer = cmp > 0 ? ['a'] : cmp < 0 ? ['b'] : ['split'];
  const next = useCallback(() => { setPair(makePair(newRand())); setPicked(null); play('deal'); }, []);
  const opts = [{ id: 'a', label: t.handA }, { id: 'split', label: lang === 'is' ? 'Jafnt' : 'Equal' }, { id: 'b', label: t.handB }];
  const pick = useCallback((id: string) => { if (picked) return; setPicked(id); recordRound('academy', answer.includes(id), `${describe(lang, a)} vs ${describe(lang, b)}`, 2); }, [picked, answer, lang, a, b]);
  useNumberKeys(!picked, 3, (i) => pick(opts[i].id));
  useNextKey(!!picked, next);
  const row = (hv: HandValue, label: string, win: boolean) => (
    <div className="flex flex-col items-center gap-1.5">
      <div className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${picked && win ? 'text-white' : 'text-fg-muted'}`}>{label}{picked && ` · ${describe(lang, hv)}`}</div>
      <div className="flex gap-1 sm:gap-1.5">{hv.cards.map((c, i) => <HCard key={c.id} card={c} delay={i} state={picked ? (win ? 'win' : 'dim') : 'none'} />)}</div>
    </div>
  );
  return (
    <div className="space-y-3">
      <Table label={t.whichStronger} top={row(a, t.handA, cmp >= 0)} center={<div className="title-brand text-center text-sm text-silver">{t.whichStronger}</div>} bottom={row(b, t.handB, cmp <= 0)} />
      <ChoiceRow options={opts} onPick={pick} answer={picked ? answer : null} picked={picked} />
      {picked && <Verdict ok={answer.includes(picked)}>{explainComparison(lang, a, b, t.handA, t.handB)}</Verdict>}
      <div className="flex justify-end"><button className="btn-primary" onClick={next} disabled={!picked}>{t.nextSpot} <span className="kbd border-white/25 bg-transparent text-white/80">↵</span></button></div>
    </div>
  );
}

/* ═════════════ Showdown ═════════════ */
export function Showdown() {
  const { t, lang } = useH();
  const [players, setPlayers] = useState(4);
  const [d, setD] = useState<Deal>(() => deal(4, newRand()));
  const [stage, setStage] = useState(1); // 1 flop, 2 turn, 3 river (revealed)
  const [prediction, setPrediction] = useState<number | null>(null);
  const [skipped, setSkipped] = useState(false);
  const done = stage === 3;
  const hands = useMemo(() => d.holes.map((h) => bestHand([...h, ...d.board])), [d]);
  const win = useMemo(() => winners(hands), [hands]);
  const names = d.holes.map((_, i) => (i === 0 ? t.you : `${t.player} ${i + 1}`));

  const newDeal = useCallback((n = players) => { setD(deal(n, newRand())); setStage(1); setPrediction(null); setSkipped(false); play('deal'); }, [players]);
  const reveal = useCallback(() => {
    if (stage === 1) { setStage(2); play('flip'); return; }
    if (stage === 2 && (prediction !== null || skipped)) {
      setStage(3);
      play('flip');
      recordShowdownPlayed();
      const text = `${win.map((w) => names[w]).join(' + ')}: ${describe(lang, hands[win[0]])}`;
      if (prediction !== null) recordRound('showdown', win.includes(prediction), text);
      else recordRound('showdown', null, text);
      setTimeout(() => play('win'), 250);
    }
  }, [stage, prediction, skipped, win, names, lang, hands]);
  useNextKey(stage === 1 || (stage === 2 && (prediction !== null || skipped)) || done, done ? () => newDeal() : reveal);

  const boardCount = stage === 1 ? 3 : stage === 2 ? 4 : 5;
  const winCards = done ? idSet(win.flatMap((w) => hands[w].cards)) : null;
  const runnerUp = done ? hands.map((h, i) => ({ h, i })).filter((x) => !win.includes(x.i)).sort((x, y) => compareHands(y.h, x.h))[0] : undefined;
  const seat = (i: number) => (
    <Seat key={d.holes[i][0].id} name={names[i]} cards={d.holes[i]} size="sm" dealDelay={i * 2}
      win={done ? (win.includes(i) ? idSet(hands[i].cards) : new Set()) : null}
      highlight={done ? (win.includes(i) ? 'winner' : 'loser') : null}
      desc={done ? describe(lang, hands[i]) : undefined}
      onPick={stage === 2 && prediction === null && !skipped ? () => { setPrediction(i); play('tap'); } : undefined}
      picked={prediction === i} />
  );
  const topIdx = d.holes.map((_, i) => i).filter((i) => i % 2 === 1);
  const botIdx = d.holes.map((_, i) => i).filter((i) => i % 2 === 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented size="sm" label={t.players} value={String(players)} onChange={(v) => { const n = Number(v); setPlayers(n); newDeal(n); }}
          options={['2', '3', '4', '5', '6'].map((n) => ({ value: n, label: `${n} ${lang === 'is' ? 'leikm.' : 'players'}` }))} />
      </div>
      <Table
        label={t.modes.showdown}
        top={<div className="flex flex-wrap justify-center gap-2 sm:gap-6">{topIdx.map(seat)}</div>}
        center={<Board key={d.board[0].id} cards={d.board} count={boardCount} win={winCards} />}
        bottom={<div className="flex flex-wrap justify-center gap-2 sm:gap-6">{botIdx.map(seat)}</div>}
      />
      <div className="space-y-3">
        {stage === 2 && !done && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-fg-muted">{prediction !== null ? `${t.yourPrediction}: ${names[prediction]}` : skipped ? '—' : t.predict}</span>
            {prediction === null && !skipped && <button className="btn-ghost h-9 px-3 text-xs" onClick={() => setSkipped(true)}>{t.skipPredict}</button>}
          </div>
        )}
        {done && (
          <Verdict ok={prediction === null ? null : win.includes(prediction)}>
            <strong className="text-fg">{t.winnerIs}: {win.map((w) => names[w]).join(' + ')}</strong> — {describe(lang, hands[win[0]])}.{' '}
            {win.length > 1 ? t.exactTie : runnerUp ? explainComparison(lang, hands[win[0]], runnerUp.h, names[win[0]], names[runnerUp.i]) : ''}
          </Verdict>
        )}
        <div className="flex justify-end gap-2">
          {done ? (
            <button className="btn-primary" onClick={() => newDeal()}>{t.newHand} <span className="kbd border-white/25 bg-transparent text-white/80">↵</span></button>
          ) : (
            <button className="btn-primary" onClick={reveal} disabled={stage === 2 && prediction === null && !skipped}>
              {stage === 1 ? t.next.turn : t.next.river} <span className="kbd border-white/25 bg-transparent text-white/80">↵</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export { ReferenceList };
