import { describe, expect, it } from 'vitest';
import { getWorld, heightAt, REGIONS, regionAt, slopeAt, START_POS, WATER_LEVEL } from './world';
import { BOSS_PHASES, newAdventure, TECHNIQUES } from './state';
import { LEGEND_BY_ID } from '../data/legends';

describe('open world', () => {
  const w = getWorld();

  it('every realm has a boss arena, and every ring realm a trial and a shrine', () => {
    for (const r of REGIONS) {
      if (r.boss) expect(w.entities.some((e) => e.kind === 'boss' && e.data === r.boss)).toBe(true);
      if (r.boss && r.id !== 'citadel') {
        expect(w.entities.filter((e) => e.kind === 'dungeon' && e.region === r.id).length).toBe(1);
      }
      expect(w.entities.some((e) => e.kind === 'shrine' && e.region === r.id)).toBe(true);
    }
  });

  it('places landmarks on dry, walkable land', () => {
    for (const e of w.entities) {
      if (e.kind === 'gate') continue;
      expect(heightAt(e.x, e.z), `${e.kind} ${e.id}`).toBeGreaterThan(WATER_LEVEL + 0.3);
    }
    for (const e of w.entities.filter((x) => x.kind === 'boss' || x.kind === 'shrine')) expect(slopeAt(e.x, e.z), e.id).toBeLessThan(0.6);
  });

  it('every throne has two guards on its approach, and there is one Colosseum near the centre', () => {
    for (const b of w.entities.filter((e) => e.kind === 'boss')) {
      const guards = w.entities.filter((e) => e.kind === 'guard' && e.data.startsWith(b.data + ':'));
      expect(guards.length, b.data).toBe(2);
      for (const g of guards) expect(Math.hypot(g.x - b.x, g.z - b.z)).toBeLessThan(45);
    }
    const ufos = w.entities.filter((e) => e.kind === 'ufo').map((e) => e.data).sort();
    expect(ufos).toEqual(['0', '1', '2', '3']);
    const col = w.entities.filter((e) => e.kind === 'colosseum');
    expect(col.length).toBe(1);
    expect(Math.hypot(col[0].x, col[0].z)).toBeLessThan(200);
    expect(Math.hypot(col[0].x, col[0].z)).toBeGreaterThan(110);
  });

  it('starts the hero on land in the meadow', () => {
    expect(heightAt(START_POS[0], START_POS[1])).toBeGreaterThan(1);
    expect(regionAt(START_POS[0], START_POS[1]).id).toBe('meadow');
  });

  it('only the citadel boss is inside the barrier', () => {
    for (const e of w.entities.filter((x) => x.kind === 'boss')) {
      const inside = Math.hypot(e.x, e.z) < 93;
      expect(inside).toBe(e.data === 'mugnus');
    }
  });

  it('has a technique for every ring boss and phases for every boss', () => {
    for (const r of REGIONS.filter((x) => x.boss)) {
      expect(LEGEND_BY_ID[r.boss!]).toBeTruthy();
      expect(BOSS_PHASES[r.boss!].length).toBeGreaterThan(0);
      if (r.id !== 'citadel') expect(TECHNIQUES.some((t) => t.source === r.boss)).toBe(true);
    }
  });

  it('new adventures are valid and JSON round-trip', () => {
    const s = newAdventure({ rating: 1200, difficulty: 'lord', seed: 5 });
    expect(s.retinue.troops.length).toBe(16);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});
