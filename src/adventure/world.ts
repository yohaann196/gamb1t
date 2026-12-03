import { PEDDLERS } from './peddlers';
import { FAMOUS_GAMES } from './famous';
import { createNoise2D } from 'simplex-noise';
import { Rng } from '../core/rng';
import type { BattleTerrain } from '../core/types';

/**
 * The handcrafted (deterministically generated) open world: an island with six
 * realms in a ring around the Citadel. Everything here is pure data + math so it
 * can be used by rendering, gameplay and tests alike.
 */

export type BiomeId = 'meadow' | 'sakura' | 'forest' | 'snow' | 'volcano' | 'marsh' | 'desert' | 'citadel';

export interface RegionDef {
  id: BiomeId;
  name: string;
  chapter: string;
  kanji: string;
  center: [number, number];
  radius: number;
  boss: string | null;
  terrain: BattleTerrain;
  sky: string;
  fog: string;
  color: string;
  music: 'world' | 'tense' | 'battle' | 'title';
  blurb: string;
}

export const WATER_LEVEL = 0;
export const WORLD_SIZE = 1100;
export const HALF = WORLD_SIZE / 2;

const ring = (deg: number, r = 310): [number, number] => [Math.round(Math.cos((deg * Math.PI) / 180) * r), Math.round(Math.sin((deg * Math.PI) / 180) * r)];

export const REGIONS: RegionDef[] = [
  { id: 'meadow', name: "The Opening Meadow", chapter: 'First Steps', kanji: '始', center: ring(90), radius: 150, boss: null, terrain: 'plains', sky: 'day', fog: '#cfe7ff', color: '#8fd16a', music: 'world', blurb: 'Where every journey begins with a single pawn move.' },
  { id: 'sakura', name: 'The Sakura Isles', chapter: 'Realm of the Shogun', kanji: '桜', center: ring(141.4), radius: 135, boss: 'nakamora', terrain: 'plains', sky: 'dawn', fog: '#ffd9e8', color: '#f7b2cc', music: 'world', blurb: 'Islands of falling petals, ruled by a Shogun who never stops moving.' },
  { id: 'forest', name: 'The Dark Forest of Riga', chapter: 'Realm of the Magician', kanji: '森', center: ring(192.8), radius: 140, boss: 'tahl', terrain: 'forest', sky: 'storm', fog: '#3b3552', color: '#3e5a3a', music: 'tense', blurb: 'Two plus two equals five beneath these trees.' },
  { id: 'snow', name: 'Frostfang Reach', chapter: 'Realm of the Prodigy', kanji: '氷', center: ring(244.2), radius: 140, boss: 'fyscher', terrain: 'snow', sky: 'snow', fog: '#e6eef8', color: '#eef4fb', music: 'tense', blurb: 'He walked into the snow and was never fully seen again.' },
  { id: 'volcano', name: 'The Ember Peaks', chapter: 'Realm of the Beast', kanji: '炎', center: ring(295.6), radius: 140, boss: 'kasparoth', terrain: 'mountain', sky: 'ember', fog: '#5a3328', color: '#4a3a3a', music: 'battle', blurb: 'The Beast of Baku forged his initiative in these fires.' },
  { id: 'marsh', name: 'The Coiling Marsh', chapter: 'Realm of the Boa', kanji: '沼', center: ring(347), radius: 140, boss: 'karpoff', terrain: 'marsh', sky: 'storm', fog: '#7d8f78', color: '#6c8a5c', music: 'tense', blurb: 'Each step, a little less air.' },
  { id: 'desert', name: 'The Sunscorch Dunes', chapter: 'Realm of the Tiger', kanji: '砂', center: ring(38.6), radius: 140, boss: 'anandar', terrain: 'desert', sky: 'dusk', fog: '#f3d9a4', color: '#f0cf86', music: 'world', blurb: 'The Tiger of Madras strikes like lightning across the sand.' },
  { id: 'citadel', name: 'The Shattered Citadel', chapter: 'The Last Throne', kanji: '王', center: [0, 0], radius: 95, boss: 'mugnus', terrain: 'plains', sky: 'night', fog: '#2b2f5a', color: '#b8b0c8', music: 'tense', blurb: 'The reigning King of the Sixty-Four awaits on his throne.' },
];

export const REGION_BY_ID = Object.fromEntries(REGIONS.map((r) => [r.id, r])) as Record<BiomeId, RegionDef>;

/** Legends who wander the world and accept optional duels. */
export const WANDERERS: { legend: string; region: BiomeId; offset: [number, number] }[] = [
  { legend: 'capablanqua', region: 'meadow', offset: [70, -20] },
  { legend: 'morphey', region: 'desert', offset: [-40, 60] },
  { legend: 'polgara', region: 'volcano', offset: [-60, 50] },
  { legend: 'alekhin', region: 'forest', offset: [50, 60] },
  { legend: 'yifang', region: 'sakura', offset: [40, -60] },
];

export type EntityKind = 'shrine' | 'enemy' | 'elite' | 'dungeon' | 'boss' | 'merchant' | 'lore' | 'chest' | 'wanderer' | 'gate' | 'guard' | 'colosseum' | 'ufo' | 'peddler';

export interface WorldEntity {
  id: string;
  kind: EntityKind;
  region: BiomeId;
  x: number;
  z: number;
  /** enemy piece type, legend id, lore text key, chest contents... */
  data: string;
  /** collision radius */
  r: number;
}

export interface WorldData {
  /** height grid (GRID x GRID) covering WORLD_SIZE */
  heights: Float32Array;
  biome: Uint8Array;
  road: Uint8Array;
  grid: number;
  cell: number;
  entities: WorldEntity[];
  roads: [number, number, number, number][];
  /** circular obstacles for the hero (trees, rocks, buildings) */
  colliders: { x: number; z: number; r: number }[];
}

const BIOME_INDEX: BiomeId[] = ['meadow', 'sakura', 'forest', 'snow', 'volcano', 'marsh', 'desert', 'citadel'];
export const biomeOf = (i: number) => BIOME_INDEX[i];

// --------------------------------------------------------------- terrain math

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function makeNoise(seed: number) {
  const rng = new Rng(seed);
  const n1 = createNoise2D(() => rng.next());
  const n2 = createNoise2D(() => rng.next());
  const n3 = createNoise2D(() => rng.next());
  const fbm = (n: (x: number, y: number) => number, x: number, z: number, oct = 4) => {
    let s = 0;
    let a = 1;
    let f = 1;
    let norm = 0;
    for (let i = 0; i < oct; i++) {
      s += a * n(x * f, z * f);
      norm += a;
      a *= 0.5;
      f *= 2.03;
    }
    return s / norm;
  };
  const ridged = (x: number, z: number, oct = 4) => {
    let s = 0;
    let a = 1;
    let f = 1;
    let norm = 0;
    for (let i = 0; i < oct; i++) {
      s += a * (1 - Math.abs(n2(x * f, z * f)));
      norm += a;
      a *= 0.5;
      f *= 2.1;
    }
    return s / norm;
  };
  return { n1, n2, n3, fbm, ridged };
}

/** Height of each biome at a point (before blending). */
function biomeHeight(id: BiomeId, x: number, z: number, N: ReturnType<typeof makeNoise>, cx: number, cz: number): number {
  const { n1, n3, fbm, ridged } = N;
  const dx = x - cx;
  const dz = z - cz;
  const d = Math.hypot(dx, dz);
  switch (id) {
    case 'meadow':
      return 4 + fbm(n1, x / 120, z / 120) * 5 + fbm(n3, x / 40, z / 40) * 1.2;
    case 'sakura': {
      const isl = fbm(n3, x / 70, z / 70, 3);
      return isl > -0.05 ? 3 + isl * 14 + fbm(n1, x / 25, z / 25) * 1.5 : -4 + isl * 6;
    }
    case 'forest':
      return 6 + fbm(n1, x / 90, z / 90) * 12 + fbm(n3, x / 30, z / 30) * 2;
    case 'snow':
      return 14 + Math.pow(ridged(x / 110, z / 110), 2.2) * 70 + fbm(n1, x / 30, z / 30) * 2 - smooth(60, 0, d) * 10;
    case 'volcano': {
      const cone = 75 * Math.exp(-(d * d) / (2 * 70 * 70));
      const crater = d < 22 ? (22 - d) * 2.2 : 0;
      return 8 + cone - crater + ridged(x / 60, z / 60) * 10;
    }
    case 'marsh':
      return 0.9 + fbm(n1, x / 50, z / 50) * 2.2 + fbm(n3, x / 15, z / 15) * 0.5;
    case 'desert': {
      const dune = Math.sin(x / 22 + fbm(n1, x / 80, z / 80) * 3) * Math.cos(z / 31) * 3.5;
      return 5 + dune + fbm(n3, x / 120, z / 120) * 6;
    }
    case 'citadel':
      return d < 80 ? 26 + fbm(n1, x / 40, z / 40) * 1.5 : 26 - (d - 80) * 0.9;
  }
}

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const vx = bx - ax;
  const vz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz)));
  return { d: Math.hypot(px - (ax + vx * t), pz - (az + vz * t)), t };
}

let cached: WorldData | null = null;

export const GRID = 552;

/** Build (once) the world height grid, biomes, roads and entities. */
export function getWorld(): WorldData {
  if (cached) return cached;
  const N = makeNoise(64);
  const cell = WORLD_SIZE / (GRID - 1);
  const heights = new Float32Array(GRID * GRID);
  const biome = new Uint8Array(GRID * GRID);
  const road = new Uint8Array(GRID * GRID);

  // roads: meadow -> citadel gate, ring road through realm entrances, spokes into realms
  const gate: [number, number] = [0, 108];
  const roads: [number, number, number, number][] = [];
  const meadow = REGION_BY_ID.meadow.center;
  roads.push([meadow[0], meadow[1], gate[0], gate[1]]);
  const ringPts = REGIONS.filter((r) => r.id !== 'citadel').map((r) => {
    const a = Math.atan2(r.center[1], r.center[0]);
    return [Math.cos(a) * 215, Math.sin(a) * 215] as [number, number];
  });
  for (let i = 0; i < ringPts.length; i++) {
    const a = ringPts[i];
    const b = ringPts[(i + 1) % ringPts.length];
    roads.push([a[0], a[1], b[0], b[1]]);
  }
  REGIONS.forEach((r, i) => {
    if (r.id === 'citadel') return;
    const p = ringPts[i];
    roads.push([p[0], p[1], r.center[0] * 0.92, r.center[1] * 0.92]);
  });

  const centers = REGIONS.map((r) => r.center);
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const x = -HALF + i * cell;
      const z = -HALF + j * cell;
      // domain warp for organic borders
      const wx = x + N.n3(x / 160, z / 160) * 40;
      const wz = z + N.n3(z / 160 + 9, x / 160) * 40;
      let wsum = 0;
      let h = 0;
      let best = 0;
      let bestW = -1;
      for (let k = 0; k < REGIONS.length; k++) {
        const c = centers[k];
        const dd = Math.hypot(wx - c[0], wz - c[1]) / REGIONS[k].radius;
        if (dd > 2.4 && !(k === REGIONS.length - 1 && wsum === 0)) continue;
        const w = Math.exp(-dd * dd * 2.4) + 1e-6;
        if (w > bestW) {
          bestW = w;
          best = k;
        }
        wsum += w;
        h += w * biomeHeight(REGIONS[k].id, x, z, N, c[0], c[1]);
      }
      if (wsum === 0) {
        wsum = 1;
        h = biomeHeight('meadow', x, z, N, 0, 0);
      }
      h /= wsum;
      // island coastline
      const dc = Math.hypot(x, z) + N.fbm(N.n1, x / 90, z / 90) * 40;
      h = h * smooth(560, 440, dc) - 14 * smooth(450, 540, dc);
      // roads flatten and carve gently
      let rd = 99;
      for (const s of roads) rd = Math.min(rd, segDist(x, z, s[0], s[1], s[2], s[3]).d);
      if (rd < 9 && h > 0.5) {
        const k = smooth(9, 3, rd);
        const target = Math.max(1.2, h * 0.92);
        h = h * (1 - k * 0.6) + target * k * 0.6;
        if (rd < 3.2) road[j * GRID + i] = 1;
      }
      heights[j * GRID + i] = h;
      biome[j * GRID + i] = BIOME_INDEX.indexOf(REGIONS[best].id);
    }
  }

  const world: WorldData = { heights, biome, road, grid: GRID, cell, entities: [], roads, colliders: [] };
  cached = world;
  placeEntities(world);
  return world;
}

/** Terrain mesh resolution: the rendered surface uses every MESH_STEP-th grid point. */
export const MESH_STEP = 2;

/** Raw bilinear sample of the full-resolution height grid (used while generating the world). */
export function gridHeightAt(x: number, z: number): number {
  const w = getWorld();
  const gx = (x + HALF) / w.cell;
  const gz = (z + HALF) / w.cell;
  const i = Math.max(0, Math.min(w.grid - 2, Math.floor(gx)));
  const j = Math.max(0, Math.min(w.grid - 2, Math.floor(gz)));
  const fx = Math.max(0, Math.min(1, gx - i));
  const fz = Math.max(0, Math.min(1, gz - j));
  const H = w.heights;
  const g = w.grid;
  const a = H[j * g + i];
  const b = H[j * g + i + 1];
  const c = H[(j + 1) * g + i];
  const d = H[(j + 1) * g + i + 1];
  return a * (1 - fx) * (1 - fz) + b * fx * (1 - fz) + c * (1 - fx) * fz + d * fx * fz;
}

/**
 * Height of the *rendered* terrain surface: the same vertices and the same
 * triangle split as the terrain mesh, so feet, props and enemies sit exactly on
 * the ground you see (no sinking, no hovering).
 */
export function heightAt(x: number, z: number): number {
  const w = getWorld();
  const g = w.grid;
  const n = Math.floor((g - 1) / MESH_STEP) + 1;
  const cell = WORLD_SIZE / (n - 1);
  const gx = (x + HALF) / cell;
  const gz = (z + HALF) / cell;
  const i = Math.max(0, Math.min(n - 2, Math.floor(gx)));
  const j = Math.max(0, Math.min(n - 2, Math.floor(gz)));
  const fx = Math.max(0, Math.min(1, gx - i));
  const fz = Math.max(0, Math.min(1, gz - j));
  const H = w.heights;
  const at = (ii: number, jj: number) => H[jj * MESH_STEP * g + ii * MESH_STEP];
  const ha = at(i, j);
  const hb = at(i, j + 1);
  const hc = at(i + 1, j + 1);
  const hd = at(i + 1, j);
  // PlaneGeometry splits each quad along the b-d diagonal
  if (fx + fz <= 1) return ha + (hd - ha) * fx + (hb - ha) * fz;
  return hc + (hb - hc) * (1 - fx) + (hd - hc) * (1 - fz);
}

export function biomeAt(x: number, z: number): BiomeId {
  const w = getWorld();
  const i = Math.max(0, Math.min(w.grid - 1, Math.round((x + HALF) / w.cell)));
  const j = Math.max(0, Math.min(w.grid - 1, Math.round((z + HALF) / w.cell)));
  return BIOME_INDEX[w.biome[j * w.grid + i]];
}

export function slopeAt(x: number, z: number) {
  const e = 1.5;
  return Math.hypot(heightAt(x + e, z) - heightAt(x - e, z), heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
}

/** Flatten the height grid around a point (arenas, shrines). */
function flatten(w: WorldData, x: number, z: number, r: number, height?: number) {
  const target = height ?? Math.max(1.5, heightAt(x, z));
  const g = w.grid;
  const ri = Math.ceil((r * 1.8) / w.cell);
  const ci = Math.round((x + HALF) / w.cell);
  const cj = Math.round((z + HALF) / w.cell);
  for (let j = cj - ri; j <= cj + ri; j++)
    for (let i = ci - ri; i <= ci + ri; i++) {
      if (i < 0 || j < 0 || i >= g || j >= g) continue;
      const px = -HALF + i * w.cell;
      const pz = -HALF + j * w.cell;
      const d = Math.hypot(px - x, pz - z);
      const k = smooth(r * 1.8, r, d);
      w.heights[j * g + i] = w.heights[j * g + i] * (1 - k) + target * k;
    }
  return target;
}

function placeEntities(w: WorldData) {
  const rng = new Rng(4242);
  const ents = w.entities;
  let nid = 0;
  const add = (kind: EntityKind, region: BiomeId, x: number, z: number, data: string, r: number) => {
    const e: WorldEntity = { id: `${kind}${nid++}`, kind, region, x, z, data, r };
    ents.push(e);
    return e;
  };
  const free = (x: number, z: number, minDist: number) => ents.every((e) => Math.hypot(e.x - x, e.z - z) >= minDist);
  const land = (x: number, z: number) => heightAt(x, z) > 1.2 && slopeAt(x, z) < 0.7;

  for (const reg of REGIONS) {
    const [cx, cz] = reg.center;
    const toCenter = Math.atan2(-cz, -cx);
    // boss arena: deep inside the realm, away from the ring
    if (reg.boss) {
      const ax = reg.id === 'citadel' ? 0 : cx + Math.cos(toCenter + Math.PI) * 45;
      const az = reg.id === 'citadel' ? 14 : cz + Math.sin(toCenter + Math.PI) * 45;
      const h = flatten(w, ax, az, 24, reg.id === 'volcano' ? Math.max(18, heightAt(ax, az)) : undefined);
      void h;
      add('boss', reg.id, ax, az, reg.boss, 2);
    }
    // shrines: entrance (toward the centre) + one near the boss
    const s1x = reg.id === 'citadel' ? 0 : cx + Math.cos(toCenter) * 70;
    const s1z = reg.id === 'citadel' ? 60 : cz + Math.sin(toCenter) * 70;
    flatten(w, s1x, s1z, 6);
    add('shrine', reg.id, s1x, s1z, reg.id === 'meadow' ? 'start' : 'entry', 2.2);
    if (reg.boss && reg.id !== 'citadel') {
      const a = toCenter + Math.PI * 0.75;
      const sx = cx + Math.cos(a) * 55;
      const sz = cz + Math.sin(a) * 55;
      if (land(sx, sz)) {
        flatten(w, sx, sz, 6);
        add('shrine', reg.id, sx, sz, 'inner', 2.2);
      }
    }
    // dungeon trial
    if (reg.boss && reg.id !== 'citadel') {
      for (let t = 0; t < 60; t++) {
        const a = rng.range(0, Math.PI * 2);
        const rr = rng.range(35, reg.radius * 0.7);
        const x = cx + Math.cos(a) * rr;
        const z = cz + Math.sin(a) * rr;
        if (land(x, z) && free(x, z, 40)) {
          flatten(w, x, z, 8);
          add('dungeon', reg.id, x, z, reg.id, 3);
          break;
        }
      }
    }
    if (reg.id === 'citadel') {
      flatten(w, 0, 100, 10, heightAt(0, 100));
      add('gate', 'citadel', 0, 96, 'barrier', 0);
      continue;
    }
    // enemies
    const squads = reg.id === 'meadow' ? 8 : 12;
    let placed = 0;
    for (let t = 0; t < 400 && placed < squads; t++) {
      const a = rng.range(0, Math.PI * 2);
      const rr = rng.range(15, reg.radius * 0.95);
      const x = cx + Math.cos(a) * rr;
      const z = cz + Math.sin(a) * rr;
      if (!land(x, z) || !free(x, z, 22)) continue;
      const elite = reg.id !== 'meadow' && placed % 5 === 4;
      const types = reg.id === 'meadow' ? ['p', 'p', 'n', 'b'] : ['p', 'n', 'b', 'r', 'n', 'b'];
      add(elite ? 'elite' : 'enemy', reg.id, x, z, elite ? rng.pick(['r', 'q']) : rng.pick(types), 1.2);
      placed++;
    }
    // lore stones, chests, merchant
    for (let n = 0, t = 0; n < 2 && t < 100; t++) {
      const x = cx + rng.range(-reg.radius, reg.radius) * 0.8;
      const z = cz + rng.range(-reg.radius, reg.radius) * 0.8;
      if (land(x, z) && free(x, z, 18)) {
        add('lore', reg.id, x, z, `${reg.id}-${n}`, 1);
        n++;
      }
    }
    for (let n = 0, t = 0; n < 3 && t < 200; t++) {
      const x = cx + rng.range(-reg.radius, reg.radius) * 0.9;
      const z = cz + rng.range(-reg.radius, reg.radius) * 0.9;
      if (land(x, z) && free(x, z, 18)) {
        add('chest', reg.id, x, z, n === 0 ? 'relic' : rng.pick(['gold', 'elixir', 'gold']), 0.8);
        n++;
      }
    }
    if (reg.id === 'meadow' || reg.id === 'forest' || reg.id === 'desert' || reg.id === 'snow') {
      const x = s1x + 9;
      const z = s1z + 4;
      flatten(w, x, z, 4);
      add('merchant', reg.id, x, z, 'merchant', 1.6);
    }
  }
  for (const wd of WANDERERS) {
    const c = REGION_BY_ID[wd.region].center;
    let x = c[0] + wd.offset[0];
    let z = c[1] + wd.offset[1];
    for (let t = 0; t < 30 && !land(x, z); t++) {
      x += rng.range(-10, 10);
      z += rng.range(-10, 10);
    }
    flatten(w, x, z, 5);
    add('wanderer', wd.region, x, z, wd.legend, 1.5);
  }
  // ---- appended later (keep the ids above stable for old saves)
  // two guards on the approach to every throne
  for (const b of ents.filter((e) => e.kind === 'boss')) {
    const reg = REGION_BY_ID[b.region];
    const dx = b.region === 'citadel' ? 0 : reg.center[0] - b.x;
    const dz = b.region === 'citadel' ? 1 : reg.center[1] - b.z;
    const d = Math.hypot(dx, dz) || 1;
    const fx = dx / d;
    const fz = dz / d;
    const back = b.region === 'citadel' ? 34 : 31;
    for (const side of [-1, 1]) {
      const gx = b.x + fx * back - fz * side * 5.5;
      const gz = b.z + fz * back + fx * side * 5.5;
      flatten(w, gx, gz, 5, Math.max(1.5, heightAt(gx, gz)));
      add('guard', b.region, gx, gz, `${b.data}:${side < 0 ? 0 : 1}`, 0.9);
    }
  }
  // the Colosseum, beside the road from the meadow to the citadel
  colosseum: for (const rr of [150, 140, 165, 175, 130])
    for (const off of [0.45, -0.45, 0.6, -0.6, 0.8, -0.8, 1.0, -1.0]) {
      const a = Math.PI / 2 + off;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      if (!land(x, z) || !free(x, z, 36)) continue;
      flatten(w, x, z, 20, Math.max(2, heightAt(x, z)));
      add('colosseum', regionAt(x, z).id, x, z, 'colosseum', 0);
      break colosseum;
    }
  // Witty Alien: three sightings and the mothership landing site
  const ufoRealms: BiomeId[] = ['meadow', 'forest', 'desert', 'citadel'];
  ufoRealms.forEach((rid, i) => {
    const reg = REGION_BY_ID[rid];
    for (let t = 0; t < 300; t++) {
      const a = rng.range(0, Math.PI * 2);
      const rr = rid === 'citadel' ? rng.range(115, 190) : rng.range(30, reg.radius * 0.75);
      const x = (rid === 'citadel' ? 0 : reg.center[0]) + Math.cos(a) * rr;
      const z = (rid === 'citadel' ? 0 : reg.center[1]) + Math.sin(a) * rr;
      if (!land(x, z) || !free(x, z, 30)) continue;
      flatten(w, x, z, 9, Math.max(1.5, heightAt(x, z)));
      add('ufo', regionAt(x, z).id, x, z, String(i), 0);
      break;
    }
  });
  // five wandering lore merchants (they walk a loop around this home point)
  for (const pd of PEDDLERS) {
    const reg = REGION_BY_ID[pd.region];
    for (let t = 0; t < 300; t++) {
      const a = rng.range(0, Math.PI * 2);
      const rr = rng.range(20, reg.radius * 0.55);
      const x = reg.center[0] + Math.cos(a) * rr;
      const z = reg.center[1] + Math.sin(a) * rr;
      if (!land(x, z) || !free(x, z, 16)) continue;
      add('peddler', reg.id, x, z, pd.id, 0);
      break;
    }
  }
  // lore stones that retell the most famous games in history
  for (const fg of FAMOUS_GAMES) {
    const reg = REGION_BY_ID[fg.region];
    for (let t = 0; t < 300; t++) {
      const a = rng.range(0, Math.PI * 2);
      const rr = rng.range(25, reg.radius * 0.7);
      const x = reg.center[0] + Math.cos(a) * rr;
      const z = reg.center[1] + Math.sin(a) * rr;
      if (!land(x, z) || !free(x, z, 18)) continue;
      add('lore', reg.id, x, z, `famous-${fg.id}`, 1);
      break;
    }
  }
  for (const e of ents) if (e.r > 0) w.colliders.push({ x: e.x, z: e.z, r: e.r });
}

export function regionAt(x: number, z: number): RegionDef {
  let best = REGIONS[0];
  let bd = Infinity;
  for (const r of REGIONS) {
    const d = Math.hypot(x - r.center[0], z - r.center[1]) / r.radius;
    if (d < bd) {
      bd = d;
      best = r;
    }
  }
  return best;
}

export const START_POS: [number, number] = [REGION_BY_ID.meadow.center[0], REGION_BY_ID.meadow.center[1] + 40];

export const LORE: Record<string, string> = {
  'meadow-0': 'Carved in the stone: "The Crown of Sixty-Four was forged from the first board. When it shattered, seven legends each seized a piece of its power, and seven thrones rose."',
  'meadow-1': 'A child has scratched a crude knight into the rock. Beneath it: "GothamChess was here. Rook sacrificed. Again."',
  'sakura-0': 'Petals drift across a worn plaque: "The Shogun plays three thousand games a day. He says it keeps him calm."',
  'sakura-1': '"Premove is not a strategy," reads the inscription. Someone has crossed out "not".',
  'forest-0': 'The bark is scarred with variations so deep that following them makes your head spin. Tahl was here.',
  'forest-1': '"You must take your opponent into a deep dark forest where 2+2=5, and the path leading out is only wide enough for one."',
  'snow-0': 'Frozen into the ice: a single scoresheet. 1.e4. Best by test.',
  'snow-1': '"I don\'t believe in psychology. I believe in good moves." The words are carved with terrible precision.',
  'volcano-0': 'Obsidian tablets list one hundred and eighty-five consecutive months at the top. The last line is cracked.',
  'volcano-1': '"The initiative is everything," hisses the lava. Or perhaps it is just the lava.',
  'marsh-0': 'Coils of green rope hang from the dead trees. Each knot is tied one move tighter than the last.',
  'marsh-1': '"Style? I have no style." Carved under it, smaller: "This is the style."',
  'desert-0': 'A sundial whose shadow moves faster than the sun. The Tiger of Madras keeps his own time.',
  'desert-1': 'Five crowns are engraved in the sandstone. A sixth space has been left empty, waiting.',
};

/** Hidden Lost Pawns: five per realm, on hilltops, shores and behind rocks. */
export const LOST_PAWN_COUNT = 40;
export function lostPawnSpots(): { id: string; x: number; z: number }[] {
  const rng = new Rng(4242);
  const out: { id: string; x: number; z: number }[] = [];
  for (const r of REGIONS) {
    let n = 0;
    for (let tries = 0; tries < 4000 && n < 5; tries++) {
      const a = rng.next() * Math.PI * 2;
      const d = 20 + rng.next() * (r.radius - 30);
      const x = r.center[0] + Math.cos(a) * d;
      const z = r.center[1] + Math.sin(a) * d;
      if (regionAt(x, z).id !== r.id) continue;
      const h = heightAt(x, z);
      if (h < WATER_LEVEL + 0.8 || slopeAt(x, z) > 0.55) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 30)) continue;
      out.push({ id: `pawn-${r.id}-${n}`, x, z });
      n++;
    }
  }
  return out;
}
