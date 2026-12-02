import { alienMove, applyMove, count, legalMoves, sqIndex, sqName, startBoard, type Board, type CMove, type Side } from './checkers';

export type CheckersStatus = 'intro' | 'player' | 'thinking' | 'over';

/** One game of checkers against Witty Alien. */
export class CheckersSession {
  board: Board = startBoard();
  status: CheckersStatus = 'intro';
  result: 'win' | 'loss' | 'draw' | null = null;
  reason = '';
  lastMove: CMove | null = null;
  plies = 0;
  /** plies since the last capture or man move (draw after 60) */
  quiet = 0;
  private listeners = new Set<() => void>();
  onAnimate: ((m: CMove, side: Side) => Promise<void>) | null = null;
  onEnd: ((result: 'win' | 'loss' | 'draw') => void) | null = null;
  onEvent: ((kind: 'crown' | 'multi' | 'capture', side: Side) => void) | null = null;

  constructor(public depth = 4) {}

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit() {
    for (const l of this.listeners) l();
  }

  start() {
    this.status = 'player';
    this.emit();
  }

  /** Moves that start on a square (by name). */
  movesFrom(sq: string): CMove[] {
    if (this.status !== 'player') return [];
    const i = sqIndex(sq);
    return legalMoves(this.board, 'p').filter((m) => m.from === i);
  }

  /** Squares whose pieces can move (captures are compulsory, so this matters). */
  movable(): string[] {
    if (this.status !== 'player') return [];
    return [...new Set(legalMoves(this.board, 'p').map((m) => sqName(m.from)))];
  }

  mustCapture() {
    return legalMoves(this.board, 'p').some((m) => m.caps.length > 0);
  }

  counts() {
    return { you: count(this.board, 'p'), alien: count(this.board, 'a') };
  }

  private async play(m: CMove, side: Side) {
    const man = !this.board[m.from]!.king;
    this.board = applyMove(this.board, m);
    this.lastMove = m;
    this.plies++;
    this.quiet = m.caps.length || man ? 0 : this.quiet + 1;
    this.emit();
    await this.onAnimate?.(m, side);
    if (m.crown) this.onEvent?.('crown', side);
    else if (m.caps.length > 1) this.onEvent?.('multi', side);
    else if (m.caps.length) this.onEvent?.('capture', side);
  }

  async playerMove(m: CMove) {
    if (this.status !== 'player') return;
    this.status = 'thinking';
    await this.play(m, 'p');
    if (this.checkEnd('a')) return;
    await new Promise((r) => setTimeout(r, 450));
    const reply = alienMove(this.board, this.depth);
    if (reply) await this.play(reply, 'a');
    if (this.checkEnd('p')) return;
    this.status = 'player';
    this.emit();
  }

  /** `toMove` is about to move: game over if they cannot. */
  private checkEnd(toMove: Side) {
    if (!legalMoves(this.board, toMove).length) {
      const youWin = toMove === 'a';
      this.finish(youWin ? 'win' : 'loss', youWin ? (count(this.board, 'a').total ? 'The alien is blocked in!' : 'Every alien disc captured!') : count(this.board, 'p').total ? 'You are blocked in.' : 'All your discs were captured.');
      return true;
    }
    if (this.quiet >= 60) {
      this.finish('draw', 'Sixty quiet moves: the planet declares a draw.');
      return true;
    }
    return false;
  }

  finish(result: 'win' | 'loss' | 'draw', reason: string) {
    if (this.status === 'over') return;
    this.status = 'over';
    this.result = result;
    this.reason = reason;
    this.emit();
    this.onEnd?.(result);
  }
}
