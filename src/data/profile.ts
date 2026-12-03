/**
 * The player's career profile, shared by every journey and special event on
 * this device. The goal of GAMB1T is to climb your career rating: every rated
 * game (story battles, Witty, the Colosseum, special events) moves it.
 */
import { DIFFICULTIES, eloExpected } from '../adventure/state';

export type GameCategory = 'guard' | 'boss' | 'witty' | 'elite' | 'duel' | 'event' | 'match' | 'other';

export interface EventRecord {
  id: string;
  side: string;
  level: string;
  result: 'win' | 'loss' | 'draw';
  rating: number;
  at: number;
}

export interface CampaignRecord {
  difficulty: string;
  ending: string;
  at: number;
  /** the journey's seed, so one journey is only counted once */
  seed?: number;
}

export interface Profile {
  rating: number;
  peak: number;
  history: { at: number; r: number }[];
  record: { w: number; l: number; d: number };
  byCategory: Partial<Record<GameCategory, { w: number; l: number; d: number }>>;
  campaigns: CampaignRecord[];
  events: EventRecord[];
  /** the most recent rated games, newest last */
  recent?: { at: number; category: GameCategory; opponent: number; result: 'win' | 'loss' | 'draw'; delta: number }[];
  /** the strongest opponent ever beaten */
  bestWin?: { opponent: number; category: GameCategory; at: number };
  /** the longest run of wins, and the current one */
  streak?: { best: number; now: number };
  /** how the player's moves were graded across all rated games */
  moves?: { total: number; best: number; brilliant: number; inaccuracy: number; mistake: number; blunder: number };
  created: number;
}

const KEY = 'gamb1t-profile';
const START = 1000;

export function emptyProfile(): Profile {
  return { rating: START, peak: START, history: [{ at: Date.now(), r: START }], record: { w: 0, l: 0, d: 0 }, byCategory: {}, campaigns: [], events: [], created: Date.now() };
}

export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...emptyProfile(), ...JSON.parse(raw) };
  } catch {
    /* private mode */
  }
  return emptyProfile();
}

/** Placement: until you have played a rated game, your career rating is whatever you say you are. */
export function placeProfile(rating: number) {
  const p = loadProfile();
  if (p.record.w + p.record.l + p.record.d > 0) return false;
  const r = Math.max(100, Math.round(rating));
  p.rating = r;
  p.peak = r;
  p.history = [{ at: Date.now(), r }];
  store(p);
  return true;
}

function store(p: Profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* private mode: the profile lives for this session only */
  }
}

/** Elo update for one game against a rated opponent; returns the change. */
export function applyGame(p: Profile, opponent: number, result: 'win' | 'loss' | 'draw', category: GameCategory, k = 20): number {
  const score = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
  const delta = Math.round(k * (score - eloExpected(p.rating, opponent)));
  p.rating = Math.max(100, p.rating + delta);
  p.peak = Math.max(p.peak, p.rating);
  p.history.push({ at: Date.now(), r: p.rating });
  if (p.history.length > 200) p.history.splice(0, p.history.length - 200);
  const key = result === 'win' ? 'w' : result === 'loss' ? 'l' : 'd';
  p.record[key]++;
  const c = (p.byCategory[category] ??= { w: 0, l: 0, d: 0 });
  c[key]++;
  if (result === 'win' && opponent > (p.bestWin?.opponent ?? 0)) p.bestWin = { opponent: Math.round(opponent), category, at: Date.now() };
  const st = (p.streak ??= { best: 0, now: 0 });
  st.now = result === 'win' ? st.now + 1 : result === 'draw' ? st.now : 0;
  st.best = Math.max(st.best, st.now);
  (p.recent ??= []).push({ at: Date.now(), category, opponent: Math.round(opponent), result, delta });
  if (p.recent.length > 30) p.recent.splice(0, p.recent.length - 30);
  return delta;
}

/** Record a rated game in the career profile (and save it). */
export function recordGame(opponent: number, result: 'win' | 'loss' | 'draw', category: GameCategory, k = 20) {
  const p = loadProfile();
  const d = applyGame(p, opponent, result, category, k);
  store(p);
  return d;
}

type Grade = 'brilliant' | 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

/** Fold one game's move grades into the profile's move stats. */
export function applyGrades(p: Profile, grades: Grade[]) {
  const m = (p.moves ??= { total: 0, best: 0, brilliant: 0, inaccuracy: 0, mistake: 0, blunder: 0 });
  for (const g of grades) {
    m.total++;
    if (g !== 'good') m[g]++;
  }
}

/** Accuracy: the share of graded moves that were not inaccuracies, mistakes or blunders. */
export function accuracy(p: Profile): number | null {
  const m = p.moves;
  if (!m || m.total < 10) return null;
  return Math.round(((m.total - m.inaccuracy - m.mistake - m.blunder) / m.total) * 100);
}

export function recordGrades(grades: Grade[]) {
  if (!grades.length) return;
  const p = loadProfile();
  applyGrades(p, grades);
  store(p);
}

export function recordCampaign(difficulty: string, ending: string, seed?: number) {
  const p = loadProfile();
  if (seed !== undefined && p.campaigns.some((c) => c.seed === seed)) return;
  p.campaigns.push({ difficulty, ending, at: Date.now(), seed });
  store(p);
}

export function recordEvent(e: Omit<EventRecord, 'at'>) {
  const p = loadProfile();
  p.events.push({ ...e, at: Date.now() });
  store(p);
}

/** The hardest difficulty a campaign was finished on, or null. */
export function hardestCampaign(p: Profile) {
  let best = -1;
  for (const c of p.campaigns) best = Math.max(best, DIFFICULTIES.findIndex((d) => d.id === c.difficulty));
  return best >= 0 ? DIFFICULTIES[best] : null;
}

export const CATEGORY_LABEL: Record<GameCategory, string> = {
  guard: 'Throne guard',
  boss: 'Boss',
  witty: 'Witty Alien',
  elite: 'Warrior',
  duel: 'Rival duel',
  event: 'Special event',
  match: 'Rated match',
  other: 'Battle',
};

/** A rating title for the profile header. */
export function ratingTitle(r: number) {
  return r >= 2700 ? 'Super Grandmaster' : r >= 2500 ? 'Grandmaster' : r >= 2300 ? 'International Master' : r >= 2000 ? 'Candidate Master' : r >= 1800 ? 'Expert' : r >= 1500 ? 'Club Player' : r >= 1200 ? 'Improver' : 'Beginner';
}

// ---------------------------------------------------------------- backup (there is no server: progress lives in this browser)

const BACKUP_KEYS = ['gamb1t-profile', 'gamb1t-trophies', 'gamb1t-endings', 'gamb1t-wardrobe', 'gamb1t-events'];

/** Everything career-wide (profile, trophies, endings) as one portable code. */
export function exportBackup(): string {
  const data: Record<string, string> = {};
  for (const k of BACKUP_KEYS) {
    try {
      const v = localStorage.getItem(k);
      if (v !== null) data[k] = v;
    } catch {
      /* ignore */
    }
  }
  const json = JSON.stringify({ v: 1, data });
  return 'G1B-' + btoa(unescape(encodeURIComponent(json)));
}

/** Restore a backup code; returns false if it is not a valid GAMB1T backup. */
export function importBackup(code: string): boolean {
  try {
    const raw = code.trim().replace(/^G1B-/, '');
    const parsed = JSON.parse(decodeURIComponent(escape(atob(raw))));
    if (parsed?.v !== 1 || typeof parsed.data !== 'object') return false;
    for (const [k, v] of Object.entries(parsed.data)) {
      if (!BACKUP_KEYS.includes(k) || typeof v !== 'string') continue;
      JSON.parse(v);
      localStorage.setItem(k, v);
    }
    return true;
  } catch {
    return false;
  }
}
