import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { detectMoments } from './detectors';

function run(fen: string, san: string, evalBefore: number | null = 0, evalAfter: number | null = 0, worst = 0) {
  const c = new Chess(fen);
  const m = c.move(san);
  return detectMoments({ fenBefore: fen, move: m, evalBefore, evalAfter, worstMaterial: worst });
}

describe('detectMoments', () => {
  it('detects a sound rook sacrifice', () => {
    // White rook goes to h7, takeable by king, eval stays winning (Rxh7+ type attack)
    const fen = '6k1/5pp1/7p/8/8/8/5PPP/3R2K1 w - - 0 1';
    const fen2 = 'r5k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
    expect(run(fen2, 'Rd8+', 0, 50)).toContain('rook_sac');
    expect(fen).toBeTruthy();
  });

  it('does not flag a blundered rook as a sacrifice', () => {
    const fen = 'r5k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
    expect(run(fen, 'Rd8+', 0, -480)).not.toContain('rook_sac');
  });

  it('detects smothered mate', () => {
    const fen = '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1';
    const res = run(fen, 'Nf7#');
    expect(res).toContain('checkmate');
    expect(res).toContain('smothered_mate');
  });

  it('detects back rank mate', () => {
    const fen = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';
    const res = run(fen, 'Ra8#');
    expect(res).toContain('back_rank_mate');
  });

  it('detects underpromotion and en passant', () => {
    expect(run('8/1P6/8/8/8/8/k7/6K1 w - - 0 1', 'b8=N')).toContain('underpromotion');
    expect(run('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'exd6')).toContain('en_passant');
  });

  it('detects the greek gift', () => {
    const fen = 'rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1';
    expect(run(fen, 'Bxh7+')).toContain('greek_gift');
  });

  it('detects a royal fork', () => {
    const fen = '4k3/8/8/3q4/8/4N3/8/4K3 w - - 0 1';
    // Nf5 doesn't fork, Nc4? knight from e3 to f5/c4/d5... use a direct fork: N to c7 style
    const fen2 = 'r3k3/8/8/1N1q4/8/8/8/4K3 w - - 0 1';
    expect(run(fen2, 'Nc7+')).toContain('royal_fork');
    expect(fen).toBeTruthy();
  });
});
