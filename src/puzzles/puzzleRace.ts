import { Chess } from 'chess.js';
import { PuzzleSession } from './puzzleSession';
import { pickPuzzle, type Puzzle } from './puzzles';
import { Rng } from '../core/rng';

/**
 * The Colosseum's Puzzle Battle: a head-to-head race.
 * Both players get the same puzzle at the same time; whoever solves it first
 * wins it. A wrong move is a strike (and hands the gladiator the point); three
 * strikes and you are out. Most points after 3:00 wins; a tie goes to sudden death.
 */

export type RaceStatus = 'ready' | 'running' | 'won' | 'lost';

export interface RaceOpponent {
  name: string;
  /** 0..7 ladder position (higher = faster solver) */
  rank: number;
}

export class PuzzleRace {
  timeLeft: number;
  strikes = 0;
  me = 0;
  them = 0;
  n = 0;
  status: RaceStatus = 'ready';
  reason = '';
  suddenDeath = false;
  session!: PuzzleSession;
  /** gladiator progress on the current puzzle, 0..1 */
  oppProgress = 0;
  /** seconds the gladiator needs for the current puzzle */
  oppTime = 20;
  private rng: Rng;
  private seen: string[];
  private listeners = new Set<() => void>();
  private timer: number | null = null;
  private last = 0;
  /** true while the current puzzle is being swapped (no points) */
  private busy = false;
  isPaused: () => boolean = () => false;
  onPuzzle: ((s: PuzzleSession) => void) | null = null;
  onPoint: ((who: 'me' | 'them', why: string) => void) | null = null;
  onEnd: ((won: boolean) => void) | null = null;

  constructor(public opp: RaceOpponent, public rating: number, seen: string[], seed: number, seconds = 180) {
    this.timeLeft = seconds;
    this.rng = new Rng(seed);
    this.seen = [...seen];
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit() {
    for (const l of this.listeners) l();
  }

  /** Puzzles where White solves, so the board never flips mid-race. */
  private pick(): Puzzle {
    const target = this.rating - 150 + this.n * 45 + this.opp.rank * 20;
    for (let i = 0; i < 40; i++) {
      const p = pickPuzzle(target, { seen: this.seen, rng: this.rng, spread: 220 });
      this.seen.push(p.id);
      const turn = new Chess(p.fen).turn();
      const solver = p.premove ? (turn === 'w' ? 'b' : 'w') : turn;
      if (solver === 'w') return p;
    }
    return pickPuzzle(target, { seen: this.seen, rng: this.rng });
  }

  private solveTime(p: Puzzle) {
    const base = 30 - this.opp.rank * 2.5;
    const diff = (p.rating - this.rating) / 40;
    return Math.max(6, Math.min(45, (base + diff) * (0.8 + this.rng.next() * 0.45)));
  }

  async start() {
    this.status = 'running';
    this.last = performance.now();
    this.timer = setInterval(() => this.tick(), 100) as unknown as number;
    await this.next();
  }

  private tick() {
    const now = performance.now();
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (this.status !== 'running' || this.isPaused() || this.busy) return;
    if (this.session?.status === 'player') this.oppProgress += dt / this.oppTime;
    if (!this.suddenDeath) this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.oppProgress >= 1) {
      void this.point('them', `${this.opp.name} solved it first`);
      return;
    }
    if (this.timeLeft <= 0 && !this.suddenDeath) {
      if (this.me === this.them) {
        this.suddenDeath = true;
        this.onPoint?.('me', 'SUDDEN DEATH');
      } else return this.finish(this.me > this.them, this.me > this.them ? 'Time! You out-solved them.' : 'Time! They solved more.');
    }
    this.emit();
  }

  private async next() {
    this.busy = true;
    this.n++;
    const p = this.pick();
    this.session = new PuzzleSession(p, 0);
    this.oppTime = this.solveTime(p);
    this.oppProgress = 0;
    this.onPuzzle?.(this.session);
    this.emit();
    await this.session.start();
    this.busy = false;
    this.emit();
  }

  private async point(who: 'me' | 'them', why: string) {
    if (this.status !== 'running' || this.busy) return;
    this.busy = true;
    if (who === 'me') this.me++;
    else this.them++;
    this.onPoint?.(who, why);
    this.emit();
    if (this.suddenDeath) return this.finish(who === 'me', who === 'me' ? 'Sudden death: you solved it first!' : 'Sudden death: they solved it first.');
    if (this.strikes >= 3) return this.finish(false, 'Three strikes. You are out.');
    await new Promise((r) => setTimeout(r, 900));
    this.busy = false;
    if (this.status === 'running') await this.next();
  }

  /** The player's move on the current puzzle. */
  async move(from: string, to: string, promotion?: string) {
    if (this.status !== 'running' || this.busy) return 'illegal';
    const r = await this.session.move(from, to, promotion);
    if (r === 'solved') await this.point('me', 'Solved first!');
    else if (r === 'wrong') {
      this.strikes++;
      await this.point('them', `Strike ${this.strikes}!`);
    }
    this.emit();
    return r;
  }

  finish(won: boolean, reason: string) {
    if (this.status === 'won' || this.status === 'lost') return;
    this.status = won ? 'won' : 'lost';
    this.reason = reason;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.emit();
    this.onEnd?.(won);
  }

  dispose() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.listeners.clear();
  }
}
