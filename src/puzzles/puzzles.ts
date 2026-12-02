import type { PieceType } from '../core/types';
import { STUDIES, type Study } from './studies';
import { Rng } from '../core/rng';

export interface Puzzle {
  id: string;
  fen: string;
  /** For generated puzzles moves[0] is the opponent's setup move; studies have none. */
  moves: string[];
  rating: number;
  themes: string[];
  pieces: string;
  premove: boolean;
  engineJudge: boolean;
  name?: string;
  intro?: string;
  goal?: string;
}

let pool: Puzzle[] = [];
let loading: Promise<Puzzle[]> | null = null;

/** A tiny built-in set so the game works even before the puzzle file loads. */
const FALLBACK: [string, string, number, string, string][] = [
  ['6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', '_ a1a8', 600, 'mate mateIn1 backRankMate', 'r'],
  ['r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1', '_ f3f7', 700, 'mate mateIn1', 'q'],
  ['6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', '_ g5f7', 800, 'mate mateIn1 smotheredMate', 'n'],
  ['4k3/8/8/3q4/8/8/1N6/4K3 w - - 0 1', '_ b2c4', 900, 'fork', 'n'],
  ['r3k3/8/8/1N1q4/8/8/8/4K3 w - - 0 1', '_ b5c7', 950, 'fork', 'n'],
  ['4k3/8/4q3/8/8/8/4R3/4K3 w - - 0 1', '_ e2e6', 650, 'hangingPiece', 'r'],
  ['3qk3/8/8/8/1B6/8/8/4K3 w - - 0 1', '_ b4a5', 1000, 'skewer', 'b'],
  ['8/1P6/8/8/8/8/k7/6K1 w - - 0 1', '_ b7b8q', 500, 'promotion', 'p'],
];

function fromRow(r: [string, string, number, string, string], i: number): Puzzle {
  const mv = r[1].split(' ');
  const premove = mv[0] !== '_';
  return { id: `z${i}`, fen: r[0], moves: premove ? mv : mv.slice(1), rating: r[2], themes: r[3].split(' '), pieces: r[4], premove, engineJudge: false };
}

export function loadPuzzles(): Promise<Puzzle[]> {
  if (loading) return loading;
  pool = FALLBACK.map((r, i) => fromRow(r, 10000 + i));
  loading = fetch(`${import.meta.env.BASE_URL ?? './'}data/puzzles.json`)
    .then((r) => (r.ok ? r.json() : []))
    .then((rows: [string, string, number, string, string][]) => {
      if (rows.length) pool = rows.map((r, i) => fromRow(r, i));
      return pool;
    })
    .catch(() => pool);
  return loading;
}

export function puzzlePool() {
  return pool;
}

export function studyPuzzle(id: string): Puzzle | null {
  const s: Study | undefined = STUDIES[id];
  if (!s) return null;
  return { id: `study-${s.id}`, fen: s.fen, moves: s.moves, rating: s.rating, themes: ['study'], pieces: '', premove: false, engineJudge: s.engineJudge, name: s.name, intro: s.intro, goal: s.goal };
}

/**
 * Choose a puzzle close to a target rating, optionally requiring the solver to
 * move a given piece type, avoiding already-seen ids.
 */
export function pickPuzzle(target: number, opts: { piece?: PieceType; seen?: string[]; rng: Rng; spread?: number; minMoves?: number }): Puzzle {
  const seen = new Set(opts.seen ?? []);
  const spread = opts.spread ?? 150;
  let cands = pool.filter((p) => !seen.has(p.id));
  if (opts.piece) {
    const withPiece = cands.filter((p) => p.pieces.includes(opts.piece!));
    if (withPiece.length >= 3) cands = withPiece;
  }
  if (opts.minMoves) {
    const long = cands.filter((p) => Math.ceil((p.moves.length - (p.premove ? 1 : 0)) / 2) >= opts.minMoves!);
    if (long.length >= 3) cands = long;
  }
  if (!cands.length) cands = pool;
  const near = cands.filter((p) => Math.abs(p.rating - target) <= spread);
  if (near.length) return opts.rng.pick(near);
  // nearest available
  let best = cands[0];
  for (const p of cands) if (Math.abs(p.rating - target) < Math.abs(best.rating - target)) best = p;
  return best;
}

export const THEME_LABEL: Record<string, string> = {
  oneMove: 'One move',
  middlegame: 'Middlegame',
  opening: 'Opening',
  short: 'Two moves',
  long: 'Three moves',
  veryLong: 'Long combination',
  minorPieceEndgame: 'Minor-piece endgame',
  castling: 'Castling',
  mate: 'Checkmate',
  mateIn1: 'Mate in 1',
  mateIn2: 'Mate in 2',
  mateIn3: 'Mate in 3',
  mateIn4: 'Mate in 4',
  mateIn5: 'Mate in 5',
  fork: 'Fork',
  pin: 'Pin',
  skewer: 'Skewer',
  sacrifice: 'Sacrifice',
  backRankMate: 'Back-rank mate',
  smotheredMate: 'Smothered mate',
  promotion: 'Promotion',
  underPromotion: 'Underpromotion',
  discoveredAttack: 'Discovered attack',
  discoveredCheck: 'Discovered check',
  hangingPiece: 'Hanging piece',
  quietMove: 'Quiet move',
  endgame: 'Endgame',
  pawnEndgame: 'Pawn endgame',
  rookEndgame: 'Rook endgame',
  queenEndgame: 'Queen endgame',
  enPassant: 'En passant',
  study: 'Classic study',
};
