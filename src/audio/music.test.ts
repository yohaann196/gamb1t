import { describe, expect, it } from 'vitest';
import { PLAYLISTS, TRACKS } from './music';
import { REGIONS } from '../adventure/world';

describe('soundtrack', () => {
  it('every track file exists and is a real recording', async () => {
    const { existsSync, statSync } = (await import(/* @vite-ignore */ 'node:' + 'fs')) as any;
    for (const t of Object.values(TRACKS)) {
      const f = `public/music/${t.file}`;
      expect(existsSync(f), f).toBe(true);
      expect(statSync(f).size).toBeGreaterThan(300_000);
    }
  });
  it('every realm has its own theme and playlists point at real tracks', () => {
    for (const r of REGIONS) expect(TRACKS[r.id as keyof typeof TRACKS], r.id).toBeTruthy();
    for (const list of Object.values(PLAYLISTS)) for (const id of list) expect(TRACKS[id]).toBeTruthy();
    expect(Object.keys(TRACKS).length).toBeGreaterThanOrEqual(20);
  });
});
