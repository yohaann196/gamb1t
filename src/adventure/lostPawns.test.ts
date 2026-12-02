import { describe, expect, it } from 'vitest';
import { heightAt, LOST_PAWN_COUNT, lostPawnSpots, regionAt, REGIONS, WATER_LEVEL } from './world';
import { migrateAdventure, newAdventure } from './state';

describe('Lost Pawns', () => {
  const spots = lostPawnSpots();
  it('hides exactly five in every realm, forty in all', () => {
    expect(spots.length).toBe(LOST_PAWN_COUNT);
    for (const r of REGIONS) expect(spots.filter((s) => s.id.startsWith(`pawn-${r.id}-`)).length).toBe(5);
  });
  it('places them on dry land inside their realm, spread apart', () => {
    expect(new Set(spots.map((s) => s.id)).size).toBe(spots.length);
    for (const s of spots) {
      expect(heightAt(s.x, s.z)).toBeGreaterThan(WATER_LEVEL + 0.5);
      expect(s.id).toContain(regionAt(s.x, s.z).id);
      for (const o of spots) if (o !== s) expect(Math.hypot(o.x - s.x, o.z - s.z)).toBeGreaterThanOrEqual(30);
    }
  });
  it('is deterministic', () => {
    expect(lostPawnSpots()).toEqual(spots);
  });
  it('new journeys start with none, and old saves gain the field', () => {
    const s = newAdventure({ rating: 1000, difficulty: 'normal' } as never);
    expect(s.lostPawns).toEqual([]);
    const old = JSON.parse(JSON.stringify(s));
    delete old.lostPawns;
    expect(migrateAdventure(old)?.lostPawns).toEqual([]);
  });
});
