import { Chess, type Square } from 'chess.js';
import type { BattleTerrain, PieceType } from '../core/types';
import { Rng } from '../core/rng';

export interface BattleModifier {
  id: BattleTerrain;
  name: string;
  desc: string;
}

/** Every battle is standard chess; only bosses change the board (mid-game, through their phases). */
export const TERRAIN_RULES: Record<BattleTerrain, BattleModifier> = {
  plains: { id: 'plains', name: 'Classical', desc: 'Standard chess. Only bosses bend the rules.' },
  forest: { id: 'forest', name: 'Classical', desc: 'Standard chess. Only bosses bend the rules.' },
  mountain: { id: 'mountain', name: 'Classical', desc: 'Standard chess. Only bosses bend the rules.' },
  marsh: { id: 'marsh', name: 'Classical', desc: 'Standard chess. Only bosses bend the rules.' },
  desert: { id: 'desert', name: 'Classical', desc: 'Standard chess. Only bosses bend the rules.' },
  snow: { id: 'snow', name: 'Classical', desc: 'Standard chess. Only bosses bend the rules.' },
};

export interface SetupInput {
  terrain: BattleTerrain;
  /** Slots (white-perspective, e.g. 'g1','e2') missing from the white side (attacker). */
  whiteMissing: string[];
  /** Slots (white-perspective) missing from the black side (defender). */
  blackMissing: string[];
  /** Which side defends (gets terrain bonuses like the mountain pawn). */
  defender: 'w' | 'b';
  seed: number;
}

export interface BattleSetup {
  fen: string;
  /** pieces absent from their home squares (wounded troops), for ghost rendering */
  absent: { sq: string; type: PieceType; color: 'w' | 'b' }[];
  /** Map from board square → troop slot id, for each side; used to know which troop got captured. */
  squareToSlot: Record<string, string>;
  notes: string[];
}

const BACK = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'] as PieceType[];
const FILES = 'abcdefgh';

/** Random Chess960 back rank (seeded). */
export function chess960Rank(rng: Rng): PieceType[] {
  const rank: (PieceType | null)[] = Array(8).fill(null);
  const dark = [0, 2, 4, 6];
  const light = [1, 3, 5, 7];
  rank[rng.pick(dark)] = 'b';
  rank[rng.pick(light)] = 'b';
  const free = () => rank.map((p, i) => (p ? -1 : i)).filter((i) => i >= 0);
  let f = free();
  rank[f[rng.int(0, f.length - 1)]] = 'q';
  f = free();
  rank[f[rng.int(0, f.length - 1)]] = 'n';
  f = free();
  rank[f[rng.int(0, f.length - 1)]] = 'n';
  f = free();
  // remaining three: R K R in order
  rank[f[0]] = 'r';
  rank[f[1]] = 'k';
  rank[f[2]] = 'r';
  return rank as PieceType[];
}

/**
 * Build the starting position for a battle from both armies' missing troops
 * and the terrain. Always produces a legal FEN with White to move.
 */
export function buildBattle(input: SetupInput): BattleSetup {
  const rng = new Rng(input.seed);
  const notes: string[] = [];
  const back = BACK.slice();
  // slot mapping: standard slot names by type order, mapped onto actual file positions
  const slotFiles: Record<string, number> = {};
  const order: Record<PieceType, string[]> = { r: ['a1', 'h1'], n: ['b1', 'g1'], b: ['c1', 'f1'], q: ['d1'], k: ['e1'], p: [] };
  const seen: Record<string, number> = {};
  back.forEach((t, file) => {
    const k = seen[t] ?? 0;
    seen[t] = k + 1;
    slotFiles[order[t][k]] = file;
  });

  const board: Record<string, { type: PieceType; color: 'w' | 'b'; slot: string }> = {};
  for (const [slot, file] of Object.entries(slotFiles)) {
    const type = back[file];
    board[`${FILES[file]}1`] = { type, color: 'w', slot };
    board[`${FILES[file]}8`] = { type, color: 'b', slot };
  }
  for (let f = 0; f < 8; f++) {
    board[`${FILES[f]}2`] = { type: 'p', color: 'w', slot: `${FILES[f]}2` };
    board[`${FILES[f]}7`] = { type: 'p', color: 'b', slot: `${FILES[f]}2` };
  }

  const removed: { sq: string; piece: (typeof board)[string] }[] = [];
  const removeSlot = (color: 'w' | 'b', slot: string) => {
    for (const [sq, p] of Object.entries(board)) {
      if (p.color === color && p.slot === slot && p.type !== 'k') {
        removed.push({ sq, piece: p });
        delete board[sq];
      }
    }
  };
  for (const s of input.whiteMissing) removeSlot('w', s);
  for (const s of input.blackMissing) removeSlot('b', s);

  const castling = () => {
    let c = '';
    if (board.e1?.type === 'k' && board.e1.color === 'w') {
      if (board.h1?.type === 'r' && board.h1.color === 'w') c += 'K';
      if (board.a1?.type === 'r' && board.a1.color === 'w') c += 'Q';
    }
    if (board.e8?.type === 'k' && board.e8.color === 'b') {
      if (board.h8?.type === 'r' && board.h8.color === 'b') c += 'k';
      if (board.a8?.type === 'r' && board.a8.color === 'b') c += 'q';
    }
    return c || '-';
  };

  const toFen = () => {
    let s = '';
    for (let r = 8; r >= 1; r--) {
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = board[`${FILES[f]}${r}`];
        if (!p) {
          empty++;
          continue;
        }
        if (empty) s += empty;
        empty = 0;
        s += p.color === 'w' ? p.type.toUpperCase() : p.type;
      }
      if (empty) s += empty;
      if (r > 1) s += '/';
    }
    return `${s} w ${castling()} - 0 1`;
  };

  // Legality: neither king may start in check. Restore removed pawns first, then pieces.
  let fen = toFen();
  removed.sort((a, b) => (a.piece.type === 'p' ? 0 : 1) - (b.piece.type === 'p' ? 0 : 1));
  let guard = 0;
  while (!isSafeStart(fen) && guard++ < 40) {
    const back = removed.shift();
    if (!back) break;
    board[back.sq] = back.piece;
    notes.push('A missing soldier rushes back to shield the king.');
    fen = toFen();
  }

  const squareToSlot: Record<string, string> = {};
  for (const [sq, p] of Object.entries(board)) squareToSlot[sq] = `${p.color}:${p.slot}`;
  const absent = removed.map((r) => ({ sq: r.sq, type: r.piece.type, color: r.piece.color }));
  return { fen, squareToSlot, notes, absent };
}

function isSafeStart(fen: string): boolean {
  try {
    const c = new Chess(fen);
    if (c.inCheck()) return false;
    // black king must not be attacked either (would be an illegal position)
    const bk = findKing(c, 'b');
    if (bk && c.isAttacked(bk, 'w')) return false;
    return !c.isGameOver();
  } catch {
    return false;
  }
}

function findKing(c: Chess, color: 'w' | 'b'): Square | null {
  for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
  return null;
}

export function materialBalance(c: Chess, color: 'w' | 'b'): number {
  const V: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let s = 0;
  for (const row of c.board()) for (const p of row) if (p) s += (p.color === color ? 1 : -1) * V[p.type];
  return s;
}
