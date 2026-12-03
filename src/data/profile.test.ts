import { describe, expect, it, beforeEach } from 'vitest';
import { applyGame, emptyProfile, hardestCampaign, loadProfile, recordCampaign, recordGame, ratingTitle } from './profile';

const mem: Record<string, string> = {};
beforeEach(() => {
  for (const k of Object.keys(mem)) delete mem[k];
  (globalThis as any).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => (mem[k] = v), removeItem: (k: string) => delete mem[k] };
});

describe('career profile', () => {
  it('climbs with wins against stronger players and records every game', () => {
    const p = emptyProfile();
    const up = applyGame(p, 1400, 'win', 'boss', 32);
    expect(up).toBeGreaterThan(25);
    applyGame(p, 900, 'loss', 'guard');
    applyGame(p, 1000, 'draw', 'event');
    expect(p.record).toEqual({ w: 1, l: 1, d: 1 });
    expect(p.byCategory.boss).toEqual({ w: 1, l: 0, d: 0 });
    expect(p.peak).toBeGreaterThanOrEqual(p.rating);
  });
  it('persists across journeys and counts a campaign only once', () => {
    recordGame(1200, 'win', 'guard');
    recordCampaign('knight', 'peacemaker-redeemed', 7);
    recordCampaign('knight', 'peacemaker-redeemed', 7);
    recordCampaign('legend', 'devourer-caged', 9);
    const p = loadProfile();
    expect(p.record.w).toBe(1);
    expect(p.campaigns.length).toBe(2);
    expect(hardestCampaign(p)?.id).toBe('legend');
  });
  it('gives a title for every rating band', () => {
    expect(ratingTitle(800)).toBe('Beginner');
    expect(ratingTitle(2750)).toBe('Super Grandmaster');
  });
});

describe('backup codes', () => {
  it('round-trips the profile, trophies and endings', async () => {
    const { exportBackup, importBackup } = await import('./profile');
    recordGame(1300, 'win', 'boss', 32);
    localStorage.setItem('gamb1t-trophies', JSON.stringify(['graduate']));
    const code = exportBackup();
    expect(code.startsWith('G1B-')).toBe(true);
    for (const k of Object.keys(mem)) delete mem[k];
    expect(importBackup('nonsense')).toBe(false);
    expect(importBackup(code)).toBe(true);
    expect(loadProfile().record.w).toBe(1);
    expect(JSON.parse(localStorage.getItem('gamb1t-trophies')!)).toEqual(['graduate']);
    expect(loadProfile().recent?.[0].delta).toBeGreaterThan(0);
  });
});

describe('move grades in the profile', () => {
  it('counts grades and reports accuracy once there are enough moves', async () => {
    const { applyGrades, accuracy, emptyProfile } = await import('./profile');
    const p = emptyProfile();
    applyGrades(p, ['best', 'good', 'blunder']);
    expect(accuracy(p)).toBeNull();
    applyGrades(p, ['best', 'best', 'brilliant', 'good', 'good', 'inaccuracy', 'best']);
    expect(p.moves).toMatchObject({ total: 10, best: 4, brilliant: 1, blunder: 1, inaccuracy: 1 });
    expect(accuracy(p)).toBe(80);
  });
});

describe('best win and streaks', () => {
  it('remembers the strongest opponent beaten and the longest streak', () => {
    const p = emptyProfile();
    applyGame(p, 1200, 'win', 'guard');
    applyGame(p, 1500, 'win', 'boss');
    applyGame(p, 1400, 'draw', 'elite');
    applyGame(p, 1100, 'win', 'guard');
    applyGame(p, 1800, 'loss', 'boss');
    expect(p.bestWin?.opponent).toBe(1500);
    expect(p.streak).toEqual({ best: 3, now: 0 });
  });
});
