import { describe, expect, it } from 'vitest';
import { applyProgress, emptyWardrobe, owns } from './wardrobe';
import { COSMETIC_BY_ID, COSMETICS } from './cosmetics';

describe('wardrobe', () => {
  it('owns the starting set and the 2D board from the first second', () => {
    const w = emptyWardrobe();
    for (const id of ['board-classic', 'pieces-classic', 'outfit-default', 'view-2d', 'view-3d']) expect(owns(w, COSMETIC_BY_ID[id]), id).toBe(true);
  });
  it('a first unlock arrives quickly: 50 rating points above the start', () => {
    const w = emptyWardrobe();
    const got = applyProgress(w, 1050);
    expect(got.map((c) => c.id)).toContain('board-tourney');
    expect(w.fresh).toContain('board-tourney');
  });
  it('event rewards only come from their event, never from rating', () => {
    const w = emptyWardrobe();
    applyProgress(w, 3000);
    expect(owns(w, COSMETIC_BY_ID['outfit-defender'])).toBe(false);
    const got = applyProgress(w, 3000, ['outfit-defender']);
    expect(got.map((c) => c.id)).toEqual(['outfit-defender']);
    expect(owns(w, COSMETIC_BY_ID['outfit-defender'])).toBe(true);
  });
  it('never announces the same unlock twice', () => {
    const w = emptyWardrobe();
    applyProgress(w, 1500);
    expect(applyProgress(w, 1500)).toEqual([]);
  });
  it('every rating unlock sits within reach of a normal journey', () => {
    const rated = COSMETICS.filter((c) => (c.rating ?? 0) > 0);
    expect(Math.min(...rated.map((c) => c.rating!))).toBeLessThanOrEqual(1050);
    expect(rated.filter((c) => c.rating! <= 1500).length).toBeGreaterThanOrEqual(6);
  });
});
