import { Chess, type Move, type Square } from 'chess.js';

/** Things that happened on a move that can trigger cutscenes, morale, achievements. */
export type MomentId =
  | 'queen_sac'
  | 'rook_sac'
  | 'minor_sac'
  | 'greek_gift'
  | 'smothered_mate'
  | 'back_rank_mate'
  | 'underpromotion'
  | 'promotion'
  | 'en_passant'
  | 'royal_fork'
  | 'comeback'
  | 'checkmate'
  | 'queen_captured';

export interface MoveContext {
  fenBefore: string;
  move: Move;
  /** eval (centipawns, mover's POV) before the move; null if unknown */
  evalBefore: number | null;
  /** eval (centipawns, mover's POV) after the move; null if unknown */
  evalAfter: number | null;
  /** lowest material balance (mover POV) seen so far in this game */
  worstMaterial: number;
}

const V: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

/** Cheapest enemy attacker value on a square (after the move), or Infinity. */
function cheapestAttacker(c: Chess, sq: Square, by: 'w' | 'b'): number {
  let best = Infinity;
  for (const a of c.attackers(sq, by)) {
    const p = c.get(a);
    if (p) best = Math.min(best, V[p.type]);
  }
  return best;
}

/**
 * Is the moved piece "hanging" in a way that constitutes a sacrifice?
 * True if it can be taken by a cheaper piece, or taken for free, net loss >= threshold.
 */
export function isSacrifice(c: Chess, move: Move, threshold: number): boolean {
  const mover = move.color;
  const opp = mover === 'w' ? 'b' : 'w';
  const sq = move.to as Square;
  const pieceVal = V[move.promotion ?? move.piece];
  const gained = move.captured ? V[move.captured] : 0;
  const attacker = cheapestAttacker(c, sq, opp);
  if (!isFinite(attacker)) return false;
  // If the opponent is in check and must respond, capture is often forced: still a sac.
  const defended = c.isAttacked(sq, mover);
  const loss = defended ? pieceVal - attacker - gained : pieceVal - gained;
  // the capturing piece cannot be the king if defended
  if (attacker === 100 && defended) return false;
  return loss >= threshold;
}

export function detectMoments(ctx: MoveContext): MomentId[] {
  try {
    return detect(ctx);
  } catch {
    return [];
  }
}

function detect(ctx: MoveContext): MomentId[] {
  const out: MomentId[] = [];
  const c = new Chess(ctx.fenBefore);
  const m = c.move({ from: ctx.move.from, to: ctx.move.to, promotion: ctx.move.promotion });
  if (!m) return out;
  const mover = m.color;
  const opp = mover === 'w' ? 'b' : 'w';

  // Sound = engine doesn't think the mover just collapsed.
  const sound =
    ctx.evalAfter === null ||
    ctx.evalBefore === null ||
    (ctx.evalAfter >= -60 && ctx.evalAfter >= ctx.evalBefore - 120);

  if (c.isCheckmate()) {
    out.push('checkmate');
    const kingSq = findKing(c, opp)!;
    if (m.piece === 'n' && isSmothered(c, kingSq, opp)) out.push('smothered_mate');
    const backRank = opp === 'w' ? '1' : '8';
    if ((m.piece === 'r' || m.piece === 'q') && kingSq[1] === backRank && m.to[1] === backRank) out.push('back_rank_mate');
  }

  if (m.promotion) out.push(m.promotion === 'q' ? 'promotion' : 'underpromotion');
  if (m.flags.includes('e')) out.push('en_passant');
  if (m.captured === 'q' && !out.includes('checkmate')) out.push('queen_captured');

  // Greek gift: Bxh7+ / Bxh2+ capturing a pawn with check, bishop takeable by king
  if (
    m.piece === 'b' &&
    m.captured === 'p' &&
    c.inCheck() &&
    ((mover === 'w' && m.to === 'h7') || (mover === 'b' && m.to === 'h2'))
  ) {
    out.push('greek_gift');
  } else if (!c.isCheckmate() && sound) {
    const piece = m.promotion ?? m.piece;
    if (piece === 'q' && isSacrifice(c, m, 5)) out.push('queen_sac');
    else if (piece === 'r' && isSacrifice(c, m, 3)) out.push('rook_sac');
    else if ((piece === 'n' || piece === 'b') && isSacrifice(c, m, 2) && c.inCheck()) out.push('minor_sac');
  }

  // Royal fork: knight attacks king and queen
  if (m.piece === 'n' && c.inCheck()) {
    const targets = knightTargets(m.to as Square).map((s) => c.get(s)).filter((p) => p && p.color === opp);
    if (targets.some((p) => p!.type === 'q')) out.push('royal_fork');
  }

  if (ctx.worstMaterial <= -5 && ctx.evalAfter !== null && ctx.evalAfter >= 250) out.push('comeback');
  return out;
}

function findKing(c: Chess, color: 'w' | 'b'): Square | null {
  for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
  return null;
}

const FILES = 'abcdefgh';
function knightTargets(sq: Square): Square[] {
  const f = FILES.indexOf(sq[0]);
  const r = +sq[1];
  const out: Square[] = [];
  for (const [a, b] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
    const nf = f + a;
    const nr = r + b;
    if (nf >= 0 && nf < 8 && nr >= 1 && nr <= 8) out.push(`${FILES[nf]}${nr}` as Square);
  }
  return out;
}

function isSmothered(c: Chess, kingSq: Square, color: 'w' | 'b'): boolean {
  const f = FILES.indexOf(kingSq[0]);
  const r = +kingSq[1];
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++) {
      if (!a && !b) continue;
      const nf = f + a;
      const nr = r + b;
      if (nf < 0 || nf > 7 || nr < 1 || nr > 8) continue;
      const p = c.get(`${FILES[nf]}${nr}` as Square);
      if (!p || p.color !== color) return false;
    }
  return true;
}
