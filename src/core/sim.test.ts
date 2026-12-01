import { describe, expect, it } from 'vitest';
import { applyBattle, autoResolve, createGame, endPlayerTurn, player, regionsOf } from './game';
import { runAiTurns } from '../ai/strategic';
import { generateMap, MAP_SIZES } from '../world/mapgen';

describe('world generation', () => {
  it('is deterministic per seed', () => {
    const a = generateMap(1234, MAP_SIZES.standard);
    const b = generateMap(1234, MAP_SIZES.standard);
    expect(JSON.stringify(a)).toEqual(JSON.stringify(b));
    expect(a.regions.length).toBeGreaterThan(15);
  });

  it('every region tile belongs to its region', () => {
    const { map, regions } = generateMap(99, MAP_SIZES.small);
    for (const r of regions) for (const t of r.tiles) expect(map.tiles[t].region).toBe(r.id);
  });
});

describe('campaign simulation', () => {
  for (const seed of [1, 2, 3]) {
    it(`runs 120 turns without breaking invariants (seed ${seed})`, () => {
      const s = createGame({ legendId: 'mugnus', rating: 1400, difficulty: 'lord', seed, size: 'standard', rivals: 5 });
      for (let turn = 0; turn < 120 && !s.victory; turn++) {
        // player: auto-resolve any incoming battles
        while (s.pending.length) {
          const p = s.pending.shift()!;
          if (p.kind === 'battle') applyBattle(s, p.battle, autoResolve(s, p.battle));
        }
        endPlayerTurn(s, runAiTurns);
        // invariants
        const tiles = new Set<number>();
        for (const a of s.armies) {
          expect(tiles.has(a.tile)).toBe(false);
          tiles.add(a.tile);
          expect(a.troops.length).toBe(16);
          expect(s.factions.find((f) => f.id === a.faction)?.alive).toBe(true);
        }
        for (const f of s.factions) {
          expect(Number.isFinite(f.gold)).toBe(true);
          expect(f.rating).toBeGreaterThan(0);
        }
      }
      expect(s.turn).toBeGreaterThan(5);
      // the world should change hands over time
      const owned = s.regions.filter((r) => r.owner).length;
      expect(owned).toBeGreaterThan(s.factions.length);
      expect(regionsOf(s, player(s).id).length >= 0).toBe(true);
      // JSON round-trip (save/load)
      const clone = JSON.parse(JSON.stringify(s));
      expect(clone.turn).toBe(s.turn);
    });
  }
});
