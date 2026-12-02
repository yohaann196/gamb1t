import { describe, expect, it } from 'vitest';
import { TROPHIES } from './trophies';

describe('trophies', () => {
  it('there are exactly one hundred, each unique and described', () => {
    expect(TROPHIES.length).toBe(100);
    expect(new Set(TROPHIES.map((t) => t.id)).size).toBe(100);
    for (const t of TROPHIES) expect(t.name && t.desc && t.icon, t.id).toBeTruthy();
    expect(TROPHIES.filter((t) => t.group === 'Title Screen').length).toBe(9);
  });
});
