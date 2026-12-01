// Theme classifier for generated puzzles. Pure chess.js analysis.
import { Chess } from 'chess.js';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const FILES = 'abcdefgh';

const sq = (f, r) => FILES[f] + (r + 1);
const fr = (s) => [FILES.indexOf(s[0]), +s[1] - 1];
const uciObj = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

/** Squares attacked by the piece standing on `from` (ignores pins). */
export function attacksFrom(g, from) {
  const p = g.get(from);
  if (!p) return [];
  const [f, r] = fr(from);
  const out = [];
  const push = (ff, rr) => { if (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) out.push(sq(ff, rr)); };
  const ray = (df, dr) => {
    let ff = f + df, rr = r + dr;
    while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) {
      out.push(sq(ff, rr));
      if (g.get(sq(ff, rr))) break;
      ff += df; rr += dr;
    }
  };
  switch (p.type) {
    case 'p': { const d = p.color === 'w' ? 1 : -1; push(f - 1, r + d); push(f + 1, r + d); break; }
    case 'n': for (const [a, b] of [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]]) push(f + a, r + b); break;
    case 'k': for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) push(f + a, r + b); break;
    case 'b': ray(1,1); ray(1,-1); ray(-1,1); ray(-1,-1); break;
    case 'r': ray(1,0); ray(-1,0); ray(0,1); ray(0,-1); break;
    case 'q': ray(1,1); ray(1,-1); ray(-1,1); ray(-1,-1); ray(1,0); ray(-1,0); ray(0,1); ray(0,-1); break;
  }
  return out;
}

function isDefended(g, square, byColor) {
  return g.isAttacked(square, byColor);
}

function pieceSquares(g, color) {
  const out = [];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = g.get(sq(f, r));
    if (p && (!color || p.color === color)) out.push({ ...p, square: sq(f, r) });
  }
  return out;
}

export function classify(fenBefore, moves) {
  const themes = new Set();
  const g = new Chess(fenBefore);
  g.move(uciObj(moves[0]));
  const solver = g.turn();
  const opp = solver === 'w' ? 'b' : 'w';
  const solverMoves = Math.ceil((moves.length - 1) / 2);

  // --- first solver move analysis
  const firstUci = moves[1];
  const before = new Chess(g.fen());
  const m1 = g.move(uciObj(firstUci));
  if (!m1.captured && !/[+#]/.test(m1.san) && !m1.promotion) themes.add('quietMove');
  if (m1.captured) {
    const capSq = m1.to;
    // capture of undefended piece
    if (!isDefended(before, capSq, opp) && VAL[m1.captured] >= 3) themes.add('hangingPiece');
  }
  if (m1.flags.includes('e')) themes.add('enPassant');
  if (m1.flags.includes('k') || m1.flags.includes('q')) themes.add('castling');

  // Fork: moved piece attacks >= 2 valuable enemy targets
  const targets = attacksFrom(g, m1.to)
    .map((s) => ({ s, p: g.get(s) }))
    .filter((x) => x.p && x.p.color === opp && (VAL[x.p.type] > VAL[m1.piece] || !isDefended(g, x.s, opp) || x.p.type === 'k'))
    .filter((x) => x.p.type !== 'p');
  if (targets.length >= 2) themes.add('fork');

  // Pin / skewer: moved slider with line through enemy pieces
  if ('brq'.includes(m1.piece)) {
    const [f0, r0] = fr(m1.to);
    const dirs = m1.piece === 'b' ? [[1,1],[1,-1],[-1,1],[-1,-1]] : m1.piece === 'r' ? [[1,0],[-1,0],[0,1],[0,-1]] : [[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
    for (const [df, dr] of dirs) {
      const hits = [];
      let f = f0 + df, r = r0 + dr;
      while (f >= 0 && f < 8 && r >= 0 && r < 8 && hits.length < 2) {
        const p = g.get(sq(f, r));
        if (p) { if (p.color !== opp) break; hits.push(p); }
        f += df; r += dr;
      }
      if (hits.length === 2) {
        if (VAL[hits[1].type] > VAL[hits[0].type] && hits[0].type !== 'p') themes.add('pin');
        if (VAL[hits[0].type] > VAL[hits[1].type] && VAL[hits[0].type] >= 5) themes.add('skewer');
      }
    }
  }

  // Discovered attack: another solver slider now attacks a valuable target it didn't before
  for (const p of pieceSquares(g, solver)) {
    if (p.square === m1.to || !'brq'.includes(p.type)) continue;
    const now = attacksFrom(g, p.square);
    const was = attacksFrom(before, p.square);
    for (const s of now) {
      if (was.includes(s)) continue;
      const t = g.get(s);
      if (t && t.color === opp && (t.type === 'k' || VAL[t.type] >= 5)) {
        themes.add(t.type === 'k' ? 'discoveredCheck' : 'discoveredAttack');
      }
    }
  }

  // Sacrifice: the moved piece is left en prise to a cheaper piece / undefended, and gets taken next
  if (moves[2]) {
    const reply = uciObj(moves[2]);
    if (reply.to === m1.to) {
      const lost = VAL[m1.piece] - (m1.captured ? VAL[m1.captured] : 0);
      if (lost >= 2) themes.add('sacrifice');
    }
  }

  // --- play out the rest
  for (let i = 2; i < moves.length; i++) {
    const mv = g.move(uciObj(moves[i]));
    if (mv.promotion) {
      themes.add('promotion');
      if (mv.promotion !== 'q' && mv.color === solver) themes.add('underPromotion');
    }
  }
  if (m1.promotion) {
    themes.add('promotion');
    if (m1.promotion !== 'q') themes.add('underPromotion');
  }

  if (g.isCheckmate()) {
    themes.add('mate');
    themes.add(`mateIn${solverMoves}`);
    const last = g.history({ verbose: true }).at(-1);
    const kSq = pieceSquares(g, opp).find((p) => p.type === 'k').square;
    const [kf, kr] = fr(kSq);
    const backRank = opp === 'w' ? 0 : 7;
    if (kr === backRank && 'rq'.includes(last.piece) && fr(last.to)[1] === backRank) themes.add('backRankMate');
    if (last.piece === 'n') {
      // smothered: every neighbour square occupied by own pieces or off board
      let smothered = true;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue;
        const f = kf + a, r = kr + b;
        if (f < 0 || f > 7 || r < 0 || r > 7) continue;
        const p = g.get(sq(f, r));
        if (!p || p.color !== opp) smothered = false;
      }
      if (smothered) themes.add('smotheredMate');
    }
  }
  if (solverMoves === 1) themes.add('oneMove');
  else if (solverMoves === 2) themes.add('short');
  else if (solverMoves === 3) themes.add('long');
  else themes.add('veryLong');

  // phase
  const pieces = pieceSquares(new Chess(fenBefore));
  const nonPawn = pieces.filter((p) => !'pk'.includes(p.type));
  const npm = nonPawn.reduce((s, p) => s + VAL[p.type], 0);
  if (npm <= 26) {
    themes.add('endgame');
    const types = new Set(nonPawn.map((p) => p.type));
    if (types.size === 0) themes.add('pawnEndgame');
    else if (types.size === 1 && types.has('r')) themes.add('rookEndgame');
    else if (types.size === 1 && types.has('q')) themes.add('queenEndgame');
    else if ([...types].every((t) => 'nb'.includes(t))) themes.add('minorPieceEndgame');
  } else {
    const ply = new Chess(fenBefore).moveNumber();
    themes.add(ply <= 12 ? 'opening' : 'middlegame');
  }
  return [...themes];
}
