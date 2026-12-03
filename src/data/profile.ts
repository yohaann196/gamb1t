/**
 * The player's career profile, shared by every journey and special event on
 * this device. The goal of GAMB1T is to climb your career rating: every rated
 * game (story battles, Witty, the Colosseum, special events) moves it.
 */
import { DIFFICULTIES, eloExpected } from '../adventure/state';

export type GameCategory = 'guard' | 'boss' | 'witty' | 'elite' | 'duel' | 'event' | 'other';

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
  return delta;
}

/** Record a rated game in the career profile (and save it). */
export function recordGame(opponent: number, result: 'win' | 'loss' | 'draw', category: GameCategory, k = 20) {
  const p = loadProfile();
  const d = applyGame(p, opponent, result, category, k);
  store(p);
  return d;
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

/** A rating title for the profile header. */
export function ratingTitle(r: number) {
  return r >= 2700 ? 'Super Grandmaster' : r >= 2500 ? 'Grandmaster' : r >= 2300 ? 'International Master' : r >= 2000 ? 'Candidate Master' : r >= 1800 ? 'Expert' : r >= 1500 ? 'Club Player' : r >= 1200 ? 'Improver' : 'Beginner';
}
