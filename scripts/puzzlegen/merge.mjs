// Merge generated puzzle shards into public/data/puzzles.json (compact form).
// Each entry: [fen, "uci uci ...", rating, "theme theme", "pieces"] where pieces are
// the piece letters the solver moves (used to map drills to troop types).
import fs from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';

const dir = path.join(path.dirname(new URL(import.meta.url).pathname), 'out');
const out = path.join(path.dirname(new URL(import.meta.url).pathname), '../../public/data/puzzles.json');
const seen = new Set();
const rows = [];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jsonl'))) {
  for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let p;
    try {
      p = JSON.parse(line);
    } catch {
      continue;
    }
    const key = p.fen.split(' ').slice(0, 2).join(' ') + p.moves[0];
    if (seen.has(key)) continue;
    // validate & compute solver pieces
    try {
      const c = new Chess(p.fen);
      const pieces = new Set();
      p.moves.forEach((u, i) => {
        const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
        if (i % 2 === 1) pieces.add(m.piece);
      });
      seen.add(key);
      rows.push([p.fen, p.moves.join(' '), p.rating, p.themes.join(' '), [...pieces].join('')]);
    } catch (e) {
      console.warn('invalid puzzle skipped', p.id, e.message);
    }
  }
}
// Percentile calibration: the raw estimate orders puzzles by difficulty; map that order
// onto a realistic 500..2700 spread so every player rating has puzzles nearby.
rows.sort((a, b) => a[2] - b[2]);
rows.forEach((r, i) => {
  const pct = rows.length > 1 ? i / (rows.length - 1) : 0.5;
  const solverMoves = Math.ceil((r[1].split(' ').length - 1) / 2);
  const target = 500 + Math.pow(pct, 0.9) * 2100 + (solverMoves - 1) * 60;
  r[2] = Math.round(Math.min(2900, target));
});
rows.sort((a, b) => a[2] - b[2]);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(rows));
const buckets = {};
for (const r of rows) {
  const b = Math.floor(r[2] / 200) * 200;
  buckets[b] = (buckets[b] ?? 0) + 1;
}
const pieceCount = {};
for (const r of rows) for (const ch of r[4]) pieceCount[ch] = (pieceCount[ch] ?? 0) + 1;
console.log(`wrote ${rows.length} puzzles`, buckets, pieceCount);
