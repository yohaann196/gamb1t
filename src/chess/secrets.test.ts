import { describe, expect, it } from 'vitest';
import { Chess, type Move } from 'chess.js';
import { detectSecrets, SECRETS } from './secrets';
import { wittyScript } from './alien';

/** Play a SAN line and collect every secret seen along the way. */
function play(line: string, fen?: string) {
  const c = new Chess(fen);
  const log: Move[] = [];
  const seen = new Set<string>();
  for (const san of line.split(' ')) {
    log.push(c.move(san));
    for (const s of detectSecrets(log, c)) seen.add(s);
  }
  return seen;
}

describe('secrets', () => {
  it('every secret has text', () => {
    for (const s of SECRETS) expect(s.name && s.what && s.hint).toBeTruthy();
  });
  it('Witty follows the real Alien Gambit line', () => {
    const h: string[] = [];
    const c = new Chess();
    const black = ['c6', 'd5', 'dxe4', 'Nf6', 'h6', 'Kxf7'];
    for (let i = 0; i < 6; i++) {
      const w = wittyScript(h)!;
      const mv = w.map((x) => { try { return new Chess(c.fen()).move(x) ? x : null; } catch { return null; } }).find(Boolean)!;
      c.move(mv); h.push(mv);
      c.move(black[i]); h.push(black[i]);
    }
    expect(h.join(' ')).toBe('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 h6 Nxf7 Kxf7');
    expect(wittyScript(h)).toContain('Bc4+');
    expect(wittyScript(['e4', 'e6'])).toBeNull();
    expect(wittyScript(['e4', 'e5'])).toEqual(['Qh5']);
  });
  it('detects the famous lines', () => {
    expect(play('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 h6 Nxf7')).toContain('alien_gambit');
    expect(play('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng5')).toContain('martian_gambit');
    expect(play('f3 e5 g4 Qh4#')).toContain('fools_mate');
    expect(play('e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#')).toContain('scholars_mate');
    expect(play('e4 e5 Ke2')).toContain('bongcloud');
    expect(play('e4 e5 Qh5 Nc6 Qxe5+ Nxe5')).toContain('botez_gambit');
    expect(play('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7')).toContain('fried_liver');
    expect(play('d4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3 Bxb4 exf2+ Ke2 fxg1=N+')).toContain('laskers_trap');
    expect(play('e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#')).toContain('legals_mate');
    expect(play('e4 e5 f4 exf4 Nf3 g5 h4 g4 Ng5 h6 Nxf7 Kxf7')).not.toContain('fried_liver');
  });
  it('detects board patterns', () => {
    expect(play('Rh1#', '8/4Nppk/8/8/8/8/K7/3R4 w - - 0 1')).toContain('anastasias_mate');
    expect(play('b8=N+', '8/1P1k4/8/8/8/8/8/K7 w - - 0 1')).toContain('holy_knight');
    expect(play('Bg4', '4k3/8/8/8/1Bnn4/5B2/8/4K3 w - - 0 1')).not.toContain('il_vaticano');
    expect(play('Be4', '4k3/8/8/8/1Bnn4/5B2/8/4K3 w - - 0 1')).toContain('il_vaticano');
  });
  it('a queen trade is not a Botez Gambit', () => {
    expect(play('e4 e5 Qh5 Qh4 Qxh4')).toContain('botez_gambit');
    expect(play('Qxd5 Rxd5', '3rk3/8/8/3q4/8/8/3Q4/4K3 w - - 0 1')).not.toContain('botez_gambit');
  });
  it('quiet games stay quiet', () => {
    expect(play('d4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3').size).toBe(0);
  });
});
