import { describe, expect, it } from 'vitest';
import { bossRating, migrateAdventure, MUGNUS_CAP, newAdventure, SAVE_VERSION, updateRating } from './state';
import { COSMETICS, isUnlocked, unlockedBetween, BOARD_SKINS, PIECE_SKINS, OUTFITS, FONT_SKINS } from '../data/cosmetics';
import { GLADIATORS, GUARDS, GRUDGES, grudgeLine } from './story';
import { LEGEND_BY_ID } from '../data/legends';
import { REGIONS, getWorld } from './world';
import { computeQuests, trackedTarget } from './quests';
import { portraitSVG } from '../cutscene/portrait/portrait';
import { ALIEN, PASSANT } from './story';
import { chatBurst } from '../data/chat';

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
      expect(c.arena || !!c.event || c.rating !== undefined, c.id).toBe(true);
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

  it('the quest log covers every activity and tracks targets', () => {
    const s = newAdventure({ rating: 1000, difficulty: 'knight', seed: 9 });
    const q = computeQuests(s);
    const ids = q.map((x) => x.id);
    for (const id of ['citadel', 'passant', 'alien', 'colosseum', 'wanderers', 'trials', 'relics', 'ladder']) expect(ids).toContain(id);
    expect(q.filter((x) => x.id.startsWith('throne-')).length).toBe(6);
    s.tracked = 'throne-tahl';
    const t = trackedTarget(s)!;
    expect(t.label).toMatch(/Guard/);
    s.guards.push('tahl:0', 'tahl:1');
    expect(trackedTarget(s)!.label).toMatch(/throne/);
    // the alien quest only points somewhere after the first throne
    s.tracked = 'alien';
    expect(trackedTarget(s)).toBeNull();
    s.bosses.tahl = 'spared';
    expect(trackedTarget(s)).not.toBeNull();
  });

  it('special portraits and chat bursts render', () => {
    for (const spec of [PASSANT.spec, ALIEN.spec])
      for (const ex of ['neutral', 'smile', 'shout', 'shock', 'smug', 'angry', 'sad', 'grit'] as const) {
        const svg = portraitSVG(spec, ex, { talk: true });
        expect(svg.startsWith('<svg')).toBe(true);
        expect(portraitSVG(spec, ex, { blink: true, glow: '#fff' }).length).toBeGreaterThan(200);
      }
    const c = chatBurst('en_passant', 6);
    expect(c.length).toBeGreaterThanOrEqual(6);
    expect(c.every((l) => l.includes(':') || l.startsWith('★'))).toBe(true);
  });
  it('lore merchants: portraits render and every good does something real', async () => {
    const { PEDDLERS } = await import('./peddlers');
    const { COSMETIC_BY_ID } = await import('../data/cosmetics');
    expect(PEDDLERS.length).toBe(5);
    for (const p of PEDDLERS) {
      expect(portraitSVG(p.spec, 'smile')).toContain('<svg');
      expect(p.goods.length).toBe(2);
      for (const g of p.goods) {
        expect(!!(g.item || g.unlock || g.instant)).toBe(true);
        if (g.unlock) expect(COSMETIC_BY_ID[g.unlock], g.unlock).toBeTruthy();
      }
    }
    const peds = getWorld().entities.filter((e) => e.kind === 'peddler');
    expect(peds.length).toBe(5);
  });
});

describe('no injuries', () => {
  it('old saves come back with every troop healthy, and relics no longer mention wounds', async () => {
    const { RELICS } = await import('../data/relics');
    const s: any = newAdventure({ rating: 1200, difficulty: 'lord', seed: 5 });
    s.retinue.troops[2].injured = 2;
    s.retinue.troops[5].injured = -1;
    const m = migrateAdventure(JSON.parse(JSON.stringify(s)))!;
    expect(m.retinue.troops.every((t) => t.injured === 0)).toBe(true);
    for (const r of RELICS) expect(r.effectText.toLowerCase()).not.toMatch(/wound|injur/);
  });
});

describe('endings', () => {
  it('six endings, one for every path and Witty fate', async () => {
    const { ENDINGS, endingFor } = await import('./endings');
    expect(ENDINGS.length).toBe(6);
    expect(new Set(ENDINGS.map((e) => e.id)).size).toBe(6);
    const s: any = newAdventure({ rating: 1200, difficulty: 'lord', seed: 9 });
    s.ending = 'devourer';
    s.wittyFate = 'redeemed';
    expect(endingFor(s).id).toBe('devourer-redeemed');
    expect(endingFor(s).n).toBe(5);
  });
});


describe('King Mugnus rating cap', () => {
  it('is never more than MUGNUS_CAP above you', () => {
    const s = newAdventure({ rating: 1000, difficulty: 'knight', seed: 1 });
    for (const id of ['nakamora', 'tahl', 'fyscher', 'kasparoth', 'karpoff', 'anandar']) s.bosses[id] = 'absorbed';
    s.rating = 1248;
    expect(bossRating(s, 'mugnus')).toBe(1248 + MUGNUS_CAP);
    expect(bossRating(s, 'karpoff')).toBeGreaterThan(1248 + MUGNUS_CAP - 100);
  });
});
