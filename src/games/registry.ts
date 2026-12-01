import type { GameId, Records } from '../lib/types';

export type Category = 'arcade' | 'cards' | 'skill' | 'experiment' | 'puzzle';

export const CATEGORIES: { id: Category | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'cards', label: 'Cards' },
  { id: 'skill', label: 'Skill' },
  { id: 'puzzle', label: 'Puzzle' },
  { id: 'experiment', label: 'Experiments' },
];

export interface GameMeta {
  id: GameId;
  name: string;
  short: string;
  tagline: string;
  description: string;
  category: Category;
  keywords: string[];
  session: string; // typical session length
  bestLabel: (r: Records) => string | null;
}

const fmtMs = (ms: number) => (ms >= 60000 ? `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}` : `${(ms / 1000).toFixed(1)}s`);

export const GAMES: GameMeta[] = [
  {
    id: 'red-baron',
    name: 'Red Baron',
    short: 'Baron',
    tagline: 'Thread the twilight.',
    description: 'Pilot a crimson biplane through cloud banks and checkpoint gates. Collect stars, keep the tank topped up, and push your longest flight.',
    category: 'arcade',
    keywords: ['plane', 'fly', 'flight', 'arcade', 'stars', 'biplane'],
    session: '1–4 min',
    bestLabel: (r) => (r.redBaron.bestDistance > 0 ? `${Math.floor(r.redBaron.bestDistance).toLocaleString()} m` : null),
  },
  {
    id: 'plinko',
    name: 'Plinko',
    short: 'Plinko',
    tagline: 'Silver pegs, one crimson ball.',
    description: 'Line up your drop, let real physics take it through twelve rows of silver pegs, and chase a ten-ball personal best.',
    category: 'arcade',
    keywords: ['plinko', 'pegs', 'ball', 'drop', 'physics', 'arcade', 'pachinko'],
    session: '1–2 min',
    bestLabel: (r) => (r.plinko.bestChallenge != null ? `${r.plinko.bestChallenge} pts` : null),
  },
  {
    id: 'blackjack',
    name: 'Blackjack',
    short: 'Blackjack',
    tagline: 'Twenty-one, pure strategy.',
    description: 'A single shuffled deck, a dealer who stands on all 17s, and nothing at stake but your record.',
    category: 'cards',
    keywords: ['cards', '21', 'twenty-one', 'dealer', 'strategy'],
    session: '30 s / hand',
    bestLabel: (r) => (r.blackjack.wins + r.blackjack.losses + r.blackjack.ties > 0 ? `${r.blackjack.wins}W · ${r.blackjack.losses}L · ${r.blackjack.ties}T` : null),
  },
  {
    id: 'holdem',
    name: 'Texas Hold’em',
    short: 'Hold’em',
    tagline: 'Read the board. Name the winner.',
    description: 'Learn poker hands the free way: practise naming your best hand street by street, call who wins, study the rankings, and run multi-player showdowns. In Icelandic or English.',
    category: 'cards',
    keywords: ['poker', 'holdem', 'hold em', 'texas', 'hands', 'flush', 'straight', 'learn', 'póker'],
    session: '2–10 min',
    bestLabel: (r) => {
      const h = r.holdem;
      const t = h.practice.total + h.challenge.total + h.showdown.total + h.academy.reduce((s, a) => s + a.total, 0);
      const c = h.practice.correct + h.challenge.correct + h.showdown.correct + h.academy.reduce((s, a) => s + a.correct, 0);
      return t > 0 ? `${Math.round((c / t) * 100)}% accuracy · ${t} answers` : null;
    },
  },
  {
    id: 'ride-the-bus',
    name: 'Ride the Bus',
    short: 'The Bus',
    tagline: 'Four calls. No misses.',
    description: 'Red or black, higher or lower, inside or outside, then the suit. Call four cards in a row from a fresh deck to finish the ride.',
    category: 'cards',
    keywords: ['ride the bus', 'bus', 'cards', 'higher', 'lower', 'red', 'black', 'suit', 'prediction'],
    session: '30 s / ride',
    bestLabel: (r) => (r.rideTheBus.runs > 0 ? `${r.rideTheBus.completed} ride${r.rideTheBus.completed === 1 ? '' : 's'} · streak ${r.rideTheBus.bestStreak}` : null),
  },
  {
    id: 'reaction',
    name: 'Reaction',
    short: 'Reaction',
    tagline: 'Wait for it.',
    description: 'Randomised delays, false-start detection and millisecond timing. Five-shot series for a true average.',
    category: 'skill',
    keywords: ['reflex', 'timing', 'speed', 'ms', 'reaction'],
    session: '20 s',
    bestLabel: (r) => (r.reaction.best != null ? `${r.reaction.best} ms` : null),
  },
  {
    id: 'probability',
    name: 'Probability Lab',
    short: 'Lab',
    tagline: 'Predict, then observe.',
    description: 'Shape a colour spinner, run hundreds of trials, and watch observed frequencies converge on the maths.',
    category: 'experiment',
    keywords: ['spinner', 'odds', 'chance', 'statistics', 'chart', 'probability', 'experiment'],
    session: 'Open-ended',
    bestLabel: (r) => (r.probability.totalSpins > 0 ? `${r.probability.totalSpins.toLocaleString()} spins` : null),
  },
  {
    id: 'memory',
    name: 'Memory',
    short: 'Memory',
    tagline: 'Twelve sigils. One good memory.',
    description: 'Match original sigil pairs across three board sizes, with a move counter and an optional clock.',
    category: 'puzzle',
    keywords: ['cards', 'match', 'pairs', 'concentration', 'puzzle', 'memory'],
    session: '1–3 min',
    bestLabel: (r) => {
      const d = (['hard', 'medium', 'easy'] as const).find((k) => r.memory[k].bestMoves != null);
      if (!d) return null;
      const m = r.memory[d];
      return `${d[0].toUpperCase()}${d.slice(1)} · ${m.bestMoves} moves${m.bestTimeMs ? ` · ${fmtMs(m.bestTimeMs)}` : ''}`;
    },
  },
];

export const gameById = (id: GameId) => GAMES.find((g) => g.id === id)!;
export const gamePath = (id: GameId) => `/play/${id}`;
export { fmtMs };
