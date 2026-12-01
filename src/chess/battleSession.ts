import { Chess, type Move, type Square } from 'chess.js';
import type { BattleInfo, PieceType } from '../core/types';
import { buildBattle, type BattleSetup } from './setup';
import { chooseMove, type Persona } from './ai';
import { engine, scoreOf } from './engine';
import { detectMoments, type MomentId } from './detectors';
import { hangingPieces, isEndgame, materialOf, nullMoveFen, visibleSquares } from './util';
import { Rng } from '../core/rng';

export interface SessionAids {
  hints: number;
  rally: number;
  seeThreat: number;
  evalBar: boolean;
  /** piece types whose hanging-piece warnings are shown (trained to Veteran+) */
  warnTypes: PieceType[];
  endgameHint: number;
  noHints: boolean;
}

export interface MomentEvent {
  id: MomentId;
  by: 'player' | 'enemy';
  san: string;
  square: string;
  piece: string;
}

export type SessionStatus = 'intro' | 'player' | 'thinking' | 'cutscene' | 'over';

export interface SessionResult {
  /** from the player's perspective */
  result: 'win' | 'loss' | 'draw';
  reason: string;
}

/**
 * One chess battle: rules, AI turns, eval tracking, moment detection,
 * aids (hints/rally/threat sight), fog of war, and casualty tracking.
 */
export class BattleSession {
  info: BattleInfo;
  chess: Chess;
  setup: BattleSetup;
  player: 'w' | 'b';
  persona: Persona;
  /** square → "w:g1" troop slot id, updated as pieces move */
  slots: Record<string, string>;
  lost: { w: string[]; b: string[] } = { w: [], b: [] };
  capturedPieces: { w: string[]; b: string[] } = { w: [], b: [] };
  status: SessionStatus = 'intro';
  result: SessionResult | null = null;
  /** eval in centipawns from the player's perspective (latest) */
  evalCp: number | null = null;
  evalMate: number | null = null;
  moments: MomentEvent[] = [];
  aids: SessionAids;
  hintArrow: { from: string; to: string } | null = null;
  threatArrow: { from: string; to: string } | null = null;
  lastMove: Move | null = null;
  fog: boolean;
  rng: Rng;
  private worst = { w: 0, b: 0 };
  private endgameAwarded = false;
  private rallySnapshot: { fen: string; slots: Record<string, string>; lost: { w: string[]; b: string[] }; cap: { w: string[]; b: string[] }; history: string[] } | null = null;
  private listeners = new Set<() => void>();
  sanHistory: string[] = [];
  /** called when a dramatic moment happens; awaited before play continues */
  onMoment: ((m: MomentEvent) => Promise<void>) | null = null;
  /** called to animate a move on the 3D board; resolves when animation completes */
  onAnimate: ((m: Move) => Promise<void>) | null = null;
  onEnd: ((r: SessionResult) => void) | null = null;
  private momentCooldown = 0;

  constructor(info: BattleInfo, persona: Persona, aids: SessionAids) {
    this.info = info;
    this.setup = buildBattle({ terrain: info.terrain, whiteMissing: info.whiteMissing, blackMissing: info.blackMissing, defender: 'b', seed: info.seed });
    this.chess = new Chess(this.setup.fen);
    this.player = info.playerColor ?? 'w';
    this.persona = persona;
    this.slots = { ...this.setup.squareToSlot };
    this.aids = aids;
    this.fog = info.terrain === 'marsh';
    this.rng = new Rng(info.seed ^ 0x77);
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit() {
    for (const l of this.listeners) l();
  }

  get turn(): 'w' | 'b' {
    return this.chess.turn();
  }

  get fen() {
    return this.chess.fen();
  }

  async start() {
    engine.newGame();
    await this.refreshEval();
    if (this.turn === this.player) this.status = 'player';
    else {
      this.status = 'thinking';
      this.emit();
      await this.aiTurn();
    }
    this.emit();
  }

  legalFrom(sq: string): Move[] {
    if (this.status !== 'player') return [];
    return this.chess.moves({ square: sq as Square, verbose: true });
  }

  visible(): Set<string> | null {
    if (!this.fog || this.status === 'over') return null;
    return visibleSquares(this.chess, this.player);
  }

  /** Squares of player pieces in danger, filtered by trained piece types. */
  warnings(): string[] {
    if (!this.aids.warnTypes.length || this.status !== 'player') return [];
    return hangingPieces(this.chess, this.player)
      .filter((h) => this.aids.warnTypes.includes(h.type as PieceType))
      .map((h) => h.square);
  }

  async playerMove(from: string, to: string, promotion?: string): Promise<boolean> {
    if (this.status !== 'player') return false;
    const legal = this.chess.moves({ square: from as Square, verbose: true }).find((m) => m.to === to && (!m.promotion || m.promotion === (promotion ?? 'q')));
    if (!legal) return false;
    this.rallySnapshot = { fen: this.chess.fen(), slots: { ...this.slots }, lost: { w: [...this.lost.w], b: [...this.lost.b] }, cap: { w: [...this.capturedPieces.w], b: [...this.capturedPieces.b] }, history: [...this.sanHistory] };
    const evalBefore = this.evalCp;
    const fenBefore = this.chess.fen();
    const m = this.applyMove(legal);
    this.hintArrow = null;
    this.threatArrow = null;
    this.status = 'thinking';
    this.emit();
    await this.onAnimate?.(m);
    await this.refreshEval();
    await this.checkMoments(fenBefore, m, evalBefore, this.evalCp, 'player');
    if (this.checkGameOver()) return true;
    this.emit();
    await this.aiTurn();
    return true;
  }

  private applyMove(m: Move): Move {
    const mv = this.chess.move({ from: m.from, to: m.to, promotion: m.promotion })!;
    // slot tracking
    const capSq = mv.flags.includes('e') ? `${mv.to[0]}${mv.from[1]}` : mv.to;
    if (mv.captured) {
      const victim = this.slots[capSq];
      const victimColor = mv.color === 'w' ? 'b' : 'w';
      if (victim) {
        const slot = victim.split(':')[1];
        if (slot && slot !== 'heights') this.lost[victimColor].push(slot);
      }
      this.capturedPieces[victimColor].push(mv.captured);
      delete this.slots[capSq];
    }
    this.slots[mv.to] = this.slots[mv.from];
    delete this.slots[mv.from];
    if (mv.flags.includes('k') || mv.flags.includes('q')) {
      const rank = mv.color === 'w' ? '1' : '8';
      const rf = mv.flags.includes('k') ? `h${rank}` : `a${rank}`;
      const rt = mv.flags.includes('k') ? `f${rank}` : `d${rank}`;
      this.slots[rt] = this.slots[rf];
      delete this.slots[rf];
    }
    this.sanHistory.push(mv.san);
    this.lastMove = mv;
    for (const c of ['w', 'b'] as const) {
      const bal = materialOf(this.chess, c) - materialOf(this.chess, c === 'w' ? 'b' : 'w');
      this.worst[c] = Math.min(this.worst[c], bal);
    }
    return mv;
  }

  private async refreshEval() {
    if (this.chess.isGameOver()) return;
    try {
      const lines = await engine.analyse(this.chess.fen(), { depth: 10, multipv: 1 });
      if (!lines.length) return;
      const sc = scoreOf(lines[0]);
      const stm = this.chess.turn();
      const pov = stm === this.player ? 1 : -1;
      this.evalCp = Math.max(-3000, Math.min(3000, sc * pov));
      this.evalMate = lines[0].mate !== null ? lines[0].mate * pov : null;
    } catch {
      /* engine unavailable */
    }
  }

  private async checkMoments(fenBefore: string, m: Move, evalBeforePlayerPov: number | null, evalAfterPlayerPov: number | null, by: 'player' | 'enemy') {
    const sign = by === 'player' ? 1 : -1;
    const moverColor = m.color;
    const moments = detectMoments({
      fenBefore,
      move: m,
      evalBefore: evalBeforePlayerPov === null ? null : evalBeforePlayerPov * sign,
      evalAfter: evalAfterPlayerPov === null ? null : evalAfterPlayerPov * sign,
      worstMaterial: this.worst[moverColor],
    });
    // comeback once per game
    if (moments.includes('comeback')) {
      if (this.moments.some((x) => x.id === 'comeback' && x.by === by)) moments.splice(moments.indexOf('comeback'), 1);
    }
    // endgame hint
    if (!this.endgameAwarded && isEndgame(this.chess) && this.aids.endgameHint > 0) {
      this.endgameAwarded = true;
      this.aids.hints += this.aids.endgameHint;
    }
    if (!moments.length) return;
    // pick the most dramatic moment
    const priority: MomentId[] = ['smothered_mate', 'back_rank_mate', 'queen_sac', 'greek_gift', 'rook_sac', 'underpromotion', 'royal_fork', 'comeback', 'en_passant', 'minor_sac', 'checkmate', 'promotion', 'queen_captured'];
    const best = priority.find((p) => moments.includes(p))!;
    for (const id of moments) this.moments.push({ id, by, san: m.san, square: m.to, piece: m.piece });
    if (best === 'checkmate' || best === 'queen_captured' || best === 'promotion') return; // handled by result screen / too common
    if (this.momentCooldown > this.sanHistory.length) return;
    this.momentCooldown = this.sanHistory.length + 6;
    if (this.onMoment) {
      const prev = this.status;
      this.status = 'cutscene';
      this.emit();
      await this.onMoment({ id: best, by, san: m.san, square: m.to, piece: m.promotion ?? m.piece });
      this.status = prev;
    }
  }

  private async aiTurn() {
    if (this.status === 'over') return;
    this.status = 'thinking';
    this.emit();
    const t0 = performance.now();
    const choice = await chooseMove(this.chess.fen(), this.sanHistory, this.persona, this.rng);
    // keep a natural pace
    const wait = Math.max(0, 450 + this.rng.range(0, 500) - (performance.now() - t0));
    await new Promise((r) => setTimeout(r, wait));
    const legal = this.chess.moves({ verbose: true }).find((m) => m.from + m.to + (m.promotion ?? '') === choice.uci);
    if (!legal) {
      // should never happen; fall back to the first legal move
      const any = this.chess.moves({ verbose: true })[0];
      if (!any) return;
      return this.finishAi(any);
    }
    return this.finishAi(legal);
  }

  private async finishAi(legal: Move) {
    const evalBefore = this.evalCp;
    const fenBefore = this.chess.fen();
    const m = this.applyMove(legal);
    this.emit();
    await this.onAnimate?.(m);
    await this.refreshEval();
    await this.checkMoments(fenBefore, m, evalBefore, this.evalCp, 'enemy');
    if (this.checkGameOver()) return;
    // AI resignation when hopeless
    if (this.sanHistory.length > 24 && this.evalCp !== null && this.evalCp > 1500 && materialOf(this.chess, this.player) - materialOf(this.chess, this.player === 'w' ? 'b' : 'w') >= 9) {
      this.finish({ result: 'win', reason: `${this.info.opponentName.split(',')[0]} lays down their king.` });
      return;
    }
    this.status = 'player';
    this.emit();
  }

  private checkGameOver(): boolean {
    const c = this.chess;
    if (!c.isGameOver()) return false;
    if (c.isCheckmate()) {
      const loser = c.turn();
      this.finish({ result: loser === this.player ? 'loss' : 'win', reason: 'Checkmate' });
    } else if (c.isStalemate()) this.finish({ result: 'draw', reason: 'Stalemate' });
    else if (c.isInsufficientMaterial()) this.finish({ result: 'draw', reason: 'Insufficient material' });
    else if (c.isThreefoldRepetition()) this.finish({ result: 'draw', reason: 'Threefold repetition' });
    else this.finish({ result: 'draw', reason: 'Fifty-move rule' });
    return true;
  }

  finish(r: SessionResult) {
    if (this.status === 'over') return;
    this.status = 'over';
    this.result = r;
    this.emit();
    this.onEnd?.(r);
  }

  resign() {
    this.finish({ result: 'loss', reason: 'You resigned' });
  }

  offerDraw(): boolean {
    if (this.status !== 'player') return false;
    const ev = this.evalCp ?? 0;
    // the AI accepts if it is not better and the game has gone on a while
    if (this.sanHistory.length >= 30 && ev > -60) {
      this.finish({ result: 'draw', reason: 'Draw agreed' });
      return true;
    }
    return false;
  }

  async useHint() {
    if (this.status !== 'player' || this.aids.hints <= 0 || this.aids.noHints) return;
    this.aids.hints--;
    this.status = 'thinking';
    this.emit();
    const lines = await engine.analyse(this.chess.fen(), { depth: 14, multipv: 1 });
    this.status = 'player';
    if (lines[0]) this.hintArrow = { from: lines[0].move.slice(0, 2), to: lines[0].move.slice(2, 4) };
    this.emit();
  }

  async useThreat() {
    if (this.status !== 'player' || this.aids.seeThreat <= 0) return;
    const nf = nullMoveFen(this.chess);
    if (!nf) return;
    this.aids.seeThreat--;
    this.status = 'thinking';
    this.emit();
    const lines = await engine.analyse(nf, { depth: 12, multipv: 1 });
    this.status = 'player';
    if (lines[0]) this.threatArrow = { from: lines[0].move.slice(0, 2), to: lines[0].move.slice(2, 4) };
    this.emit();
  }

  canRally() {
    return this.status === 'player' && this.aids.rally > 0 && !!this.rallySnapshot;
  }

  /** Take back your last move and the enemy's reply. */
  rally(): boolean {
    if (!this.canRally() || !this.rallySnapshot) return false;
    this.aids.rally--;
    const s = this.rallySnapshot;
    this.chess = new Chess(s.fen);
    this.slots = s.slots;
    this.lost = s.lost;
    this.capturedPieces = s.cap;
    this.sanHistory = s.history;
    this.rallySnapshot = null;
    this.lastMove = null;
    this.hintArrow = null;
    this.emit();
    return true;
  }

  /** Is it the endgame yet (for UI flourishes)? */
  get endgame() {
    return isEndgame(this.chess);
  }
}
