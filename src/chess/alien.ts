/**
 * Witty Alien's openings. He always plays White, always 1.e4, and if you answer
 * with the Caro-Kann he goes for the real Alien Gambit:
 *   1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nf6 5.Ng5!? (h6) 6.Nxf7!?
 * After 4...Bf5 he plays 5.Ng5 anyway: the Martian Gambit.
 */

export const CARO_MAIN = ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4'];

export function wittyScript(h: string[]): string[] | null {
  const n = h.length;
  if (n === 0) return ['e4'];
  if (n === 2 && h[1] === 'e5') return ['Qh5']; // the Wayward Queen, obviously
  if (h[1] !== 'c6') return null;
  // walk the Caro-Kann main line while Black follows it
  for (let i = 1; i < Math.min(n, 7); i++) if (h[i] !== CARO_MAIN[i]) return null;
  if (n < 7) return n % 2 === 0 ? [CARO_MAIN[n]] : null;
  if (n === 8 && (h[7] === 'Nf6' || h[7] === 'Bf5')) return ['Ng5'];
  if (n === 10 && h[8] === 'Ng5') return ['Nxf7', 'Nxf7+'];
  if (n === 12 && h[10]?.startsWith('Nxf7') && h[11] === 'Kxf7') return ['Bc4+', 'Bc4', 'Nf3'];
  return null;
}

/** Did this game reach the Caro-Kann (so the gambit was on the table)? */
export function isCaroKann(h: string[]) {
  return h[0] === 'e4' && h[1] === 'c6';
}
