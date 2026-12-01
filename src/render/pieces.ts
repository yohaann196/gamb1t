import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PieceType } from '../core/types';

/** Procedurally modelled Staunton-style chess pieces (lathe + extrusions). Unit = one board square. */

const SEG = 28;

function lathe(points: [number, number][], seg = SEG) {
  const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  return g;
}

/** Common base: foot, collar. */
function basePoints(scale = 1): [number, number][] {
  return [
    [0, 0],
    [0.36 * scale, 0],
    [0.37 * scale, 0.03],
    [0.36 * scale, 0.07],
    [0.31 * scale, 0.09],
    [0.3 * scale, 0.12],
    [0.33 * scale, 0.15],
    [0.3 * scale, 0.18],
    [0.24 * scale, 0.2],
  ];
}

function pawn() {
  const pts: [number, number][] = [
    ...basePoints(0.85),
    [0.17, 0.26],
    [0.12, 0.38],
    [0.1, 0.44],
    [0.17, 0.46],
    [0.18, 0.48],
    [0.1, 0.5],
  ];
  const body = lathe(pts);
  const head = new THREE.SphereGeometry(0.13, SEG, 16);
  head.translate(0, 0.6, 0);
  return merge([body, head]);
}

function rook() {
  const pts: [number, number][] = [
    ...basePoints(0.95),
    [0.2, 0.3],
    [0.19, 0.5],
    [0.22, 0.56],
    [0.25, 0.6],
    [0.25, 0.74],
    [0.19, 0.74],
    [0.19, 0.7],
    [0, 0.7],
  ];
  const body = lathe(pts);
  // crenellations
  const parts: THREE.BufferGeometry[] = [body];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const b = new THREE.BoxGeometry(0.1, 0.1, 0.07);
    b.rotateY(-a);
    b.translate(Math.cos(a) * 0.215, 0.79, Math.sin(a) * 0.215);
    parts.push(b);
  }
  return merge(parts);
}

function bishop() {
  const pts: [number, number][] = [
    ...basePoints(0.9),
    [0.16, 0.3],
    [0.11, 0.5],
    [0.18, 0.54],
    [0.19, 0.56],
    [0.1, 0.59],
    [0.14, 0.66],
    [0.16, 0.74],
    [0.14, 0.82],
    [0.09, 0.88],
    [0.03, 0.92],
    [0, 0.92],
  ];
  const body = lathe(pts);
  const knob = new THREE.SphereGeometry(0.05, 12, 8);
  knob.translate(0, 0.96, 0);
  // mitre slit (thin dark box cut faked by a thin wedge, rendered via ink lines)
  const slit = new THREE.BoxGeometry(0.02, 0.14, 0.3);
  slit.rotateZ(0.5);
  slit.translate(0.03, 0.8, 0);
  return merge([body, knob, slit]);
}

function queen() {
  const pts: [number, number][] = [
    ...basePoints(1.0),
    [0.18, 0.32],
    [0.12, 0.6],
    [0.21, 0.66],
    [0.22, 0.68],
    [0.12, 0.72],
    [0.14, 0.8],
    [0.2, 0.92],
    [0.17, 0.94],
    [0.08, 0.96],
    [0, 0.96],
  ];
  const parts: THREE.BufferGeometry[] = [lathe(pts)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ball = new THREE.SphereGeometry(0.04, 10, 8);
    ball.translate(Math.cos(a) * 0.18, 0.97, Math.sin(a) * 0.18);
    parts.push(ball);
  }
  const top = new THREE.SphereGeometry(0.06, 12, 10);
  top.translate(0, 1.02, 0);
  parts.push(top);
  return merge(parts);
}

function king() {
  const pts: [number, number][] = [
    ...basePoints(1.02),
    [0.19, 0.32],
    [0.13, 0.64],
    [0.22, 0.7],
    [0.23, 0.72],
    [0.13, 0.76],
    [0.15, 0.84],
    [0.19, 0.96],
    [0.14, 0.99],
    [0.06, 1.02],
    [0, 1.02],
  ];
  const parts: THREE.BufferGeometry[] = [lathe(pts)];
  const v = new THREE.BoxGeometry(0.06, 0.22, 0.06);
  v.translate(0, 1.12, 0);
  const h = new THREE.BoxGeometry(0.16, 0.06, 0.06);
  h.translate(0, 1.15, 0);
  parts.push(v, h);
  return merge(parts);
}

function knight() {
  const base = lathe(basePoints(0.95));
  const s = new THREE.Shape();
  // horse head profile (x forward, y up), facing +x
  s.moveTo(-0.2, 0.18);
  s.lineTo(0.2, 0.18);
  s.bezierCurveTo(0.22, 0.3, 0.12, 0.38, 0.12, 0.46);
  s.bezierCurveTo(0.2, 0.5, 0.3, 0.52, 0.32, 0.6);
  s.lineTo(0.3, 0.66);
  s.bezierCurveTo(0.24, 0.7, 0.14, 0.7, 0.08, 0.76);
  s.lineTo(0.06, 0.84);
  s.lineTo(0.0, 0.8);
  s.bezierCurveTo(-0.1, 0.82, -0.18, 0.74, -0.2, 0.6);
  s.bezierCurveTo(-0.24, 0.46, -0.22, 0.3, -0.2, 0.18);
  const head = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 3, curveSegments: 10 });
  head.translate(0, 0, -0.1);
  // mane ridge
  const mane = new THREE.BoxGeometry(0.06, 0.34, 0.3);
  mane.rotateZ(-0.35);
  mane.translate(-0.15, 0.56, 0);
  // eye
  const eye = new THREE.SphereGeometry(0.025, 8, 6);
  eye.translate(0.14, 0.64, 0.13);
  const eye2 = eye.clone();
  eye2.translate(0, 0, -0.26);
  return merge([base, head.toNonIndexed(), mane.toNonIndexed(), eye.toNonIndexed(), eye2.toNonIndexed()]);
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const norm = parts.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.attributes.normal) ng.computeVertexNormals();
    // keep only position & normal so geometries merge cleanly
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', ng.attributes.position);
    out.setAttribute('normal', ng.attributes.normal);
    return out;
  });
  const m = mergeGeometries(norm, false)!;
  m.computeBoundingBox();
  return m;
}

const cache: Partial<Record<PieceType, THREE.BufferGeometry>> = {};

export function pieceGeometry(t: PieceType): THREE.BufferGeometry {
  if (cache[t]) return cache[t]!;
  const g = t === 'p' ? pawn() : t === 'r' ? rook() : t === 'b' ? bishop() : t === 'q' ? queen() : t === 'k' ? king() : knight();
  g.userData.cached = true;
  cache[t] = g;
  return g;
}

export const PIECE_HEIGHT: Record<PieceType, number> = { p: 0.73, n: 0.88, b: 0.99, r: 0.84, q: 1.06, k: 1.2 };
