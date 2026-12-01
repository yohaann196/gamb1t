import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { BattleSession } from './battleSession';
import { BOSS_PHASES } from '../adventure/state';
import type { BattleInfo, PhaseEffect } from '../core/types';

function info(terrain: BattleInfo['terrain'], seed: number): BattleInfo {
  return { id: 't', kind: 'boss', terrain, playerColor: 'w', opponentRating: 1200, opponentName: 'Boss', opponentLegend: 'tahl', whiteMissing: [], blackMissing: [], seed, notes: [], phases: [], ref: 'x' };
}

function legalAndSane(fen: string, sideToMove: 'w' | 'b') {
  const c = new Chess(fen);
  let kings = 0;
  for (const row of c.board()) for (const p of row) if (p?.type === 'k') kings++;
  expect(kings).toBe(2);
  const other = sideToMove === 'w' ? 'b' : 'w';
  let k: string | null = null;
  for (const row of c.board()) for (const p of row) if (p?.type === 'k' && p.color === other) k = p.square;
  expect(c.isAttacked(k as any, sideToMove)).toBe(false);
}

describe('boss phase effects keep the position legal', () => {
  const all: PhaseEffect[] = Object.values(BOSS_PHASES).flatMap((ps) => ps.flatMap((p) => p.effects));
  for (const terrain of ['plains', 'forest', 'snow', 'mountain'] as const) {
    it(`all effects on ${terrain}`, () => {
      for (let seed = 1; seed < 25; seed++) {
        const s = new BattleSession(info(terrain, seed), { rating: 1000, style: 'universal', book: [] }, { warnTypes: [], evalBar: false, freeHints: 0, kiOnSac: 0 }, { ki: 50, techniques: [] });
        // simulate a few captured enemy pieces so "restore" has something to bring back
        s.capturedPieces.b.push('q', 'r', 'n');
        // apply effects with black to move (as after the player's move)
        const parts = s.chess.fen().split(' ');
        parts[1] = 'b';
        s.chess = new Chess(parts.join(' '));
        for (const e of all) {
          (s as any).applyEffect(e);
          legalAndSane(s.chess.fen(), s.chess.turn());
        }
        expect(s.chess.moves().length).toBeGreaterThan(0);
      }
    });
  }
});

describe('techniques', () => {
  it('phantom swap and summon keep positions legal', async () => {
    for (let seed = 1; seed < 15; seed++) {
      const s = new BattleSession(info('plains', seed), { rating: 1000, style: 'universal', book: [] }, { warnTypes: [], evalBar: false, freeHints: 0, kiOnSac: 0 }, { ki: 100, techniques: [{ id: 'phantom', cost: 60 }, { id: 'summon', cost: 70 }, { id: 'freeze', cost: 40 }] });
      s.status = 'player';
      await s.useTechnique('summon');
      const targets = s.targetSquares();
      expect(targets.length).toBeGreaterThan(0);
      await s.target(targets[0]);
      legalAndSane(s.chess.fen(), s.chess.turn());
      s.ki = 100;
      await s.useTechnique('phantom');
      const t1 = s.targetSquares();
      await s.target(t1[0]);
      const t2 = s.targetSquares();
      await s.target(t2[t2.length - 1]);
      legalAndSane(s.chess.fen(), s.chess.turn());
      s.ki = 100;
      await s.useTechnique('freeze');
      const f = s.targetSquares();
      await s.target(f[0]);
      expect(s.frozen.size).toBeGreaterThan(0);
      expect(s.legalFrom(f[0])).toEqual([]);
    }
  });
});
