import { describe, expect, it } from 'vitest';
import { RELICS } from './relics';
import { getWorld } from '../adventure/world';
import { GLADIATORS } from '../adventure/story';
import { newAdventure } from '../adventure/state';

describe('relics', () => {
  it('every relic can be found', () => {
    const e = getWorld().entities;
    const crown = RELICS.filter((r) => r.crown).length;
    const legend = RELICS.filter((r) => !r.crown && r.id !== 'gotham_rook').length;
    // seven thrones each leave a Crown relic
    expect(crown).toBe(7);
    // relic chests + trials + wandering legends + every second gladiator + 20 and 40 Lost Pawns
    const sources = e.filter((x) => x.kind === 'chest' && x.data === 'relic').length + e.filter((x) => x.kind === 'dungeon').length + e.filter((x) => x.kind === 'wanderer').length + Math.floor(GLADIATORS.length / 2) + 2;
    expect(sources).toBeGreaterThanOrEqual(legend);
  });
  it("Gotham starts with his own relic: The Rook Is Gone", () => {
    const s = newAdventure({ rating: 1000, difficulty: 'knight' });
    expect(s.relics).toContain('gotham_rook');
    expect(s.equipped).toContain('oracle');
  });
});
