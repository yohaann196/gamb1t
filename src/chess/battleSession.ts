import { Chess, type Move, type Square } from 'chess.js';
import type { BattleInfo, BossPhase, PhaseEffect, PieceType } from '../core/types';
import { buildBattle, type BattleSetup } from './setup';
import { chooseMove, type Persona } from './ai';
import { engine, scoreOf, type EngineLine } from './engine';
import { detectMoments, type MomentId } from './detectors';
import { detectSecrets, type SecretId } from './secrets';
import { attacksFrom, hangingPieces, isEndgame, materialOf, nullMoveFen, visibleSquares } from './util';
import { Rng } from '../core/rng';

export interface SessionAids {
  /** piece types whose hanging-piece warnings are shown (trained to Veteran+) */
  warnTypes: PieceType[];
  evalBar: boolean;
  /** free uses that cost no Energy (relics) */
  freeHints: number;
  /** extra Energy per sacrifice (relics) */
  kiOnSac: number;
  /** free Threat Sight uses (relics) */
  freeThreat?: number;
  /** free Rally uses (relics) */
  freeRally?: number;
  /** fraction more Energy from every source (relics) */
  energyBoost?: number;
  /** extra seconds on your clock in timed games */
  timeBonus?: number;
  /** extra increment for you */
  incBonus?: number;
  /** free Oracle uses granted when the game reaches an endgame */
  endgameHint?: number;
  /** ROOK RAGE (Gotham's relic): Energy and an extra move the first time you lose a rook */
  rookRage?: number;
}

export interface MomentEvent {
  id: MomentId;
  by: 'player' | 'enemy';
  san: string;
  square: string;
  piece: string;
}

export type SessionStatus = 'intro' | 'player' | 'thinking' | 'cutscene' | 'over';

export type BeatKind = 'blunder' | 'first_capture' | 'check_given' | 'checked' | 'promotion' | 'time_pressure' | 'taunt';

export interface SessionResult {
  /** from the player's perspective */
  result: 'win' | 'loss' | 'draw';
  reason: string;
}

/** A technique that needs the player to pick squares on the board. */
export type TargetMode = { tech: 'phantom'; first: string | null } | { tech: 'freeze' } | { tech: 'summon' } | null;

const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** One line on why the Oracle's move is best (the engine line is from the player's point of view). */
export function oracleNote(best: EngineLine, all: EngineLine[], m?: Move): string {
  if (best.mate !== null && best.mate > 0) return best.mate === 1 ? 'Checkmate!' : `Forces checkmate in ${best.mate}`;
  if (best.mate !== null) return 'The only way to hold on';
  const pawns = (best.cp ?? 0) / 100;
  const second = all.find((l) => l.move !== best.move);
  const only = second && scoreOf(best) - scoreOf(second) >= 150;
  const tag = only ? 'The only good move. ' : m?.captured ? 'Take it. ' : m?.san.includes('+') ? 'Check! ' : '';
  const eval_ = Math.abs(pawns) < 0.3 ? 'keeps the balance' : pawns > 0 ? `you stand ${pawns >= 3 ? 'winning' : 'better'} (+${pawns.toFixed(1)})` : `limits the damage (${pawns.toFixed(1)})`;
  return tag + eval_[0].toUpperCase() + eval_.slice(1);
}

export type MoveQuality = 'brilliant' | 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

/**
 * Grade a move from the mover's evaluation before and after it (centipawns, mover's point of view).
 * Evaluations are capped at ±10 pawns so tidying up a won position is never a "blunder".
 */
export function classifyMove(before: number | null, after: number | null, sacrifice = false): MoveQuality | null {
  if (before === null || after === null) return null;
  const cap = (x: number) => Math.max(-1000, Math.min(1000, x));
  const loss = cap(before) - cap(after);
  if (loss >= 300) return 'blunder';
  if (loss >= 120) return 'mistake';
  if (loss >= 60) return 'inaccuracy';
  if (sacrifice && loss <= 20 && after >= -50) return 'brilliant';
  if (loss <= 10) return 'best';
  return 'good';
}
const FILES = 'abcdefgh';

/**
 * One chess battle: rules, AI turns, eval tracking, moment detection, Energy and
 * techniques, boss phases that bend the rules, fog of war, frozen pieces, the
 * move clock and casualty tracking.
 */
export class BattleSession {
  info: BattleInfo;
  chess: Chess;
  setup: BattleSetup;
  player: 'w' | 'b';
  enemy: 'w' | 'b';
  persona: Persona;
  /** square → "w:g1" troop slot id, updated as pieces move */
  slots: Record<string, string>;
  lost: { w: string[]; b: string[] } = { w: [], b: [] };
  capturedPieces: { w: string[]; b: string[] } = { w: [], b: [] };
  status: SessionStatus = 'intro';
  /** consecutive enemy turns spent in a completely lost position */
  private hopeless = 0;
  /** a move queued while the opponent thinks; played the moment it is your turn, if still legal */
  premove: { from: string; to: string; promotion?: string } | null = null;
  result: SessionResult | null = null;
  evalCp: number | null = null;
  evalMate: number | null = null;
  moments: MomentEvent[] = [];
  aids: SessionAids;
  hintArrow: { from: string; to: string; san?: string; promotion?: string; note?: string } | null = null;
  /** times the Oracle has been used this battle */
  oracleUses = 0;
  threatArrow: { from: string; to: string } | null = null;
  lastMove: Move | null = null;
  /** the evaluation after each ply (player's point of view, capped at ±10), for the result card's graph */
  evalTrail: number[] = [];
  /** grades of the player's moves, by ply index */
  quality: Record<number, MoveQuality> = {};
  /** the latest notable grade, for the HUD's pop-up */
  qualityPop: { ply: number; q: MoveQuality; san: string } | null = null;
  /** fires when the player plays a brilliant move or a blunder */
  onQuality?: (q: MoveQuality, san: string) => void;
  fog: boolean;
  rng: Rng;
  sanHistory: string[] = [];
  /** Energy: the fighting spirit that powers techniques (0..100). */
  ki: number;
  techniques: { id: string; cost: number }[];
  targetMode: TargetMode = null;
  /** square → turns the piece stays frozen (both colours) */
  frozen = new Map<string, number>();
  /** seconds per move for the player (0 = untimed) */
  clock = 0;
  clockLeft = 0;
  /** real chess clock (seconds left per side), null when the game is untimed */
  bank: { w: number; b: number } | null = null;
  increment = 0;
  /** the clock does not run while this returns true (cutscenes, menus) */
  isPaused: () => boolean = () => false;
  private bankTimer: number | null = null;
  /** boss clock abilities (reset at each new phase) */
  drainFactor = 1;
  playerIncOff = false;
  enemyIncBonus = 0;
  stopClockMoves = 0;
  private aiClockTimer: number | null = null;
  /** Mugnus's law: no en passant for the player */
  noEnPassant = false;
  /** effects of the current phase that were broken (Passant) and are not applied */
  broken = new Set<string>();
  /** every move of the game, both sides (survives null-move board swaps) */
  moveLog: Move[] = [];
  private secretsSeen = new Set<string>();
  /** lore lines and famous traps (see secrets.ts), once per battle each */
  onSecret: ((id: SecretId, by: 'player' | 'enemy') => Promise<void>) | null = null;
  /** called after every move (both sides) with the ply count */
  onPly: ((ply: number) => Promise<void> | void) | null = null;
  fury = 0;
  extraMoves = 0;
  phaseIdx = -1;
  phases: BossPhase[];
  startMaterial: { w: number; b: number };
  /** bumps whenever the board changed outside of a normal move (rally, techniques, phases) */
  boardRev = 0;
  private worst = { w: 0, b: 0 };
  private endgameAwarded = false;
  private rallySnapshot: { fen: string; slots: Record<string, string>; lost: { w: string[]; b: string[] }; cap: { w: string[]; b: string[] }; history: string[] } | null = null;
  private listeners = new Set<() => void>();
  private momentCooldown = 0;
  private clockTimer: number | null = null;
  onMoment: ((m: MomentEvent) => Promise<void>) | null = null;
  onAnimate: ((m: Move) => Promise<void>) | null = null;
  onPhase: ((p: BossPhase, idx: number) => Promise<void>) | null = null;
  onTechnique: ((id: string) => Promise<void>) | null = null;
  /** once per battle: the hero is badly behind and refuses to fall */
  onDesperation: (() => Promise<void>) | null = null;
  /** once per battle: the enemy is nearly broken and makes a last stand */
  onLastStand: (() => Promise<void>) | null = null;
  private desperationUsed = false;
  /** short dramatic beats (each at most once per battle, taunts twice) */
  onBeat: ((kind: BeatKind) => Promise<void> | void) | null = null;
  private beats = new Set<string>();
  private async beat(kind: BeatKind, key: string = kind) {
    if (this.beats.has(key) || !this.onBeat || this.status === 'over') return;
    this.beats.add(key);
    await this.onBeat(kind);
  }
  private lastStandUsed = false;
  private rookRageUsed = false;
  /** Gotham's Rook Rage fired (for the cutscene) */
  onRookRage: (() => Promise<void>) | null = null;
  /** a boss mated before its last phase shrugs it off (for the cutscene) */
  onSecondWind: (() => Promise<void>) | null = null;
  onEnd: ((r: SessionResult) => void) | null = null;
  onKi: ((delta: number, why: string) => void) | null = null;

  constructor(info: BattleInfo, persona: Persona, aids: SessionAids, opts: { ki: number; techniques: { id: string; cost: number }[] }) {
    this.info = info;
    // whiteMissing/blackMissing are "the player's" / "the enemy's" absent slots
    const mine = info.playerColor === 'w';
    this.setup = buildBattle({ terrain: info.terrain, whiteMissing: mine ? info.whiteMissing : info.blackMissing, blackMissing: mine ? info.blackMissing : info.whiteMissing, defender: 'b', seed: info.seed });
    this.chess = new Chess(this.setup.fen);
    this.player = info.playerColor;
    this.enemy = this.player === 'w' ? 'b' : 'w';
    this.persona = persona;
    this.slots = { ...this.setup.squareToSlot };
    if (info.startFen) {
      // a scripted moment: the position is given, so every piece gets a slot named after its square
      this.chess = new Chess(info.startFen);
      this.slots = {};
      for (const row of this.chess.board()) for (const p of row) if (p) this.slots[p.square] = `${p.color}:${p.square}`;
    }
    this.aids = aids;
    this.fog = false; // only a boss phase (darkness) brings fog
    this.rng = new Rng(info.seed ^ 0x77);
    this.ki = opts.ki;
    if (info.clock) {
      this.bank = { w: info.clock.base, b: info.clock.base };
      this.bank[this.player] += aids.timeBonus ?? 0;
      this.increment = info.clock.inc;
    }
    this.techniques = opts.techniques;
    this.phases = info.phases;
    this.startMaterial = { w: Math.max(1, materialOf(this.chess, 'w')), b: Math.max(1, materialOf(this.chess, 'b')) };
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
  /** 0..1 "health" of a side, from remaining material */
  hp(color: 'w' | 'b') {
    return Math.max(0, Math.min(1, materialOf(this.chess, color) / this.startMaterial[color]));
  }

  /** set once the game has begun (after the intro cutscene) */
  started = false;

  async start() {
    this.started = true;
    engine.newGame();
    await this.refreshEval();
    await this.checkPhase(true);
    if (this.turn === this.player) this.beginPlayerTurn();
    else await this.aiTurn();
    this.emit();
  }

  /** Queue (or with from === null, cancel) a premove. */
  setPremove(from: string | null, to?: string) {
    this.premove = from && to ? { from, to, promotion: 'q' } : null;
    this.emit();
  }

  private beginPlayerTurn() {
    this.status = 'player';
    if (this.premove) {
      const pm = this.premove;
      this.premove = null;
      setTimeout(() => {
        if (this.status !== 'player') return;
        void this.playerMove(pm.from, pm.to, pm.promotion).then((ok) => {
          if (!ok) this.emit();
        });
      }, 60);
    }
    this.startBank();
    if (this.clock > 0) {
      this.clockLeft = this.clock;
      this.stopClock();
      this.clockTimer = window.setInterval(() => {
        if (this.status !== 'player') return;
        this.clockLeft = Math.max(0, this.clockLeft - 0.1);
        if (this.clockLeft <= 0) {
          this.stopClock();
          this.timeout();
        }
        this.emit();
      }, 100);
    }
    this.emit();
  }

  /** Run the player's side of the game clock (the AI is charged per move). */
  private startBank() {
    if (!this.bank || this.bankTimer !== null) return;
    let last = performance.now();
    this.bankTimer = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      if (!this.bank || this.status !== 'player' || this.isPaused()) return;
      this.bank[this.player] = Math.max(0, this.bank[this.player] - dt * this.drainFactor);
      if (this.bank[this.player] < 30 && (this.info.clock?.base ?? 0) >= 120) void this.beat('time_pressure');
      if (this.bank[this.player] <= 0) {
        this.stopBank();
        this.finish({ result: 'loss', reason: 'Flagged: your clock ran out' });
      }
      this.emit();
    }, 100);
  }

  private stopBank() {
    if (this.bankTimer !== null) clearInterval(this.bankTimer);
    this.bankTimer = null;
  }

  /** How long the AI "thinks" over this move, in seconds (it runs live off the AI's clock). */
  private aiThinkTarget(fenMoves: number) {
    if (!this.bank) return 0.45 + this.rng.range(0, 0.45);
    const base = this.info.clock?.base ?? 300;
    // fast in the opening, slower in the middlegame, a touch of rush when low
    const phase = fenMoves < 10 ? 0.35 : fenMoves < 40 ? 1 : 0.7;
    let think = (base / 60) * phase * (0.6 + this.rng.next() * 1.1) * 0.6;
    if (this.bank[this.enemy] < 20) think = Math.min(think, 0.6 + this.rng.next() * 0.6);
    return Math.max(0.5, Math.min(4.5, think));
  }

  /** The AI's clock ticks down every frame while it thinks, like a real chess clock. */
  private startAiClock() {
    if (!this.bank || this.aiClockTimer !== null) return;
    const stopped = this.stopClockMoves > 0;
    let last = performance.now();
    this.aiClockTimer = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      if (!this.bank || this.status !== 'thinking' || this.isPaused() || stopped) return;
      this.bank[this.enemy] = Math.max(0, this.bank[this.enemy] - dt);
      if (this.bank[this.enemy] <= 0) {
        this.stopAiClock();
        this.finish({ result: 'win', reason: 'Flagged: their clock ran out' });
      }
      this.emit();
    }, 100);
  }

  private stopAiClock() {
    if (this.aiClockTimer !== null) clearInterval(this.aiClockTimer);
    this.aiClockTimer = null;
  }

  /** After the AI moves: its thinking already ran off its clock; add the increment. */
  private chargeAi(_fenMoves: number) {
    if (!this.bank) return false;
    if (this.stopClockMoves > 0) this.stopClockMoves--;
    if (this.bank[this.enemy] <= 0) {
      this.finish({ result: 'win', reason: 'Flagged: their clock ran out' });
      return true;
    }
    this.bank[this.enemy] += this.increment + this.enemyIncBonus;
    return false;
  }

  private stopClock() {
    if (this.clockTimer !== null) clearInterval(this.clockTimer);
    this.clockTimer = null;
  }

  /** Out of time: you hesitate and a random (legal, unfrozen) move is played. */
  private timeout() {
    const legal = this.chess.moves({ verbose: true }).filter((m) => !this.frozen.has(m.from));
    const m = this.rng.pick(legal.length ? legal : this.chess.moves({ verbose: true }));
    if (m) {
      this.onKi?.(0, 'Hesitation! Your soldiers act on their own.');
      void this.playerMove(m.from, m.to, m.promotion, true);
    }
  }

  legalFrom(sq: string): Move[] {
    if (this.status !== 'player' || this.targetMode) return [];
    if (this.frozen.has(sq)) return [];
    return this.chess.moves({ square: sq as Square, verbose: true }).filter((m) => !(this.noEnPassant && m.flags.includes('e')));
  }

  visible(): Set<string> | null {
    if (!this.fog || this.status === 'over') return null;
    return visibleSquares(this.chess, this.player);
  }

  warnings(): string[] {
    if (!this.aids.warnTypes.length || this.status !== 'player') return [];
    return hangingPieces(this.chess, this.player)
      .filter((h) => this.aids.warnTypes.includes(h.type as PieceType))
      .map((h) => h.square);
  }

  private gainKi(n: number, why: string) {
    if (n <= 0) return;
    n = Math.round(n * (1 + (this.aids.energyBoost ?? 0)));
    const before = this.ki;
    this.ki = Math.min(100, this.ki + n);
    if (this.ki > before) this.onKi?.(this.ki - before, why);
  }

  async playerMove(from: string, to: string, promotion?: string, forced = false): Promise<boolean> {
    if (this.status !== 'player' && !forced) return false;
    if (this.frozen.has(from) && !forced) return false;
    const legal = this.chess.moves({ square: from as Square, verbose: true }).find((m) => m.to === to && (!m.promotion || m.promotion === (promotion ?? 'q')) && !(this.noEnPassant && !forced && m.flags.includes('e')));
    if (!legal) return false;
    this.stopClock();
    if (this.bank && !this.playerIncOff) this.bank[this.player] += this.increment + (this.aids.incBonus ?? 0);
    this.rallySnapshot = { fen: this.chess.fen(), slots: { ...this.slots }, lost: { w: [...this.lost.w], b: [...this.lost.b] }, cap: { w: [...this.capturedPieces.w], b: [...this.capturedPieces.b] }, history: [...this.sanHistory] };
    const evalBefore = this.evalCp;
    const fenBefore = this.chess.fen();
    const m = this.applyMove(legal);
    this.hintArrow = null;
    this.threatArrow = null;
    this.status = 'thinking';
    this.emit();
    await this.onAnimate?.(m);
    if (m.captured) this.gainKi(VAL[m.captured] * 4 + 2, 'Capture');
    if (this.chess.inCheck()) this.gainKi(4, 'Check');
    await this.refreshEval();
    {
      const mover = this.chess.get(m.to as Square);
      const sac = !!mover && mover.type !== 'p' && mover.type !== 'k' && this.chess.attackers(m.to as Square, this.enemy).length > 0 && VAL[mover.type] - (m.captured ? VAL[m.captured] : 0) >= 2;
      const after = this.chess.isCheckmate() ? 3000 : this.evalCp;
      const q = classifyMove(evalBefore, after, sac);
      if (q) {
        const ply = this.sanHistory.length - 1;
        this.quality[ply] = q;
        if (q !== 'good' && q !== 'best') {
          this.qualityPop = { ply, q, san: m.san };
          this.onQuality?.(q, m.san);
        }
        this.emit();
      }
    }
    if (!this.chess.isGameOver()) {
      if (evalBefore !== null && this.evalCp !== null && evalBefore - this.evalCp > 250 && evalBefore > -400) await this.beat('blunder');
      else if (m.promotion) await this.beat('promotion');
      else if (m.captured) await this.beat('first_capture');
      else if (this.chess.inCheck()) await this.beat('check_given');
    }
    await this.checkMoments(fenBefore, m, evalBefore, this.evalCp, 'player');
    this.tickFrozen(this.player);
    if (this.checkGameOver()) return true;
    await this.checkPhase();
    if (this.checkGameOver()) return true;
    if (!this.lastStandUsed && this.onLastStand && this.phaseIdx >= this.phases.length - 1 && this.hp(this.enemy) < 0.3 && this.hp(this.player) > this.hp(this.enemy)) {
      this.lastStandUsed = true;
      await this.onLastStand();
    }
    // Iron Initiative: move again
    if (this.extraMoves > 0 && !this.chess.inCheck()) {
      const nf = nullMoveFen(this.chess);
      if (nf) {
        this.extraMoves--;
        this.chess = new Chess(nf);
        this.boardRev++;
        this.beginPlayerTurn();
        return true;
      }
    }
    this.emit();
    await this.aiTurn();
    return true;
  }

  private applyMove(m: Move): Move {
    const mv = this.chess.move({ from: m.from, to: m.to, promotion: m.promotion })!;
    const capSq = mv.flags.includes('e') ? `${mv.to[0]}${mv.from[1]}` : mv.to;
    if (mv.captured) {
      const victim = this.slots[capSq];
      const victimColor = mv.color === 'w' ? 'b' : 'w';
      if (victim) {
        const slot = victim.split(':')[1];
        if (slot && slot !== 'heights' && slot !== 'summon') this.lost[victimColor].push(slot);
      }
      this.capturedPieces[victimColor].push(mv.captured);
      delete this.slots[capSq];
      this.frozen.delete(capSq);
    }
    this.slots[mv.to] = this.slots[mv.from];
    delete this.slots[mv.from];
    if (this.frozen.has(mv.from)) {
      this.frozen.set(mv.to, this.frozen.get(mv.from)!);
      this.frozen.delete(mv.from);
    }
    if (mv.flags.includes('k') || mv.flags.includes('q')) {
      const rank = mv.color === 'w' ? '1' : '8';
      const rf = mv.flags.includes('k') ? `h${rank}` : `a${rank}`;
      const rt = mv.flags.includes('k') ? `f${rank}` : `d${rank}`;
      this.slots[rt] = this.slots[rf];
      delete this.slots[rf];
    }
    this.sanHistory.push(mv.san);
    this.moveLog.push(mv);
    this.lastMove = mv;
    for (const c of ['w', 'b'] as const) {
      const bal = materialOf(this.chess, c) - materialOf(this.chess, c === 'w' ? 'b' : 'w');
      this.worst[c] = Math.min(this.worst[c], bal);
    }
    return mv;
  }

  /** Decrement freeze timers for pieces of `color` (after that side moved). */
  private tickFrozen(color: 'w' | 'b') {
    for (const [sq, t] of [...this.frozen]) {
      const p = this.chess.get(sq as Square);
      if (!p) {
        this.frozen.delete(sq);
        continue;
      }
      if (p.color !== color) continue;
      if (t <= 1) this.frozen.delete(sq);
      else this.frozen.set(sq, t - 1);
    }
  }

  private async refreshEval() {
    if (this.chess.isGameOver()) return;
    try {
      const lines = await engine.analyse(this.chess.fen(), { depth: 10, multipv: 1 });
      if (!lines.length) return;
      const sc = scoreOf(lines[0]);
      const pov = this.chess.turn() === this.player ? 1 : -1;
      this.evalCp = Math.max(-3000, Math.min(3000, sc * pov));
      this.evalTrail[this.sanHistory.length] = Math.max(-1000, Math.min(1000, this.evalCp));
      this.evalMate = lines[0].mate !== null ? lines[0].mate * pov : null;
    } catch {
      /* engine unavailable */
    }
  }

  private async checkMoments(fenBefore: string, m: Move, evalBeforePlayerPov: number | null, evalAfterPlayerPov: number | null, by: 'player' | 'enemy') {
    await this.checkSecrets(by);
    if (this.status === 'over') return;
    await this.onPly?.(this.sanHistory.length);
    const sign = by === 'player' ? 1 : -1;
    const moments = detectMoments({
      fenBefore,
      move: m,
      evalBefore: evalBeforePlayerPov === null ? null : evalBeforePlayerPov * sign,
      evalAfter: evalAfterPlayerPov === null ? null : evalAfterPlayerPov * sign,
      worstMaterial: this.worst[m.color],
    });
    if (moments.includes('comeback') && this.moments.some((x) => x.id === 'comeback' && x.by === by)) moments.splice(moments.indexOf('comeback'), 1);
    if (!this.endgameAwarded && isEndgame(this.chess)) {
      this.endgameAwarded = true;
      this.gainKi(15, 'Endgame focus');
      if (this.aids.endgameHint) {
        this.aids.freeHints += this.aids.endgameHint;
        this.onKi?.(0, `Endgame relic: +${this.aids.endgameHint} free Oracle's Eye`);
      }
    }
    if (!moments.length) return;
    const priority: MomentId[] = ['smothered_mate', 'back_rank_mate', 'queen_sac', 'greek_gift', 'rook_sac', 'underpromotion', 'royal_fork', 'comeback', 'en_passant', 'minor_sac', 'checkmate', 'promotion', 'queen_captured'];
    const best = priority.find((p) => moments.includes(p))!;
    for (const id of moments) this.moments.push({ id, by, san: m.san, square: m.to, piece: m.piece });
    if (by === 'player' && ['queen_sac', 'rook_sac', 'minor_sac', 'greek_gift'].includes(best)) this.gainKi(25 + this.aids.kiOnSac, 'Sacrifice!');
    if (by === 'player' && ['royal_fork', 'comeback', 'en_passant', 'underpromotion'].includes(best)) this.gainKi(15, 'Brilliance');
    if (best === 'checkmate' || best === 'queen_captured' || best === 'promotion') return;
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

  private async checkSecrets(by: 'player' | 'enemy') {
    if (!this.onSecret) return;
    const found = detectSecrets(this.moveLog, this.chess).filter((id) => !this.secretsSeen.has(id));
    for (const id of found) {
      this.secretsSeen.add(id);
      const prev = this.status;
      this.status = 'cutscene';
      this.emit();
      await this.onSecret(id, by);
      if ((this.status as SessionStatus) !== 'over') this.status = prev;
      this.emit();
    }
  }

  /** Freeze up to `count` enemy pieces (not the king) for `turns` of their turns. */
  freezeEnemy(count: number, turns: number) {
    const theirs: string[] = [];
    for (const row of this.chess.board()) for (const p of row) if (p && p.color === this.enemy && p.type !== 'k') theirs.push(p.square);
    const valued = theirs.sort((a, b) => VAL[this.chess.get(b as Square)!.type] - VAL[this.chess.get(a as Square)!.type]);
    for (const sq of valued.slice(0, count)) this.frozen.set(sq, turns);
    this.boardRev++;
    this.emit();
  }

  /** Apply a boss effect right now (scripted events such as the Checkers Planet). */
  applyNow(e: PhaseEffect) {
    this.applyEffect(e);
    this.boardRev++;
    this.emit();
  }

  /** Knock out up to `count` of the enemy's best pieces (never the king or queen). */
  removeEnemyPieces(count: number): string[] {
    const out: string[] = [];
    const cands: Square[] = [];
    for (const row of this.chess.board()) for (const p of row) if (p && p.color === this.enemy && p.type !== 'k' && p.type !== 'q') cands.push(p.square);
    cands.sort((a, b) => VAL[this.chess.get(b)!.type] - VAL[this.chess.get(a)!.type]);
    for (const sq of cands) {
      if (out.length >= count) break;
      const type = this.chess.get(sq)!.type;
      const trial = new Chess(this.chess.fen());
      trial.remove(sq);
      const fen = this.fixCastling(trial.fen());
      if (!this.legalAfterPlacement(fen, this.chess.turn())) continue;
      this.chess = new Chess(fen);
      const slot = this.slots[sq]?.split(':')[1];
      if (slot && slot !== 'heights' && slot !== 'summon') this.lost[this.enemy].push(slot);
      this.capturedPieces[this.enemy].push(type);
      delete this.slots[sq];
      this.frozen.delete(sq);
      out.push(sq);
    }
    this.boardRev++;
    this.emit();
    return out;
  }

  /** Cancel some of the current phase's effects (they will not be applied). */
  breakEffects(kinds: string[]) {
    for (const k of kinds) this.broken.add(k);
  }

  // ---------------------------------------------------------------- boss phases

  private async checkPhase(initial = false) {
    if (!this.phases.length) return;
    const next = this.phases[this.phaseIdx + 1];
    if (!next) return;
    if (initial && next.atMaterial < 1) return;
    // a phase triggers when the boss's army falls to its threshold, or after enough moves,
    // or (so no phase is ever skipped) when you mate the boss early: it refuses to fall
    const k = this.phaseIdx + 1;
    const byMaterial = this.hp(this.enemy) <= next.atMaterial + 1e-6;
    const byMoves = !initial && this.sanHistory.length >= 12 + 14 * k;
    const mated = !initial && this.chess.isCheckmate() && this.chess.turn() === this.enemy;
    if (!byMaterial && !byMoves && !mated) return;
    this.phaseIdx++;
    const prev = this.status;
    this.status = 'cutscene';
    this.emit();
    // SECOND WIND: mated before its last phase, the boss blasts the mating pieces off the board
    if (mated && this.secondWind()) await this.onSecondWind?.();
    this.broken.clear();
    this.resetClockEffects();
    if (this.onPhase) await this.onPhase(next, this.phaseIdx);
    for (const e of next.effects) if (!this.broken.has(e.kind)) this.applyEffect(e);
    this.boardRev++;
    this.status = prev;
    this.emit();
  }

  /** Remove the pieces giving check to a mated boss (never your king), if that frees it. */
  private secondWind(): boolean {
    const k = this.kingSquare(this.chess, this.enemy);
    if (!k) return false;
    const attackers = this.chess.attackers(k, this.player);
    if (!attackers.length) return false;
    const c = new Chess(this.chess.fen());
    for (const sq of attackers) {
      const p = c.get(sq as Square);
      if (p && p.type !== 'k') c.remove(sq as Square);
    }
    if (c.inCheck() || c.isGameOver() || !c.moves().length) return false;
    for (const sq of attackers) {
      const p = this.chess.get(sq as Square);
      if (!p || p.type === 'k') continue;
      this.chess.remove(sq as Square);
      if (this.slots[sq]) {
        this.lost[this.player].push(this.slots[sq]);
        delete this.slots[sq];
      }
    }
    // keep the side to move (the boss) and drop any stale en-passant square
    const parts = this.chess.fen().split(' ');
    parts[3] = '-';
    this.chess = new Chess(parts.join(' '));
    this.boardRev++;
    return true;
  }

  private legalAfterPlacement(fen: string, sideToMove: 'w' | 'b') {
    try {
      const c = new Chess(fen);
      const other = sideToMove === 'w' ? 'b' : 'w';
      const k = this.kingSquare(c, other);
      return !!k && !c.isAttacked(k, sideToMove) && c.moves().length > 0;
    } catch {
      return false;
    }
  }

  private kingSquare(c: Chess, color: 'w' | 'b'): Square | null {
    for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
    return null;
  }

  /** Try to put a piece on one of `squares`; keeps the position legal. */
  private place(type: PieceType, color: 'w' | 'b', squares: string[], slot: string): string | null {
    for (const sq of this.rng.shuffle([...squares])) {
      if (this.chess.get(sq as Square)) continue;
      if (type === 'p' && (sq[1] === '1' || sq[1] === '8')) continue;
      const trial = new Chess(this.chess.fen());
      trial.put({ type, color }, sq as Square);
      const fen = this.fixCastling(trial.fen());
      if (!this.legalAfterPlacement(fen, this.chess.turn())) continue;
      this.chess = new Chess(fen);
      this.slots[sq] = `${color}:${slot}`;
      return sq;
    }
    return null;
  }

  private fixCastling(fen: string) {
    const parts = fen.split(' ');
    parts[3] = '-';
    return parts.join(' ');
  }

  private enemyHalf(): string[] {
    const ranks = this.enemy === 'b' ? [6, 7, 5] : [3, 2, 4];
    const out: string[] = [];
    for (const r of ranks) for (const f of FILES) out.push(`${f}${r}`);
    return out;
  }

  /** Clear the boss's clock abilities (a new phase replaces them; Passant can break them). */
  resetClockEffects() {
    this.noEnPassant = false;
    this.drainFactor = 1;
    this.playerIncOff = false;
    this.enemyIncBonus = 0;
    this.clock = 0;
  }

  private applyEffect(e: PhaseEffect) {
    switch (e.kind) {
      case 'noEnPassant':
        this.noEnPassant = true;
        break;
      case 'drain':
        this.drainFactor = Math.max(this.drainFactor, e.factor);
        break;
      case 'steal':
        if (this.bank) this.bank[this.player] = Math.max(5, this.bank[this.player] - e.seconds);
        break;
      case 'stopClock':
        this.stopClockMoves += e.moves;
        break;
      case 'noIncrement':
        this.playerIncOff = true;
        break;
      case 'bonusInc':
        this.enemyIncBonus += e.seconds;
        break;
      case 'darkness':
        this.fog = true;
        break;
      case 'clock':
        this.clock = e.seconds;
        break;
      case 'fury':
        this.fury += e.moves;
        break;
      case 'reinforce':
        for (let i = 0; i < e.count; i++) this.place(e.piece, this.enemy, this.enemyHalf(), 'summon');
        break;
      case 'restore': {
        const lostTypes = [...this.capturedPieces[this.enemy]].sort((a, b) => VAL[b] - VAL[a]);
        for (let i = 0; i < e.count && lostTypes.length; i++) {
          const lost = lostTypes.shift() as PieceType;
          // a fallen queen comes back as a rook: phases bend the game, they should not decide it
          const t: PieceType = lost === 'q' ? 'r' : lost;
          const home = this.enemy === 'b' ? (t === 'p' ? ['a7', 'b7', 'c7', 'd7', 'e7', 'f7', 'g7', 'h7'] : ['a8', 'b8', 'c8', 'd8', 'f8', 'g8', 'h8']) : t === 'p' ? ['a2', 'b2', 'c2', 'd2', 'e2', 'f2', 'g2', 'h2'] : ['a1', 'b1', 'c1', 'd1', 'f1', 'g1', 'h1'];
          if (this.place(t, this.enemy, [...home, ...this.enemyHalf()], 'summon')) {
            const idx = this.capturedPieces[this.enemy].indexOf(lost);
            if (idx >= 0) this.capturedPieces[this.enemy].splice(idx, 1);
          }
        }
        break;
      }
      case 'freeze': {
        const mine: string[] = [];
        for (const row of this.chess.board()) for (const p of row) if (p && p.color === this.player && p.type !== 'k' && p.type !== 'p') mine.push(p.square);
        for (const sq of this.rng.shuffle(mine).slice(0, e.count)) this.frozen.set(sq, e.turns);
        break;
      }
    }
  }

  // ---------------------------------------------------------------- AI

  private async aiTurn(): Promise<void> {
    if (this.status === 'over') return;
    this.status = 'thinking';
    this.emit();
    const t0 = performance.now();
    const target = this.aiThinkTarget(this.sanHistory.length);
    this.startAiClock();
    const frozenEnemy = new Set([...this.frozen.keys()].filter((sq) => this.chess.get(sq as Square)?.color === this.enemy));
    const choice = await chooseMove(this.chess.fen(), this.sanHistory, this.persona, this.rng, frozenEnemy);
    // keep thinking (the clock keeps running) until the believable think time is spent; paused time does not count
    let pausedMs = 0;
    for (;;) {
      if ((this.status as SessionStatus) === 'over') return this.stopAiClock();
      const left = target * 1000 - (performance.now() - t0 - pausedMs);
      if (left <= 1) break;
      const p0 = performance.now();
      // whole milliseconds, at least 4: a sub-millisecond timer can fire without time passing and spin forever
      await new Promise((r) => setTimeout(r, Math.max(4, Math.min(Math.ceil(left), 100))));
      if (this.isPaused()) pausedMs += performance.now() - p0;
    }
    this.stopAiClock();
    if ((this.status as SessionStatus) === 'over') return;
    const legal = this.chess.moves({ verbose: true }).find((m) => m.from + m.to + (m.promotion ?? '') === choice.uci) ?? this.chess.moves({ verbose: true })[0];
    if (!legal) return;
    const evalBefore = this.evalCp;
    const fenBefore = this.chess.fen();
    const m = this.applyMove(legal);
    if (this.chargeAi(this.sanHistory.length)) return;
    // Gotham's Rook Rage: losing a rook makes him stronger (once per battle)
    const rage = m.captured === 'r' && (this.aids.rookRage ?? 0) > 0 && !this.rookRageUsed;
    this.emit();
    await this.onAnimate?.(m);
    if (rage) {
      this.rookRageUsed = true;
      this.extraMoves++;
      this.gainKi(this.aids.rookRage!, 'ROOK RAGE: move twice');
      if (this.onRookRage) await this.onRookRage();
    }
    if (m.captured) this.gainKi(2, 'Fury');
    await this.refreshEval();
    if (!this.chess.isGameOver()) {
      if (this.chess.inCheck()) await this.beat('checked');
      else if (this.sanHistory.length >= 20 && this.sanHistory.length < 22) await this.beat('taunt', 'taunt1');
      else if (this.sanHistory.length >= 50 && this.sanHistory.length < 52) await this.beat('taunt', 'taunt2');
    }
    await this.checkMoments(fenBefore, m, evalBefore, this.evalCp, 'enemy');
    this.tickFrozen(this.enemy);
    if (this.checkGameOver()) return;
    if (!this.desperationUsed && this.onDesperation && this.hp(this.player) < 0.5 && this.hp(this.enemy) - this.hp(this.player) > 0.2) {
      this.desperationUsed = true;
      await this.onDesperation();
      this.gainKi(40, 'Desperation: you refuse to fall');
    }
    // hopeless enemies yield, but only when it is truly over and has been for a while.
    // Bosses never kneel: you finish them on the board.
    const cooked = this.evalCp !== null && this.evalCp > 2000 && materialOf(this.chess, this.player) - materialOf(this.chess, this.enemy) >= 12;
    this.hopeless = cooked ? this.hopeless + 1 : 0;
    const isBoss = this.info.kind === 'boss' || this.info.kind === 'final';
    const isGuard = !!this.info.guard;
    // ordinary opponents (rooks, knights, wanderers...) give up once clearly lost
    const lost = this.evalCp !== null && this.evalCp > 1500 && materialOf(this.chess, this.player) - materialOf(this.chess, this.enemy) >= 9;
    const yields = isGuard ? this.sanHistory.length > 40 && this.hopeless >= 5 : this.sanHistory.length > 24 && lost;
    if (!isBoss && yields && this.phaseIdx >= this.phases.length - 1) {
      this.finish({ result: 'win', reason: `${this.info.opponentName.split(',')[0]} kneels.` });
      return;
    }
    // boss fury: an extra move
    if (this.fury > 0 && !this.chess.inCheck()) {
      const nf = nullMoveFen(this.chess);
      if (nf) {
        this.fury = Math.max(0, this.fury - 1);
        this.chess = new Chess(nf);
        this.boardRev++;
        this.onKi?.(0, 'FURY! The enemy moves again!');
        return this.aiTurn();
      }
    }
    this.beginPlayerTurn();
  }

  private checkGameOver(): boolean {
    const c = this.chess;
    if (!c.isGameOver()) return false;
    if (c.isCheckmate()) this.finish({ result: c.turn() === this.player ? 'loss' : 'win', reason: 'Checkmate' });
    else if (c.isStalemate()) this.finish({ result: 'draw', reason: 'Stalemate' });
    else if (c.isInsufficientMaterial()) this.finish({ result: 'draw', reason: 'Insufficient material' });
    else if (c.isThreefoldRepetition()) this.finish({ result: 'draw', reason: 'Threefold repetition' });
    else this.finish({ result: 'draw', reason: 'Fifty-move rule' });
    return true;
  }

  finish(r: SessionResult) {
    if (this.status === 'over') return;
    this.stopClock();
    this.stopBank();
    this.stopAiClock();
    this.status = 'over';
    this.result = r;
    this.emit();
    this.onEnd?.(r);
  }

  resign() {
    this.finish({ result: 'loss', reason: 'You yielded' });
  }

  offerDraw(): boolean {
    if (this.status !== 'player' || this.phases.length) return false;
    if (this.sanHistory.length >= 30 && (this.evalCp ?? 0) > -60) {
      this.finish({ result: 'draw', reason: 'Draw agreed' });
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- techniques

  cost(id: string) {
    return this.techniques.find((t) => t.id === id)?.cost ?? 999;
  }

  canUse(id: string) {
    if (this.status !== 'player') return false;
    if (id === 'oracle' && this.aids.freeHints > 0) return true;
    if (id === 'threat' && (this.aids.freeThreat ?? 0) > 0) return true;
    if (id === 'rally' && (this.aids.freeRally ?? 0) > 0 && this.rallySnapshot) return true;
    if (id === 'rally' && !this.rallySnapshot) return false;
    return this.ki >= this.cost(id);
  }

  private spend(id: string) {
    if (id === 'oracle' && this.aids.freeHints > 0) {
      this.aids.freeHints--;
      return;
    }
    if (id === 'threat' && (this.aids.freeThreat ?? 0) > 0) {
      this.aids.freeThreat!--;
      return;
    }
    if (id === 'rally' && (this.aids.freeRally ?? 0) > 0) {
      this.aids.freeRally!--;
      return;
    }
    this.ki -= this.cost(id);
  }

  async useTechnique(id: string) {
    if (!this.canUse(id)) return false;
    switch (id) {
      case 'phantom':
      case 'freeze':
      case 'summon':
        this.targetMode = id === 'phantom' ? { tech: 'phantom', first: null } : { tech: id };
        this.emit();
        return true;
    }
    this.spend(id);
    await this.onTechnique?.(id);
    if (id === 'oracle') await this.hint();
    else if (id === 'threat') await this.threat();
    else if (id === 'rally') this.rally();
    else if (id === 'timestop') {
      this.extraMoves++;
      this.emit();
    }
    return true;
  }

  cancelTarget() {
    this.targetMode = null;
    this.emit();
  }

  /** Squares valid for the current targeting technique. */
  targetSquares(): string[] {
    const tm = this.targetMode;
    if (!tm) return [];
    const out: string[] = [];
    for (const row of this.chess.board())
      for (const p of row) {
        if (tm.tech === 'phantom' && p && p.color === this.player && p.type !== 'k' && p.square !== tm.first) out.push(p.square);
        if (tm.tech === 'freeze' && p && p.color === this.enemy && p.type !== 'k') out.push(p.square);
      }
    if (tm.tech === 'summon') {
      const rank = this.player === 'w' ? '3' : '6';
      for (const f of FILES) if (!this.chess.get(`${f}${rank}` as Square)) out.push(`${f}${rank}`);
    }
    return out;
  }

  /** Board click while a targeting technique is active. Returns true if consumed. */
  async target(sq: string): Promise<boolean> {
    const tm = this.targetMode;
    if (!tm) return false;
    if (!this.targetSquares().includes(sq)) {
      if (tm.tech === 'phantom' && tm.first === sq) return true;
      this.cancelTarget();
      return true;
    }
    if (tm.tech === 'phantom') {
      if (!tm.first) {
        this.targetMode = { tech: 'phantom', first: sq };
        this.emit();
        return true;
      }
      const a = tm.first;
      const pa = this.chess.get(a as Square)!;
      const pb = this.chess.get(sq as Square)!;
      if ((pa.type === 'p' && /[18]/.test(sq[1])) || (pb.type === 'p' && /[18]/.test(a[1]))) {
        this.onKi?.(0, 'A pawn cannot stand on the last rank.');
        this.cancelTarget();
        return true;
      }
      const t = new Chess(this.chess.fen());
      t.remove(a as Square);
      t.remove(sq as Square);
      t.put(pb, a as Square);
      t.put(pa, sq as Square);
      const fen = this.fixCastling(t.fen());
      if (!this.legalAfterPlacement(fen, this.player)) {
        this.onKi?.(0, 'That swap would break the rules of the board.');
        this.cancelTarget();
        return true;
      }
      this.spend('phantom');
      this.targetMode = null;
      await this.onTechnique?.('phantom');
      this.chess = new Chess(fen);
      const sa = this.slots[a];
      this.slots[a] = this.slots[sq];
      this.slots[sq] = sa;
      this.boardRev++;
      this.emit();
      return true;
    }
    if (tm.tech === 'freeze') {
      this.spend('freeze');
      this.targetMode = null;
      await this.onTechnique?.('freeze');
      this.frozen.set(sq, 3);
      this.boardRev++;
      this.emit();
      return true;
    }
    if (tm.tech === 'summon') {
      const t = new Chess(this.chess.fen());
      t.put({ type: 'p', color: this.player }, sq as Square);
      const fen = this.fixCastling(t.fen());
      if (!this.legalAfterPlacement(fen, this.player)) {
        this.cancelTarget();
        return true;
      }
      this.spend('summon');
      this.targetMode = null;
      await this.onTechnique?.('summon');
      this.chess = new Chess(fen);
      this.slots[sq] = `${this.player}:summon`;
      this.boardRev++;
      this.emit();
      return true;
    }
    return false;
  }

  private async hint() {
    this.status = 'thinking';
    this.emit();
    const lines = await engine.analyse(this.chess.fen(), { depth: 18, multipv: 4, maxMs: 2500 });
    const ok = lines.find((l) => !this.frozen.has(l.move.slice(0, 2))) ?? lines[0];
    this.status = 'player';
    if (ok) {
      const from = ok.move.slice(0, 2);
      const to = ok.move.slice(2, 4);
      const promotion = ok.move[4];
      const m = this.chess.moves({ square: from as Square, verbose: true }).find((x) => x.to === to && (!promotion || x.promotion === promotion));
      this.hintArrow = { from, to, san: m?.san, promotion, note: oracleNote(ok, lines, m) };
      this.oracleUses++;
    }
    this.emit();
  }

  private async threat() {
    const nf = nullMoveFen(this.chess);
    if (!nf) return;
    this.status = 'thinking';
    this.emit();
    const lines = await engine.analyse(nf, { depth: 14, multipv: 1, maxMs: 1500 });
    this.status = 'player';
    if (lines[0]) this.threatArrow = { from: lines[0].move.slice(0, 2), to: lines[0].move.slice(2, 4) };
    this.emit();
  }

  /** Take back your last move and the enemy's reply. */
  rally(): boolean {
    if (!this.rallySnapshot) return false;
    const s = this.rallySnapshot;
    this.chess = new Chess(s.fen);
    this.slots = s.slots;
    this.lost = s.lost;
    this.capturedPieces = s.cap;
    this.sanHistory = s.history;
    this.moveLog = this.moveLog.slice(0, s.history.length);
    this.rallySnapshot = null;
    this.lastMove = null;
    this.hintArrow = null;
    this.boardRev++;
    this.beginPlayerTurn();
    return true;
  }

  get endgame() {
    return isEndgame(this.chess);
  }

  /** squares attacked by a frozen piece are irrelevant; expose for UI */
  attacks(sq: string) {
    return attacksFrom(this.chess, sq as Square);
  }

  dispose() {
    this.stopClock();
    this.stopBank();
    this.listeners.clear();
  }
}
