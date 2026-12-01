import type { GameState } from './types';
import { SAVE_VERSION } from './game';

const KEY = 'gamb1t.saves.v1';

export interface SaveMeta {
  slot: string;
  date: number;
  turn: number;
  legendId: string;
  rating: number;
  regions: number;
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

export function saveGame(s: GameState, slot = 'auto'): boolean {
  const p = s.factions.find((f) => f.id === s.playerId)!;
  const meta: SaveMeta = {
    slot,
    date: Date.now(),
    turn: s.turn,
    legendId: p.legendId,
    rating: p.rating,
    regions: s.regions.filter((r) => r.owner === p.id).length,
  };
  const ok = safeSet(`${KEY}.${slot}`, JSON.stringify(s));
  if (!ok) return false;
  const all = listSaves().filter((m) => m.slot !== slot);
  all.unshift(meta);
  safeSet(KEY, JSON.stringify(all.slice(0, 10)));
  return true;
}

export function loadGame(slot = 'auto'): GameState | null {
  const raw = safeGet(`${KEY}.${slot}`);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as GameState;
    if (s.version !== SAVE_VERSION) return null;
    s.pending ??= [];
    s.dialogueSeen ??= [];
    return s;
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
  music: number;
  sfx: number;
  ink: boolean;
  cutscenes: 'all' | 'short' | 'off';
  showCoords: boolean;
  reduceMotion: boolean;
}
export const DEFAULT_SETTINGS: Settings = { quality: 'high', music: 0.5, sfx: 0.7, ink: true, cutscenes: 'all', showCoords: false, reduceMotion: false };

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
