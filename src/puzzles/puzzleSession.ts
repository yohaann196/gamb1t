import { Chess, type Move, type Square } from 'chess.js';
import type { Puzzle } from './puzzles';
import { engine, scoreOf } from '../chess/engine';

export type PuzzleStatus = 'intro' | 'player' | 'opponent' | 'solved' | 'failed';

/**
 * Runs one puzzle: plays the setup move, validates the solver's moves against the
 * solution (any checkmate is accepted; studies accept engine-equivalent moves),
 * and auto-plays the opponent's replies.
 */
export class PuzzleSession {
  puzzle: Puzzle;
  chess: Chess;
  idx = 0;
  status: PuzzleStatus = 'intro';
  solver: 'w' | 'b';
  retries: number;
  mistakes = 0;
  lastMove: Move | null = null;
  hint: { from: string; to: string } | null = null;
  /** when an alternative move is accepted, the engine takes over replies */
  freeMode = false;
  freeMovesLeft = 0;
  private listeners = new Set<() => void>();
  onAnimate: ((m: Move) => Promise<void>) | null = null;
  onReset: (() => void) | null = null;
  message = '';

  constructor(p: Puzzle, retries = 0) {
    this.puzzle = p;
    this.chess = new Chess(p.fen);
    this.retries = retries;
    // solver is the side to move after the premove
    const turn = this.chess.turn();
    this.solver = p.premove ? (turn === 'w' ? 'b' : 'w') : turn;
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const l of this.listeners) l();
  }

  get fen() {
    return this.chess.fen();
  }

  get solverMovesTotal() {
    return Math.ceil((this.puzzle.moves.length - (this.puzzle.premove ? 1 : 0)) / 2);
  }

  get solverMovesDone() {
    const offset = this.puzzle.premove ? 1 : 0;
    return Math.floor((this.idx - offset + 1) / 2);
  }

  async start() {
    if (this.puzzle.premove) {
      this.status = 'opponent';
      this.emit();
      await new Promise((r) => setTimeout(r, 700));
      await this.play(this.puzzle.moves[0]);
      this.idx = 1;
    }
    this.status = 'player';
    this.emit();
  }

  private async play(uci: string) {
    const m = this.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
    this.lastMove = m;
    this.emit();
    await this.onAnimate?.(m);
    return m;
  }

  legalFrom(sq: string): Move[] {
    if (this.status !== 'player') return [];
    return this.chess.moves({ square: sq as Square, verbose: true });
  }

  async move(from: string, to: string, promotion?: string): Promise<'correct' | 'wrong' | 'solved' | 'illegal'> {
    if (this.status !== 'player') return 'illegal';
    const legal = this.chess.moves({ square: from as Square, verbose: true }).find((m) => m.to === to && (!m.promotion || m.promotion === (promotion ?? 'q')));
    if (!legal) return 'illegal';
    const uci = legal.from + legal.to + (legal.promotion ?? '');
    const expected = this.puzzle.moves[this.idx];
    this.hint = null;

    if (this.freeMode) {
      await this.play(uci);
      return this.continueFree();
    }

    if (uci === expected || this.isMateAfter(uci)) {
      this.status = 'opponent';
      await this.play(uci);
      this.idx++;
      if (this.chess.isCheckmate() || this.idx >= this.puzzle.moves.length) return this.solve();
      await new Promise((r) => setTimeout(r, 380));
      await this.play(this.puzzle.moves[this.idx]);
      this.idx++;
      if (this.idx >= this.puzzle.moves.length) return this.solve();
      this.status = 'player';
      this.emit();
      return 'correct';
    }

    // engine-judged alternatives for studies
    if (this.puzzle.engineJudge && expected) {
      this.status = 'opponent';
      this.message = 'The masters consider your idea...';
      this.emit();
      const ok = await this.engineAgrees(uci, expected);
      this.message = '';
      if (ok) {
        await this.play(uci);
        this.freeMode = true;
        this.freeMovesLeft = Math.max(1, this.solverMovesTotal - this.solverMovesDone - 1);
        return this.continueFree();
      }
      this.status = 'player';
    }
    return this.fail();
  }

  private isMateAfter(uci: string) {
    const c = new Chess(this.chess.fen());
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
    return c.isCheckmate();
  }

  private async engineAgrees(alt: string, expected: string): Promise<boolean> {
    const evalAfter = async (u: string) => {
      const c = new Chess(this.chess.fen());
      c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
      if (c.isCheckmate()) return 100000;
      if (c.isDraw()) return 0;
      const l = await engine.analyse(c.fen(), { depth: 16, multipv: 1 });
      return -scoreOf(l[0]);
    };
    const [a, e] = await Promise.all([evalAfter(alt), evalAfter(expected)]);
    if (e >= 50000) return a >= 50000; // must keep a forced mate
    if (Math.abs(e) < 80) return Math.abs(a) < 80 || a >= e; // drawing studies: any hold works
    return a >= e - 60 && a > 150;
  }

  /** After an accepted alternative: engine replies, solver must keep finding good moves. */
  private async continueFree(): Promise<'correct' | 'solved' | 'wrong'> {
    if (this.chess.isCheckmate() || this.chess.isDraw()) return this.solve();
    this.freeMovesLeft--;
    if (this.freeMovesLeft < 0) return this.solve();
    this.status = 'opponent';
    this.emit();
    const l = await engine.analyse(this.chess.fen(), { depth: 14, multipv: 1 });
    if (!l[0]) return this.solve();
    await this.play(l[0].move);
    if (this.chess.isGameOver()) return this.solve();
    this.status = 'player';
    this.emit();
    return 'correct';
  }

  private solve(): 'solved' {
    this.status = 'solved';
    this.emit();
    return 'solved';
  }

  private fail(): 'wrong' {
    this.mistakes++;
    if (this.retries > 0) {
      this.retries--;
      this.message = 'Not quite. Try again!';
      this.status = 'player';
      this.emit();
      return 'wrong';
    }
    this.status = 'failed';
    this.emit();
    return 'wrong';
  }

  /** Show the next solution move. */
  showSolution() {
    const u = this.puzzle.moves[this.idx];
    if (u) this.hint = { from: u.slice(0, 2), to: u.slice(2, 4) };
    this.emit();
  }
}
