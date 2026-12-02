import { Chess, type Move, type Square } from 'chess.js';

/**
 * Chess lore that the game notices: famous traps, memes and patterns.
 * Each is detected from the game's move log after every move (both sides).
 */

export type SecretId =
  | 'alien_gambit'
  | 'martian_gambit'
  | 'fools_mate'
  | 'scholars_mate'
  | 'bongcloud'
  | 'botez_gambit'
  | 'il_vaticano'
  | 'fried_liver'
  | 'laskers_trap'
  | 'legals_mate'
  | 'anastasias_mate'
  | 'holy_knight';

export interface SecretInfo {
  id: SecretId;
  name: string;
  kanji: string;
  /** what it is, in one line (shown in the cutscene and the Secrets quest) */
  what: string;
  /** hint shown while it is still undiscovered */
  hint: string;
  color: string;
}

export const SECRETS: SecretInfo[] = [
  { id: 'alien_gambit', name: 'The Alien Gambit', kanji: '異星', what: 'Witty Alien sacrifices a knight on f7 against the Caro-Kann. It works about 1% of the time.', hint: 'Answer a visitor from the stars with c6.', color: '#7ddc6b' },
  { id: 'martian_gambit', name: 'The Martian Gambit', kanji: '火星', what: 'After 4...Bf5, Witty jumps to g5 anyway. Science has no explanation.', hint: 'Develop your light bishop early against the visitor.', color: '#ff7b54' },
  { id: 'fools_mate', name: "Fool's Mate", kanji: '愚', what: 'Checkmate in two moves. The fastest mate in chess.', hint: 'Weaken the f and g pawns early. Or punish someone who did.', color: '#ffd166' },
  { id: 'scholars_mate', name: "Scholar's Mate", kanji: '学', what: 'Queen and bishop gang up on f7. Every beginner falls for it once.', hint: 'Queen and bishop, one target: f7.', color: '#9ad1ff' },
  { id: 'bongcloud', name: 'The Bongcloud', kanji: '雲', what: 'Moving your king on move two. The most disrespectful opening ever played at the top level.', hint: 'Your king wants to see the world. On move two.', color: '#c77dff' },
  { id: 'botez_gambit', name: 'The Botez Gambit', kanji: '后', what: 'Losing your queen for nothing in the opening. Named in honour of the sisters who perfected it.', hint: 'Lose your queen early. For free. On purpose? Sure.', color: '#ff5d73' },
  { id: 'il_vaticano', name: 'Il Vaticano', kanji: '聖', what: 'Two bishops, two squares apart, two enemy pieces trapped between them. Holy.', hint: 'Line up your bishops on one rank with two enemies between.', color: '#ffe8a3' },
  { id: 'fried_liver', name: 'The Fried Liver', kanji: '肝', what: 'Nxf7 in the Two Knights Defence. The king takes a walk it will not enjoy.', hint: 'Two Knights Defence. Knight to g5. Then the f7 square.', color: '#ff9f1c' },
  { id: 'laskers_trap', name: "Lasker's Trap", kanji: '罠', what: 'Underpromoting to a knight with check in the Albin Countergambit. A trap older than your grandparents.', hint: 'Albin Countergambit. Promote to something unexpected.', color: '#06d6a0' },
  { id: 'legals_mate', name: "Légal's Mate", kanji: '罠', what: 'Give up the queen, then mate with the minor pieces. From 1750 and still working.', hint: 'Let them take your queen, then mate with your minor pieces.', color: '#ffd166' },
  { id: 'anastasias_mate', name: "Anastasia's Mate", kanji: '詩', what: 'A knight and a rook trap the king on the edge. Named after a novel from 1803.', hint: 'Knight and rook. King on the edge of the board.', color: '#ff70a6' },
  { id: 'holy_knight', name: 'The Holy Knight', kanji: '騎', what: 'Promoting to a knight, with check. The rarest promotion of all.', hint: 'Promote. But not to a queen. Make it check.', color: '#4cc9f0' },
];

export const SECRET_BY_ID: Record<string, SecretInfo> = Object.fromEntries(SECRETS.map((s) => [s.id, s]));

const sans = (log: Move[]) => log.map((m) => m.san);
const startsWith = (h: string[], line: string) => line.split(' ').every((x, i) => h[i] === x);

export function detectSecrets(log: Move[], after: Chess): SecretId[] {
  try {
    return detect(log, after);
  } catch {
    return [];
  }
}

function detect(log: Move[], after: Chess): SecretId[] {
  const out: SecretId[] = [];
  if (!log.length) return out;
  const h = sans(log);
  const n = h.length;
  const m = log[n - 1];
  const mate = after.isCheckmate();

  // Witty's gambits (standard Caro-Kann start)
  if (startsWith(h, 'e4 c6 d4 d5 Nc3 dxe4 Nxe4')) {
    if (n === 11 && h[7] === 'Nf6' && h[8] === 'Ng5' && m.san.startsWith('Nxf7')) out.push('alien_gambit');
    if (n === 9 && h[7] === 'Bf5' && m.san === 'Ng5') out.push('martian_gambit');
  }
  if (mate && n <= 4) out.push('fools_mate');
  if (mate && n <= 16 && n > 4 && /^Qxf[27]#$/.test(m.san)) out.push('scholars_mate');
  if ((n === 3 && m.san === 'Ke2') || (n === 4 && m.san === 'Ke7')) out.push('bongcloud');
  // Botez: a queen was just captured and its owner cannot take a queen back
  // (a queen trade is not a Botez: the previous move must not have taken a queen too)
  if (n <= 30 && m.captured === 'q' && log[n - 2]?.captured !== 'q' && !after.moves({ verbose: true }).some((x) => x.captured === 'q')) out.push('botez_gambit');
  if (isVaticano(after, m.color)) out.push('il_vaticano');
  if (m.san.startsWith('Nxf7') && startsWith(h, 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5')) out.push('fried_liver');
  if (/=N\+?#?$/.test(m.san) && startsWith(h, 'd4 d5 c4 e5') && m.to === 'g1') out.push('laskers_trap');
  if (mate && n <= 30 && ['n', 'b'].includes(m.piece) && !hasQueen(after, m.color)) {
    const lostQueenRecently = log.slice(-6).some((x) => x.captured === 'q' && x.color !== m.color);
    if (lostQueenRecently) out.push('legals_mate');
  }
  if (mate && isAnastasia(after, m)) out.push('anastasias_mate');
  if (m.promotion === 'n' && (m.san.endsWith('+') || m.san.endsWith('#'))) out.push('holy_knight');
  return out;
}

function hasQueen(c: Chess, color: 'w' | 'b') {
  return c.board().flat().some((p) => p && p.type === 'q' && p.color === color);
}

const FILES = 'abcdefgh';

function isVaticano(c: Chess, color: 'w' | 'b') {
  const bishops: Square[] = [];
  for (const row of c.board()) for (const p of row) if (p && p.type === 'b' && p.color === color) bishops.push(p.square);
  for (let i = 0; i < bishops.length; i++)
    for (let j = i + 1; j < bishops.length; j++) {
      const a = bishops[i], b = bishops[j];
      if (a[1] !== b[1] || Math.abs(FILES.indexOf(a[0]) - FILES.indexOf(b[0])) !== 3) continue;
      const lo = Math.min(FILES.indexOf(a[0]), FILES.indexOf(b[0]));
      const between = [1, 2].map((d) => c.get(`${FILES[lo + d]}${a[1]}` as Square));
      if (between.every((p) => p && p.color !== color && p.type !== 'k')) return true;
    }
  return false;
}

function isAnastasia(c: Chess, m: Move) {
  if (!['r', 'q'].includes(m.piece)) return false;
  const loser = m.color === 'w' ? 'b' : 'w';
  let k: Square | null = null;
  for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === loser) k = p.square;
  if (!k || !['a', 'h'].includes(k[0]) || m.to[0] !== k[0]) return false;
  // a knight of the mating side covers an escape square on the inner file
  const inner = FILES.indexOf(k[0] === 'h' ? 'g' : 'b');
  const r = +k[1];
  for (const row of c.board())
    for (const p of row) {
      if (!p || p.type !== 'n' || p.color !== m.color) continue;
      for (const rr of [r - 1, r, r + 1]) {
        const df = Math.abs(FILES.indexOf(p.square[0]) - inner);
        const dr = Math.abs(+p.square[1] - rr);
        if ((df === 1 && dr === 2) || (df === 2 && dr === 1)) return true;
      }
    }
  return false;
}
