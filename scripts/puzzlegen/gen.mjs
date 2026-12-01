// Procedural tactical-puzzle miner.
// Plays noisy engine games, finds positions where one side blunders into a
// forced, unique winning line, extracts that line as a puzzle, tags themes and
// estimates a difficulty rating.
//
// Usage: node scripts/puzzlegen/gen.mjs <workerId> <minutes>
import { Chess } from 'chess.js';
import fs from 'node:fs';
import path from 'node:path';
import { Engine, scoreValue } from './uci.mjs';
import { classify } from './themes.mjs';

const workerId = +(process.argv[2] ?? 0);
const minutes = +(process.argv[3] ?? 10);
const outDir = path.join(path.dirname(new URL(import.meta.url).pathname), 'out');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `puzzles-${workerId}.jsonl`);

let seed = (Date.now() ^ (workerId * 7919)) >>> 0;
const rand = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const OPENINGS = [
  'e4 e5 Nf3 Nc6 Bc4 Bc5', 'e4 e5 Nf3 Nc6 Bb5 a6', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3',
  'e4 c5 Nc3 Nc6 g3', 'e4 e6 d4 d5 Nc3 Bb4', 'e4 c6 d4 d5 e5 Bf5', 'd4 d5 c4 e6 Nc3 Nf6',
  'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6', 'd4 Nf6 c4 e6 Nc3 Bb4', 'c4 e5 Nc3 Nf6 g3', 'Nf3 d5 g3 Nf6 Bg2',
  'e4 e5 f4 exf4 Nf3', 'e4 d5 exd5 Qxd5 Nc3 Qa5', 'e4 e5 Nf3 Nf6 Nxe5 d6', 'd4 f5 g3 Nf6 Bg2',
  'e4 g6 d4 Bg7 Nc3 d6', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4', 'd4 d5 Bf4 Nf6 e3 c5', 'e4 Nf6 e5 Nd5 d4 d6',
  'e4 e5 Nc3 Nf6 f4', 'd4 Nf6 Bg5 e6 e4', 'e4 c5 d4 cxd4 c3', 'b3 e5 Bb2 Nc6', 'e4 e5 Bc4 Nf6 d3',
  'd4 d5 c4 dxc4 e4', 'e4 e5 Nf3 d6 d4 Nf6 Nc3', 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6', 'f4 d5 Nf3 g6',
];

async function main() {
  const eng = new Engine();
  await eng.init();
  const end = Date.now() + minutes * 60_000;
  let games = 0, found = 0;
  const seen = new Set();
  while (Date.now() < end) {
    games++;
    try {
      found += await playGame(eng, seen);
    } catch (e) {
      console.error(`[w${workerId}] game error`, e?.message);
    }
    if (games % 5 === 0) console.log(`[w${workerId}] games=${games} puzzles=${found}`);
  }
  eng.quit();
  console.log(`[w${workerId}] done games=${games} puzzles=${found}`);
  process.exit(0);
}

async function playGame(eng, seen) {
  const g = new Chess();
  const opening = OPENINGS[Math.floor(rand() * OPENINGS.length)].split(' ');
  const openLen = Math.floor(rand() * opening.length) + 1;
  for (let i = 0; i < openLen; i++) g.move(opening[i]);
  // per-game noise profile: weaker games blunder more
  const blunderRate = 0.05 + rand() * 0.1;
  const secondRate = 0.15 + rand() * 0.25;
  let found = 0;
  let prevEval = null; // eval (side to move) of current position before move
  for (let ply = 0; ply < 160 && !g.isGameOver(); ply++) {
    const fen = g.fen();
    const lines = await eng.analyse(fen, { depth: 8, multipv: 4 });
    if (!lines.length) break;
    const evalHere = scoreValue(lines[0]);
    let moveUci;
    const r = rand();
    const legal = g.moves({ verbose: true });
    if (r < blunderRate) {
      const m = legal[Math.floor(rand() * legal.length)];
      moveUci = m.from + m.to + (m.promotion ?? '');
    } else if (r < blunderRate + secondRate && lines.length > 1) {
      moveUci = lines[1 + Math.floor(rand() * (lines.length - 1))].move;
    } else {
      moveUci = lines[0].move;
    }
    const before = fen;
    const mv = g.move(uciToObj(moveUci));
    if (!mv) break;
    // Puzzle check: the mover (opponent) was not already lost, and likely just blundered.
    const chosen = lines.find((l) => l.move === moveUci);
    const likelyBlunder = moveUci !== lines[0].move && (!chosen || scoreValue(lines[0]) - scoreValue(chosen) >= 150);
    if (likelyBlunder && evalHere > -250 && evalHere < 600 && !g.isGameOver()) {
      const p = await tryExtract(eng, before, moveUci, -evalHere);
      if (p && !seen.has(p.fen + p.moves[0])) {
        seen.add(p.fen + p.moves[0]);
        fs.appendFileSync(outFile, JSON.stringify(p) + '\n');
        found++;
      }
    }
    prevEval = evalHere;
  }
  return found;
}

function uciToObj(u) {
  return { from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] };
}

function isUnique(lines) {
  if (!lines.length) return false;
  const best = lines[0];
  const bv = scoreValue(best);
  if (lines.length < 2) return true; // only move
  const sv = scoreValue(lines[1]);
  if (best.mate !== null && best.mate > 0) {
    // allow if alternative is not a mate, or a much slower mate
    if (lines[1].mate !== null && lines[1].mate > 0 && lines[1].mate <= best.mate + 1) return false;
    return true;
  }
  return bv >= 200 && sv < 120 && bv - sv >= 220;
}

async function tryExtract(eng, fenBefore, blunderUci, solverBefore) {
  const g = new Chess(fenBefore);
  g.move(uciToObj(blunderUci));
  let lines = await eng.analyse(g.fen(), { depth: 13, multipv: 2 });
  if (!lines.length) return null;
  const first = lines[0];
  const firstVal = scoreValue(first);
  // must be a real swing in the solver's favour
  if (firstVal < 250 || firstVal - solverBefore < 250) return null;
  if (!isUnique(lines)) return null;
  const solverColor = g.turn();
  const moves = [blunderUci];
  const startMaterial = materialDiff(g, solverColor);
  let solverMoves = 0;
  const maxSolver = first.mate !== null && first.mate > 0 ? Math.min(first.mate, 5) : 4;
  while (true) {
    const best = lines[0];
    moves.push(best.move);
    g.move(uciToObj(best.move));
    solverMoves++;
    if (g.isCheckmate()) break;
    if (g.isGameOver()) return null;
    if (solverMoves >= maxSolver) break;
    const forcingMate = best.mate !== null && best.mate > 0;
    // advantage secured? (material won and not in a mating line)
    if (!forcingMate && materialDiff(g, solverColor) - startMaterial >= 2) break;
    // opponent's best defence
    const def = await eng.analyse(g.fen(), { depth: 12, multipv: 1 });
    if (!def.length) break;
    const next = await eng.analyse(advance(g, def[0].move), { depth: 13, multipv: 2 });
    if (!next.length || !isUnique(next)) break;
    moves.push(def[0].move);
    g.move(uciToObj(def[0].move));
    lines = next;
  }
  // A mating line that stops short of mate is not a clean puzzle.
  if (first.mate !== null && first.mate > 0 && first.mate <= 5 && !g.isCheckmate()) return null;
  if (!g.isCheckmate()) {
    const gained = materialDiff(g, solverColor) - startMaterial;
    if (gained < 2 && firstVal < 500) return null;
  }
  const foundDepth = await findDepth(eng, fenBefore, blunderUci, moves[1]);
  const themes = classify(fenBefore, moves);
  const nSolver = Math.ceil((moves.length - 1) / 2);
  // trivial "take the free piece" puzzles are plentiful: keep only some
  if (nSolver === 1 && themes.includes('hangingPiece') && rand() < 0.75) return null;
  if (nSolver === 1 && !themes.includes('mate') && !themes.includes('quietMove') && rand() < 0.35) return null;
  const rating = estimateRating({ solverMoves: Math.ceil((moves.length - 1) / 2), themes, foundDepth, mate: g.isCheckmate() });
  return {
    id: `g${workerId}-${Date.now().toString(36)}-${Math.floor(rand() * 1e6).toString(36)}`,
    fen: fenBefore,
    moves,
    rating,
    themes,
  };
}

function advance(g, uci) {
  const c = new Chess(g.fen());
  c.move(uciToObj(uci));
  return c.fen();
}

async function findDepth(eng, fenBefore, blunderUci, solution) {
  const g = new Chess(fenBefore);
  g.move(uciToObj(blunderUci));
  const fen = g.fen();
  let stable = 0;
  for (const d of [1, 2, 3, 4, 5, 6, 8, 10, 12]) {
    const l = await eng.analyse(fen, { depth: d, multipv: 1 });
    if (l[0]?.move === solution) {
      if (++stable >= 1) return d;
    } else stable = 0;
  }
  return 14;
}

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function materialDiff(g, color) {
  let s = 0;
  for (const row of g.board()) for (const sq of row) if (sq) s += (sq.color === color ? 1 : -1) * VAL[sq.type];
  return s;
}

function estimateRating({ solverMoves, themes, foundDepth, mate }) {
  let r = 700;
  r += (solverMoves - 1) * 260;
  if (themes.includes('quietMove')) r += 280;
  if (themes.includes('sacrifice')) r += 220;
  if (themes.includes('underPromotion')) r += 250;
  if (themes.includes('hangingPiece')) r -= 200;
  if (mate && solverMoves === 1) r -= 100;
  r += Math.max(0, foundDepth - 2) * 55;
  r += Math.round((rand() - 0.5) * 160);
  return Math.max(400, Math.min(2900, Math.round(r)));
}

main();
