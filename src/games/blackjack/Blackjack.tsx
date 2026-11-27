import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { deal, dealerStep, emptyRound, handValue, hit, newShoe, stand, type Card, type Outcome, type Round } from './logic';
import { PlayingCard } from './PlayingCard';
import { targetWithin, useReducedMotion } from '../../lib/hooks';
import { play } from '../../lib/sound';
import { recordPlay, touchRecent, useActiveProfile } from '../../store/store';
import { Dialog, EmptyState, relTime, Stat } from '../../components/ui';
import { GlyphCards, IconInfo } from '../../components/Icons';

const STAGGER = 0.22;
const rand = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 2 ** 32; };

const OUTCOME_COPY: Record<Outcome, { title: string; tone: string }> = {
  blackjack: { title: 'Blackjack', tone: 'text-white border-silver/60' },
  win: { title: 'You win', tone: 'text-white border-silver/60' },
  loss: { title: 'Dealer wins', tone: 'text-crimson-fg border-crimson/50' },
  push: { title: 'Push', tone: 'text-fg' },
};

function Total({ cards, hidden, active, bust }: { cards: Card[]; hidden?: boolean; active?: boolean; bust?: boolean }) {
  if (cards.length === 0) return <span className="num h-7 min-w-[44px] rounded-full border border-line/10 px-2.5 text-center text-sm leading-7 text-fg-faint">—</span>;
  const shown = hidden ? [cards[0]] : cards;
  const v = handValue(shown);
  return (
    <span className={`num inline-flex h-7 min-w-[44px] items-center justify-center rounded-full border px-2.5 text-sm font-bold transition-colors ${
      bust ? 'border-crimson/60 bg-crimson/15 text-crimson-fg' : active ? 'border-silver/60 bg-silver/10 text-white' : 'border-line/15 bg-ink-900/60 text-fg'
    }`}>
      {v.soft && v.total <= 21 && !hidden ? `${v.total - 10}/${v.total}` : v.total}{hidden ? ' + ?' : ''}
    </span>
  );
}

function Rules({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="How Blackjack works here">
      <div className="space-y-4 text-sm leading-relaxed text-fg-muted">
        <p><strong className="text-fg">Goal:</strong> finish closer to 21 than the dealer without going over.</p>
        <ul className="space-y-2">
          <li><strong className="text-fg">Card values.</strong> 2–10 count as marked; J, Q and K count 10; an Ace counts 11, or 1 if 11 would bust you. A hand like A‑6 shows as “7/17” — that&apos;s a soft hand.</li>
          <li><strong className="text-fg">The deal.</strong> You and the dealer get two cards each. One dealer card stays face down until your turn ends.</li>
          <li><strong className="text-fg">Your turn.</strong> <em>Hit</em> takes another card; <em>Stand</em> keeps your total. Over 21 is a bust and loses immediately. Reaching 21 stands automatically.</li>
          <li><strong className="text-fg">Dealer&apos;s turn.</strong> The dealer must draw below 17 and stands on all 17s, including soft 17.</li>
          <li><strong className="text-fg">Naturals.</strong> An Ace with a 10-value card on the first two cards is Blackjack and settles the round at once. Two naturals push.</li>
          <li><strong className="text-fg">Ties</strong> are a push — nobody wins.</li>
        </ul>
        <p>One standard 52-card deck is shuffled with a cryptographic random source, and reshuffled when fewer than 15 cards remain.</p>
        <p className="rounded-xl border border-line/10 bg-ink-850 p-3 text-xs">No chips, no stakes, no payouts. Your record is just a scoreboard.</p>
        <div>
          <div className="eyebrow mb-2">Keyboard</div>
          <div className="flex flex-wrap gap-3 text-xs"><span><span className="kbd">H</span> Hit</span><span><span className="kbd">S</span> Stand</span><span><span className="kbd">D</span> / <span className="kbd">Enter</span> Deal</span></div>
        </div>
      </div>
    </Dialog>
  );
}

export default function Blackjack() {
  const reduced = useReducedMotion();
  const profile = useActiveProfile();
  const rec = profile.records.blackjack;
  const history = useMemo(() => profile.history.filter((h) => h.game === 'blackjack').slice(0, 12), [profile.history]);
  const [round, setRound] = useState<Round>(() => emptyRound(newShoe(rand)));
  const [busy, setBusy] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [roundNo, setRoundNo] = useState(0);
  const recorded = useRef(-1);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { touchRecent('blackjack'); }, []);

  const stagger = reduced ? 0.05 : STAGGER;

  const onDeal = useCallback(() => {
    if (busy || round.phase === 'player' || round.phase === 'dealer') return;
    const r = deal(round.deck, rand);
    setShowResult(false);
    setRound(r);
    setRoundNo((n) => n + 1);
    setBusy(true);
    for (let i = 0; i < 4; i++) later(() => play('deal'), i * stagger * 1000);
    later(() => { setBusy(false); if (r.phase === 'done') setShowResult(true); }, 4 * stagger * 1000 + 250);
  }, [busy, round, stagger]);

  const onHit = useCallback(() => {
    if (busy || round.phase !== 'player') return;
    play('deal');
    const r = hit(round);
    setRound(r);
    if (r.phase === 'done') { setBusy(true); later(() => { setBusy(false); setShowResult(true); }, 450); }
  }, [busy, round]);

  const onStand = useCallback(() => {
    if (busy || round.phase !== 'player') return;
    play('tap');
    setRound(stand(round));
  }, [busy, round]);

  // Dealer plays out one card at a time so each draw is visible
  useEffect(() => {
    if (round.phase !== 'dealer') return;
    const t = window.setTimeout(() => {
      const next = dealerStep(round);
      if (next.dealer.length > round.dealer.length) play('deal'); else play('flip');
      setRound(next);
      if (next.phase === 'done') later(() => setShowResult(true), 300);
    }, round.dealer.length === 2 && handValue(round.dealer).total < 17 ? 750 : reduced ? 300 : 650);
    return () => clearTimeout(t);
  }, [round, reduced]);

  // Record a finished round exactly once
  useEffect(() => {
    if (!showResult || round.phase !== 'done' || !round.outcome || recorded.current === roundNo) return;
    recorded.current = roundNo;
    const o = round.outcome;
    const p = handValue(round.player).total, d = handValue(round.dealer).total;
    play(o === 'loss' ? 'lose' : o === 'push' ? 'push' : 'win');
    recordPlay(
      'blackjack',
      { summary: `${OUTCOME_COPY[o].title} · ${p} vs ${d}`, value: p, outcome: o === 'push' ? 'tie' : o === 'loss' ? 'loss' : 'win' },
      (r) => {
        const b = r.blackjack;
        if (o === 'win' || o === 'blackjack') { b.wins++; b.currentStreak++; b.bestStreak = Math.max(b.bestStreak, b.currentStreak); }
        if (o === 'blackjack') b.naturals++;
        if (o === 'loss') { b.losses++; b.currentStreak = 0; }
        if (o === 'push') b.ties++;
        return r;
      },
    );
  }, [showResult, round, roundNo]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (rulesOpen || targetWithin(e, 'input, textarea')) return;
      const key = e.key.toLowerCase();
      if (key === 'h') onHit();
      else if (key === 's') onStand();
      else if (key === 'd' || (key === 'enter' && (round.phase === 'idle' || round.phase === 'done') && !targetWithin(e, 'button'))) onDeal();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onHit, onStand, onDeal, rulesOpen, round.phase]);

  const holeHidden = round.phase === 'player' || (busy && round.phase !== 'done');
  const playerTurn = round.phase === 'player' && !busy;
  const dealerTurn = round.phase === 'dealer';
  const pv = handValue(round.player).total;
  const turnLabel = round.phase === 'idle' ? 'Deal to begin' : busy && round.phase !== 'done' ? 'Dealing…' : playerTurn ? 'Your turn' : dealerTurn ? "Dealer's turn" : showResult && round.outcome ? OUTCOME_COPY[round.outcome].title : '…';
  const dealDelay = (who: 'p' | 'd', i: number) => (i < 2 ? (i * 2 + (who === 'd' ? 1 : 0)) * stagger : 0);
  const played = rec.wins + rec.losses + rec.ties;

  return (
    <div className="mx-auto grid max-w-7xl gap-4 px-3 py-4 sm:px-6 sm:py-6 xl:grid-cols-[1fr_320px] 3xl:max-w-[1600px]">
      {/* Table */}
      <section aria-label="Blackjack table" className="relative overflow-hidden rounded-md border border-silver/15 shadow-lift">
        <div className="absolute inset-x-0 top-0 z-10 h-[2px] bg-crimson/80" />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(120% 90% at 50% 110%, #2a2b31 0%, #151619 45%, #070708 100%)' }} />
        <svg className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden>
          <path d="M-5 100 A55 40 0 0 1 105 100" fill="none" stroke="rgb(var(--crimson))" strokeOpacity=".75" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <path d="M5 100 A45 30 0 0 1 95 100" fill="none" stroke="white" strokeOpacity=".06" strokeWidth=".2" strokeDasharray="1 2" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="relative flex min-h-[calc(100dvh-12rem)] flex-col justify-between gap-4 p-4 sm:p-8 lg:min-h-[640px]">
          {/* Header */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-fg-muted">
              <div className="relative h-9 w-7" aria-hidden>
                {[0, 1, 2].map((i) => <div key={i} className="absolute inset-0 rounded-[3px] border border-silver/25 bg-gradient-to-br from-[#1f2026] to-[#0a0a0c]" style={{ transform: `translate(${i * 2}px, ${-i * 2}px)` }} />)}
              </div>
              <span className="num">{round.deck.length}</span> cards in deck
              {round.reshuffled && round.phase !== 'idle' && <span className="rounded-sm border border-silver/25 px-2 py-0.5 text-2xs font-semibold text-silver">Reshuffled</span>}
            </div>
            <button onClick={() => setRulesOpen(true)} className="chip"><IconInfo size={14} /> Rules</button>
          </div>

          {/* Dealer */}
          <div className={`flex flex-col items-center gap-3 transition-opacity ${playerTurn ? 'opacity-80' : ''}`}>
            <div className="flex items-center gap-2">
              <span className={`eyebrow ${dealerTurn ? 'text-silver' : ''}`}>Dealer</span>
              <Total cards={round.dealer} hidden={holeHidden} active={dealerTurn} bust={round.phase === 'done' && handValue(round.dealer).total > 21} />
            </div>
            <div className="flex min-h-[calc(clamp(58px,15vw,112px)*1.4)] items-center justify-center" aria-live="polite">
              {round.dealer.map((c, i) => (
                <PlayingCard key={`${roundNo}-${c.id}`} card={c} index={i} faceDown={i === 1 && holeHidden} delay={dealDelay('d', i)} reduced={reduced} />
              ))}
              {round.dealer.length === 0 && <div className="aspect-[5/7] w-[clamp(58px,15vw,112px)] rounded-[9%] border border-dashed border-line/10" />}
            </div>
          </div>

          {/* Turn indicator / result */}
          <div className="flex flex-col items-center gap-2 text-center" aria-live="assertive">
            <AnimatePresence mode="wait">
              <motion.div
                key={turnLabel}
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 title-brand text-sm sm:text-base ${
                  round.phase === 'done' && showResult && round.outcome
                    ? `bg-ink-950/70 ${OUTCOME_COPY[round.outcome].tone}`
                    : playerTurn ? 'border-silver/50 bg-silver/10 text-white' : 'border-line/10 bg-ink-950/50 text-fg-muted'
                }`}
              >
                {(playerTurn || dealerTurn) && <span className={`h-1.5 w-1.5 rounded-full ${playerTurn ? 'bg-crimson' : 'bg-fg-muted'} ${reduced ? '' : 'animate-pulse'}`} />}
                {turnLabel}
              </motion.div>
            </AnimatePresence>
            <div className="h-5 text-xs text-fg-muted">{round.phase === 'done' && showResult ? round.reason : playerTurn ? (pv >= 17 ? `You have ${pv}. Standing is usually wise.` : pv <= 11 ? `You have ${pv} — a hit can't bust you.` : `You have ${pv}.`) : ''}</div>
          </div>

          {/* Player */}
          <div className="flex flex-col items-center gap-3">
            <div className="flex min-h-[calc(clamp(58px,15vw,112px)*1.4)] items-center justify-center">
              {round.player.map((c, i) => (
                <PlayingCard key={`${roundNo}-${c.id}`} card={c} index={i} faceDown={false} delay={dealDelay('p', i)} reduced={reduced} />
              ))}
              {round.player.length === 0 && <div className="aspect-[5/7] w-[clamp(58px,15vw,112px)] rounded-[9%] border border-dashed border-line/10" />}
            </div>
            <div className="flex items-center gap-2">
              <span className={`eyebrow ${playerTurn ? 'text-silver' : ''}`}>{profile.name}</span>
              <Total cards={round.player} active={playerTurn} bust={pv > 21} />
            </div>
          </div>

          {/* Actions */}
          <div className="mx-auto grid w-full max-w-md grid-cols-2 gap-2">
            {round.phase === 'player' || round.phase === 'dealer' ? (
              <>
                <button className="btn-primary h-12 text-base uppercase tracking-[0.12em]" onClick={onHit} disabled={!playerTurn}>Hit <span className="kbd border-white/25 bg-transparent text-white/80">H</span></button>
                <button className="btn h-12 border-2 border-silver/70 bg-transparent text-base uppercase tracking-[0.12em] text-silver hover:bg-silver/10" onClick={onStand} disabled={!playerTurn}>Stand <span className="kbd">S</span></button>
              </>
            ) : (
              <button className="btn-primary col-span-2 h-12 text-base" onClick={onDeal} disabled={busy}>
                {round.phase === 'idle' ? 'Deal cards' : 'Deal next hand'} <span className="kbd border-white/25 bg-transparent text-white/80">D</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Side panel */}
      <aside className="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
        <div className="panel p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="title-brand text-sm text-silver">Your record</h2>
            <span className="text-2xs text-fg-faint">{played} hands</span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Wins" value={rec.wins} accent />
            <Stat label="Losses" value={rec.losses} />
            <Stat label="Pushes" value={rec.ties} />
          </div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-ink-700" aria-hidden>
            {played > 0 && (
              <div className="flex h-full">
                <div className="bg-silver" style={{ width: `${(rec.wins / played) * 100}%` }} />
                <div className="bg-fg-faint" style={{ width: `${(rec.ties / played) * 100}%` }} />
                <div className="bg-crimson" style={{ width: `${(rec.losses / played) * 100}%` }} />
              </div>
            )}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <Stat label="Naturals" value={rec.naturals} />
            <Stat label="Streak" value={rec.currentStreak} />
            <Stat label="Best run" value={rec.bestStreak} />
          </div>
        </div>
        <div className="panel p-5">
          <h2 className="mb-3 title-brand text-sm text-silver">Round history</h2>
          {history.length === 0 ? (
            <EmptyState icon={<GlyphCards size={24} />} title="No hands yet" body="Finished rounds appear here." />
          ) : (
            <ol className="space-y-1.5">
              {history.map((h) => (
                <li key={h.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm odd:bg-ink-850/60">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${h.outcome === 'win' ? 'bg-silver' : h.outcome === 'loss' ? 'bg-crimson' : 'bg-fg-faint'}`} aria-hidden />
                  <span className="flex-1 truncate">{h.summary}</span>
                  <span className="text-2xs text-fg-faint">{relTime(h.at)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </aside>
      <Rules open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
