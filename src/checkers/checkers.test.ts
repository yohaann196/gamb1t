import { describe, expect, it } from 'vitest';
import { alienMove, applyMove, count, legalMoves, sqIndex, sqName, startBoard, type Board } from './checkers';

const empty = (): Board => Array(64).fill(null);

describe('checkers', () => {
  it('starts with 12 a side and 7 opening moves', () => {
    const b = startBoard();
    expect(count(b, 'p').total).toBe(12);
    expect(count(b, 'a').total).toBe(12);
    expect(legalMoves(b, 'p').length).toBe(7);
    expect(sqName(sqIndex('c3'))).toBe('c3');
  });
  it('captures are forced and multi-jumps are completed', () => {
    const b = empty();
    b[sqIndex('c3')] = { side: 'p', king: false };
    b[sqIndex('d4')] = { side: 'a', king: false };
    b[sqIndex('f6')] = { side: 'a', king: false };
    b[sqIndex('a1')] = { side: 'p', king: false };
    const ms = legalMoves(b, 'p');
    expect(ms.length).toBe(1);
    expect(ms[0].path.map(sqName)).toEqual(['e5', 'g7']);
    expect(ms[0].caps.length).toBe(2);
    const after = applyMove(b, ms[0]);
    expect(count(after, 'a').total).toBe(0);
  });
  it('crowns on the far rank and ends the move there', () => {
    const b = empty();
    b[sqIndex('b7')] = { side: 'p', king: false };
    const m = legalMoves(b, 'p').find((x) => sqName(x.path[0]) === 'a8' || sqName(x.path[0]) === 'c8')!;
    expect(m.crown).toBe(true);
    expect(applyMove(b, m)[m.path[0]]!.king).toBe(true);
  });
  it('kings move backwards; a blocked side has no moves', () => {
    const b = empty();
    b[sqIndex('d4')] = { side: 'p', king: true };
    expect(legalMoves(b, 'p').length).toBe(4);
    const c = empty();
    c[sqIndex('a1')] = { side: 'p', king: false };
    c[sqIndex('b2')] = { side: 'a', king: false };
    c[sqIndex('c3')] = { side: 'a', king: false };
    expect(legalMoves(c, 'p').length).toBe(0);
  });
  it('the alien finds a legal move and takes a free piece', () => {
    const b = startBoard();
    const m = alienMove(b, 4, () => 0.5)!;
    expect(legalMoves(b, 'a')).toContainEqual(m);
    const t = empty();
    t[sqIndex('e5')] = { side: 'a', king: false };
    t[sqIndex('d4')] = { side: 'p', king: false };
    t[sqIndex('h2')] = { side: 'p', king: false };
    expect(alienMove(t, 3, () => 0.5)!.caps.length).toBe(1);
  });
});
