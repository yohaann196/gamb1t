import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PuzzleRace } from './puzzleRace';
import { loadPuzzles } from './puzzles';

beforeEach(() => {
  vi.useFakeTimers();
  // fallback pool only (no network in tests)
  (globalThis as any).fetch = () => Promise.reject(new Error('offline'));
  void loadPuzzles();
});
afterEach(() => vi.useRealTimers());

async function started(rank = 0) {
  const r = new PuzzleRace({ name: 'Gladiator', rank }, 900, [], 7, 180);
  const p = r.start();
  await vi.advanceTimersByTimeAsync(1000);
  await p;
  return r;
}

describe('puzzle race', () => {
  it('only serves puzzles that White solves', async () => {
    const r = await started();
    expect(r.session.solver).toBe('w');
    expect(r.status).toBe('running');
    r.dispose();
  });

  it('a wrong move is a strike and gives them the point; three strikes ends it', async () => {
    const r = await started();
    let ended: boolean | null = null;
    r.onEnd = (w) => (ended = w);
    for (let i = 0; i < 3; i++) {
      const s = r.session;
      // any legal move that is not the solution
      const wrong = s.chess.moves({ verbose: true }).find((m) => m.from + m.to + (m.promotion ?? '') !== s.puzzle.moves[s.idx] && !(() => { const c = new (s.chess.constructor as any)(s.chess.fen()); c.move(m); return c.isCheckmate(); })());
      expect(wrong).toBeTruthy();
      const p = r.move(wrong!.from, wrong!.to, wrong!.promotion);
      await vi.advanceTimersByTimeAsync(3000);
      await p;
    }
    expect(r.strikes).toBe(3);
    expect(r.them).toBe(3);
    expect(r.status).toBe('lost');
    expect(ended).toBe(false);
  });

  it('the gladiator scores when their solve bar fills', async () => {
    const r = await started(7);
    await vi.advanceTimersByTimeAsync(r.oppTime * 1000 + 400);
    expect(r.them).toBeGreaterThanOrEqual(1);
    r.dispose();
  });

  it('gladiators solve a puzzle every 2-10 seconds and rubber-band to your score', async () => {
    const slow = new PuzzleRace({ name: 'G', rank: 0 }, 900, [], 3, 180);
    const fast = new PuzzleRace({ name: 'G', rank: 7 }, 900, [], 3, 180);
    const p = { rating: 900 } as any;
    const avg = (r: PuzzleRace) => Array.from({ length: 40 }, () => r.solveTime(p)).reduce((a, b) => a + b) / 40;
    expect(avg(slow)).toBeGreaterThan(avg(fast));
    for (const r of [slow, fast]) for (let i = 0; i < 40; i++) {
      const t = r.solveTime(p);
      expect(t).toBeGreaterThanOrEqual(2);
      expect(t).toBeLessThanOrEqual(10);
    }
    const base = avg(slow);
    slow.me = 5;
    expect(avg(slow)).toBeLessThan(base);
    // a barrier: a minute in with zero points, they hurry
    const late = new PuzzleRace({ name: 'G', rank: 0 }, 900, [], 3, 180);
    late.timeLeft = 100;
    expect(avg(late)).toBeLessThan(4);
  });

  it('a tie at the buzzer goes to sudden death', async () => {
    const r = new PuzzleRace({ name: 'G', rank: 0 }, 900, [], 3, 1);
    const p = r.start();
    await vi.advanceTimersByTimeAsync(400);
    await p;
    r.oppTime = 999;
    await vi.advanceTimersByTimeAsync(1500);
    expect(r.suddenDeath).toBe(true);
    expect(r.status).toBe('running');
    r.dispose();
  });
});
