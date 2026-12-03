import { describe, expect, it } from 'vitest';

// every source file's text, bundled by Vite at test time
const SOURCES = import.meta.glob(['./**/*.ts', './**/*.tsx', '!./banned.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('banned names', () => {
  it('scans the whole source tree', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(50);
  });
  it('Caissa appears nowhere in the game, in any spelling', () => {
    const hits = Object.entries(SOURCES)
      .filter(([, text]) => /ca[iï]ssa/i.test(text.normalize('NFD').replace(/\p{Diacritic}/gu, '')))
      .map(([f]) => f);
    expect(hits).toEqual([]);
  });
});
