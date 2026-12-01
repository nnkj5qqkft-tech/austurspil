import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { GAMES, gameById, gamePath, fmtMs } from '../games/registry';
import { GAME_GLYPHS, IconTrophy } from '../components/Icons';
import { Dialog, EmptyState, PageHeader, relTime, Stat } from '../components/ui';
import { clearHistory, useActiveProfile } from '../store/store';
import type { GameId } from '../lib/types';

const OUTCOME_DOT: Record<string, string> = { win: 'bg-silver', record: 'bg-crimson', loss: 'bg-crimson', tie: 'bg-fg-faint', complete: 'bg-steel', neutral: 'bg-fg-faint' };

export default function Records() {
  const p = useActiveProfile();
  const r = p.records;
  const [filter, setFilter] = useState<GameId | 'all'>('all');
  const [confirm, setConfirm] = useState(false);
  const history = useMemo(() => p.history.filter((h) => filter === 'all' || h.game === filter), [p.history, filter]);

  const cards: { id: GameId; stats: [string, string | number, string?][] }[] = [
    { id: 'red-baron', stats: [['Best distance', r.redBaron.bestDistance ? `${Math.floor(r.redBaron.bestDistance).toLocaleString()} m` : '—'], ['Most stars', r.redBaron.bestStars], ['Flights', r.redBaron.flights], ['Gates cleared', r.redBaron.totalCheckpoints]] },
    { id: 'plinko', stats: [['Best 10-ball', r.plinko.bestChallenge != null ? `${r.plinko.bestChallenge} pts` : '—'], ['Challenges', r.plinko.challenges], ['Balls dropped', r.plinko.drops], ['100-pt pockets', r.plinko.topPocketHits]] },
    { id: 'blackjack', stats: [['Wins', r.blackjack.wins], ['Losses', r.blackjack.losses], ['Pushes', r.blackjack.ties], ['Best run', r.blackjack.bestStreak]] },
    { id: 'holdem', stats: [['Practice', r.holdem.practice.total ? `${Math.round((r.holdem.practice.correct / r.holdem.practice.total) * 100)}%` : '—'], ['Challenge', r.holdem.challenge.total ? `${Math.round((r.holdem.challenge.correct / r.holdem.challenge.total) * 100)}%` : '—'], ['Best streak', Math.max(r.holdem.practice.best, r.holdem.challenge.best, r.holdem.showdown.best, ...r.holdem.academy.map((a) => a.best))], ['Showdowns', r.holdem.showdown.played]] },
    { id: 'ride-the-bus', stats: [['Rides completed', r.rideTheBus.completed], ['Runs', r.rideTheBus.runs], ['Best streak', r.rideTheBus.bestStreak], ['Furthest', r.rideTheBus.completed ? 'Finished' : r.rideTheBus.reached.slice(0, 4).reduce((m, n, i) => (n ? i + 1 : m), 0) ? `Round ${r.rideTheBus.reached.slice(0, 4).reduce((m, n, i) => (n ? i + 1 : m), 0)}` : '—']] },
    { id: 'reaction', stats: [['Best', r.reaction.best != null ? `${r.reaction.best} ms` : '—'], ['Best average', r.reaction.bestAverage != null ? `${r.reaction.bestAverage} ms` : '—'], ['Attempts', r.reaction.attempts]] },
    { id: 'probability', stats: [['Spins', r.probability.totalSpins.toLocaleString()], ['Sessions', r.probability.experiments]] },
    { id: 'memory', stats: (['easy', 'medium', 'hard'] as const).map((d) => [d[0].toUpperCase() + d.slice(1), r.memory[d].bestMoves != null ? `${r.memory[d].bestMoves} mv` : '—', r.memory[d].bestTimeMs ? fmtMs(r.memory[d].bestTimeMs!) : undefined]) },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader eyebrow={`${p.name} · personal`} title="Records" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ id, stats }) => {
          const g = gameById(id);
          const G = GAME_GLYPHS[id];
          return (
            <Link key={id} to={gamePath(id)} className={`panel group p-5 transition-colors hover:border-line/15 ${id === 'red-baron' ? 'sm:col-span-2 xl:col-span-1 xl:row-span-1' : ''}`}>
              <div className="mb-4 flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink-700 text-fg-muted group-hover:text-crimson"><G size={17} /></span>
                <span className="title-brand text-sm text-silver">{g.name}</span>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-2">
                {stats.map(([k, v, sub]) => <Stat key={k} label={k} value={v} sub={sub} />)}
              </div>
            </Link>
          );
        })}
      </div>

      <section className="mt-10" aria-labelledby="hist">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="hist" className="title-brand text-sm text-silver">History <span className="num ml-1 text-fg-faint">{history.length}</span></h2>
          <div className="flex flex-wrap items-center gap-1.5">
            <button className="chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button>
            {GAMES.map((g) => <button key={g.id} className="chip" aria-pressed={filter === g.id} onClick={() => setFilter(g.id)}>{g.short}</button>)}
            <button className="chip ml-1 hover:border-crimson/40 hover:text-crimson-fg disabled:opacity-40" disabled={p.history.length === 0} onClick={() => setConfirm(true)}>Clear</button>
          </div>
        </div>
        {history.length === 0 ? (
          <EmptyState icon={<IconTrophy size={28} />} title="No history yet" body={filter === 'all' ? 'Finish a flight, a hand, a series or a board and it will be logged here.' : 'Nothing logged for this game yet.'} action={<Link to={filter === 'all' ? '/' : gamePath(filter)} className="btn-ghost">{filter === 'all' ? 'Browse games' : `Play ${gameById(filter).name}`}</Link>} />
        ) : (
          <ol className="divide-y divide-line/[0.06] overflow-hidden rounded-2xl border border-line/[0.07] bg-ink-900/60">
            {history.slice(0, 100).map((h) => {
              const G = GAME_GLYPHS[h.game];
              return (
                <li key={h.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ink-800 text-fg-muted"><G size={16} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{h.summary}</div>
                    <div className="text-xs text-fg-faint">{gameById(h.game).name}</div>
                  </div>
                  {h.outcome === 'record' && <span className="hidden rounded-sm border border-crimson/50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-crimson-fg xs:inline">Record</span>}
                  <span className={`h-2 w-2 shrink-0 rounded-full ${OUTCOME_DOT[h.outcome ?? 'neutral']}`} aria-hidden />
                  <time className="w-16 shrink-0 text-right text-xs text-fg-faint" dateTime={new Date(h.at).toISOString()}>{relTime(h.at)}</time>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <Dialog open={confirm} onClose={() => setConfirm(false)} title="Clear history?">
        <p className="text-sm text-fg-muted">This removes all {p.history.length} logged plays for {p.name}. Personal records and unlocked themes are kept. This can&apos;t be undone.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setConfirm(false)} data-autofocus>Cancel</button>
          <button className="btn-danger" onClick={() => { clearHistory(); setConfirm(false); }}>Clear history</button>
        </div>
      </Dialog>
    </div>
  );
}
