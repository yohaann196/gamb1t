import { describe, expect, it } from 'vitest';
import { matchOpponent, MATCH_CONTROLS } from './match';
import { FORMATS } from '../chess/formats';

describe('rated match', () => {
  it('finds opponents within 80 points of your rating', () => {
    for (let s = 1; s < 200; s++) {
      const o = matchOpponent(1500, s);
      expect(Math.abs(o.rating - 1500)).toBeLessThanOrEqual(80);
      expect(o.name.length).toBeGreaterThan(2);
    }
  });
  it('is deterministic per seed and offers real clocks', () => {
    expect(matchOpponent(1200, 42)).toEqual(matchOpponent(1200, 42));
    for (const c of MATCH_CONTROLS) expect(FORMATS[c.id].clock).toBeTruthy();
  });
});
