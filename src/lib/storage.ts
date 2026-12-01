import type { Profile, Records, SaveData, Settings, ThemeId } from './types';

/** Minimal key/value interface so the persistence layer can be tested without a browser. */
export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_KEY = 'onyx.save.v1';

export const defaultSettings = (): Settings => ({ sound: true, volume: 0.6, reducedMotion: 'system', holdemLang: 'is', holdemSpeed: 'normal' });
const acc = () => ({ correct: 0, total: 0, streak: 0, best: 0 });

export const emptyRecords = (): Records => ({
  redBaron: { bestDistance: 0, bestStars: 0, flights: 0, totalCheckpoints: 0 },
  blackjack: { wins: 0, losses: 0, ties: 0, naturals: 0, bestStreak: 0, currentStreak: 0 },
  reaction: { best: null, bestAverage: null, attempts: 0 },
  probability: { totalSpins: 0, experiments: 0 },
  plinko: { bestChallenge: null, challenges: 0, drops: 0, topPocketHits: 0 },
  holdem: { practice: acc(), challenge: acc(), academy: [acc(), acc(), acc()], showdown: { ...acc(), played: 0 }, explored: [], recent: [] },
  rideTheBus: { runs: 0, completed: 0, currentStreak: 0, bestStreak: 0, reached: [0, 0, 0, 0, 0] },
  memory: {
    easy: { bestMoves: null, bestTimeMs: null, completed: 0 },
    medium: { bestMoves: null, bestTimeMs: null, completed: 0 },
    hard: { bestMoves: null, bestTimeMs: null, completed: 0 },
  },
});

export const uid = () =>
  (globalThis.crypto && 'randomUUID' in globalThis.crypto)
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function createProfile(name: string, hue = Math.floor(Math.random() * 360)): Profile {
  return {
    id: uid(),
    name: name.trim(),
    hue,
    createdAt: Date.now(),
    theme: 'onyx',
    unlockedThemes: ['onyx'],
    records: emptyRecords(),
    history: [],
    recent: [],
  };
}

export const defaultSave = (): SaveData => {
  const p = createProfile('Player One', 348);
  return { version: 1, profiles: [p], activeProfileId: p.id, settings: defaultSettings() };
};

const THEMES: ThemeId[] = ['onyx', 'ember', 'glacier', 'aurora', 'royal', 'nocturne'];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Merge a possibly-partial records object over defaults so older saves gain new fields. */
function hydrateRecords(raw: unknown): Records {
  const base = emptyRecords();
  if (!isObj(raw)) return base;
  const out = base as unknown as Record<string, Record<string, unknown>>;
  for (const k of Object.keys(base)) {
    const src = raw[k];
    if (!isObj(src)) continue;
    if (k === 'memory') {
      for (const d of ['easy', 'medium', 'hard'] as const) {
        if (isObj(src[d])) Object.assign((out.memory as Record<string, unknown>)[d] as object, src[d]);
      }
    } else {
      Object.assign(out[k], src);
    }
  }
  return base;
}

function hydrateProfile(raw: unknown): Profile | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;
  const unlocked = Array.isArray(raw.unlockedThemes)
    ? (raw.unlockedThemes.filter((t) => THEMES.includes(t as ThemeId)) as ThemeId[])
    : [];
  if (!unlocked.includes('onyx')) unlocked.unshift('onyx');
  const theme = THEMES.includes(raw.theme as ThemeId) && unlocked.includes(raw.theme as ThemeId) ? (raw.theme as ThemeId) : 'onyx';
  return {
    id: raw.id,
    name: raw.name.slice(0, 16),
    hue: typeof raw.hue === 'number' ? raw.hue : 0,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    theme,
    unlockedThemes: unlocked,
    records: hydrateRecords(raw.records),
    history: Array.isArray(raw.history) ? (raw.history as Profile['history']).slice(0, 200) : [],
    recent: Array.isArray(raw.recent) ? (raw.recent as Profile['recent']).slice(0, 8) : [],
  };
}

export type LoadResult = { data: SaveData; status: 'fresh' | 'loaded' | 'recovered'; error?: string };

/** Parse + validate a save blob. Never throws: corrupted data yields a fresh save and an error message. */
export function parseSave(json: string | null): LoadResult {
  if (json == null) return { data: defaultSave(), status: 'fresh' };
  try {
    const raw = JSON.parse(json) as unknown;
    if (!isObj(raw) || raw.version !== 1 || !Array.isArray(raw.profiles)) throw new Error('Unrecognised save format');
    const profiles = raw.profiles.map(hydrateProfile).filter((p): p is Profile => p !== null);
    const settings = { ...defaultSettings(), ...(isObj(raw.settings) ? raw.settings : {}) } as Settings;
    settings.volume = Math.min(1, Math.max(0, Number(settings.volume) || 0));
    if (!['system', 'on', 'off'].includes(settings.reducedMotion)) settings.reducedMotion = 'system';
    settings.sound = Boolean(settings.sound);
    if (!['is', 'en'].includes(settings.holdemLang)) settings.holdemLang = 'is';
    if (!['slow', 'normal', 'fast', 'instant'].includes(settings.holdemSpeed)) settings.holdemSpeed = 'normal';
    if (profiles.length === 0) {
      const d = defaultSave();
      return { data: { ...d, settings }, status: 'loaded' };
    }
    const active = profiles.some((p) => p.id === raw.activeProfileId) ? (raw.activeProfileId as string) : profiles[0].id;
    return { data: { version: 1, profiles, activeProfileId: active, settings }, status: 'loaded' };
  } catch (e) {
    return { data: defaultSave(), status: 'recovered', error: e instanceof Error ? e.message : String(e) };
  }
}

export function loadSave(kv: KV | null): LoadResult {
  if (!kv) return { data: defaultSave(), status: 'recovered', error: 'Local storage is unavailable — progress will not be saved.' };
  let json: string | null = null;
  try {
    json = kv.getItem(STORAGE_KEY);
  } catch {
    return { data: defaultSave(), status: 'recovered', error: 'Local storage is blocked — progress will not be saved.' };
  }
  const res = parseSave(json);
  if (res.status === 'recovered') {
    // keep a copy of the unreadable blob so nothing is silently destroyed
    try { if (json) kv.setItem(`${STORAGE_KEY}.corrupt`, json); } catch { /* ignore */ }
  }
  return res;
}

export function writeSave(kv: KV | null, data: SaveData): string | null {
  if (!kv) return 'Local storage is unavailable.';
  try {
    kv.setItem(STORAGE_KEY, JSON.stringify(data));
    return null;
  } catch (e) {
    return e instanceof Error && e.name === 'QuotaExceededError' ? 'Storage is full — older history could not be saved.' : 'Could not save progress.';
  }
}

export function browserKV(): KV | null {
  try {
    const k = '__onyx_probe__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return window.localStorage;
  } catch {
    return null;
  }
}
