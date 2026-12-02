import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, toonUnique } from './toon';
import { pieceGeometry } from './pieces';
export type PoiKind = 'ruin' | 'shrine' | 'vault' | 'master' | 'cache' | 'obelisk';

/** Procedural props: trees, rocks, castles, banners, POIs, units. No external assets. */

function strip(g: THREE.BufferGeometry) {
  const ng = g.index ? g.toNonIndexed() : g;
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', ng.attributes.position);
  out.setAttribute('normal', ng.attributes.normal);
  return out;
}

function colored(g: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const s = strip(g);
  const c = new THREE.Color(color);
  const n = s.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  s.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return s;
}

export function mergeColored(parts: [THREE.BufferGeometry, THREE.ColorRepresentation][]) {
  return mergeGeometries(parts.map(([g, c]) => colored(g, c)), false)!;
}

const vc = () => toon('#ffffff', { vertexColors: true, key: 'vc' });

// ------------------------------------------------------------ vegetation / rocks

export function treeGeometry(kind: 'broad' | 'pine' | 'snowpine' | 'palm' | 'dead') {
  if (kind === 'pine' || kind === 'snowpine') {
    const trunk = new THREE.CylinderGeometry(0.03, 0.04, 0.12, 6).translate(0, 0.06, 0);
    const c1 = new THREE.ConeGeometry(0.17, 0.26, 7).translate(0, 0.22, 0);
    const c2 = new THREE.ConeGeometry(0.13, 0.22, 7).translate(0, 0.34, 0);
    const c3 = new THREE.ConeGeometry(0.08, 0.16, 7).translate(0, 0.45, 0);
    const leaf = kind === 'snowpine' ? '#dfe9f2' : '#2f6b3a';
    return mergeColored([[trunk, '#6b4a2e'], [c1, kind === 'snowpine' ? '#4d7a5a' : '#2f6b3a'], [c2, leaf], [c3, leaf]]);
  }
  if (kind === 'palm') {
    const trunk = new THREE.CylinderGeometry(0.025, 0.035, 0.34, 6).translate(0, 0.17, 0);
    const leaves = new THREE.ConeGeometry(0.2, 0.08, 6).translate(0, 0.36, 0);
    return mergeColored([[trunk, '#8b6b3d'], [leaves, '#4c9a3f']]);
  }
  if (kind === 'dead') {
    const trunk = new THREE.CylinderGeometry(0.02, 0.04, 0.25, 5).translate(0, 0.12, 0);
    const branch = new THREE.CylinderGeometry(0.012, 0.018, 0.14, 4).rotateZ(0.8).translate(0.05, 0.2, 0);
    return mergeColored([[trunk, '#5c4a3a'], [branch, '#5c4a3a']]);
  }
  const trunk = new THREE.CylinderGeometry(0.03, 0.045, 0.14, 6).translate(0, 0.07, 0);
  const crown = new THREE.IcosahedronGeometry(0.16, 0).translate(0, 0.27, 0);
  const crown2 = new THREE.IcosahedronGeometry(0.11, 0).translate(0.07, 0.35, 0.03);
  return mergeColored([[trunk, '#6b4a2e'], [crown, '#4f9d3f'], [crown2, '#66b24d']]);
}

export function rockGeometry() {
  const r = new THREE.DodecahedronGeometry(0.12, 0).scale(1, 0.7, 1).translate(0, 0.05, 0);
  return mergeColored([[r, '#8f8a84']]);
}

export function peakGeometry(snow: boolean) {
  const base = new THREE.ConeGeometry(0.5, 0.85, 6).translate(0, 0.42, 0);
  const cap = new THREE.ConeGeometry(0.22, 0.38, 6).translate(0, 0.66, 0);
  const side = new THREE.ConeGeometry(0.3, 0.5, 5).translate(0.3, 0.25, 0.15);
  return mergeColored([[base, '#857a70'], [cap, snow ? '#ffffff' : '#ece9e4'], [side, '#776c63']]);
}

/**
 * A proper mountain for the open world: many segments, a ragged ridge line
 * from layered noise, rock bands and a jagged snow cap (vertex coloured).
 */
export function mountainGeometry(seed = 1) {
  const g = new THREE.ConeGeometry(0.5, 0.9, 40, 18).translate(0, 0.45, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const rock = new THREE.Color('#857a70');
  const dark = new THREE.Color('#5f564f');
  const snow = new THREE.Color('#f4f7fb');
  const c = new THREE.Color();
  const h = (a: number, b: number) => {
    const x = Math.sin(a * 12.9898 + b * 78.233 + seed * 3.1) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const t = y / 0.9; // 0 at the foot, 1 at the tip
    // ridges: layered angular waves, stronger towards the middle of the slope
    const ridge = 0.16 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 7 + seed * 2.3) + 0.05 * Math.sin(a * 13 + y * 9) + 0.04 * (h(Math.round(a * 6), Math.round(y * 14)) - 0.5);
    const k = 1 + ridge * Math.sin(Math.PI * Math.min(1, t * 1.15));
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
    // a lopsided, broken summit
    if (t > 0.82) pos.setY(i, y - (h(Math.round(a * 4), 3) * 0.06) * (t - 0.82) * 5);
    const capLine = 0.6 + 0.08 * Math.sin(a * 5 + seed) + 0.05 * Math.sin(a * 11);
    c.copy(rock).lerp(dark, 0.5 + 0.5 * Math.sin(y * 30 + a * 2));
    if (t > capLine) c.copy(snow);
    else if (t > capLine - 0.06) c.lerp(snow, 0.5);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function reedGeometry() {
  const parts: [THREE.BufferGeometry, string][] = [];
  for (let i = 0; i < 4; i++) {
    const r = new THREE.CylinderGeometry(0.008, 0.012, 0.18, 4).translate(Math.cos(i * 1.7) * 0.05, 0.09, Math.sin(i * 1.7) * 0.05);
    parts.push([r, '#6f8f3a']);
  }
  return mergeColored(parts);
}

export function cactusGeometry() {
  const t = new THREE.CylinderGeometry(0.04, 0.045, 0.26, 6).translate(0, 0.13, 0);
  const a = new THREE.CylinderGeometry(0.025, 0.025, 0.1, 5).rotateZ(Math.PI / 2).translate(0.06, 0.14, 0);
  const a2 = new THREE.CylinderGeometry(0.025, 0.025, 0.08, 5).translate(0.1, 0.19, 0);
  return mergeColored([[t, '#4f8f4a'], [a, '#4f8f4a'], [a2, '#4f8f4a']]);
}

// ------------------------------------------------------------ castles

export interface CastleModel {
  group: THREE.Group;
  setOwnerColor(c: string): void;
}

export function buildCastle(capital: boolean, color: string): CastleModel {
  const group = new THREE.Group();
  const stone = '#d8cfc0';
  const stoneDark = '#b5a993';
  const roofMat = toonUnique(color);
  const s = capital ? 1.25 : 0.95;
  const geo: [THREE.BufferGeometry, string][] = [];
  // walls (hexagonal ring of boxes)
  const R = 0.5 * s;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const b = new THREE.BoxGeometry(R * 1.0, 0.16 * s, 0.07).rotateY(-a - Math.PI / 2).translate(Math.cos(a) * R * 0.87, 0.08 * s, Math.sin(a) * R * 0.87);
    geo.push([b, stone]);
    // corner tower
    const ta = a + Math.PI / 6;
    const tw = new THREE.CylinderGeometry(0.075 * s, 0.085 * s, 0.26 * s, 8).translate(Math.cos(ta) * R, 0.13 * s, Math.sin(ta) * R);
    geo.push([tw, stoneDark]);
  }
  // keep
  const keep = new THREE.BoxGeometry(0.34 * s, 0.42 * s, 0.34 * s).translate(0, 0.21 * s, 0);
  geo.push([keep, stone]);
  const keepTop = new THREE.BoxGeometry(0.38 * s, 0.05 * s, 0.38 * s).translate(0, 0.44 * s, 0);
  geo.push([keepTop, stoneDark]);
  const gate = new THREE.BoxGeometry(0.1 * s, 0.12 * s, 0.02).translate(0, 0.06 * s, 0.175 * s);
  geo.push([gate, '#4a3626']);
  if (capital) {
    const t2 = new THREE.CylinderGeometry(0.08, 0.09, 0.7, 8).translate(0.16 * s, 0.35, -0.12 * s);
    geo.push([t2, stone]);
  }
  const body = new THREE.Mesh(mergeColored(geo), vc());
  group.add(body);
  // roofs (owner coloured)
  const roofs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const ta = (i / 6) * Math.PI * 2 + Math.PI / 3;
    roofs.push(strip(new THREE.ConeGeometry(0.1 * s, 0.16 * s, 8).translate(Math.cos(ta) * R, 0.34 * s, Math.sin(ta) * R)));
  }
  roofs.push(strip(new THREE.ConeGeometry(0.28 * s, 0.32 * s, 4).rotateY(Math.PI / 4).translate(0, 0.62 * s, 0)));
  if (capital) roofs.push(strip(new THREE.ConeGeometry(0.11, 0.25, 8).translate(0.16 * s, 0.82, -0.12 * s)));
  const roof = new THREE.Mesh(mergeGeometries(roofs)!, roofMat);
  group.add(roof);
  // banner
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4), toon('#5a4632'));
  pole.position.set(0, 0.95 * s, 0);
  group.add(pole);
  const flagGeo = new THREE.PlaneGeometry(0.24, 0.14, 6, 1);
  flagGeo.translate(0.12, 0, 0);
  const flag = new THREE.Mesh(flagGeo, toonUnique(color));
  (flag.material as THREE.Material).side = THREE.DoubleSide;
  flag.position.set(0.01, 1.08 * s, 0);
  flag.name = 'flag';
  group.add(flag);
  group.traverse((o) => {
    o.castShadow = true;
    o.receiveShadow = true;
  });
  return {
    group,
    setOwnerColor(c: string) {
      roofMat.color.set(c);
      (flag.material as THREE.MeshToonMaterial).color.set(c);
    },
  };
}

// ------------------------------------------------------------ POIs

export function buildPoi(kind: PoiKind): THREE.Group {
  const g = new THREE.Group();
  const parts: [THREE.BufferGeometry, string][] = [];
  let glow: string | null = null;
  switch (kind) {
    case 'vault': {
      parts.push([new THREE.CylinderGeometry(0.28, 0.34, 0.1, 8).translate(0, 0.05, 0), '#5c5470']);
      parts.push([new THREE.BoxGeometry(0.16, 0.5, 0.16).translate(0, 0.35, 0), '#3d3550']);
      parts.push([new THREE.OctahedronGeometry(0.1).translate(0, 0.72, 0), '#ffd166']);
      glow = '#ffd166';
      break;
    }
    case 'ruin': {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const h = 0.12 + ((i * 37) % 5) * 0.05;
        parts.push([new THREE.CylinderGeometry(0.04, 0.045, h, 6).translate(Math.cos(a) * 0.22, h / 2, Math.sin(a) * 0.22), '#bdb3a2']);
      }
      parts.push([new THREE.BoxGeometry(0.3, 0.04, 0.12).translate(0.05, 0.02, 0.05), '#a39885']);
      glow = '#a78bfa';
      break;
    }
    case 'shrine': {
      parts.push([new THREE.BoxGeometry(0.34, 0.05, 0.34).translate(0, 0.025, 0), '#e9e3d5']);
      for (const [x, z] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) parts.push([new THREE.CylinderGeometry(0.02, 0.02, 0.24, 6).translate(x, 0.15, z), '#f5f0e6']);
      parts.push([new THREE.ConeGeometry(0.25, 0.14, 4).rotateY(Math.PI / 4).translate(0, 0.34, 0), '#c0392b']);
      glow = '#7dd3fc';
      break;
    }
    case 'master': {
      parts.push([new THREE.ConeGeometry(0.22, 0.32, 6).translate(0, 0.16, 0), '#b08968']);
      parts.push([new THREE.CylinderGeometry(0.015, 0.015, 0.2).translate(0.2, 0.1, 0.1), '#5a4632']);
      glow = '#86efac';
      break;
    }
    case 'cache': {
      parts.push([new THREE.BoxGeometry(0.2, 0.12, 0.13).translate(0, 0.06, 0), '#8b5a2b']);
      parts.push([new THREE.BoxGeometry(0.21, 0.03, 0.14).translate(0, 0.13, 0), '#d4a017']);
      glow = '#fde68a';
      break;
    }
    case 'obelisk': {
      parts.push([new THREE.CylinderGeometry(0.06, 0.11, 0.7, 4).translate(0, 0.35, 0), '#4b5563']);
      parts.push([new THREE.OctahedronGeometry(0.06).translate(0, 0.76, 0), '#93c5fd']);
      glow = '#93c5fd';
      break;
    }
  }
  const mesh = new THREE.Mesh(mergeColored(parts), vc());
  mesh.castShadow = true;
  g.add(mesh);
  if (glow) {
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.12, 2.2, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    );
    beacon.position.y = 1.1;
    beacon.name = 'beacon';
    beacon.layers.set(1);
    g.add(beacon);
  }
  return g;
}

// ------------------------------------------------------------ units

export interface UnitModel {
  group: THREE.Group;
  setColor(c: string): void;
}

/** Army marker: a giant king piece with banner and pawn escorts. */
export function buildArmyModel(color: string): UnitModel {
  const g = new THREE.Group();
  const bodyMat = toonUnique(color);
  const king = new THREE.Mesh(pieceGeometry('k'), bodyMat);
  king.scale.setScalar(0.55);
  king.castShadow = true;
  g.add(king);
  const pawnMat = toonUnique(new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.35));
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(pieceGeometry('p'), pawnMat);
    const a = (i / 3) * Math.PI * 2 + 0.6;
    p.position.set(Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24);
    p.scale.setScalar(0.28);
    p.castShadow = true;
    g.add(p);
  }
  // banner
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.55), toon('#4a3a2a'));
  pole.position.set(-0.14, 0.28, -0.1);
  g.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.12).translate(0.1, 0, 0), toonUnique(color));
  (flag.material as THREE.Material).side = THREE.DoubleSide;
  flag.position.set(-0.14, 0.48, -0.1);
  flag.name = 'flag';
  g.add(flag);
  // base ring
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.4, 24), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  ring.layers.set(1);
  g.add(ring);
  return {
    group: g,
    setColor(c: string) {
      bodyMat.color.set(c);
      pawnMat.color.set(new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.35));
      (flag.material as THREE.MeshToonMaterial).color.set(c);
      (ring.material as THREE.MeshBasicMaterial).color.set(c);
    },
  };
}

/** The player's hero for exploration mode: a little caped figure. */
export function buildHero(color: string, look?: { skin: string; hair: string; outfit: string; trim: string; crown: boolean }): THREE.Group {
  const g = new THREE.Group();
  const parts: [THREE.BufferGeometry, string][] = [
    [new THREE.CylinderGeometry(0.07, 0.1, 0.22, 8).translate(0, 0.17, 0), look?.outfit ?? color],
    [new THREE.CylinderGeometry(0.072, 0.072, 0.02, 8).translate(0, 0.2, 0), look?.trim ?? '#ffd166'],
    [new THREE.SphereGeometry(0.075, 12, 10).translate(0, 0.34, 0), look?.skin ?? '#f3d6c0'],
    [new THREE.SphereGeometry(0.08, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.35, 0), look?.hair ?? '#3b2a20'],
    [new THREE.ConeGeometry(0.12, 0.26, 8, 1, true).translate(0, 0.16, -0.03), color],
    [new THREE.CylinderGeometry(0.03, 0.03, 0.08, 6).translate(-0.04, 0.03, 0), '#3b2a20'],
    [new THREE.CylinderGeometry(0.03, 0.03, 0.08, 6).translate(0.04, 0.03, 0), '#3b2a20'],
    [new THREE.BoxGeometry(0.015, 0.2, 0.015).rotateX(0.3).translate(0.11, 0.18, 0.05), '#c0c0c8'],
  ];
  const m = new THREE.Mesh(mergeColored(parts), vc());
  m.castShadow = true;
  g.add(m);
  if (look?.crown ?? true) {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.04, 6, 1, true), toon('#ffd166', { emissive: '#ffb703', emissiveIntensity: 0.4 }));
    crown.position.y = 0.43;
    g.add(crown);
  }
  return g;
}
