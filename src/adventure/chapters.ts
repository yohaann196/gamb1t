import type { PortraitSpec } from '../data/legends';

/** The story so far, chapter by chapter (shown in the Story Log). */
export interface ChapterInfo {
  n: number;
  title: string;
  status: 'available' | 'coming-soon';
  summary: string;
}

export const CHAPTERS: ChapterInfo[] = [
  {
    n: 1,
    title: 'Dethrone the Seven',
    status: 'available',
    summary:
      "Seven legends shattered the Crown of the Sixty-Four and outlawed en passant. Levy 'GothamChess' Rozzman, the last student of a burned academy, crosses eight realms with Passant, the ghost of en passant. He takes the seven thrones one guard and one boss phase at a time, and learns who really broke the Crown: a Witty Alien with a 9999 rating and a gambit that should not work.",
  },
  {
    n: 2,
    title: 'The Rifting Age',
    status: 'coming-soon',
    summary:
      "With the Seven gone, the realm races into an industrial age. Rail lines cut across the meadows, smokestacks rise over the Citadel and the map itself begins to change. Then the rifts open: tears in the board that swallow squares at random. Behind them sits Mittens, the 1-Elo cat, the villain of Chapter 2. And Stockfish, who used to sell you engine lines from a stall in the marsh, finally steps out from behind it.",
  },
];

/** Mittens, the 1-Elo cat (Chapter 2's villain). */
export const MITTENS = {
  name: 'Mittens',
  color: '#b8b5c4',
  spec: { kind: 'cat', skin: '#b8b5c4', hair: '#000', hairStyle: 'short', eyes: '#0b0b12', eyeShape: 'round', accessory: 'none', age: 'adult' } as unknown as PortraitSpec,
};
