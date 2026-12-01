import { createNoise2D } from 'simplex-noise';
import { Rng } from '../core/rng';
import type { BattleTerrain, Biome, Region, Tile, WorldMap } from '../core/types';
import { hexDistance, idx, neighbors, tileCenter } from './hex';
import { regionName, wardenName } from './names';

export interface MapGenOptions {
  w: number;
  h: number;
  regionSpacing: number;
}

export const MAP_SIZES = {
  small: { w: 40, h: 28, regionSpacing: 4 },
  standard: { w: 50, h: 34, regionSpacing: 4 },
  large: { w: 60, h: 40, regionSpacing: 4 },
} satisfies Record<string, MapGenOptions>;

export function isWater(b: Biome) {
  return b === 'ocean' || b === 'coast';
}

export function moveCost(b: Biome): number {
  switch (b) {
    case 'ocean':
    case 'coast':
      return Infinity;
    case 'mountain':
    case 'snow':
      return 3;
    case 'hills':
    case 'forest':
    case 'marsh':
      return 2;
    default:
      return 1;
  }
}

export function generateMap(seed: number, opt: MapGenOptions): { map: WorldMap; regions: Region[] } {
  const rng = new Rng(seed);
  const elevN = createNoise2D(() => rng.next());
  const moistN = createNoise2D(() => rng.next());
  const tempN = createNoise2D(() => rng.next());
  const warpN = createNoise2D(() => rng.next());
  const { w, h } = opt;
  const tiles: Tile[] = [];
  const maxX = tileCenter(w - 1, 1).x;
  const maxZ = tileCenter(0, h - 1).z;

  const fbm = (n: (x: number, y: number) => number, x: number, y: number, oct = 5) => {
    let a = 1;
    let f = 1;
    let s = 0;
    let norm = 0;
    for (let i = 0; i < oct; i++) {
      s += a * n(x * f, y * f);
      norm += a;
      a *= 0.5;
      f *= 2;
    }
    return s / norm;
  };

  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const { x, z } = tileCenter(col, row);
      const nx = x / maxX;
      const nz = z / maxZ;
      // domain warp for organic coasts
      const wx = nx + 0.12 * warpN(nx * 3, nz * 3);
      const wz = nz + 0.12 * warpN(nx * 3 + 10, nz * 3 + 10);
      let e = fbm(elevN, wx * 3.2, wz * 3.2) * 0.5 + 0.5;
      // continent mask: ellipse falloff
      const dx = (nx - 0.5) * 2;
      const dz = (nz - 0.5) * 2;
      const d = Math.sqrt(dx * dx * 0.9 + dz * dz * 1.05);
      e = e * 0.85 + 0.38 - Math.pow(d, 2.6) * 0.55;
      e = Math.max(0, Math.min(1, e));
      const m = fbm(moistN, nx * 4, nz * 4, 4) * 0.5 + 0.5;
      const t = 1 - nz * 0.95 + tempN(nx * 2.5, nz * 2.5) * 0.18 - Math.max(0, e - 0.55) * 0.7;
      tiles.push({ col, row, biome: biomeFor(e, m, t), h: e, region: -1, river: false });
    }
  }

  // Smooth lone water/land specks
  for (let pass = 0; pass < 2; pass++) {
    for (const t of tiles) {
      const ns = neighbors(t.col, t.row, w, h).map((i) => tiles[i]);
      const water = ns.filter((n) => isWater(n.biome)).length;
      if (!isWater(t.biome) && water >= 5) {
        t.biome = 'coast';
        t.h = 0.33;
      } else if (isWater(t.biome) && water <= 1 && ns.length === 6) {
        t.biome = 'plains';
        t.h = 0.42;
      }
    }
  }
  // Coast vs deep ocean: water next to land becomes coast, beaches next to water
  for (const t of tiles) {
    if (t.biome === 'ocean') {
      const ns = neighbors(t.col, t.row, w, h);
      if (ns.some((i) => !isWater(tiles[i].biome))) t.biome = 'coast';
    }
  }

  // Rivers
  const sources = tiles
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => t.biome === 'mountain' || t.biome === 'hills');
  rng.shuffle(sources);
  for (const { i: start } of sources.slice(0, Math.floor((w * h) / 180))) {
    let cur = start;
    const visited = new Set<number>();
    for (let steps = 0; steps < 60; steps++) {
      visited.add(cur);
      const t = tiles[cur];
      if (isWater(t.biome)) break;
      if (t.biome !== 'mountain' && t.biome !== 'snow') t.river = true;
      const ns = neighbors(t.col, t.row, w, h).filter((n) => !visited.has(n));
      if (!ns.length) break;
      ns.sort((a, b) => tiles[a].h - tiles[b].h);
      const next = ns[0];
      if (tiles[next].h > t.h + 0.02) break;
      cur = next;
    }
  }

  const map: WorldMap = { w, h, tiles };
  const regions = buildRegions(map, rng, opt.regionSpacing);
  return { map, regions };
}

function biomeFor(e: number, m: number, t: number): Biome {
  if (e < 0.3) return 'ocean';
  if (e < 0.35) return 'coast';
  if (e < 0.375) return t < 0.2 ? 'tundra' : 'beach';
  if (e > 0.86) return 'snow';
  if (e > 0.76) return 'mountain';
  if (t < 0.12) return 'snow';
  if (t < 0.24) return e > 0.64 ? 'hills' : 'tundra';
  if (e > 0.64) return 'hills';
  if (t > 0.78 && m < 0.48) return 'desert';
  if (m > 0.66 && e < 0.5) return 'marsh';
  if (m > 0.53) return 'forest';
  if (m > 0.4) return 'grass';
  return 'plains';
}

function terrainFor(biomes: Biome[]): BattleTerrain {
  const counts: Partial<Record<BattleTerrain, number>> = {};
  for (const b of biomes) {
    const t: BattleTerrain | null =
      b === 'forest'
        ? 'forest'
        : b === 'hills' || b === 'mountain'
          ? 'mountain'
          : b === 'marsh'
            ? 'marsh'
            : b === 'desert'
              ? 'desert'
              : b === 'snow' || b === 'tundra'
                ? 'snow'
                : b === 'plains' || b === 'grass' || b === 'beach'
                  ? 'plains'
                  : null;
    if (t) counts[t] = (counts[t] ?? 0) + (t === 'plains' ? 0.8 : 1);
  }
  let best: BattleTerrain = 'plains';
  let bc = -1;
  for (const [k, v] of Object.entries(counts)) {
    if (v! > bc) {
      bc = v!;
      best = k as BattleTerrain;
    }
  }
  return best;
}

function buildRegions(map: WorldMap, rng: Rng, spacing: number): Region[] {
  const { w, h, tiles } = map;
  const land = tiles.map((t, i) => i).filter((i) => !isWater(tiles[i].biome));
  const candidates = land.filter((i) => tiles[i].biome !== 'mountain' && tiles[i].biome !== 'snow');
  rng.shuffle(candidates);
  const centers: number[] = [];
  for (const c of candidates) {
    const tc = tiles[c];
    if (centers.every((o) => hexDistance(tc.col, tc.row, tiles[o].col, tiles[o].row) >= spacing + (rng.chance(0.3) ? 1 : 0))) {
      // avoid centers right on edges
      if (tc.col < 2 || tc.col > w - 3 || tc.row < 2 || tc.row > h - 3) continue;
      centers.push(c);
    }
  }
  // multi-source flood fill
  const owner = new Int32Array(tiles.length).fill(-1);
  const frontier: number[] = [];
  centers.forEach((c, i) => {
    owner[c] = i;
    frontier.push(c);
  });
  let head = 0;
  while (head < frontier.length) {
    const cur = frontier[head++];
    const t = tiles[cur];
    for (const n of neighbors(t.col, t.row, w, h)) {
      if (owner[n] !== -1 || isWater(tiles[n].biome)) continue;
      owner[n] = owner[cur];
      frontier.push(n);
    }
  }
  const used = new Set<string>();
  const regions: Region[] = centers.map((c, id) => ({
    id,
    name: regionName(rng, used),
    center: c,
    tiles: [],
    owner: null,
    isCapital: false,
    terrain: 'plains',
    buildings: [],
    garrisonMissing: [],
    wardenRating: 0,
    wardenName: wardenName(rng),
    siege: 0,
    wealth: 2,
    truce: 0,
  }));
  owner.forEach((o, i) => {
    if (o >= 0) {
      regions[o].tiles.push(i);
      tiles[i].region = o;
    }
  });
  // Drop tiny regions (merge into a neighbour)
  for (const r of regions) {
    if (r.tiles.length >= 6) continue;
    const neighborRegion = r.tiles
      .flatMap((ti) => neighbors(tiles[ti].col, tiles[ti].row, w, h))
      .map((n) => tiles[n].region)
      .find((reg) => reg !== -1 && reg !== r.id && regions[reg].tiles.length >= 6);
    if (neighborRegion !== undefined) {
      for (const ti of r.tiles) {
        tiles[ti].region = neighborRegion;
        regions[neighborRegion].tiles.push(ti);
      }
      r.tiles = [];
    }
  }
  // Compact ids
  const alive = regions.filter((r) => r.tiles.length > 0);
  const remap = new Map<number, number>();
  alive.forEach((r, i) => {
    remap.set(r.id, i);
    r.id = i;
  });
  for (const t of tiles) if (t.region !== -1) t.region = remap.get(t.region) ?? -1;
  for (const r of alive) {
    r.terrain = terrainFor(r.tiles.map((i) => tiles[i].biome));
    r.wealth = 2 + Math.min(3, Math.floor(r.tiles.length / 12)) + (r.tiles.some((i) => tiles[i].river) ? 1 : 0);
  }
  return alive;
}

/** Regions adjacent to region `id`. */
export function regionNeighbors(map: WorldMap, regions: Region[], id: number): number[] {
  const out = new Set<number>();
  for (const ti of regions[id].tiles) {
    const t = map.tiles[ti];
    for (const n of neighbors(t.col, t.row, map.w, map.h)) {
      const r = map.tiles[n].region;
      if (r !== -1 && r !== id) out.add(r);
    }
  }
  return [...out];
}

export function tileIndex(map: WorldMap, col: number, row: number) {
  return idx(col, row, map.w);
}
