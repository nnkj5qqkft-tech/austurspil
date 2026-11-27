import { useSyncExternalStore } from 'react';
import { browserKV, createProfile, defaultSave, loadSave, uid, writeSave, type KV } from '../lib/storage';
import { earnedThemes, themeById } from '../lib/themes';
import type { GameId, HistoryEntry, Profile, Records, SaveData, Settings, ThemeId } from '../lib/types';
import { configureSound, play } from '../lib/sound';

export interface Toast { id: string; title: string; body?: string; tone: 'unlock' | 'error' | 'info' }

interface State {
  save: SaveData;
  loadError: string | null;
  saveError: string | null;
  toasts: Toast[];
}

let kv: KV | null = null;
let state: State;
const listeners = new Set<() => void>();

function init(): State {
  kv = typeof window !== 'undefined' ? browserKV() : null;
  const res = loadSave(kv);
  configureSound({ enabled: res.data.settings.sound, volume: res.data.settings.volume });
  return {
    save: res.data,
    loadError: res.status === 'recovered' ? res.error ?? 'Saved data could not be read.' : null,
    saveError: null,
    toasts: [],
  };
}
state = init();

function set(next: Partial<State>, persist = true) {
  state = { ...state, ...next };
  if (persist && next.save) {
    const err = writeSave(kv, next.save);
    if (err !== state.saveError) state = { ...state, saveError: err };
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
const getSnapshot = () => state;

export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => sel(getSnapshot()));
}

export const selectActive = (s: State): Profile =>
  s.save.profiles.find((p) => p.id === s.save.activeProfileId) ?? s.save.profiles[0];

export function useActiveProfile() { return useStore(selectActive); }
export function useSettings() { return useStore((s) => s.save.settings); }

function mapActive(fn: (p: Profile) => Profile) {
  const active = selectActive(state);
  const profiles = state.save.profiles.map((p) => (p.id === active.id ? fn(p) : p));
  set({ save: { ...state.save, profiles } });
}

export function pushToast(t: Omit<Toast, 'id'>) {
  const toast = { ...t, id: uid() };
  set({ toasts: [...state.toasts, toast] }, false);
  setTimeout(() => dismissToast(toast.id), 4800);
}
export function dismissToast(id: string) {
  set({ toasts: state.toasts.filter((t) => t.id !== id) }, false);
}

/** Mark a game as opened (for "recently played"). */
export function touchRecent(game: GameId) {
  mapActive((p) => ({ ...p, recent: [{ game, at: Date.now() }, ...p.recent.filter((r) => r.game !== game)].slice(0, 8) }));
}

/**
 * Record a finished play: update records, append history, check theme unlocks.
 * Records are non-spendable personal bests only.
 */
export function recordPlay(game: GameId, entry: Omit<HistoryEntry, 'id' | 'at' | 'game'>, update: (r: Records) => Records) {
  let unlocked: ThemeId[] = [];
  mapActive((p) => {
    const records = update(structuredClone(p.records));
    const earned = earnedThemes(records);
    unlocked = earned.filter((t) => !p.unlockedThemes.includes(t));
    const history = [{ ...entry, id: uid(), at: Date.now(), game }, ...p.history].slice(0, 200);
    const recent = [{ game, at: Date.now() }, ...p.recent.filter((r) => r.game !== game)].slice(0, 8);
    return { ...p, records, history, recent, unlockedThemes: [...p.unlockedThemes, ...unlocked] };
  });
  if (unlocked.length) {
    play('unlock');
    unlocked.forEach((t) => pushToast({ tone: 'unlock', title: `Theme unlocked: ${themeById(t).name}`, body: 'Apply it from the Themes page.' }));
  }
}

/** Update personal records without adding a history entry (e.g. mid-series bests). */
export function updateRecords(update: (r: Records) => Records) {
  let unlocked: ThemeId[] = [];
  mapActive((p) => {
    const records = update(structuredClone(p.records));
    unlocked = earnedThemes(records).filter((t) => !p.unlockedThemes.includes(t));
    return { ...p, records, unlockedThemes: [...p.unlockedThemes, ...unlocked] };
  });
  if (unlocked.length) {
    play('unlock');
    unlocked.forEach((t) => pushToast({ tone: 'unlock', title: `Theme unlocked: ${themeById(t).name}`, body: 'Apply it from the Themes page.' }));
  }
}

export function setTheme(theme: ThemeId) {
  mapActive((p) => (p.unlockedThemes.includes(theme) ? { ...p, theme } : p));
}

export function updateSettings(patch: Partial<Settings>) {
  const settings = { ...state.save.settings, ...patch };
  configureSound({ enabled: settings.sound, volume: settings.volume });
  set({ save: { ...state.save, settings } });
}

export function validateName(name: string, excludeId?: string): string | null {
  const n = name.trim();
  if (n.length === 0) return 'Enter a name.';
  if (n.length > 16) return 'Keep it to 16 characters.';
  if (state.save.profiles.some((p) => p.id !== excludeId && p.name.toLowerCase() === n.toLowerCase())) return 'That name is taken.';
  return null;
}

export const MAX_PROFILES = 6;

export function addProfile(name: string): string | null {
  const err = validateName(name);
  if (err) return err;
  if (state.save.profiles.length >= MAX_PROFILES) return `Up to ${MAX_PROFILES} players per device.`;
  const p = createProfile(name);
  set({ save: { ...state.save, profiles: [...state.save.profiles, p], activeProfileId: p.id } });
  return null;
}

export function switchProfile(id: string) {
  if (state.save.profiles.some((p) => p.id === id)) set({ save: { ...state.save, activeProfileId: id } });
}

export function renameProfile(id: string, name: string): string | null {
  const err = validateName(name, id);
  if (err) return err;
  set({ save: { ...state.save, profiles: state.save.profiles.map((p) => (p.id === id ? { ...p, name: name.trim() } : p)) } });
  return null;
}

export function deleteProfile(id: string) {
  const profiles = state.save.profiles.filter((p) => p.id !== id);
  if (profiles.length === 0) {
    const fresh = defaultSave();
    set({ save: { ...state.save, profiles: fresh.profiles, activeProfileId: fresh.activeProfileId } });
    return;
  }
  const activeProfileId = state.save.activeProfileId === id ? profiles[0].id : state.save.activeProfileId;
  set({ save: { ...state.save, profiles, activeProfileId } });
}

export function clearHistory() {
  mapActive((p) => ({ ...p, history: [] }));
}

export function resetEverything() {
  const fresh = defaultSave();
  fresh.settings = state.save.settings;
  set({ save: fresh, loadError: null });
}

export function dismissLoadError() { set({ loadError: null }, false); }
