import type { Records, ThemeId } from './types';

export interface ThemeDef {
  id: ThemeId;
  name: string;
  tagline: string;
  swatch: [string, string, string]; // accent, secondary, tertiary
  requirement: string;
  /** progress 0..1 toward unlock, derived from records */
  progress: (r: Records) => number;
  progressLabel: (r: Records) => string;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export const THEMES: ThemeDef[] = [
  {
    id: 'onyx',
    name: 'Austur',
    tagline: 'House colours. Crimson on charcoal.',
    swatch: ['#e3101c', '#dadde1', '#17171b'],
    requirement: 'Available from the start',
    progress: () => 1,
    progressLabel: () => 'Unlocked',
  },
  {
    id: 'ember',
    name: 'Eldfjall',
    tagline: 'Volcanic orange, lava-lit.',
    swatch: ['#ff6a1a', '#dadde1', '#17171b'],
    requirement: 'Fly 1,500 m in a single Red Baron flight',
    progress: (r) => clamp01(r.redBaron.bestDistance / 1500),
    progressLabel: (r) => `${Math.floor(r.redBaron.bestDistance).toLocaleString()} / 1,500 m`,
  },
  {
    id: 'glacier',
    name: 'Jökull',
    tagline: 'Glacier ice, cold precision.',
    swatch: ['#8ccdf0', '#dadde1', '#17171b'],
    requirement: 'React in under 250 ms',
    progress: (r) => (r.reaction.best == null ? 0 : r.reaction.best < 250 ? 1 : clamp01(250 / r.reaction.best)),
    progressLabel: (r) => (r.reaction.best == null ? 'No attempts yet' : `Best ${r.reaction.best} ms / 250 ms`),
  },
  {
    id: 'royal',
    name: 'Gull',
    tagline: 'Midnight-sun gold.',
    swatch: ['#deba5c', '#dadde1', '#17171b'],
    requirement: 'Win 10 hands of Blackjack',
    progress: (r) => clamp01(r.blackjack.wins / 10),
    progressLabel: (r) => `${Math.min(r.blackjack.wins, 10)} / 10 wins`,
  },
  {
    id: 'aurora',
    name: 'Norðurljós',
    tagline: 'Northern-lights green.',
    swatch: ['#26d678', '#dadde1', '#17171b'],
    requirement: 'Clear Memory on Hard',
    progress: (r) => (r.memory.hard.completed > 0 ? 1 : clamp01((r.memory.easy.completed > 0 ? 0.33 : 0) + (r.memory.medium.completed > 0 ? 0.33 : 0))),
    progressLabel: (r) => (r.memory.hard.completed > 0 ? 'Cleared' : `Easy ${r.memory.easy.completed ? '✓' : '—'} · Medium ${r.memory.medium.completed ? '✓' : '—'} · Hard —`),
  },
  {
    id: 'nocturne',
    name: 'Miðnætti',
    tagline: 'Midnight rose.',
    swatch: ['#e23c8c', '#dadde1', '#17171b'],
    requirement: 'Run 500 spins in the Probability Lab',
    progress: (r) => clamp01(r.probability.totalSpins / 500),
    progressLabel: (r) => `${Math.min(r.probability.totalSpins, 500)} / 500 spins`,
  },
];

export const themeById = (id: ThemeId) => THEMES.find((t) => t.id === id) ?? THEMES[0];

/** Pure: which themes a set of records has earned. */
export function earnedThemes(r: Records): ThemeId[] {
  return THEMES.filter((t) => t.progress(r) >= 1).map((t) => t.id);
}
