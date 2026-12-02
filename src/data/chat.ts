/**
 * Gotham's stream chat: reaction pools for funny moments. Usernames are made
 * up; messages are written in chess-stream chat style.
 */

export type ChatEvent =
  | 'death' | 'revive' | 'blunder' | 'sacrifice' | 'en_passant' | 'flag_win' | 'flag_loss' | 'absorb' | 'spare'
  | 'alien' | 'arena_win' | 'cosmetic' | 'barrier' | 'win' | 'loss' | 'boss_win' | 'check' | 'promotion' | 'guard' | 'start';

const USERS = [
  'pawnstorm99', 'xX_bongcloud_Xx', 'caro_kann_enjoyer', 'hangingqueen', 'luft_enthusiast', 'zugzwang_zach', 'NimzoLarsen', 'gothamfan1997',
  'blundercheck', 'fianchetto_fred', 'IM_not_a_GM', 'sicilian_sally', 'stockfish_intern', 'eval_bar_andy', 'rookie_rook', 'premove_pete',
  'knightmare', 'the_london_system', 'kingswalk', 'tilted_tom', 'botez_gambit_bot', 'opposite_castling', 'holy_hell_hank', 'en_passant_enjoyer',
];

const POOLS: Record<ChatEvent, string[]> = {
  death: ["he's cooked", 'L', 'LMAO', 'KEKW', '-2 elo', 'unlucky', 'chat is this real', 'certified blunder moment', 'he hung the KING', 'rip bozo', 'F', 'F', 'F', 'not like this'],
  revive: ['HE IS BACK', 'actual zombie', 'holy hell', 'google en passant', 'new response just dropped', 'W ghost pawn', 'PASSANT CARRIES', 'respawn speedrun'],
  blunder: ['?? ', 'blundered', 'he did NOT see that', 'eval bar just fell off the screen', 'stockfish is crying', '-5', "that's a hang", "ladies and gentlemen... it's over", 'oh no no no', 'unlucky'],
  sacrifice: ['!!', 'BRILLIANT', 'Tal would be proud', 'sac everything', 'HE SACKED IT', 'Pog', 'POGGERS', 'galaxy brain', 'the rook... is gone'],
  en_passant: ['HOLY HELL', 'GOOGLE EN PASSANT', 'NEW RESPONSE JUST DROPPED', 'actual zombie', 'call the exorcist', 'il vaticano', 'knight bishop rook queen... wait', 'holy hell', 'holy hell', 'HOLY HELL'],
  flag_win: ['FLAGGED', 'time scramble W', 'clock management diff', 'bullet god', 'he won on TIME KEKW'],
  flag_loss: ['flagged LMAO', 'clock was ticking bro', 'he forgot about the clock', 'time pressure L', 'move faster ffs'],
  absorb: ['RUTHLESS', 'villain arc', 'bro just ate a grandmaster', 'devourer route confirmed', 'no mercy', 'dark gotham era'],
  spare: ['W mercy', 'wholesome', 'friendship ended with elo', 'sportsmanship diff', 'peacemaker route'],
  alien: ['is that witty??', 'ALIEN', 'witty alien cameo LETS GO', 'beam me up', 'ufo spotted', 'area 64', 'take me to your engine'],
  arena_win: ['GLADIATOR', 'ARE YOU NOT ENTERTAINED', 'colosseum W', 'crowd goes wild', 'champion arc'],
  cosmetic: ['drip', 'sick skin', 'that board is clean', 'fashion diff', 'new fit W'],
  barrier: ['bro it is a WALL', 'skill issue', 'read the sign', "that's a barrier", 'boing'],
  win: ['W', 'GG', 'EZ', 'clean', 'GG WP', 'W streamer', "let's GOOO"],
  loss: ['L', 'gg go next', 'unlucky', 'rematch', 'it happens', 'tilted'],
  boss_win: ['DETHRONED', 'ONE MORE THRONE', 'history', 'clip it', "LET'S GOOOO", 'W W W W'],
  check: ['check', 'CHECK', "he's attacking", 'king is in danger'],
  promotion: ['QUEEN', 'promotion W', 'pawn glow up', 'new queen just dropped'],
  guard: ['guard down', 'next', 'too easy', 'bodyguard diff'],
  start: ['hi gotham', 'first', 'LETS GO', 'hype', 'pog stream'],
};

const DONOS: Partial<Record<ChatEvent, string[]>> = {
  death: ['$5: please learn the Caro-Kann', '$2: buying a respawn'],
  en_passant: ['$10: GOOGLE EN PASSANT', '$4.20: holy hell'],
  boss_win: ['$50: DETHRONE THEM ALL', '$20: clip of the year'],
  sacrifice: ['$5: sac the rook every game pls'],
  alien: ['$9.99: tell witty I said hi'],
};

let seed = 1;
const rnd = () => {
  seed = (seed * 16807 + Date.now()) % 2147483647;
  return seed / 2147483647;
};
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length) % a.length];

/** A burst of chat lines ("user: message") for an event. */
export function chatBurst(ev: ChatEvent, n = 6): string[] {
  const pool = POOLS[ev];
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(`${pick(USERS)}: ${pick(pool)}`);
  const dono = DONOS[ev];
  if (dono && rnd() < 0.6) out.splice(Math.min(out.length, 2 + Math.floor(rnd() * 3)), 0, `★ ${pick(USERS)} donated ${pick(dono)}`);
  return out;
}
