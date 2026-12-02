/**
 * English draughts (checkers) on an 8x8 board, for Witty Alien's home planet.
 *  - pieces live on the dark squares (a1, c1, ...)
 *  - you ('p', bottom, ranks 1-3) move up; the alien ('a', top) moves down
 *  - captures are compulsory and multi-jumps must be completed
 *  - a man reaching the far rank is crowned (and his move ends)
 *  - you lose when you have no legal move (no pieces, or all blocked)
 */

export type Side = 'p' | 'a';
export interface Disc {
  side: Side;
  king: boolean;
}
export type Board = (Disc | null)[];
export interface CMove {
  from: number;
  /** landing squares in order (one for a step, several for a multi-jump) */
  path: number[];
  /** captured squares in order */
  caps: number[];
  /** crowned on this move */
  crown: boolean;
}

const FILES = 'abcdefgh';
export const idx = (f: number, r: number) => r * 8 + f;
export const fileOf = (i: number) => i % 8;
export const rankOf = (i: number) => Math.floor(i / 8);
export const sqName = (i: number) => `${FILES[fileOf(i)]}${rankOf(i) + 1}`;
export const sqIndex = (s: string) => idx(FILES.indexOf(s[0]), +s[1] - 1);
export const isDark = (i: number) => (fileOf(i) + rankOf(i)) % 2 === 0;
const on = (f: number, r: number) => f >= 0 && f < 8 && r >= 0 && r < 8;

export function startBoard(): Board {
  const b: Board = Array(64).fill(null);
  for (let i = 0; i < 64; i++) {
    if (!isDark(i)) continue;
    const r = rankOf(i);
    if (r <= 2) b[i] = { side: 'p', king: false };
    else if (r >= 5) b[i] = { side: 'a', king: false };
  }
  return b;
}

const dirsFor = (d: Disc) => (d.king ? [1, -1] : d.side === 'p' ? [1] : [-1]);

function jumpsFrom(b: Board, from: number, d: Disc, path: number[], caps: number[], out: CMove[], start: number) {
  const f = fileOf(from);
  const r = rankOf(from);
  let extended = false;
  for (const dr of dirsFor(d))
    for (const df of [-1, 1]) {
      const mf = f + df, mr = r + dr, lf = f + 2 * df, lr = r + 2 * dr;
      if (!on(lf, lr)) continue;
      const mid = idx(mf, mr), land = idx(lf, lr);
      const victim = b[mid];
      if (!victim || victim.side === d.side || caps.includes(mid)) continue;
      if (b[land] && land !== start) continue;
      const crowned = !d.king && (d.side === 'p' ? lr === 7 : lr === 0);
      extended = true;
      if (crowned) out.push({ from: start, path: [...path, land], caps: [...caps, mid], crown: true });
      else jumpsFrom(b, land, d, [...path, land], [...caps, mid], out, start);
    }
  if (!extended && caps.length) out.push({ from: start, path, caps, crown: false });
}

export function legalMoves(b: Board, side: Side): CMove[] {
  const jumps: CMove[] = [];
  const steps: CMove[] = [];
  for (let i = 0; i < 64; i++) {
    const d = b[i];
    if (!d || d.side !== side) continue;
    jumpsFrom(b, i, d, [], [], jumps, i);
    if (jumps.length) continue;
    const f = fileOf(i), r = rankOf(i);
    for (const dr of dirsFor(d))
      for (const df of [-1, 1]) {
        if (!on(f + df, r + dr)) continue;
        const to = idx(f + df, r + dr);
        if (b[to]) continue;
        steps.push({ from: i, path: [to], caps: [], crown: !d.king && (side === 'p' ? r + dr === 7 : r + dr === 0) });
      }
  }
  return jumps.length ? jumps : steps;
}

export function applyMove(b: Board, m: CMove): Board {
  const n = b.slice();
  const d = n[m.from]!;
  n[m.from] = null;
  for (const c of m.caps) n[c] = null;
  n[m.path[m.path.length - 1]] = { side: d.side, king: d.king || m.crown };
  return n;
}

export function count(b: Board, side: Side) {
  let men = 0, kings = 0;
  for (const d of b) if (d && d.side === side) d.king ? kings++ : men++;
  return { men, kings, total: men + kings };
}

/** Static evaluation from the alien's point of view. */
function evaluate(b: Board): number {
  let s = 0;
  for (let i = 0; i < 64; i++) {
    const d = b[i];
    if (!d) continue;
    const r = rankOf(i), f = fileOf(i);
    let v = d.king ? 170 : 100;
    if (!d.king) v += (d.side === 'a' ? 7 - r : r) * 4; // advancement
    if (f >= 2 && f <= 5 && r >= 2 && r <= 5) v += 6; // centre
    if (!d.king && (d.side === 'a' ? r === 7 : r === 0)) v += 8; // back-rank guard
    s += d.side === 'a' ? v : -v;
  }
  return s;
}

function search(b: Board, side: Side, depth: number, alpha: number, beta: number): number {
  const moves = legalMoves(b, side);
  if (!moves.length) return side === 'a' ? -100000 - depth : 100000 + depth;
  if (depth === 0) return evaluate(b);
  if (side === 'a') {
    let best = -Infinity;
    for (const m of moves) {
      best = Math.max(best, search(applyMove(b, m), 'p', depth - 1, alpha, beta));
      alpha = Math.max(alpha, best);
      if (alpha >= beta) break;
    }
    return best;
  }
  let best = Infinity;
  for (const m of moves) {
    best = Math.min(best, search(applyMove(b, m), 'a', depth - 1, alpha, beta));
    beta = Math.min(beta, best);
    if (alpha >= beta) break;
  }
  return best;
}

/** The alien's move. `depth` ~2 (casual) .. 6 (strong); `noise` adds human-like slop. */
export function alienMove(b: Board, depth: number, rand: () => number = Math.random, noise = 25): CMove | null {
  const moves = legalMoves(b, 'a');
  if (!moves.length) return null;
  if (moves.length === 1) return moves[0];
  let best: CMove = moves[0];
  let bestScore = -Infinity;
  for (const m of moves) {
    const sc = search(applyMove(b, m), 'p', depth - 1, -Infinity, Infinity) + (rand() - 0.5) * noise;
    if (sc > bestScore) {
      bestScore = sc;
      best = m;
    }
  }
  return best;
}

/** Best move for the human side (used by demos and the playthrough recorder). */
export function playerBestMove(b: Board, depth: number): CMove | null {
  const moves = legalMoves(b, 'p');
  if (!moves.length) return null;
  let best = moves[0];
  let bestScore = Infinity;
  for (const m of moves) {
    const sc = search(applyMove(b, m), 'a', depth - 1, -Infinity, Infinity);
    if (sc < bestScore) {
      bestScore = sc;
      best = m;
    }
  }
  return best;
}
