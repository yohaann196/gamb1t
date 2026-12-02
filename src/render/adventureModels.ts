import * as THREE from 'three';
import { mergeColored } from './models';
import { pieceGeometry } from './pieces';
import { NO_INK_LAYER, toon, toonUnique } from './toon';
import type { PieceType } from '../core/types';

/** Procedural landmark and creature models for the open world. */

const vc = () => toon('#ffffff', { vertexColors: true, key: 'vc' });

function glowMat(color: string, opacity = 0.35) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
}

export function beacon(color: string, height = 14, radius = 0.5) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.4, radius, height, 12, 1, true), glowMat(color, 0.22));
  m.position.y = height / 2;
  m.layers.set(NO_INK_LAYER);
  m.name = 'beacon';
  return m;
}

/** Caissa shrine: stone dais, crowned king statue, banners, sacred flame. */
export function buildShrine(active: boolean): THREE.Group {
  const g = new THREE.Group();
  const parts: [THREE.BufferGeometry, string][] = [
    [new THREE.CylinderGeometry(3.2, 3.6, 0.6, 8).translate(0, 0.3, 0), '#a8a29a'],
    [new THREE.CylinderGeometry(2.4, 2.7, 0.5, 8).translate(0, 0.85, 0), '#c9c2b6'],
    [new THREE.BoxGeometry(0.45, 3.4, 0.45).translate(-2.4, 1.7, -1.6), '#7a2232'],
    [new THREE.BoxGeometry(0.45, 3.4, 0.45).translate(2.4, 1.7, -1.6), '#7a2232'],
    [new THREE.BoxGeometry(5.8, 0.45, 0.6).translate(0, 3.5, -1.6), '#2b2233'],
    [new THREE.BoxGeometry(6.6, 0.25, 0.8).translate(0, 3.85, -1.6), '#7a2232'],
  ];
  const base = new THREE.Mesh(mergeColored(parts), vc());
  base.castShadow = base.receiveShadow = true;
  g.add(base);
  const king = new THREE.Mesh(pieceGeometry('k'), toonUnique('#f1e6cf', '#ffd166', active ? 0.35 : 0));
  king.scale.setScalar(1.8);
  king.position.y = 1.1;
  king.castShadow = true;
  king.name = 'statue';
  g.add(king);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 8), new THREE.MeshBasicMaterial({ color: active ? '#ffd166' : '#6b6b80' }));
  flame.position.set(0, 4.6, -1.6);
  flame.layers.set(NO_INK_LAYER);
  flame.name = 'flame';
  g.add(flame);
  const b = beacon(active ? '#ffd166' : '#9ab0ff', 18, 0.9);
  g.add(b);
  const light = new THREE.PointLight(active ? '#ffcf7a' : '#9ab0ff', active ? 18 : 6, 14);
  light.position.y = 3;
  light.name = 'light';
  g.add(light);
  return g;
}

export function setShrineActive(g: THREE.Group, active: boolean) {
  const flame = g.getObjectByName('flame') as THREE.Mesh;
  (flame.material as THREE.MeshBasicMaterial).color.set(active ? '#ffd166' : '#6b6b80');
  const b = g.getObjectByName('beacon') as THREE.Mesh;
  (b.material as THREE.MeshBasicMaterial).color.set(active ? '#ffd166' : '#9ab0ff');
  const l = g.getObjectByName('light') as THREE.PointLight;
  l.color.set(active ? '#ffcf7a' : '#9ab0ff');
  l.intensity = active ? 18 : 6;
  const king = g.getObjectByName('statue') as THREE.Mesh;
  (king.material as THREE.MeshToonMaterial).emissiveIntensity = active ? 0.35 : 0;
}

/** Boss arena: a giant chessboard platform ringed by pillars, with the boss statue. */
export function buildArena(color: string, piece: PieceType): THREE.Group {
  const g = new THREE.Group();
  const board: [THREE.BufferGeometry, string][] = [];
  const S = 3.2;
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) board.push([new THREE.BoxGeometry(S, 0.5, S).translate((i - 3.5) * S, 0.25, (j - 3.5) * S), (i + j) % 2 ? '#3b3242' : '#e8dcc4']);
  board.push([new THREE.BoxGeometry(S * 8 + 2, 0.4, S * 8 + 2).translate(0, 0, 0), '#4a3a30']);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const R = S * 6.2;
    board.push([new THREE.CylinderGeometry(0.9, 1.1, 9, 8).translate(Math.cos(a) * R, 4.5, Math.sin(a) * R), '#b8ae9c']);
    board.push([new THREE.BoxGeometry(2.4, 0.6, 2.4).translate(Math.cos(a) * R, 9.2, Math.sin(a) * R), '#8a7f6c']);
  }
  const m = new THREE.Mesh(mergeColored(board), vc());
  m.receiveShadow = true;
  m.castShadow = true;
  g.add(m);
  // the legend's monument rises behind the throne dais
  const statue = new THREE.Mesh(pieceGeometry(piece), toonUnique(color, color, 0.25));
  statue.scale.setScalar(5);
  statue.position.set(0, 0.5, S * 5.6);
  statue.castShadow = true;
  statue.name = 'statue';
  g.add(statue);
  const dais = new THREE.Mesh(
    mergeColored([
      [new THREE.CylinderGeometry(3.4, 3.8, 0.9, 10).translate(0, 0.95, S * 2.6), '#6f6458'],
      [new THREE.CylinderGeometry(2.6, 3.0, 0.5, 10).translate(0, 1.6, S * 2.6), '#8f8679'],
      [new THREE.BoxGeometry(2.4, 3.6, 0.6).translate(0, 3.6, S * 2.6 + 1.6), '#4a3a30'],
      [new THREE.BoxGeometry(2.8, 0.35, 0.8).translate(0, 5.5, S * 2.6 + 1.6), color],
    ]),
    vc(),
  );
  dais.castShadow = true;
  dais.receiveShadow = true;
  g.add(dais);
  const ring = new THREE.Mesh(new THREE.RingGeometry(S * 5.4, S * 5.8, 64), glowMat(color, 0.5));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.55;
  ring.layers.set(NO_INK_LAYER);
  g.add(ring);
  g.add(beacon(color, 60, 2.5));
  return g;
}

/** The Colosseum: a ring of arches around a sand floor, open toward the road. */
export function buildColosseum(): { group: THREE.Group; pillars: [number, number][] } {
  const g = new THREE.Group();
  const parts: [THREE.BufferGeometry, string][] = [];
  const R = 19;
  const N = 22;
  const pillars: [number, number][] = [];
  parts.push([new THREE.CylinderGeometry(R + 3, R + 3.5, 0.5, 48).translate(0, 0.1, 0), '#8f8679']);
  parts.push([new THREE.CylinderGeometry(R - 2.5, R - 2.5, 0.3, 48).translate(0, 0.35, 0), '#e6cf9a']);
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    // leave a gate open on the -z side (toward the road)
    if (Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) < 0.3) continue;
    const x = Math.cos(a) * R;
    const z = Math.sin(a) * R;
    pillars.push([x, z]);
    parts.push([new THREE.CylinderGeometry(0.85, 1.05, 10, 8).translate(x, 5, z), '#d8ccb4']);
    parts.push([new THREE.BoxGeometry(2.2, 0.8, 2.2).translate(x, 10.4, z), '#b8ae9c']);
    // lintel to the next pillar
    const a2 = ((k + 1) / N) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a2 + Math.PI / 2), Math.cos(a2 + Math.PI / 2))) < 0.3) continue;
    const mx = (x + Math.cos(a2) * R) / 2;
    const mz = (z + Math.sin(a2) * R) / 2;
    const len = Math.hypot(Math.cos(a2) * R - x, Math.sin(a2) * R - z);
    parts.push([new THREE.BoxGeometry(len + 1.2, 1.1, 1.6).rotateY(-Math.atan2(Math.sin(a2) * R - z, Math.cos(a2) * R - x)).translate(mx, 11.3, mz), '#c9bea8']);
    // tiered seats behind every other arch
    if (k % 2 === 0) parts.push([new THREE.BoxGeometry(3.2, 2.2, 2.6).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * (R + 2.6), 1.1, Math.sin(a) * (R + 2.6)), '#a39a8c']);
  }
  const m = new THREE.Mesh(mergeColored(parts), vc());
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  // banners
  const cols = ['#ff4d6d', '#ffd166', '#06d6a0', '#118ab2'];
  pillars.forEach(([x, z], i) => {
    if (i % 3) return;
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 4.2), toon(cols[i % 4], { side: THREE.DoubleSide }));
    b.position.set(x * 0.94, 7.6, z * 0.94);
    b.lookAt(0, 7.6, 0);
    g.add(b);
  });
  g.add(beacon('#ffd166', 40, 1.6));
  return { group: g, pillars };
}

/** Trial gate: a stone arch with a swirling portal. */
export function buildDungeonGate(color: string): THREE.Group {
  const g = new THREE.Group();
  const parts: [THREE.BufferGeometry, string][] = [
    [new THREE.BoxGeometry(1.2, 7, 1.2).translate(-3, 3.5, 0), '#8f8679'],
    [new THREE.BoxGeometry(1.2, 7, 1.2).translate(3, 3.5, 0), '#8f8679'],
    [new THREE.BoxGeometry(8.2, 1.2, 1.6).translate(0, 7.4, 0), '#6f675c'],
    [new THREE.BoxGeometry(9, 0.6, 5).translate(0, 0.3, 0), '#a39a8c'],
  ];
  const m = new THREE.Mesh(mergeColored(parts), vc());
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  const portalMat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: { time: { value: 0 }, color: { value: new THREE.Color(color) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `uniform float time; uniform vec3 color; varying vec2 vUv;
      void main(){ vec2 p=vUv-0.5; float r=length(p)*2.0; float a=atan(p.y,p.x);
        float s=sin(a*5.0+r*12.0-time*4.0)*0.5+0.5; float edge=smoothstep(1.0,0.85,r);
        vec3 c=mix(color, vec3(1.0), s*0.5*(1.0-r)); gl_FragColor=vec4(c, edge*(0.55+0.35*s)); }`,
  });
  const portal = new THREE.Mesh(new THREE.CircleGeometry(2.6, 40), portalMat);
  portal.position.set(0, 3.6, 0);
  portal.scale.y = 1.25;
  portal.layers.set(NO_INK_LAYER);
  portal.name = 'portal';
  g.add(portal);
  g.add(beacon(color, 20, 1.2));
  return g;
}

export function buildTent(): THREE.Group {
  const g = new THREE.Group();
  const parts: [THREE.BufferGeometry, string][] = [
    [new THREE.ConeGeometry(2.6, 3.4, 6).translate(0, 1.7, 0), '#c0563f'],
    [new THREE.ConeGeometry(2.7, 0.8, 6).translate(0, 2.9, 0), '#f2d27a'],
    [new THREE.BoxGeometry(1.6, 0.8, 0.9).translate(2.6, 0.4, 0.6), '#8b5a2b'],
    [new THREE.CylinderGeometry(0.3, 0.3, 0.7, 8).translate(2.2, 1.15, 0.6), '#6cb6ff'],
    [new THREE.CylinderGeometry(0.25, 0.25, 0.6, 8).translate(2.9, 1.1, 0.5), '#ff5d73'],
  ];
  const m = new THREE.Mesh(mergeColored(parts), vc());
  m.castShadow = true;
  g.add(m);
  return g;
}

export function buildLoreStone(golden = false): THREE.Group {
  const g = new THREE.Group();
  const stone = golden ? '#c9a227' : '#7d7a8a';
  const face = golden ? '#fff3b0' : '#9ad1ff';
  const m = new THREE.Mesh(mergeColored([[new THREE.BoxGeometry(1.4, 2.6, 0.5).translate(0, 1.3, 0), stone], [new THREE.BoxGeometry(1.0, 1.6, 0.05).translate(0, 1.45, 0.27), face]]), vc());
  m.rotation.z = 0.06;
  m.castShadow = true;
  g.add(m);
  if (golden) {
    // a floating king above the stone: these remember immortal games
    const king = new THREE.Mesh(pieceGeometry('k'), toon('#ffd166', { emissive: '#7a5a00', emissiveIntensity: 0.4 }));
    king.position.y = 3.3;
    king.name = 'statue';
    g.add(king);
  }
  g.add(beacon(golden ? '#ffd166' : '#9ad1ff', golden ? 9 : 6, 0.4));
  return g;
}

export function buildChest(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(mergeColored([[new THREE.BoxGeometry(1.3, 0.8, 0.85).translate(0, 0.4, 0), '#8b5a2b'], [new THREE.BoxGeometry(1.36, 0.12, 0.9).translate(0, 0.6, 0), '#d4a017'], [new THREE.BoxGeometry(0.2, 0.3, 0.1).translate(0, 0.5, 0.45), '#ffd166']]), vc());
  body.castShadow = true;
  g.add(body);
  const lid = new THREE.Mesh(mergeColored([[new THREE.BoxGeometry(1.3, 0.35, 0.85).translate(0, 0.17, 0.425), '#9b6a3b'], [new THREE.BoxGeometry(1.36, 0.1, 0.9).translate(0, 0.32, 0.425), '#d4a017']]), vc());
  lid.position.set(0, 0.8, -0.425);
  lid.name = 'lid';
  g.add(lid);
  g.add(beacon('#ffd166', 5, 0.35));
  return g;
}

/** The central citadel: a black-glass fortress on the plateau. */
export function buildCitadel(): THREE.Group {
  const g = new THREE.Group();
  const parts: [THREE.BufferGeometry, string][] = [];
  const stone = '#4b4660';
  const trim = '#d4af37';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const R = 46;
    parts.push([new THREE.CylinderGeometry(4, 4.6, 26, 8).translate(Math.cos(a) * R, 13, Math.sin(a) * R), stone]);
    parts.push([new THREE.ConeGeometry(5.2, 9, 8).translate(Math.cos(a) * R, 30.5, Math.sin(a) * R), '#2a2440']);
    const b = (i + 0.5) / 8 * Math.PI * 2;
    if (i !== 2) parts.push([new THREE.BoxGeometry(34, 14, 3).rotateY(-b + Math.PI / 2).translate(Math.cos(b) * R * 0.93, 7, Math.sin(b) * R * 0.93), stone]);
  }
  parts.push([new THREE.CylinderGeometry(12, 15, 50, 8).translate(0, 25, -40), stone]);
  parts.push([new THREE.CylinderGeometry(13, 13, 2, 8).translate(0, 51, -40), trim]);
  parts.push([new THREE.ConeGeometry(14, 22, 8).translate(0, 63, -40), '#2a2440']);
  const m = new THREE.Mesh(mergeColored(parts), vc());
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  const crown = new THREE.Mesh(pieceGeometry('k'), toonUnique('#ffd166', '#ffb703', 0.6));
  crown.scale.setScalar(9);
  crown.position.set(0, 72, -40);
  crown.name = 'crown';
  g.add(crown);
  return g;
}

export function buildBarrier(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: { time: { value: 0 }, power: { value: 1 } },
    vertexShader: `varying vec3 vPos; varying vec3 vN; void main(){ vPos=position; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `uniform float time; uniform float power; varying vec3 vPos; varying vec3 vN;
      void main(){ float hex = abs(sin(vPos.x*0.25+time)*sin(vPos.y*0.25-time*0.7)*sin(vPos.z*0.25));
        float rim = pow(1.0-abs(vN.z), 2.0);
        float a = (0.06 + rim*0.35 + step(0.92, hex)*0.25) * power;
        gl_FragColor = vec4(mix(vec3(0.55,0.4,1.0), vec3(1.0,0.85,0.4), hex), a); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(92, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  m.layers.set(NO_INK_LAYER);
  m.name = 'barrier';
  return m;
}

/** A living chess-piece warrior: obsidian statue with glowing eyes and a weapon. */
export function buildWarrior(type: PieceType, accent: string, elite: boolean): THREE.Group {
  const g = new THREE.Group();
  const scale = elite ? 3.4 : type === 'p' ? 2.1 : 2.6;
  const body = new THREE.Mesh(pieceGeometry(type), toonUnique(elite ? '#2a2235' : '#3b3346', accent, 0.12));
  body.scale.setScalar(scale);
  body.castShadow = true;
  if (type === 'n') body.rotation.y = -Math.PI / 2;
  body.name = 'body';
  g.add(body);
  const h = scale * (type === 'p' ? 0.6 : 0.82);
  const eyeMat = new THREE.MeshBasicMaterial({ color: accent });
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.09 * scale * 0.6, 8, 6), eyeMat);
    e.scale.set(1.6, 0.6, 1);
    e.position.set(s * 0.1 * scale, h, 0.2 * scale);
    e.layers.set(NO_INK_LAYER);
    g.add(e);
  }
  // weapon: a spear/halberd floating beside the warrior
  const weapon = new THREE.Mesh(
    mergeColored([
      [new THREE.CylinderGeometry(0.05, 0.05, 2.4).translate(0, 1.2, 0), '#5a4632'],
      [new THREE.ConeGeometry(0.16, 0.6, 4).translate(0, 2.6, 0), '#d9dde6'],
    ]),
    vc(),
  );
  weapon.scale.setScalar(scale / 2);
  weapon.position.set(0.55 * scale, 0.2, 0.1);
  weapon.rotation.z = -0.15;
  weapon.name = 'weapon';
  g.add(weapon);
  // aura ring
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5 * scale, 0.6 * scale, 32), glowMat(accent, 0.5));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.layers.set(NO_INK_LAYER);
  g.add(ring);
  // alert "!" sprite
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.font = '900 56px Bangers, Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#111';
  ctx.strokeText('!', 32, 54);
  ctx.fillStyle = '#ff3355';
  ctx.fillText('!', 32, 54);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const alert = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  alert.scale.setScalar(1.4);
  alert.position.y = scale * 1.25 + 0.8;
  alert.visible = false;
  alert.name = 'alert';
  alert.layers.set(NO_INK_LAYER);
  g.add(alert);
  g.userData.height = scale;
  return g;
}

// ------------------------------------------------------------ vegetation additions

export function sakuraTreeGeometry() {
  const trunk = new THREE.CylinderGeometry(0.18, 0.3, 2.4, 6).translate(0, 1.2, 0);
  const b1 = new THREE.IcosahedronGeometry(1.5, 0).translate(0, 3.0, 0);
  const b2 = new THREE.IcosahedronGeometry(1.1, 0).translate(0.9, 2.6, 0.4);
  const b3 = new THREE.IcosahedronGeometry(1.0, 0).translate(-0.8, 2.8, -0.3);
  return mergeColored([[trunk, '#5b3a32'], [b1, '#f7a8c4'], [b2, '#ffc2d8'], [b3, '#f48fb1']]);
}

export function darkTreeGeometry() {
  const trunk = new THREE.CylinderGeometry(0.2, 0.42, 3.4, 6).translate(0, 1.7, 0);
  const c1 = new THREE.ConeGeometry(1.7, 3.4, 7).translate(0, 4.0, 0);
  const c2 = new THREE.ConeGeometry(1.2, 2.6, 7).translate(0, 5.6, 0);
  return mergeColored([[trunk, '#2e2430'], [c1, '#2f3f3a'], [c2, '#3d3557']]);
}

export function mushroomGeometry() {
  const stem = new THREE.CylinderGeometry(0.08, 0.1, 0.5, 6).translate(0, 0.25, 0);
  const cap = new THREE.SphereGeometry(0.3, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.45, 0);
  return mergeColored([[stem, '#e8e0f0'], [cap, '#7df9ff']]);
}

export function grassTuftGeometry() {
  const parts: [THREE.BufferGeometry, string][] = [];
  for (let i = 0; i < 9; i++) {
    const h = 0.45 + ((i * 7) % 4) * 0.12;
    const blade = new THREE.ConeGeometry(0.045, h, 3, 1);
    blade.translate(0, h / 2, 0);
    blade.rotateZ(Math.sin(i * 2.3) * 0.35);
    blade.rotateY(i * 0.7);
    blade.translate(Math.cos(i * 2.4) * 0.16, 0, Math.sin(i * 2.4) * 0.16);
    parts.push([blade, ['#7fd35a', '#5fb543', '#9be36a'][i % 3]]);
  }
  return mergeColored(parts);
}

/** A tiny wildflower: stem and a bloom in one of a few colours. */
export function flowerGeometry(variant: number) {
  const bloom = ['#fff4d6', '#ffd166', '#ff8fb8', '#c9a7ff', '#ffffff'][variant % 5];
  return mergeColored([
    [new THREE.CylinderGeometry(0.018, 0.022, 0.4, 3).translate(0, 0.2, 0), '#4f9a3c'],
    [new THREE.OctahedronGeometry(0.15, 0).scale(1, 0.55, 1).translate(0, 0.44, 0), bloom],
    [new THREE.OctahedronGeometry(0.055, 0).translate(0, 0.48, 0), '#ffcf4a'],
  ]);
}

export function lavaRockGeometry() {
  return mergeColored([[new THREE.DodecahedronGeometry(1, 0).scale(1, 0.6, 1), '#2a2226'], [new THREE.DodecahedronGeometry(0.4, 0).translate(0.3, 0.45, 0.2), '#ff6b2b']]);
}

/** Wind-swayed material for vegetation (vertex shader patch on the toon material). */
export function windMaterial(strength = 0.25): THREE.MeshToonMaterial {
  const m = toon('#ffffff', { vertexColors: true, key: `wind-${strength}` }).clone();
  m.userData.cached = true;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uHero = { value: new THREE.Vector3(1e5, 0, 1e5) };
    m.userData.shader = shader;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uHero;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec4 wp = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
        #else
          vec4 wp = vec4(0.0);
        #endif
        // steady sway plus slow gusts rolling across the field
        float gust = 0.5 + 0.5 * sin(uTime * 0.7 - wp.x * 0.035 - wp.z * 0.02);
        float sway = sin(uTime*1.6 + wp.x*0.15 + wp.z*0.11) * ${strength.toFixed(3)} * (0.6 + gust) * max(0.0, position.y);
        transformed.x += sway; transformed.z += sway*0.5;
        // part around Levy as he walks through (grass, reeds and flowers only)
        #if defined(USE_INSTANCING) && ${strength >= 0.2 ? 1 : 0}
          vec2 away = wp.xz - uHero.xz;
          float dh = length(away);
          if (dh < 1.8 && dh > 0.001) {
            vec3 wdir = vec3(away.x / dh, 0.0, away.y / dh);
            vec3 ldir = transpose(mat3(instanceMatrix)) * wdir;
            ldir = normalize(vec3(ldir.x, 0.0, ldir.z));
            float push = (1.0 - dh / 1.8) * 0.9 * max(0.0, position.y) * 3.0;
            transformed.xz += ldir.xz * push;
            transformed.y -= push * 0.35;
          }
        #endif`,
      );
  };
  return m;
}

/** Passant: a translucent glowing pawn spirit that hovers at shrines. */
export function buildPassantWisp(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'wisp';
  const body = new THREE.Mesh(
    pieceGeometry('p'),
    new THREE.MeshBasicMaterial({ color: '#8ff3ff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  body.scale.setScalar(1.1);
  body.layers.set(NO_INK_LAYER);
  g.add(body);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  core.position.y = 0.85;
  core.layers.set(NO_INK_LAYER);
  g.add(core);
  // two dot eyes
  for (const x of [-0.11, 0.11]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: '#0a3a4a' }));
    eye.position.set(x, 0.92, 0.27);
    eye.layers.set(NO_INK_LAYER);
    g.add(eye);
  }
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 6, 28), new THREE.MeshBasicMaterial({ color: '#2bd9ff', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending }));
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 1.35;
  halo.layers.set(NO_INK_LAYER);
  g.add(halo);
  const light = new THREE.PointLight('#2bd9ff', 12, 9);
  light.position.y = 1;
  g.add(light);
  return g;
}

/** Witty Alien's flying saucer, with an optional tractor beam. */
export function buildUFO(scale = 1, beam = true): THREE.Group {
  const g = new THREE.Group();
  g.name = 'ufo';
  const hull = new THREE.Mesh(
    new THREE.LatheGeometry(
      [new THREE.Vector2(0, -0.35), new THREE.Vector2(1.1, -0.28), new THREE.Vector2(2.4, -0.05), new THREE.Vector2(2.6, 0.05), new THREE.Vector2(2.2, 0.22), new THREE.Vector2(1.0, 0.35), new THREE.Vector2(0, 0.38)],
      40,
    ),
    toon('#b8c4d6', { emissive: '#2a3550', emissiveIntensity: 0.25 }),
  );
  hull.castShadow = true;
  g.add(hull);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.09, 8, 48), toon('#5a6478'));
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshToonMaterial({ color: '#9dff8a', transparent: true, opacity: 0.6, emissive: new THREE.Color('#3aff5a'), emissiveIntensity: 0.4, gradientMap: undefined }),
  );
  dome.position.y = 0.3;
  g.add(dome);
  // a tiny green pilot in the dome
  const pilot = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 10), toon('#7ddc6b'));
  pilot.position.y = 0.55;
  g.add(pilot);
  for (const x of [-0.14, 0.14]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), toon('#0b0b12'));
    eye.scale.set(1, 1.4, 0.6);
    eye.position.set(x, 0.62, 0.32);
    g.add(eye);
  }
  // running lights
  const lights = new THREE.Group();
  lights.name = 'lights';
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ffd166' : '#7dff8a' }));
    l.position.set(Math.cos(a) * 2.3, -0.02, Math.sin(a) * 2.3);
    l.layers.set(NO_INK_LAYER);
    lights.add(l);
  }
  g.add(lights);
  if (beam) {
    const b = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 3.2, 12, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: '#9dff8a', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    b.position.y = -6.2;
    b.name = 'beam';
    b.layers.set(NO_INK_LAYER);
    g.add(b);
  }
  g.scale.setScalar(scale);
  return g;
}

// ================================================================== wandering lore merchants (3D)

/** Shared bits: a little hanging sign with a shop icon colour, and a pack of goods. */
function pack(color: string) {
  const g = new THREE.Group();
  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), toon('#8d6e4f'));
  bag.scale.set(1, 0.9, 0.8);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.04, 6, 20), toon(color));
  strap.rotation.y = Math.PI / 2;
  g.add(bag, strap);
  return g;
}

/** Each creature returns a group whose child named "body" bobs as it walks. */
export function buildPeddler(id: string, color: string): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'body';
  g.add(body);
  const legs: THREE.Object3D[] = [];
  const addLeg = (x: number, z: number, len: number, mat: THREE.Material, r = 0.12) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, len, z);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, len, 8), mat);
    leg.position.y = -len / 2;
    leg.castShadow = true;
    pivot.add(leg);
    g.add(pivot);
    legs.push(pivot);
  };
  if (id === 'turk') {
    // brass automaton on a wheeled cabinet
    const wood = toon('#5a3820');
    const brass = toon('#d4a373', { emissive: '#3a2400', emissiveIntensity: 0.25 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 1.1), wood);
    cab.position.y = 0.85;
    body.add(cab);
    for (const x of [-0.45, 0.45]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.75, 0.04), toon('#7a4a2a'));
      door.position.set(x, 0.85, 0.57);
      body.add(door);
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.9), toon('#efe2c2'));
    board.position.set(0, 1.43, 0);
    body.add(board);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.9, 12), toon('#7b2d26'));
    torso.position.set(0, 1.9, -0.35);
    body.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), brass);
    head.position.set(0, 2.55, -0.35);
    body.add(head);
    const turban = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.13, 10, 20), toon('#f4efe6'));
    turban.rotation.x = Math.PI / 2;
    turban.position.set(0, 2.78, -0.35);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), toon('#f4efe6'));
    top.position.set(0, 2.9, -0.35);
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), new THREE.MeshBasicMaterial({ color: '#e63946' }));
    jewel.position.set(0, 2.82, -0.07);
    body.add(turban, top, jewel);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.8, 8), brass);
      arm.position.set(s * 0.45, 1.7, -0.05);
      arm.rotation.x = -1.1;
      body.add(arm);
    }
    for (const [x, z] of [[-0.7, 0.4], [0.7, 0.4], [-0.7, -0.4], [0.7, -0.4]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 12), toon('#2b1a12'));
      w.rotation.z = Math.PI / 2;
      w.position.set(x, 0.16, z);
      w.name = 'wheel';
      g.add(w);
    }
  } else if (id === 'stockfish') {
    // a big walking fish with a lantern
    const sk = toon('#4cc9f0');
    const fish = new THREE.Mesh(new THREE.SphereGeometry(0.9, 20, 14), sk);
    fish.scale.set(1.35, 1, 0.75);
    fish.position.y = 1.9;
    body.add(fish);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), toon('#c9f2ff'));
    belly.scale.set(1.2, 0.7, 0.72);
    belly.position.set(0, 1.62, 0.02);
    body.add(belly);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.8, 4), toon('#3aa6d0'));
    tail.rotation.z = Math.PI / 2;
    tail.position.set(-1.5, 1.95, 0);
    tail.scale.set(1, 1, 0.3);
    body.add(tail);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.45, 0.06), toon('#ffffff'));
    fin.position.set(0.1, 2.95, 0);
    const finB = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.065), toon('#1b1224'));
    finB.position.set(0.1, 2.84, 0);
    body.add(fin, finB);
    for (const z of [-0.36, 0.36]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), toon('#ffffff'));
      eye.position.set(0.9, 2.15, z);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), toon('#06d6a0'));
      pupil.position.set(1.04, 2.15, z * 1.15);
      body.add(eye, pupil);
    }
    const lips = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.06, 8, 14), toon('#ff8fab'));
    lips.rotation.y = Math.PI / 2;
    lips.position.set(1.2, 1.8, 0);
    body.add(lips);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), toon('#1b1224'));
    stalk.position.set(0.9, 3.0, 0);
    stalk.rotation.z = -0.6;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
    lamp.position.set(1.2, 3.4, 0);
    lamp.layers.set(NO_INK_LAYER);
    lamp.name = 'fire';
    body.add(stalk, lamp);
    const legMat = toon('#ff9f1c');
    addLeg(0.2, 0.25, 1.1, legMat, 0.09);
    addLeg(0.2, -0.25, 1.1, legMat, 0.09);
  } else if (id === 'hippo') {
    const sk = toon('#9a8c98');
    const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), sk);
    torso.scale.set(1.6, 1.05, 1.05);
    torso.position.y = 1.45;
    body.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.7, 18, 12), sk);
    head.scale.set(1.15, 0.9, 1);
    head.position.set(1.65, 1.75, 0);
    body.add(head);
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), toon('#b8a9b5'));
    snout.scale.set(0.9, 0.75, 1.1);
    snout.position.set(2.15, 1.55, 0);
    body.add(snout);
    for (const z of [-0.32, 0.32]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), toon('#e5989b'));
      ear.position.set(1.4, 2.35, z);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), toon('#1b1224'));
      eye.scale.set(1, 0.4, 1);
      eye.position.set(1.95, 2.05, z * 0.9);
      const nos = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), toon('#1b1224'));
      nos.position.set(2.62, 1.75, z * 0.6);
      body.add(ear, eye, nos);
    }
    // three little pawns standing on its back: the third rank
    for (const x of [-0.5, 0, 0.5]) {
      const pawn = new THREE.Mesh(pieceGeometry('p'), toon('#f4efe6'));
      pawn.scale.setScalar(0.5);
      pawn.position.set(x, 2.45, 0);
      body.add(pawn);
    }
    for (const [x, z] of [[1, 0.5], [1, -0.5], [-1, 0.5], [-1, -0.5]]) addLeg(x, z, 0.75, sk, 0.24);
  } else if (id === 'bongcloud') {
    const puff = toon('#f8f7ff', { emissive: '#c8b6ff', emissiveIntensity: 0.25 });
    for (const [x, y, z, r] of [[0, 1.6, 0, 0.9], [0.8, 1.45, 0.2, 0.65], [-0.8, 1.45, -0.1, 0.7], [0.2, 1.3, 0.7, 0.6], [-0.2, 1.35, -0.7, 0.6], [0.3, 2.1, -0.1, 0.6]]) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), puff);
      s.position.set(x, y, z);
      body.add(s);
    }
    const king = new THREE.Mesh(pieceGeometry('k'), toon('#f4efe6'));
    king.scale.setScalar(0.85);
    king.position.set(0.1, 2.55, 0);
    body.add(king);
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.9), toon('#1b1224'));
    shades.position.set(0.92, 1.75, 0);
    body.add(shades);
    g.userData.floats = true;
  } else if (id === 'knook') {
    const mat = toon('#ff70a6', { emissive: '#7a0040', emissiveIntensity: 0.2 });
    const rook = new THREE.Mesh(pieceGeometry('r'), toon('#3a0ca3'));
    rook.scale.setScalar(2.3);
    body.add(rook);
    const knight = new THREE.Mesh(pieceGeometry('n'), mat);
    knight.scale.setScalar(2.1);
    knight.position.y = 1.55;
    knight.rotation.y = -Math.PI / 2;
    body.add(knight);
    g.userData.hops = true;
  }
  const p = pack(color);
  p.position.set(-0.6, 1.3, -0.5);
  if (id !== 'knook' && id !== 'bongcloud') body.add(p);
  // a floating shop sign
  const sign = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshBasicMaterial({ color }));
  sign.position.y = 4;
  sign.name = 'sign';
  sign.layers.set(NO_INK_LAYER);
  g.add(sign);
  g.userData.legs = legs;
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  return g;
}
