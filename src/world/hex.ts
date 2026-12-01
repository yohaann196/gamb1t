/**
 * Hex grid helpers. Storage is a rectangle in "odd-r" offset coordinates
 * (pointy-top hexes, odd rows shifted right). Distance math uses cube coords.
 */
export const HEX_SIZE = 1;
export const SQRT3 = Math.sqrt(3);

export function idx(col: number, row: number, w: number) {
  return row * w + col;
}

export function toCube(col: number, row: number) {
  const x = col - (row - (row & 1)) / 2;
  const z = row;
  return { x, y: -x - z, z };
}

export function hexDistance(c1: number, r1: number, c2: number, r2: number) {
  const a = toCube(c1, r1);
  const b = toCube(c2, r2);
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
}

const ODD = [
  [1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1],
];
const EVEN = [
  [1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1],
];

/** Neighbour offsets in a fixed order (E, NE, NW, W, SW, SE). */
export function neighbors(col: number, row: number, w: number, h: number): number[] {
  const dirs = row & 1 ? ODD : EVEN;
  const out: number[] = [];
  for (const [dc, dr] of dirs) {
    const c = col + dc;
    const r = row + dr;
    if (c >= 0 && c < w && r >= 0 && r < h) out.push(idx(c, r, w));
  }
  return out;
}

/** Neighbour in direction d (0..5) or -1. */
export function neighborDir(col: number, row: number, d: number, w: number, h: number): number {
  const [dc, dr] = (row & 1 ? ODD : EVEN)[d];
  const c = col + dc;
  const r = row + dr;
  if (c >= 0 && c < w && r >= 0 && r < h) return idx(c, r, w);
  return -1;
}

/** World-space center of a tile (y up, hex lies in XZ plane). */
export function tileCenter(col: number, row: number) {
  const x = HEX_SIZE * SQRT3 * (col + 0.5 * (row & 1));
  const z = HEX_SIZE * 1.5 * row;
  return { x, z };
}

/** Corner i (0..5) offset of a pointy-top hex. Corner i lies between directions. */
export function cornerOffset(i: number, size = HEX_SIZE) {
  const angle = (Math.PI / 180) * (60 * i - 30);
  return { x: size * Math.cos(angle), z: size * Math.sin(angle) };
}

/** Pixel (world xz) → offset tile coordinate. */
export function worldToTile(x: number, z: number) {
  const q = ((SQRT3 / 3) * x - (1 / 3) * z) / HEX_SIZE;
  const r = ((2 / 3) * z) / HEX_SIZE;
  // cube round
  let cx = q;
  let cz = r;
  let cy = -cx - cz;
  let rx = Math.round(cx);
  let ry = Math.round(cy);
  let rz = Math.round(cz);
  const dx = Math.abs(rx - cx);
  const dy = Math.abs(ry - cy);
  const dz = Math.abs(rz - cz);
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dy > dz) ry = -rx - rz;
  else rz = -rx - ry;
  const row = rz;
  const col = rx + (row - (row & 1)) / 2;
  return { col, row };
}

/** Breadth-first path on a grid with a passability/cost function. Returns tile indices excluding start. */
export function findPath(
  start: number,
  goal: number,
  w: number,
  h: number,
  cost: (from: number, to: number) => number,
  maxCost = Infinity,
): number[] | null {
  if (start === goal) return [];
  const dist = new Map<number, number>([[start, 0]]);
  const prev = new Map<number, number>();
  // simple binary-heap-less Dijkstra (grids are small)
  const open: number[] = [start];
  const gc = (c: number, r: number) => ({ c, r });
  const goalCR = gc(goal % w, Math.floor(goal / w));
  const heur = (i: number) => hexDistance(i % w, Math.floor(i / w), goalCR.c, goalCR.r);
  while (open.length) {
    let bi = 0;
    let bf = Infinity;
    for (let i = 0; i < open.length; i++) {
      const f = dist.get(open[i])! + heur(open[i]);
      if (f < bf) {
        bf = f;
        bi = i;
      }
    }
    const cur = open.splice(bi, 1)[0];
    if (cur === goal) break;
    const cc = cur % w;
    const cr = Math.floor(cur / w);
    for (const n of neighbors(cc, cr, w, h)) {
      const step = cost(cur, n);
      if (!isFinite(step)) continue;
      const nd = dist.get(cur)! + step;
      if (nd > maxCost) continue;
      if (nd < (dist.get(n) ?? Infinity)) {
        dist.set(n, nd);
        prev.set(n, cur);
        if (!open.includes(n)) open.push(n);
      }
    }
  }
  if (!prev.has(goal)) return null;
  const path: number[] = [];
  let c = goal;
  while (c !== start) {
    path.push(c);
    c = prev.get(c)!;
  }
  return path.reverse();
}
