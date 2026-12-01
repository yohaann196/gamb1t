import * as THREE from 'three';
import type { Biome, GameState, WorldMap } from '../core/types';
import { cornerOffset, neighborDir, tileCenter } from '../world/hex';
import { toon } from './toon';
import { Rng } from '../core/rng';

export const BIOME_COLOR: Record<Biome, string> = {
  ocean: '#21507f',
  coast: '#3f8fb0',
  beach: '#f1dc95',
  plains: '#b5d96f',
  grass: '#86c45a',
  forest: '#5a9e4a',
  hills: '#a3b862',
  mountain: '#9a8d7f',
  snow: '#f1f5fb',
  desert: '#ecc878',
  marsh: '#78a070',
  tundra: '#c2cfb8',
};

export function tileHeight(b: Biome, h: number): number {
  switch (b) {
    case 'ocean':
      return -0.55;
    case 'coast':
      return -0.18;
    case 'beach':
      return 0.1;
    case 'marsh':
      return 0.12;
    case 'plains':
    case 'desert':
      return 0.18 + (h - 0.4) * 0.3;
    case 'grass':
    case 'tundra':
      return 0.2 + (h - 0.4) * 0.35;
    case 'forest':
      return 0.22 + (h - 0.4) * 0.35;
    case 'hills':
      return 0.42 + (h - 0.69) * 0.8;
    case 'mountain':
      return 0.62 + (h - 0.8) * 1.2;
    case 'snow':
      return 0.7 + Math.max(0, h - 0.85) * 1.2;
  }
}

export interface TerrainMesh {
  mesh: THREE.Mesh;
  /** per tile: [startVertex, count] for top faces (for fog recolouring) */
  ranges: Int32Array;
  baseColors: Float32Array;
  heights: Float32Array;
  setFog(explored: number[]): void;
}

/** Build one merged, vertex-coloured hex prism mesh for the whole map. */
export function buildTerrain(map: WorldMap, seed: number): TerrainMesh {
  const rng = new Rng(seed ^ 0xa5a5);
  const pos: number[] = [];
  const col: number[] = [];
  const nrm: number[] = [];
  const ranges = new Int32Array(map.tiles.length * 2);
  const heights = new Float32Array(map.tiles.length);
  const tmp = new THREE.Color();
  const bottom = -0.9;

  map.tiles.forEach((t, i) => {
    heights[i] = tileHeight(t.biome, t.h) + (t.biome === 'ocean' || t.biome === 'coast' ? 0 : rng.range(-0.015, 0.015));
  });

  map.tiles.forEach((t, i) => {
    const { x, z } = tileCenter(t.col, t.row);
    const y = heights[i];
    const base = new THREE.Color(BIOME_COLOR[t.biome]);
    // per-tile variation
    const hsl = { h: 0, s: 0, l: 0 };
    base.getHSL(hsl);
    base.setHSL(hsl.h + rng.range(-0.01, 0.01), hsl.s * rng.range(0.92, 1.05), hsl.l * rng.range(0.95, 1.05));
    if (t.river && t.biome !== 'beach') base.lerp(new THREE.Color('#8fcf8a'), 0.15);
    const start = pos.length / 3;
    // top face: center + 6 corners, slight bevel ring
    const inner = 0.86;
    const corners = Array.from({ length: 6 }, (_, k) => cornerOffset(k));
    for (let k = 0; k < 6; k++) {
      const a = corners[k];
      const b = corners[(k + 1) % 6];
      // inner triangle
      pushTri(pos, nrm, [x, y, z], [x + b.x * inner, y, z + b.z * inner], [x + a.x * inner, y, z + a.z * inner]);
      for (let v = 0; v < 3; v++) col.push(base.r, base.g, base.b);
      // bevel quad (slightly lower outer ring)
      const yo = y - 0.035;
      const ai: V3 = [x + a.x * inner, y, z + a.z * inner];
      const bi: V3 = [x + b.x * inner, y, z + b.z * inner];
      const ao: V3 = [x + a.x, yo, z + a.z];
      const bo: V3 = [x + b.x, yo, z + b.z];
      pushTri(pos, nrm, ai, bi, bo);
      pushTri(pos, nrm, ai, bo, ao);
      tmp.copy(base).multiplyScalar(0.93);
      for (let v = 0; v < 6; v++) col.push(tmp.r, tmp.g, tmp.b);
    }
    ranges[i * 2] = start;
    // side walls where the neighbour is lower (or map edge)
    for (let k = 0; k < 6; k++) {
      // direction between corner k and k+1 corresponds to neighbour direction (k+1)%6 mapping for pointy-top
      const dir = sideDir(k);
      const n = neighborDir(t.col, t.row, dir, map.w, map.h);
      const ny = n === -1 ? bottom : heights[n];
      if (ny >= y - 0.035 - 0.001) continue;
      const a = corners[k];
      const b = corners[(k + 1) % 6];
      const yt = y - 0.035;
      const p1: V3 = [x + a.x, yt, z + a.z];
      const p2: V3 = [x + b.x, yt, z + b.z];
      const p3: V3 = [x + b.x, ny, z + b.z];
      const p4: V3 = [x + a.x, ny, z + a.z];
      pushTri(pos, nrm, p1, p2, p3);
      pushTri(pos, nrm, p1, p3, p4);
      const side = sideColor(t.biome);
      for (let v = 0; v < 6; v++) col.push(side.r, side.g, side.b);
    }
    ranges[i * 2 + 1] = pos.length / 3 - start;
  });

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  const colorAttr = new THREE.Float32BufferAttribute(col, 3);
  g.setAttribute('color', colorAttr);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, toon('#ffffff', { vertexColors: true, key: 'terrain' }));
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  const baseColors = new Float32Array(col);
  const fogCol = new THREE.Color('#2a2f45');
  return {
    mesh,
    ranges,
    baseColors,
    heights,
    setFog(explored: number[]) {
      const arr = colorAttr.array as Float32Array;
      for (let i = 0; i < map.tiles.length; i++) {
        const s = ranges[i * 2];
        const c = ranges[i * 2 + 1];
        const seen = explored[i] === 1;
        for (let v = s; v < s + c; v++) {
          const o = v * 3;
          if (seen) {
            arr[o] = baseColors[o];
            arr[o + 1] = baseColors[o + 1];
            arr[o + 2] = baseColors[o + 2];
          } else {
            const l = (baseColors[o] + baseColors[o + 1] + baseColors[o + 2]) / 3;
            arr[o] = fogCol.r + l * 0.12;
            arr[o + 1] = fogCol.g + l * 0.12;
            arr[o + 2] = fogCol.b + l * 0.15;
          }
        }
      }
      colorAttr.needsUpdate = true;
    },
  };
}

type V3 = [number, number, number];

function pushTri(pos: number[], nrm: number[], a: V3, b: V3, c: V3) {
  pos.push(...a, ...b, ...c);
  const ab = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const ac = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  const n = ab.cross(ac).normalize();
  for (let i = 0; i < 3; i++) nrm.push(n.x, n.y, n.z);
}

/**
 * Corner k sits at angle 60k-30°. The edge between corner k and k+1 faces angle 60k.
 * Neighbour dirs (E, NE, NW, W, SW, SE) correspond to angles 0, -60(NE in screen = -z), ...
 * In our world, +z = increasing row (south). Edge facing angle 60k° (x=cos, z=sin):
 * k=0 → E(0), k=1 → +z,+x → SE(5), k=2 → SW(4), k=3 → W(3), k=4 → NW(2), k=5 → NE(1).
 */
function sideDir(k: number) {
  return [0, 5, 4, 3, 2, 1][k];
}

function sideColor(b: Biome) {
  switch (b) {
    case 'snow':
      return new THREE.Color('#b8c4d6');
    case 'desert':
    case 'beach':
      return new THREE.Color('#c79c5a');
    case 'ocean':
    case 'coast':
      return new THREE.Color('#2d5c7a');
    default:
      return new THREE.Color('#8a6a4a');
  }
}

/** Animated toon water plane. */
export function buildWater(map: WorldMap): { mesh: THREE.Mesh; update(t: number): void } {
  const end = tileCenter(map.w, map.h);
  const geo = new THREE.PlaneGeometry(end.x + 40, end.z + 40, 1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(end.x / 2, -0.02, end.z / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      time: { value: 0 },
      deep: { value: new THREE.Color('#1b5f9e') },
      shallow: { value: new THREE.Color('#4cc3d9') },
      foam: { value: new THREE.Color('#e8fbff') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 deep;
      uniform vec3 shallow;
      uniform vec3 foam;
      varying vec3 vWorld;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec2 p = vWorld.xz * 0.35;
        float n = noise(p + vec2(time * 0.12, time * 0.07)) * 0.6 + noise(p * 2.3 - vec2(time * 0.1, -time * 0.13)) * 0.4;
        vec3 c = mix(deep, shallow, smoothstep(0.3, 0.9, n) * 0.75);
        float sparkle = step(0.9, noise(p * 9.0 + time * 0.4)) * step(0.5, noise(p * 2.0 - time * 0.05));
        c = mix(c, foam, sparkle * 0.35);
        gl_FragColor = vec4(c, 0.78);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  return {
    mesh,
    update(t: number) {
      mat.uniforms.time.value = t;
    },
  };
}

export function heightAt(state: GameState, heights: Float32Array, tile: number) {
  void state;
  return Math.max(0, heights[tile]);
}
