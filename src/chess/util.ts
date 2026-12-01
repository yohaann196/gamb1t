import { Chess, type Square } from 'chess.js';

const FILES = 'abcdefgh';
const sq = (f: number, r: number) => `${FILES[f]}${r + 1}` as Square;

/** Squares attacked by the piece on `from` (pseudo-legal, ignores pins). */
export function attacksFrom(c: Chess, from: Square): Square[] {
  const p = c.get(from);
  if (!p) return [];
  const f = FILES.indexOf(from[0]);
  const r = +from[1] - 1;
  const out: Square[] = [];
  const push = (ff: number, rr: number) => {
    if (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) out.push(sq(ff, rr));
  };
  const ray = (df: number, dr: number) => {
    let ff = f + df;
    let rr = r + dr;
    while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {
      out.push(sq(ff, rr));
      if (c.get(sq(ff, rr))) break;
      ff += df;
      rr += dr;
    }
  };
  switch (p.type) {
    case 'p': {
      const d = p.color === 'w' ? 1 : -1;
      push(f - 1, r + d);
      push(f + 1, r + d);
      break;
    }
    case 'n':
      for (const [a, b] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) push(f + a, r + b);
      break;
    case 'k':
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) push(f + a, r + b);
      break;
    case 'b':
      ray(1, 1); ray(1, -1); ray(-1, 1); ray(-1, -1);
      break;
    case 'r':
      ray(1, 0); ray(-1, 0); ray(0, 1); ray(0, -1);
      break;
    case 'q':
      ray(1, 1); ray(1, -1); ray(-1, 1); ray(-1, -1); ray(1, 0); ray(-1, 0); ray(0, 1); ray(0, -1);
      break;
  }
  return out;
}

/** Fog-of-war visibility for a side: own pieces, squares they attack, and pawn pushes. */
export function visibleSquares(c: Chess, color: 'w' | 'b'): Set<string> {
  const vis = new Set<string>();
  for (const row of c.board())
    for (const p of row) {
      if (!p || p.color !== color) continue;
      vis.add(p.square);
      for (const s of attacksFrom(c, p.square)) vis.add(s);
      if (p.type === 'p') {
        const d = color === 'w' ? 1 : -1;
        const f = FILES.indexOf(p.square[0]);
        const r = +p.square[1] - 1;
        if (r + d >= 0 && r + d < 8) vis.add(sq(f, r + d));
        if (r + 2 * d >= 0 && r + 2 * d < 8) vis.add(sq(f, r + 2 * d));
      }
    }
  return vis;
}

const V: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Pieces of `color` that are attacked and either undefended or attacked by a cheaper piece. */
export function hangingPieces(c: Chess, color: 'w' | 'b'): { square: Square; type: string }[] {
  const opp = color === 'w' ? 'b' : 'w';
  const out: { square: Square; type: string }[] = [];
  for (const row of c.board())
    for (const p of row) {
      if (!p || p.color !== color || p.type === 'k') continue;
      const attackers = c.attackers(p.square, opp);
      if (!attackers.length) continue;
      const defended = c.isAttacked(p.square, color);
      const cheapest = Math.min(...attackers.map((a) => V[c.get(a)!.type] || 100));
      if (!defended || cheapest < V[p.type]) out.push({ square: p.square, type: p.type });
    }
  return out;
}

export function materialOf(c: Chess, color: 'w' | 'b') {
  let s = 0;
  for (const row of c.board()) for (const p of row) if (p && p.color === color) s += V[p.type];
  return s;
}

export function isEndgame(c: Chess) {
  let queens = 0;
  let minorsMajors = 0;
  for (const row of c.board())
    for (const p of row) {
      if (!p) continue;
      if (p.type === 'q') queens++;
      if (p.type === 'r' || p.type === 'b' || p.type === 'n') minorsMajors++;
    }
  return queens === 0 && minorsMajors <= 4;
}

/** FEN with side to move flipped (for "what is the opponent threatening"). Null if illegal. */
export function nullMoveFen(c: Chess): string | null {
  if (c.inCheck()) return null;
  const parts = c.fen().split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  const fen = parts.join(' ');
  try {
    const t = new Chess(fen);
    if (t.inCheck() && false) return null;
    return fen;
  } catch {
    return null;
  }
}

export function pieceUnicode(type: string, color: 'w' | 'b') {
  const w: Record<string, string> = { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' };
  const b: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  return color === 'w' ? w[type] : b[type];
}
