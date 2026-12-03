import { describe, expect, it } from 'vitest';
import { BattleSession } from './battleSession';
import { BOSS_PHASES, PHASE_ONE } from '../adventure/state';
import { MOTHERSHIP_PHASES } from '../adventure/story';
import { battleBadges, describeEffect, FORMATS } from './formats';
import { REGIONS } from '../adventure/world';
import type { BattleInfo, PhaseEffect } from '../core/types';

const info = (extra: Partial<BattleInfo> = {}): BattleInfo => ({
  id: 't', kind: 'boss', terrain: 'plains', playerColor: 'w', opponentRating: 1200, opponentName: 'Boss', opponentLegend: 'tahl',
  whiteMissing: [], blackMissing: [], seed: 3, notes: [], phases: [], ref: 'x', clock: { base: 180, inc: 2 }, format: 'boss', ...extra,
});
const aids = { warnTypes: [], evalBar: false, freeHints: 0, kiOnSac: 0 };

describe('standard formats', () => {
  it('every boss has three phases, Mugnus five, each with an opening description', () => {
    for (const r of REGIONS.filter((x) => x.boss)) {
      expect(BOSS_PHASES[r.boss!].length + 1, r.boss!).toBe(r.boss === 'mugnus' ? 5 : 3);
      expect(PHASE_ONE[r.boss!]?.desc.length).toBeGreaterThan(10);
      const at = BOSS_PHASES[r.boss!].map((p) => p.atMaterial);
      expect([...at].sort((a, b) => b - a)).toEqual(at);
    }
    expect(MOTHERSHIP_PHASES.length + 1).toBe(3);
    expect(FORMATS.boss.phases).toBe(3);
    expect(FORMATS.final.phases).toBe(5);
  });

  it('every ability has a plain-language description', () => {
    const all: PhaseEffect[] = [...Object.values(BOSS_PHASES).flatMap((p) => p.flatMap((x) => x.effects)), ...MOTHERSHIP_PHASES.flatMap((p) => p.effects as unknown as PhaseEffect[])];
    for (const e of all) expect(describeEffect(e).length).toBeGreaterThan(8);
  });

  it('badges always lead with the format, and list phases, missing pieces and relics', () => {
    const b = battleBadges(info({ phases: BOSS_PHASES.tahl, whiteMissing: ['b1'], terrain: 'forest' }), { relics: [{ name: 'Opera Glass', text: 'x', color: '#fff' }] });
    expect(b[0].title).toBe('BLITZ 3+2');
    const titles = b.map((x) => x.title).join('|');
    expect(titles).toMatch(/3 PHASES/);
    expect(titles).not.toMatch(/CHESS960|HIGH GROUND|FOG OF WAR/);
    expect(titles).toMatch(/PIECES MISSING/);
    expect(titles).toMatch(/OPERA GLASS/);
  });
});

describe('boss clock abilities', () => {
  const mk = () => new BattleSession(info(), { rating: 1000, style: 'universal', book: [] }, { ...aids, timeBonus: 30 }, { ki: 0, techniques: [] });
  it('time bonus is added to your clock only', () => {
    const s = mk();
    expect(s.bank!.w).toBe(210);
    expect(s.bank!.b).toBe(180);
  });
  it('steal, drain, no increment, bonus increment and stopped clock', () => {
    const s = mk();
    (s as any).applyEffect({ kind: 'steal', seconds: 20 });
    expect(s.bank!.w).toBe(190);
    (s as any).applyEffect({ kind: 'drain', factor: 2 });
    expect(s.drainFactor).toBe(2);
    (s as any).applyEffect({ kind: 'noIncrement' });
    expect(s.playerIncOff).toBe(true);
    (s as any).applyEffect({ kind: 'bonusInc', seconds: 5 });
    expect(s.enemyIncBonus).toBe(5);
    (s as any).applyEffect({ kind: 'stopClock', moves: 2 });
    const before = s.bank!.b;
    (s as any).chargeAi(20);
    expect(s.bank!.b).toBe(before + 2 + 5);
    s.resetClockEffects();
    expect(s.drainFactor).toBe(1);
    expect(s.playerIncOff).toBe(false);
    expect(s.enemyIncBonus).toBe(0);
  });
  it('steal never drops you below five seconds', () => {
    const s = mk();
    s.bank!.w = 8;
    (s as any).applyEffect({ kind: 'steal', seconds: 20 });
    expect(s.bank!.w).toBe(5);
  });
});

describe('boss phases are never skipped', () => {
  const phases = [
    { name: 'One', atMaterial: 0.7, effects: [{ kind: 'bonusInc', seconds: 1 } as PhaseEffect], line: 'a' },
    { name: 'Two', atMaterial: 0.4, effects: [{ kind: 'bonusInc', seconds: 1 } as PhaseEffect], line: 'b' },
  ];
  const mk = () => new BattleSession(info({ phases }), { rating: 1000, style: 'universal', book: [] }, aids, { ki: 0, techniques: [] });
  it('an early checkmate gives the boss a Second Wind: the mating piece is blasted away and the next phase begins', async () => {
    const s = mk();
    const seen: string[] = [];
    let wind = 0;
    s.onPhase = async (p) => {
      seen.push(p.name);
    };
    s.onSecondWind = async () => {
      wind++;
    };
    // Black (the boss) is mated by the queen on h5, full army still on the board
    (s as any).chess.load('rnbqkbnr/ppppp2p/5p2/6pQ/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 3');
    await (s as any).checkPhase();
    expect(seen).toEqual(['One']);
    expect(wind).toBe(1);
    expect((s as any).chess.get('h5')).toBeFalsy();
    expect((s as any).chess.isCheckmate()).toBe(false);
    expect((s as any).chess.turn()).toBe('b');
  });
  it('a long game reaches the next phase even without trades', async () => {
    const s = mk();
    const seen: string[] = [];
    s.onPhase = async (p) => {
      seen.push(p.name);
    };
    (s as any).sanHistory = Array(12).fill('Nf3');
    await (s as any).checkPhase();
    expect(seen).toEqual(['One']);
  });
});

describe('move grades', () => {
  it('grades by how much the move loses', async () => {
    const { classifyMove } = await import('./battleSession');
    expect(classifyMove(50, 45)).toBe('best');
    expect(classifyMove(50, 20)).toBe('good');
    expect(classifyMove(50, -20)).toBe('inaccuracy');
    expect(classifyMove(50, -100)).toBe('mistake');
    expect(classifyMove(50, -400)).toBe('blunder');
    expect(classifyMove(30, 35, true)).toBe('brilliant');
    expect(classifyMove(null, 10)).toBeNull();
  });
  it('never calls tidying up a won position a blunder', async () => {
    const { classifyMove } = await import('./battleSession');
    expect(classifyMove(2900, 1400)).toBe('best');
  });
});

describe("the Oracle's reasons", () => {
  it('names mates, only-moves and the evaluation', async () => {
    const { oracleNote } = await import('./battleSession');
    const L = (move: string, cp: number | null, mate: number | null = null) => ({ move, pv: [move], cp, mate, depth: 18 });
    expect(oracleNote(L('d1d8', null, 1), [])).toBe('Checkmate!');
    expect(oracleNote(L('d1d8', null, 3), [])).toBe('Forces checkmate in 3');
    expect(oracleNote(L('a', 320), [L('a', 320), L('b', 20)])).toBe('The only good move. You stand winning (+3.2)');
    expect(oracleNote(L('a', 10), [L('a', 10), L('b', 0)])).toBe('Keeps the balance');
  });
});
