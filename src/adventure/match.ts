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
const STYLES: Persona['style'][] = ['sharp', 'positional', 'universal', 'endgame', 'speed'];
const STYLE_NAME: Record<Persona['style'], string> = { sharp: 'attacker', positional: 'positional grinder', universal: 'all-rounder', endgame: 'endgame specialist', speed: 'speed demon' };

export interface MatchOpponent {
  name: string;
  rating: number;
  style: Persona['style'];
  styleName: string;
}

/** An opponent within about 80 points of `rating`. */
export function matchOpponent(rating: number, seed: number): MatchOpponent {
  const r = new Rng(seed);
  const style = r.pick(STYLES);
  return { name: r.pick(HANDLES), rating: Math.max(300, Math.round(rating + (r.next() * 160 - 80))), style, styleName: STYLE_NAME[style] };
}
