/**
 * Rated Match: a quick game against an opponent near your career rating,
 * outside the story. The fastest way to climb the profile rating.
 */
import type { FormatId } from '../chess/formats';
import type { Persona } from '../chess/ai';
import { Rng } from '../core/rng';

export const MATCH_CONTROLS: { id: FormatId; name: string; note: string }[] = [
  { id: 'bullet', name: 'Bullet 1+0', note: 'one minute, no increment' },
  { id: 'blitz', name: 'Blitz 3+0', note: 'three minutes' },
  { id: 'duel', name: 'Rapid 5+0', note: 'five minutes' },
  { id: 'championship', name: 'Rapid 10+5', note: 'ten minutes, +5 a move' },
];

const HANDLES = [
  'Sicilian Sam', 'PawnStorm Pete', 'KnightOwl', 'Fianchetto Fred', 'Caro-Kann Kate', 'Zugzwang Zoe', 'Rookie Rook',
  'Blundermore', 'Gambit Quinn', 'Hedgehog Hana', 'Grob Gremlin', 'London Larry', 'Stonewall Stan', 'Dragon Dani',
  'Ladder Mate Lu', 'Smothered Sid', 'Isolani Ida', 'Outpost Otto', 'Tempo Tess', 'Berlin Wall Bo',
];
/** Opening lines (SAN, space separated) for the handles that name one: [as White, as Black]. */
const BOOKS: Record<string, [string[], string[]]> = {
  'Sicilian Sam': [['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3'], ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6', 'e4 c5']],
  'Caro-Kann Kate': [['e4 c6 d4 d5 e5 Bf5'], ['e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', 'e4 c6 d4 d5 e5 Bf5', 'e4 c6']],
  'London Larry': [['d4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2', 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2'], ['d4 d5 c4 e6', 'e4 e5']],
  'Stonewall Stan': [['d4 d5 e3 Nf6 Bd3 e6 f4'], ['d4 e6 c4 f5 Nc3 Nf6 g3 d5', 'e4 e6']],
  'Dragon Dani': [['e4 e5 Nf3 Nc6 Bc4'], ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', 'd4 Nf6 c4 g6']],
  'Grob Gremlin': [['g4 d5 Bg2 Bxg4 c4', 'g4 e5 Bg2 d5 c4'], ['e4 g5', 'd4 g5']],
  'Berlin Wall Bo': [['e4 e5 Nf3 Nc6 Bb5'], ['e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8', 'd4 d5 c4 e6']],
  'Gambit Quinn': [['d4 d5 c4 dxc4 e4', 'e4 e5 f4 exf4 Nf3'], ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5', 'd4 e5 dxe5 Nc6']],
  'Hedgehog Hana': [['c4 c5 Nf3 Nf6 g3 b6 Bg2 Bb7 O-O e6'], ['c4 c5 Nf3 Nf6 Nc3 e6 g3 b6 Bg2 Bb7 O-O Be7', 'e4 c5 Nf3 e6', 'd4 Nf6 c4 e6 Nf3 b6']],
  'Fianchetto Fred': [['g3 d5 Bg2 Nf6 Nf3 c6 O-O', 'Nf3 d5 g3 Nf6 Bg2'], ['e4 g6 d4 Bg7', 'd4 Nf6 c4 g6 Nc3 Bg7']],
  'Ladder Mate Lu': [['e4 e5 Qh5 Nc6 Bc4'], ['e4 e5 Nf3 Nc6']],
};

const STYLES: Persona['style'][] = ['sharp', 'positional', 'universal', 'endgame', 'speed'];
const STYLE_NAME: Record<Persona['style'], string> = { sharp: 'attacker', positional: 'positional grinder', universal: 'all-rounder', endgame: 'endgame specialist', speed: 'speed demon' };

export interface MatchOpponent {
  name: string;
  rating: number;
  style: Persona['style'];
  styleName: string;
  /** the opening book for each colour the opponent might play */
  book: { w: string[]; b: string[] };
}

/** An opponent within about 80 points of `rating`. */
export function matchOpponent(rating: number, seed: number): MatchOpponent {
  const r = new Rng(seed);
  const style = r.pick(STYLES);
  const name = r.pick(HANDLES);
  const bk = BOOKS[name];
  return { name, rating: Math.max(300, Math.round(rating + (r.next() * 160 - 80))), style, styleName: bk ? `${STYLE_NAME[style]} who lives by the book` : STYLE_NAME[style], book: { w: bk?.[0] ?? [], b: bk?.[1] ?? [] } };
}
