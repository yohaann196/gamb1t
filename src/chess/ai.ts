import { Chess, type Move } from 'chess.js';
import { engine, scoreOf, type EngineLine } from './engine';
import { Rng } from '../core/rng';

export interface Persona {
  rating: number;
  style: 'sharp' | 'positional' | 'universal' | 'endgame' | 'speed';
  book: string[];
  /** extra randomness for heat/desert etc. */
  handicap?: number;
  /** scripted moves tried before the book and the engine (first legal SAN wins) */
  script?: (history: string[]) => string[] | null;
}

export interface AiChoice {
  uci: string;
  san: string;
  /** evaluation (cp) from the AI's perspective after its best line */
  eval: number | null;
  fromBook: boolean;
}

/** Search depth for a given rating. */
export function depthFor(rating: number) {
  return Math.max(1, Math.min(16, Math.round((rating - 300) / 160)));
}

/** Softmax temperature in centipawns: lower = stronger. */
export function temperatureFor(rating: number) {
  return Math.max(4, (2800 - rating) / 14);
}

/** The most (cp) a pick may lose against the engine's best line: strong engines stay near-perfect. */
export function maxLossFor(rating: number) {
  return Math.max(30, (2900 - rating) * 0.6);
}

/** Probability of a "human" blunder: a random legal move. */
export function blunderChance(rating: number) {
  return Math.max(0, Math.min(0.25, (1300 - rating) / 3200));
}

export function bookMove(history: string[], book: string[], rng: Rng): string | null {
  const candidates: string[] = [];
  for (const line of book) {
    const moves = line.split(' ');
    if (moves.length <= history.length) continue;
    if (history.every((m, i) => moves[i] === m)) candidates.push(moves[history.length]);
  }
  if (!candidates.length) return null;
  return rng.pick(candidates);
}

function styleBonus(style: Persona['style'], m: Move, c: Chess): number {
  let b = 0;
  const check = m.san.includes('+');
  if (style === 'sharp') {
    if (check) b += 25;
    if (m.captured) b += 10;
    if (m.piece === 'p' && 'fgh'.includes(m.to[0]) && (m.to[1] === '4' || m.to[1] === '5')) b += 8;
  } else if (style === 'positional') {
    if (m.captured) b -= 5;
    if (m.piece === 'p' && !m.captured) b += 6;
  } else if (style === 'endgame') {
    // likes trades
    if (m.captured && m.captured !== 'p') b += 12;
  } else if (style === 'speed') {
    if (check || m.captured) b += 12;
  }
  void c;
  return b;
}

/**
 * Pick a move for the AI. Uses Stockfish multi-PV + a softmax with
 * rating-scaled temperature and style biases, plus opening book.
 */
export async function chooseMove(fen: string, history: string[], persona: Persona, rng: Rng, frozen?: Set<string>): Promise<AiChoice> {
  const c = new Chess(fen);
  let legal = c.moves({ verbose: true });
  if (frozen && frozen.size) {
    const free = legal.filter((m) => !frozen.has(m.from));
    if (free.length) legal = free;
  }
  const toChoice = (m: Move, ev: number | null, fromBook = false): AiChoice => ({
    uci: m.from + m.to + (m.promotion ?? ''),
    san: m.san,
    eval: ev,
    fromBook,
  });
  if (legal.length === 1) return toChoice(legal[0], null);

  // Scripted lines (Witty Alien's gambits)
  const scripted = persona.script?.(history);
  if (scripted)
    for (const san of scripted) {
      const m = legal.find((x) => x.san === san);
      if (m) return toChoice(m, null, true);
    }

  // Opening book
  if (history.length < 14 && rng.chance(0.9)) {
    const b = bookMove(history, persona.book, rng);
    if (b) {
      const m = legal.find((x) => x.san === b);
      if (m) return toChoice(m, null, true);
    }
  }

  const rating = persona.rating - (persona.handicap ?? 0);
  if (rng.chance(blunderChance(rating))) {
    // human blunder, but avoid hanging mate-in-1 too absurdly at very low levels
    const m = rng.pick(legal);
    return toChoice(m, null);
  }

  let lines: EngineLine[] = [];
  try {
    lines = await engine.analyse(fen, { depth: depthFor(rating), multipv: Math.min(5, c.moves().length), maxMs: rating >= 2000 ? 3000 : 1800 });
    lines = lines.filter((l) => legal.some((x) => x.from + x.to + (x.promotion ?? '') === l.move));
  } catch {
    lines = [];
  }
  if (!lines.length) {
    const m = frozen?.size ? rng.pick(legal) : fallbackMove(c, rng);
    return toChoice(m, null);
  }
  const T = temperatureFor(rating);
  // style flavours weaker players; a super-GM does not trade 25 cp for a flashy check
  const styleK = Math.min(1, T / 40);
  const bestScore = scoreOf(lines[0]);
  // Never miss a mate in 1-2 above 1100
  if (lines[0].mate !== null && lines[0].mate > 0 && lines[0].mate <= 2 && rating > 1100) {
    const m = legal.find((x) => x.from + x.to + (x.promotion ?? '') === lines[0].move)!;
    return toChoice(m, bestScore);
  }
  const scored = lines
    .map((l) => {
      const m = legal.find((x) => x.from + x.to + (x.promotion ?? '') === l.move);
      if (!m) return null;
      const s = Math.max(-3000, Math.min(3000, scoreOf(l)));
      return { m, s: s + styleK * styleBonus(persona.style, m, c), raw: scoreOf(l) };
    })
    .filter(Boolean)
    .filter((x) => x!.raw >= bestScore - maxLossFor(rating)) as { m: Move; s: number; raw: number }[];
  if (!scored.length) return toChoice(legal.find((x) => x.from + x.to + (x.promotion ?? '') === lines[0].move)!, bestScore);
  const maxS = Math.max(...scored.map((x) => x.s));
  const pick = rng.weighted(scored, (x) => Math.exp((x.s - maxS) / T)) ?? scored[0];
  return toChoice(pick.m, Math.max(-3000, Math.min(3000, pick.raw)));
}

const PV: Record<string, number> = { p: 100, n: 310, b: 320, r: 500, q: 900, k: 0 };

function evalMaterial(c: Chess): number {
  let s = 0;
  for (const row of c.board()) for (const p of row) if (p) s += (p.color === c.turn() ? 1 : -1) * PV[p.type];
  return s;
}

/** Tiny 2-ply fallback search if the engine is unavailable. */
export function fallbackMove(c: Chess, rng: Rng): Move {
  const moves = c.moves({ verbose: true });
  let best = moves[0];
  let bestScore = -Infinity;
  for (const m of moves) {
    c.move(m);
    let score: number;
    if (c.isCheckmate()) score = 100000;
    else {
      let worst = Infinity;
      for (const r of c.moves({ verbose: true })) {
        c.move(r);
        const v = c.isCheckmate() ? -100000 : evalMaterial(c);
        worst = Math.min(worst, v);
        c.undo();
      }
      score = worst === Infinity ? 0 : worst;
    }
    c.undo();
    score += rng.next() * 20;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}
