import type { PortraitSpec } from '../data/legends';
import type { BiomeId } from './world';

/**
 * Five legends of chess lore wander the realm as travelling merchants, each with
 * a look of their own and two goods nobody else sells.
 */

export type PeddlerId = 'turk' | 'stockfish' | 'hippo' | 'bongcloud' | 'knook';

export interface Good {
  id: string;
  name: string;
  desc: string;
  price: number;
  icon: string;
  /** consumable stacked in AdventureState.items */
  item?: string;
  /** a cosmetic granted forever */
  unlock?: string;
  /** an instant effect handled by the shop */
  instant?: 'heal_hero';
  /** max you can hold (consumables) */
  max?: number;
}

export interface Peddler {
  id: PeddlerId;
  name: string;
  title: string;
  color: string;
  region: BiomeId;
  spec: PortraitSpec;
  /** the real chess history behind them */
  lore: string;
  intro: string;
  reply: string;
  pitch: string;
  greet: string[];
  bye: string;
  goods: Good[];
}

const base = { hair: '#000', hairStyle: 'short', eyes: '#0b0b12', eyeShape: 'round', accessory: 'none', age: 'adult' } as const;

export const PEDDLERS: Peddler[] = [
  {
    id: 'turk',
    name: 'The Mechanical Turk',
    title: 'Automaton of 1770',
    color: '#d4a373',
    region: 'meadow',
    spec: { ...base, kind: 'turk', skin: '#d4a373', outfit: '#7b2d26', trim: '#ffd166' } as PortraitSpec,
    lore: 'In 1770 a clockwork Turk toured the courts of Europe and beat Napoleon and Benjamin Franklin. A human master was hiding in the cabinet the whole time.',
    intro: '*click* *whirr* GREETINGS, TRAVELLER. I AM A FULLY MECHANICAL CHESS AUTOMATON. THERE IS ABSOLUTELY NOBODY INSIDE THIS CABINET.',
    reply: 'I can hear someone breathing in there.',
    pitch: 'THAT IS THE SOUND OF... GEARS. BUY SOMETHING. *cough*',
    greet: ['*whirr* WELCOME BACK. THE GEARS REMEMBER YOU.', 'I BEAT NAPOLEON, YOU KNOW. HE CHEATED. I DID NOT. ...MUCH.', '*muffled sneeze from inside the cabinet*'],
    bye: 'FAREWELL. *clunk* *someone inside whispers: "is he gone?"*',
    goods: [
      { id: 'turk-time', name: 'Clockwork Time', desc: '+30 seconds on your clock in your next timed battle.', price: 55, icon: '⏱', item: 'clockwork_time', max: 5 },
      { id: 'turk-board', name: 'Automaton Board', desc: 'Board skin: brass and walnut, straight off the Turk\'s cabinet.', price: 220, icon: '▦', unlock: 'board-turk' },
    ],
  },
  {
    id: 'stockfish',
    name: 'Stockfish',
    title: 'The Fish That Calculates',
    color: '#4cc9f0',
    region: 'marsh',
    spec: { ...base, kind: 'fish', skin: '#4cc9f0', outfit: '#1b263b', trim: '#ffd166' } as PortraitSpec,
    lore: 'Stockfish is the strongest open-source chess engine ever built. Every eval bar you have ever stared at was probably this fish.',
    intro: 'Blub. Evaluation of your current life: minus 2.4. Recommended move: buy something from me.',
    reply: 'A talking fish. Sure. Why not. I fought an alien this week.',
    pitch: 'I see 40 moves deep. I see you buying an Engine Line. Blub.',
    greet: ['Blub. +0.3. Slightly better for you today.', 'I have calculated 70 million positions since you walked in. You are still standing there.', 'Do not ask me about Leela. We do not talk about Leela.'],
    bye: 'Blub. Best move: leave. Second-best move: come back with gold.',
    goods: [
      { id: 'fish-line', name: 'Engine Line', desc: "One free Oracle's Eye (best move) in your next battle.", price: 45, icon: '👁', item: 'engine_line', max: 5 },
      { id: 'fish-eval', name: 'Eval Bar Rental', desc: 'See the evaluation bar for your next 3 battles.', price: 90, icon: '📊', item: 'eval_rental', max: 9 },
    ],
  },
  {
    id: 'hippo',
    name: 'The Hippopotamus',
    title: 'Keeper of the Hippo Defence',
    color: '#9a8c98',
    region: 'forest',
    spec: { ...base, kind: 'hippo', skin: '#9a8c98', outfit: '#4a4e69', trim: '#c9ada7' } as PortraitSpec,
    lore: 'The Hippopotamus Defence puts every pawn on the third rank and every piece behind them, then waits. Garry Kasparov once lost to it. Probably.',
    intro: '...', 
    reply: 'Hello? Mr. Hippo? Are you... open?',
    pitch: '*the hippo slowly pushes a crate toward you. It has not moved from the third rank in years.*',
    greet: ['...', '*the hippo blinks. Very slowly.*', '*a pawn on the third rank. A pawn on the third rank. A pawn on the third rank.*'],
    bye: '*the hippo returns to waiting. It is very good at waiting.*',
    goods: [
      { id: 'hippo-hide', name: 'Hippo Hide Poultice', desc: 'Restores all of your health right now. Thick skin, thicker hide.', price: 60, icon: '🩹', instant: 'heal_hero' },
      { id: 'hippo-tea', name: 'Fortress Tea', desc: 'Start each of your next 3 battles with +15 Energy.', price: 70, icon: '🍵', item: 'fortress_tea', max: 9 },
    ],
  },
  {
    id: 'bongcloud',
    name: 'The Bongcloud',
    title: 'The Most Disrespectful Opening',
    color: '#e0c3fc',
    region: 'sakura',
    spec: { ...base, kind: 'cloud', skin: '#f8f7ff', outfit: '#c8b6ff', trim: '#ffd166' } as PortraitSpec,
    lore: '1.e4 e5 2.Ke2. A joke opening, until two world champions played it against each other in an official event in 2021.',
    intro: 'Duuude. Your king is just, like, standing there? Behind his pawns? Let him WALK, man. Let him see the board.',
    reply: 'Is that a king riding on a cloud?',
    pitch: 'Ke2, bro. Ke2 is a lifestyle. Want some gear?',
    greet: ['Ke2, my guy.', 'Castling is just running away with extra steps, dude.', 'Your king looks stressed. Let him out.'],
    bye: 'Stay floaty. Ke2 forever.',
    goods: [
      { id: 'cloud-boots', name: 'Bongcloud Boots', desc: 'Outfit: cloud-white and lavender. Walk like a king on move two.', price: 180, icon: '☁', unlock: 'outfit-bongcloud' },
      { id: 'cloud-escort', name: 'Royal Escort', desc: 'Start your next battle with +30 Energy.', price: 50, icon: '♚', item: 'royal_escort', max: 5 },
    ],
  },
  {
    id: 'knook',
    name: 'The Knook',
    title: 'Forbidden Piece of the Forums',
    color: '#ff70a6',
    region: 'volcano',
    spec: { ...base, kind: 'knook', skin: '#ff70a6', outfit: '#3a0ca3', trim: '#ffd166' } as PortraitSpec,
    lore: 'A knight and a rook, fused. Born on a forum where people promote to it, google en passant, and say "holy hell". It is not a legal piece. It does not care.',
    intro: 'HOLY HELL. A customer. New response just dropped. I move like a knight AND a rook. Is that legal? No. Am I here? Yes.',
    reply: 'You are... not a real piece.',
    pitch: 'Neither is half of what happens in your games, bro. Buy an Illegal Move.',
    greet: ['Holy hell.', 'Google en passant. Then google me. Then buy something.', 'Il Vaticano.'],
    bye: 'Promote to knook. Trust.',
    goods: [
      { id: 'knook-move', name: 'Illegal Move', desc: 'One free Rally (take back a move) in your next battle.', price: 50, icon: '↺', item: 'illegal_move', max: 5 },
      { id: 'knook-set', name: 'Anarchy Set', desc: 'Piece skin: hot pink and electric violet. Banned in six countries.', price: 200, icon: '♞', unlock: 'pieces-anarchy' },
    ],
  },
];

export const PEDDLER_BY_ID: Record<string, Peddler> = Object.fromEntries(PEDDLERS.map((p) => [p.id, p]));
