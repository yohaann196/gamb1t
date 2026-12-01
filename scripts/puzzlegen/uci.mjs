// Minimal promise-based UCI wrapper around the stockfish npm package (Node).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const loadEngine = require('stockfish');

export class Engine {
  constructor() {
    this.listeners = [];
    this.sf = loadEngine('lite-single', (line) => {
      for (const l of [...this.listeners]) l(line);
    });
  }
  send(cmd) {
    this.sf.processCommand(cmd);
  }
  waitFor(pred) {
    return new Promise((resolve) => {
      const lines = [];
      const fn = (line) => {
        lines.push(line);
        if (pred(line)) {
          this.listeners = this.listeners.filter((x) => x !== fn);
          resolve(lines);
        }
      };
      this.listeners.push(fn);
    });
  }
  async init() {
    const p = this.waitFor((l) => l === 'uciok');
    this.send('uci');
    await p;
    this.send('setoption name Hash value 32');
    await this.ready();
  }
  async ready() {
    const p = this.waitFor((l) => l === 'readyok');
    this.send('isready');
    await p;
  }
  /**
   * Analyse a FEN. Returns array of {move, cp, mate, pv} ordered by multipv,
   * scores from the side-to-move's perspective.
   */
  async analyse(fen, { depth = 12, multipv = 2, nodes } = {}) {
    this.send(`setoption name MultiPV value ${multipv}`);
    this.send(`position fen ${fen}`);
    const p = this.waitFor((l) => l.startsWith('bestmove'));
    this.send(nodes ? `go nodes ${nodes}` : `go depth ${depth}`);
    const lines = await p;
    const best = {};
    let lastDepth = 0;
    for (const l of lines) {
      if (!l.startsWith('info depth') || !l.includes(' pv ')) continue;
      const d = +l.match(/depth (\d+)/)[1];
      const mpv = +(l.match(/multipv (\d+)/)?.[1] ?? 1);
      const mate = l.match(/score mate (-?\d+)/);
      const cp = l.match(/score cp (-?\d+)/);
      if (l.includes('lowerbound') || l.includes('upperbound')) continue;
      const pv = l.split(' pv ')[1].trim().split(' ');
      if (d >= lastDepth || !best[mpv]) {
        best[mpv] = { move: pv[0], pv, cp: cp ? +cp[1] : null, mate: mate ? +mate[1] : null, depth: d };
        lastDepth = Math.max(lastDepth, d);
      }
    }
    return Object.keys(best)
      .sort((a, b) => a - b)
      .map((k) => best[k]);
  }
  quit() {
    try { this.sf.terminate(); } catch {}
  }
}

/** Convert a score object into a single number (cp), mates mapped to big values. */
export function scoreValue(s) {
  if (!s) return 0;
  if (s.mate !== null && s.mate !== undefined) {
    return s.mate > 0 ? 100000 - s.mate * 100 : -100000 - s.mate * 100;
  }
  return s.cp ?? 0;
}
