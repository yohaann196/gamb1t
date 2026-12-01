import type { Army, PieceType, Troop } from '../core/types';
import { Rng } from '../core/rng';
import { soldierName } from '../world/names';

export const SLOTS: { slot: string; type: PieceType }[] = [
  { slot: 'a1', type: 'r' },
  { slot: 'b1', type: 'n' },
  { slot: 'c1', type: 'b' },
  { slot: 'd1', type: 'q' },
  { slot: 'e1', type: 'k' },
  { slot: 'f1', type: 'b' },
  { slot: 'g1', type: 'n' },
  { slot: 'h1', type: 'r' },
  ...'abcdefgh'.split('').map((f) => ({ slot: `${f}2`, type: 'p' as PieceType })),
];

export const PIECE_NAMES: Record<PieceType, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

export const PIECE_VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Gold cost to recruit a replacement. */
export const RECRUIT_COST: Record<PieceType, number> = { p: 6, n: 18, b: 18, r: 28, q: 50, k: 0 };

export const RANK_XP = [0, 100, 260, 520];
export const RANK_LABEL = ['Recruit', 'Veteran', 'Elite', 'Legend'];

export function rankFor(xp: number): number {
  let r = 0;
  for (let i = 0; i < RANK_XP.length; i++) if (xp >= RANK_XP[i]) r = i;
  return r;
}

export function makeTroops(rng: Rng, idPrefix: string, startRank = 0): Troop[] {
  return SLOTS.map(({ slot, type }) => ({
    id: `${idPrefix}-${slot}`,
    type,
    slot,
    rank: startRank,
    xp: RANK_XP[startRank],
    injured: 0,
    name: type === 'k' ? 'General' : `${soldierName(rng)} of ${slot}`,
  }));
}

export function healthyTroops(a: Army) {
  return a.troops.filter((t) => t.injured === 0);
}

/** Missing (injured or dead) slots for battle setup. */
export function missingSlots(a: Army): string[] {
  return a.troops.filter((t) => t.injured !== 0 && t.type !== 'k').map((t) => t.slot);
}

/** Material strength of healthy troops, with rank bonus. Used for auto-resolve and AI. */
export function armyStrength(a: Army): number {
  let s = 0;
  for (const t of a.troops) {
    if (t.injured !== 0 || t.type === 'k') continue;
    s += PIECE_VALUE[t.type] * (1 + t.rank * 0.12);
  }
  return s;
}

export function addXp(troop: Troop, xp: number): boolean {
  const before = troop.rank;
  troop.xp += xp;
  troop.rank = rankFor(troop.xp);
  return troop.rank > before;
}

/** Train all healthy troops of a type in an army. Returns names of promoted troops. */
export function trainType(a: Army, type: PieceType, xp: number): string[] {
  const promoted: string[] = [];
  for (const t of a.troops) {
    if (t.type !== type || t.injured === -1) continue;
    if (addXp(t, xp)) promoted.push(t.name);
  }
  return promoted;
}

/** Best rank per piece type among healthy troops (used for in-battle aids). */
export function typeRanks(a: Army): Record<PieceType, number> {
  const r: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  for (const t of a.troops) {
    if (t.injured !== 0) continue;
    r[t.type] = Math.max(r[t.type], t.rank);
  }
  return r;
}

/** Apply one turn of healing. `fast` = extra point of healing (infirmary / perks). */
export function healArmy(a: Army, amount = 1) {
  for (const t of a.troops) {
    if (t.injured > 0) t.injured = Math.max(0, t.injured - amount);
  }
}

export function averageRank(a: Army): number {
  const ts = a.troops.filter((t) => t.type !== 'k');
  return ts.reduce((s, t) => s + t.rank, 0) / ts.length;
}
