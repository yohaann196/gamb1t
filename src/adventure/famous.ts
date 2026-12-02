import type { BiomeId } from './world';
import type { PieceType } from '../core/types';

/** Lore stones that retell the most famous games ever played (names lightly changed, like everyone else's). */
export interface FamousGame {
  id: string;
  title: string;
  where: string;
  region: BiomeId;
  /** short retelling, three beats */
  beats: string[];
  /** the killer move */
  move: string;
  piece: PieceType;
  moral: string;
}

export const FAMOUS_GAMES: FamousGame[] = [
  {
    id: 'immortal',
    title: 'The Immortal Game',
    where: 'London, 1851 · Anderssohn vs Kieseritz',
    region: 'meadow',
    beats: ['A casual game, played between rounds of the first great tournament.', 'White gave away a bishop. Then both rooks. Then the queen.', 'With almost nothing left, three minor pieces hunted the king down.'],
    move: '23.Be7#',
    piece: 'b',
    moral: 'Material is a suggestion. The king is the only piece that matters.',
  },
  {
    id: 'evergreen',
    title: 'The Evergreen Game',
    where: 'Berlin, 1852 · Anderssohn vs Dufresné',
    region: 'forest',
    beats: ['A year after the Immortal, the same master struck again.', 'He threw his queen onto d7 with check. It was taken.', 'Then a rook check, a bishop check, and mate. The game stays green forever.'],
    move: '21.Qxd7+!!',
    piece: 'q',
    moral: 'A sacrifice is a question. Make sure you know the answer.',
  },
  {
    id: 'opera',
    title: 'The Opera Game',
    where: 'Paris Opera House, 1858 · Paul Morphey vs a Duke and a Count',
    region: 'sakura',
    beats: ['Two noblemen, playing together, during an opera they did not want to watch.', 'Morphey developed every piece, then opened every line toward the king.', 'A queen sacrifice on b8, and a rook delivered mate on d8.'],
    move: '17.Qb8+! Nxb8 18.Rd8#',
    piece: 'r',
    moral: 'Develop your pieces. All of them. Even during an opera.',
  },
  {
    id: 'century',
    title: 'The Game of the Century',
    where: 'New York, 1956 · Donald Burne vs Bobby Fyscher (age 13)',
    region: 'desert',
    beats: ['A thirteen-year-old sat down against one of the best players in the country.', 'On move seventeen, he left his queen hanging. On purpose.', 'His minor pieces swarmed the board in a windmill of checks, and the man resigned.'],
    move: '17...Be6!!',
    piece: 'b',
    moral: 'Genius does not ask how old you are.',
  },
  {
    id: 'blue',
    title: 'The Blue Golem',
    where: 'New York, 1997 · Garri Kasparoth vs the Blue Golem',
    region: 'snow',
    beats: ['The greatest human player agreed to a rematch against a machine the size of two refrigerators.', 'In the sixth game, the human resigned after nineteen moves.', 'For the first time, a computer had beaten the world champion in a match. Chess was never the same.'],
    move: '19.c4 (1-0)',
    piece: 'k',
    moral: 'Machines calculate. People still choose what is beautiful.',
  },
];

export const FAMOUS_BY_ID: Record<string, FamousGame> = Object.fromEntries(FAMOUS_GAMES.map((g) => [g.id, g]));
