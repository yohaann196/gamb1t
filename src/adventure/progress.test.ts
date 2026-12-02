import { describe, expect, it } from 'vitest';
import { migrateAdventure, newAdventure, SAVE_VERSION, updateRating } from './state';
import { COSMETICS, isUnlocked, unlockedBetween, BOARD_SKINS, PIECE_SKINS, OUTFITS, FONT_SKINS } from '../data/cosmetics';
import { GLADIATORS, GUARDS, GRUDGES, grudgeLine } from './story';
import { LEGEND_BY_ID } from '../data/legends';
import { REGIONS } from './world';

describe('progression', () => {
  it('migrates older saves instead of discarding them', () => {
    const s: any = newAdventure({ rating: 1200, difficulty: 'lord', seed: 3 });
    delete s.guards;
    delete s.arenaRank;
    delete s.peakRating;
    delete s.rewards;
    delete s.cosmetics;
    s.version = 5;
    const m = migrateAdventure(JSON.parse(JSON.stringify(s)))!;
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.guards).toEqual([]);
    expect(m.arenaRank).toBe(0);
    expect(m.peakRating).toBe(1200);
    expect(m.cosmetics.board).toBe('board-classic');
    expect(migrateAdventure({ version: 2 })).toBeNull();
  });

  it('peak rating only goes up, and unlocks cosmetics on the way', () => {
    const s = newAdventure({ rating: 1000, difficulty: 'knight', seed: 1 });
    updateRating(s, 2400, 1, 400);
    const peak = s.peakRating;
    expect(peak).toBeGreaterThan(1000);
    updateRating(s, 400, 0, 400);
    expect(s.peakRating).toBe(peak);
    const fresh = unlockedBetween(1000, 1500);
    expect(fresh.map((c) => c.id)).toContain('board-tourney');
    expect(fresh.every((c) => !c.arena)).toBe(true);
  });

  it('every cosmetic has a renderable definition and a way to unlock it', () => {
    for (const c of COSMETICS) {
      if (c.slot === 'board') expect(BOARD_SKINS[c.id], c.id).toBeTruthy();
      if (c.slot === 'pieces') expect(PIECE_SKINS[c.id], c.id).toBeTruthy();
      if (c.slot === 'outfit') expect(OUTFITS[c.id], c.id).toBeTruthy();
      if (c.slot === 'font') expect(FONT_SKINS[c.id], c.id).toBeTruthy();
      expect(c.arena || c.rating !== undefined, c.id).toBe(true);
      expect(isUnlocked(c, 3000, COSMETICS.map((x) => x.id))).toBe(true);
    }
    // every Colosseum reward is an arena item
    for (const g of GLADIATORS) if (g.reward.unlock) expect(COSMETICS.find((c) => c.id === g.reward.unlock)?.arena, g.id).toBe(true);
  });

  it('every throne has two guards and every boss holds grudges', () => {
    for (const r of REGIONS.filter((x) => x.boss)) {
      expect(GUARDS[r.boss!].length).toBe(2);
      expect(GRUDGES[r.boss!]).toBeTruthy();
      for (const other of REGIONS.filter((x) => x.boss && x.boss !== r.boss)) {
        const line = grudgeLine(r.boss!, other.boss!, 'absorbed', LEGEND_BY_ID[other.boss!].name);
        expect(line.includes('{x}')).toBe(false);
      }
    }
  });
});
