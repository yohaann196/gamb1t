/**
 * Famous studies and miniatures, used as vault puzzles for the Crown relics.
 * `moves` is the full UCI line; solver plays the side to move in `fen`
 * (unlike generated puzzles, there is no pre-move by the opponent).
 */
export interface Study {
  id: string;
  name: string;
  intro: string;
  fen: string;
  moves: string[];
  /** goal shown to the player */
  goal: string;
  /** accept engine-equivalent alternatives */
  engineJudge: boolean;
  rating: number;
}

export const STUDIES: Record<string, Study> = {
  saavedra: {
    id: 'saavedra',
    name: 'The Saavedra Position',
    intro: 'A priest once found that the mightiest promotion is not always a queen. White to play and win.',
    fen: '8/8/1KP5/3r4/8/8/8/k7 w - - 0 1',
    moves: ['c6c7', 'd5d6', 'b6b5', 'd6d5', 'b5b4', 'd5d4', 'b4b3', 'd4d3', 'b3c2', 'd3d4', 'c7c8r', 'd4a4', 'c2b3'],
    goal: 'White to play and win',
    engineJudge: true,
    rating: 2300,
  },
  reti: {
    id: 'reti',
    name: 'Réti\'s Endgame Study',
    intro: 'A king cannot catch the pawn. Everyone knows this. Everyone is wrong. White to play and draw.',
    fen: '7K/8/k1P5/7p/8/8/8/8 w - - 0 1',
    moves: ['h8g7', 'h5h4', 'g7f6', 'a6b6', 'f6e5', 'b6c6', 'e5f4'],
    goal: 'White to play and draw',
    engineJudge: true,
    rating: 2100,
  },
  lucena: {
    id: 'lucena',
    name: 'The Lucena Bridge',
    intro: 'The king is boxed in front of its pawn. Build a bridge. White to play and win.',
    fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    moves: ['c1d1', 'd8e7', 'd1d4', 'a2a1', 'b8c7', 'a1c1', 'c7b6', 'c1b1', 'b6c6', 'b1c1', 'c6b5', 'c1b1', 'd4b4'],
    goal: 'White to play and win',
    engineJudge: true,
    rating: 2000,
  },
  philidor: {
    id: 'philidor',
    name: 'Philidor\'s Legacy',
    intro: 'A queen offered, a king buried alive by its own soldiers. White to play and mate.',
    fen: '4r2k/6pp/8/3Q2N1/8/8/6PP/6K1 w - - 0 1',
    moves: ['g5f7', 'h8g8', 'f7h6', 'g8h8', 'd5g8', 'e8g8', 'h6f7'],
    goal: 'White to play and mate in 4',
    engineJudge: true,
    rating: 1800,
  },
  opera: {
    id: 'opera',
    name: 'The Opera Game',
    intro: 'Paris, 1858. A duke and a count in a private box. A young man finishes them in style. White to play and mate.',
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 18',
    moves: ['b3b8', 'd7b8', 'd1d8'],
    goal: 'White to play and mate in 2',
    engineJudge: true,
    rating: 1600,
  },
  legal: {
    id: 'legal',
    name: 'Légal\'s Trap',
    intro: 'The bishop pins the knight to the queen. Surely the knight cannot move... White to play and win.',
    fen: 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5',
    moves: ['f3e5', 'g4d1', 'c4f7', 'e8e7', 'c3d5'],
    goal: 'White to play and win',
    engineJudge: false,
    rating: 1500,
  },
};
