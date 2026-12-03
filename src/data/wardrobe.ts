/**
 * The wardrobe: cosmetics you own across every journey, Rated Match and
 * special event on this device. Whatever you equip here is what Gotham wears
 * and plays on, in every mode.
 */
import { COSMETIC_BY_ID, COSMETICS, DEFAULT_COSMETICS, isUnlocked, type Cosmetic, type CosmeticSlot } from './cosmetics';

const KEY = 'gamb1t-wardrobe';

export interface Wardrobe {
  /** owned cosmetic ids (rating unlocks are derived; this holds rewards and anything ever earned) */
  unlocked: string[];
  equipped: Partial<Record<CosmeticSlot, string>>;
  /** ids the player has not looked at yet (for the NEW badge) */
  fresh: string[];
  /** best rating seen anywhere (journey peak or career peak) */
  peak: number;
}

export function emptyWardrobe(): Wardrobe {
  return { unlocked: [], equipped: {}, fresh: [], peak: 0 };
}

export function loadWardrobe(): Wardrobe {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...emptyWardrobe(), ...JSON.parse(raw) };
  } catch {
    /* private mode */
  }
  return emptyWardrobe();
}

function store(w: Wardrobe) {
  try {
    localStorage.setItem(KEY, JSON.stringify(w));
  } catch {
    /* private mode */
  }
}

/** Does the wardrobe own this cosmetic? */
export function owns(w: Wardrobe, c: Cosmetic) {
  return w.unlocked.includes(c.id) || isUnlocked(c, w.peak, w.unlocked);
}

/**
 * Fold new progress into the wardrobe: a rating reached and/or reward ids.
 * Returns the cosmetics that became owned just now (for a toast).
 */
export function applyProgress(w: Wardrobe, peak: number, rewards: string[] = []): Cosmetic[] {
  const before = COSMETICS.filter((c) => owns(w, c)).map((c) => c.id);
  w.peak = Math.max(w.peak, Math.round(peak));
  for (const id of rewards) if (COSMETIC_BY_ID[id] && !w.unlocked.includes(id)) w.unlocked.push(id);
  // starting items (rating 0) are owned from the beginning and never announced
  const uniq = COSMETICS.filter((c) => owns(w, c) && !before.includes(c.id) && !(c.rating === 0 && !c.arena));
  for (const c of uniq) if (!w.fresh.includes(c.id)) w.fresh.push(c.id);
  return uniq;
}

/** Record progress and save; returns what was newly unlocked. */
export function grantProgress(peak: number, rewards: string[] = []): Cosmetic[] {
  const w = loadWardrobe();
  const gained = applyProgress(w, peak, rewards);
  store(w);
  return gained;
}

export function equipCosmetic(slot: CosmeticSlot, id: string) {
  const w = loadWardrobe();
  w.equipped[slot] = id;
  w.fresh = w.fresh.filter((x) => x !== id);
  store(w);
}

export function markSeen(ids: string[]) {
  const w = loadWardrobe();
  w.fresh = w.fresh.filter((x) => !ids.includes(x));
  store(w);
}

/** The look to use everywhere: the journey's own picks under whatever the wardrobe has equipped. */
export function wardrobeLook(journey?: Partial<Record<CosmeticSlot, string>>): Record<CosmeticSlot, string> {
  const w = loadWardrobe();
  const look = { ...DEFAULT_COSMETICS, ...(journey ?? {}), ...w.equipped } as Record<CosmeticSlot, string>;
  // never wear something the wardrobe does not own (e.g. after restoring an old backup)
  for (const slot of Object.keys(look) as CosmeticSlot[]) {
    const c = COSMETIC_BY_ID[look[slot]];
    if (!c || !owns(w, c)) look[slot] = DEFAULT_COSMETICS[slot];
  }
  return look;
}
