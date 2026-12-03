import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(p) && !p.endsWith('banned.test.ts') ? [p] : [];
  });
}

describe('banned names', () => {
  it('Caissa appears nowhere in the game', () => {
    const hits = files('src').filter((f) => /ca[iï]ssa/i.test(readFileSync(f, 'utf8').normalize('NFD').replace(/\p{Diacritic}/gu, '')));
    expect(hits).toEqual([]);
  });
});
