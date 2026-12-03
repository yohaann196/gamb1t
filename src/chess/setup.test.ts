import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { buildBattle, chess960Rank } from './setup';
import { Rng } from '../core/rng';

describe('buildBattle', () => {
  it('standard plains setup equals the start position', () => {
    const s = buildBattle({ terrain: 'plains', whiteMissing: [], blackMissing: [], defender: 'b', seed: 1 });
    expect(s.fen).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  });

  it('removes injured troops and drops castling rights', () => {
    const s = buildBattle({ terrain: 'plains', whiteMissing: ['h1', 'd1', 'e2'], blackMissing: ['b1'], defender: 'b', seed: 1 });
    const c = new Chess(s.fen);
    expect(c.get('h1')).toBeUndefined();
    expect(c.get('d1')).toBeUndefined();
    expect(c.get('b8')).toBeUndefined();
    expect(s.fen.split(' ')[2]).toBe('Qkq');
  });

  it('chess960 ranks are valid', () => {
    const rng = new Rng(42);
    for (let i = 0; i < 200; i++) {
      const r = chess960Rank(rng);
      const bs = r.map((p, j) => (p === 'b' ? j : -1)).filter((j) => j >= 0);
      expect(bs[0] % 2).not.toBe(bs[1] % 2);
      const rooks = r.map((p, j) => (p === 'r' ? j : -1)).filter((j) => j >= 0);
      const k = r.indexOf('k');
      expect(rooks[0] < k && k < rooks[1]).toBe(true);
    }
  });

  it('always produces a legal, non-check position for heavy injuries', () => {
    const rng = new Rng(7);
    const all = ['a1', 'b1', 'c1', 'd1', 'f1', 'g1', 'h1', 'a2', 'b2', 'c2', 'd2', 'e2', 'f2', 'g2', 'h2'];
    for (let i = 0; i < 300; i++) {
      const wm = all.filter(() => rng.chance(0.5));
      const bm = all.filter(() => rng.chance(0.5));
      const terrain = rng.pick(['plains', 'forest', 'mountain', 'snow', 'marsh', 'desert'] as const);
      const s = buildBattle({ terrain, whiteMissing: wm, blackMissing: bm, defender: 'b', seed: i });
      const c = new Chess(s.fen);
      expect(c.inCheck()).toBe(false);
      expect(c.moves().length).toBeGreaterThan(0);
    }
  });

  it('every realm plays standard chess (only bosses change the board)', () => {
    for (const terrain of ['plains', 'forest', 'mountain', 'marsh', 'desert', 'snow'] as const) {
      const s = buildBattle({ terrain, whiteMissing: [], blackMissing: [], defender: 'b', seed: 1 });
      expect(s.fen.split(' ').slice(0, 3).join(' ')).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq');
    }
  });
});
