import { migrateAdventure, type AdventureState } from '../adventure/state';

const KEY = 'gamb1t.adventure.v1';

export interface SaveMeta {
  slot: string;
  date: number;
  rating: number;
  shards: number;
  region: string;
}

function safeGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function safeSet(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
    return true;
  } catch {
    return false;
  }
}

export function listSaves(): SaveMeta[] {
  try {
    return JSON.parse(safeGet(KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function saveGame(s: AdventureState, slot = 'auto', region = ''): boolean {
  const meta: SaveMeta = { slot, date: Date.now(), rating: s.rating, shards: s.shards.length, region };
  const ok = safeSet(`${KEY}.${slot}`, JSON.stringify(s));
  if (!ok) return false;
  const all = listSaves().filter((m) => m.slot !== slot);
  all.unshift(meta);
  safeSet(KEY, JSON.stringify(all.slice(0, 10)));
  return true;
}

export function loadGame(slot = 'auto'): AdventureState | null {
  const raw = safeGet(`${KEY}.${slot}`);
  if (!raw) return null;
  try {
    return migrateAdventure(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function deleteSave(slot: string) {
  try {
    localStorage.removeItem(`${KEY}.${slot}`);
  } catch {
    /* ignore */
  }
  safeSet(KEY, JSON.stringify(listSaves().filter((m) => m.slot !== slot)));
}

const SETTINGS_KEY = 'gamb1t.settings';
export interface Settings {
  quality: 'low' | 'medium' | 'high';
  clashes: 'all' | 'big' | 'off';
  sensitivity: number;
  invertY: boolean;
  music: number;
  sfx: number;
  ink: boolean;
  cutscenes: 'all' | 'short' | 'off';
  showCoords: boolean;
  reduceMotion: boolean;
  /** grade the player's moves (!! to ??) during battles */
  moveGrades?: boolean;
  /** queue a move while the opponent thinks (default on) */
  premoves?: boolean;
  /** Gotham's stream chat reacting to funny moments */
  chat: boolean;
}
export const DEFAULT_SETTINGS: Settings = { quality: 'high', clashes: 'all', sensitivity: 1, invertY: false, music: 0.5, sfx: 0.7, ink: true, cutscenes: 'all', showCoords: false, reduceMotion: false, chat: true };

export function loadSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(safeGet(SETTINGS_KEY) ?? '{}') };
  } catch {
    return DEFAULT_SETTINGS;
  }
}
export function storeSettings(s: Settings) {
  safeSet(SETTINGS_KEY, JSON.stringify(s));
}
