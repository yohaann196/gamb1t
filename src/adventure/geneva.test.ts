import { describe, expect, it } from 'vitest';
import { GENEVA_ROUNDS, newMatch, scoreGame } from './events';

describe('Geneva match', () => {
  it('ends early when the lead cannot be caught', () => {
    const p = newMatch('wcc2026', 'gukesh', 'club');
    expect(scoreGame(p, 'win')).toBe(null);
    expect(scoreGame(p, 'win')).toBe('me');
  });
  it('goes to Armageddon on a tie, where a draw wins for Black', () => {
    const p = newMatch('wcc2026', 'gukesh', 'club');
    scoreGame(p, 'win');
    scoreGame(p, 'loss');
    expect(scoreGame(p, 'draw')).toBe(null);
    expect(GENEVA_ROUNDS[p.round].armageddon).toBe(true);
    // Sindaroff has White in Armageddon, so Gukesh (Black) wins on a draw
    expect(scoreGame(p, 'draw')).toBe('me');
  });
  it('counts draws as half points', () => {
    const p = newMatch('wcc2026', 'sindarov', 'club');
    scoreGame(p, 'draw');
    scoreGame(p, 'draw');
    expect(scoreGame(p, 'win')).toBe('me');
    expect(p.me).toBe(2);
  });
});
