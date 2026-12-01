export type GameId = 'red-baron' | 'blackjack' | 'reaction' | 'probability' | 'memory' | 'plinko' | 'ride-the-bus' | 'holdem';

export type ThemeId = 'onyx' | 'ember' | 'glacier' | 'aurora' | 'royal' | 'nocturne';

export type MemoryDifficulty = 'easy' | 'medium' | 'hard';

export interface Records {
  redBaron: { bestDistance: number; bestStars: number; flights: number; totalCheckpoints: number };
  blackjack: { wins: number; losses: number; ties: number; naturals: number; bestStreak: number; currentStreak: number };
  reaction: { best: number | null; bestAverage: number | null; attempts: number };
  probability: { totalSpins: number; experiments: number };
  plinko: { bestChallenge: number | null; challenges: number; drops: number; topPocketHits: number };
  /** reached[i]: runs that ended on round i+1 (0–3 = lost there), reached[4] = completed rides */
  holdem: HoldemRecords;
  rideTheBus: { runs: number; completed: number; currentStreak: number; bestStreak: number; reached: [number, number, number, number, number] };
  memory: Record<MemoryDifficulty, { bestMoves: number | null; bestTimeMs: number | null; completed: number }>;
}

/** Accuracy tally for one quiz type. */
export interface Accuracy { correct: number; total: number; streak: number; best: number }
export interface HoldemRound { mode: 'practice' | 'challenge' | 'academy' | 'showdown'; ok: boolean | null; text: string; at: number }
export interface HoldemRecords {
  practice: Accuracy;
  challenge: Accuracy;
  /** academy[level 0–2] */
  academy: [Accuracy, Accuracy, Accuracy];
  showdown: Accuracy & { played: number };
  /** Learn-mode categories the player has opened (0–9) */
  explored: number[];
  recent: HoldemRound[];
}

export interface HistoryEntry {
  id: string;
  game: GameId;
  at: number;
  /** Short human summary, e.g. "1,240 m · 6 stars" */
  summary: string;
  /** Primary numeric value for sorting/visuals */
  value?: number;
  outcome?: 'win' | 'loss' | 'tie' | 'complete' | 'record' | 'neutral';
}

export interface Profile {
  id: string;
  name: string;
  hue: number;
  createdAt: number;
  theme: ThemeId;
  unlockedThemes: ThemeId[];
  records: Records;
  history: HistoryEntry[];
  recent: { game: GameId; at: number }[];
}

export interface Settings {
  sound: boolean;
  volume: number; // 0..1
  reducedMotion: 'system' | 'on' | 'off';
  holdemLang: 'is' | 'en';
  holdemSpeed: 'slow' | 'normal' | 'fast' | 'instant';
}

export interface SaveData {
  version: 1;
  profiles: Profile[];
  activeProfileId: string | null;
  settings: Settings;
}
