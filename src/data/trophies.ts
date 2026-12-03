import type { AdventureState } from '../adventure/state';
import { GUARDS } from '../adventure/story';
import { LEGEND_BY_ID } from './legends';
import { SECRETS } from '../chess/secrets';
import { PEDDLERS } from '../adventure/peddlers';
import { FAMOUS_GAMES } from '../adventure/famous';
import { ENDINGS, seenEndings } from '../adventure/endings';
import { RELICS } from './relics';
import { COSMETICS, isUnlocked } from './cosmetics';
import { getWorld } from '../adventure/world';

/**
 * Exactly one hundred trophies, shared by every journey on this device.
 * Most are earned by playing; nine hide on the title screen.
 */

export type TrophyGroup = 'Story' | 'Choices' | 'Witty Alien' | 'Passant' | 'Endings' | 'Secrets' | 'Colosseum' | 'Merchants' | 'Lore' | 'Trials' | 'Rating' | 'Relics' | 'Style' | 'Brilliancies' | 'Title Screen';

export interface Trophy {
  id: string;
  group: TrophyGroup;
  name: string;
  desc: string;
  icon: string;
  /** derived from the save; trophies without one are unlocked by events */
  check?: (s: AdventureState) => boolean;
  /** hidden until earned */
  secret?: boolean;
}

const BOSSES = ['nakamora', 'tahl', 'fyscher', 'kasparoth', 'karpoff', 'anandar', 'mugnus'];
const THRONES = BOSSES.filter((b) => b !== 'mugnus');
const seen = (s: AdventureState, k: string) => s.cutscenesSeen.includes(k);
const famousCleared = (s: AdventureState, id: string) => {
  const e = getWorld().entities.find((x) => x.kind === 'lore' && x.data === `famous-${id}`);
  return !!e && s.cleared.includes(e.id);
};
const trialsCleared = (s: AdventureState) => getWorld().entities.filter((e) => e.kind === 'dungeon' && s.cleared.includes(e.id)).length;
const relicCount = (s: AdventureState) => s.relics.filter((id) => !RELICS.find((r) => r.id === id)?.crown).length;

const T: Trophy[] = [
  // ---------------------------------------------------------------- story (23)
  { id: 'graduate', group: 'Story', name: 'Top of the Class', desc: "Finish Passant's training ground.", icon: '🎓' },
  ...Object.values(GUARDS).flatMap((pair) =>
    pair.map((g): Trophy => ({ id: `guard-${g.id}`, group: 'Story', name: g.name, desc: `Defeat ${g.name}, ${g.title}.`, icon: '⚔', check: (s) => (s.guards ?? []).includes(g.id) })),
  ),
  ...BOSSES.map((b): Trophy => ({ id: `boss-${b}`, group: 'Story', name: `Dethroned: ${LEGEND_BY_ID[b].name}`, desc: `Take the throne from ${LEGEND_BY_ID[b].name}.`, icon: '♛', check: (s) => !!s.bosses[b] })),
  { id: 'twist', group: 'Story', name: 'The Voice from the Sky', desc: 'Learn who really shattered the Crown.', icon: '👁', check: (s) => !!s.twist, secret: true },
  // ---------------------------------------------------------------- choices (4)
  { id: 'spare-one', group: 'Choices', name: 'Mercy', desc: 'Spare a dethroned legend.', icon: '赦', check: (s) => THRONES.some((b) => s.bosses[b] === 'spared') },
  { id: 'absorb-one', group: 'Choices', name: 'Hunger', desc: 'Absorb a dethroned legend.', icon: '吸', check: (s) => THRONES.some((b) => s.bosses[b] === 'absorbed') },
  { id: 'spare-all', group: 'Choices', name: 'The Round Table', desc: 'Spare all six legends in one journey.', icon: '和', check: (s) => THRONES.every((b) => s.bosses[b] === 'spared') },
  { id: 'absorb-all', group: 'Choices', name: 'All of Their Power', desc: 'Absorb all six legends in one journey.', icon: '覇', check: (s) => THRONES.every((b) => s.bosses[b] === 'absorbed') },
  // ---------------------------------------------------------------- Witty Alien (10)
  { id: 'ufo-1', group: 'Witty Alien', name: 'First Contact', desc: 'Win the first close encounter.', icon: '👽', check: (s) => (s.alien ?? 0) >= 1 },
  { id: 'ufo-2', group: 'Witty Alien', name: 'Jammed', desc: 'Win the second close encounter, without techniques.', icon: '📡', check: (s) => (s.alien ?? 0) >= 2 },
  { id: 'ufo-3', group: 'Witty Alien', name: 'Abducted Knights', desc: 'Win the third close encounter without your knights.', icon: '♞', check: (s) => (s.alien ?? 0) >= 3 },
  { id: 'mothership', group: 'Witty Alien', name: 'Above the Clouds', desc: 'Win chess on the mothership.', icon: '🛸', check: (s) => (s.alien ?? 0) >= 4 },
  { id: 'alien-drop', group: 'Witty Alien', name: 'Recalibrated', desc: 'Survive the Alien Gambit until Witty drops the 9999 bluff and matches your rating.', icon: '📉' },
  { id: 'ambush', group: 'Witty Alien', name: 'Not Again', desc: 'Beat Witty in one of his ambushes.', icon: '💥' },
  { id: 'orbit', group: 'Witty Alien', name: 'Shelf Empty', desc: 'Defeat Witty Alien in orbit.', icon: '🪐', check: (s) => !!s.wittyFate, secret: true },
  { id: 'checkers-win', group: 'Witty Alien', name: 'King Me', desc: 'Win the game of checkers on Planet Draughtonia.', icon: '⛀', secret: true },
  { id: 'redeemed', group: 'Witty Alien', name: 'Co-Streamer', desc: 'Redeem Witty Alien.', icon: '🤝', check: (s) => s.wittyFate === 'redeemed', secret: true },
  { id: 'caged', group: 'Witty Alien', name: 'Far Side of the Moon', desc: 'Seal Witty Alien away.', icon: '🔒', check: (s) => s.wittyFate === 'caged', secret: true },
  // ---------------------------------------------------------------- Passant (4)
  { id: 'meet-passant', group: 'Passant', name: 'A Ghost Pawn', desc: 'Meet Passant.', icon: 'e.p.', check: (s) => seen(s, 'passant-backstory') || seen(s, 'passant-first') || seen(s, 'passant-tutorial') },
  { id: 'passant-restored', group: 'Passant', name: 'The Sixty-Fifth Move', desc: "Restore all of Passant's power at the shrines.", icon: '✨', check: (s) => THRONES.every((b) => seen(s, `passant-${b}`)) },
  { id: 'en-passant', group: 'Passant', name: 'Holy Hell', desc: 'Capture en passant in a battle.', icon: '♙', check: (s) => seen(s, 'en_passant-player') },
  { id: 'holy-hell', group: 'Passant', name: 'Google It', desc: "Capture en passant after Passant breaks Mugnus's law.", icon: '⚡', secret: true },
  // ---------------------------------------------------------------- endings (6)
  ...ENDINGS.map((e): Trophy => ({ id: `ending-${e.id}`, group: 'Endings', name: `${e.title}: ${e.subtitle}`, desc: `Reach ending ${e.n}.`, icon: '🏁', check: () => seenEndings().includes(e.id), secret: true })),
  // ---------------------------------------------------------------- secrets (12)
  ...SECRETS.map((x): Trophy => ({ id: `secret-${x.id}`, group: 'Secrets', name: x.name, desc: x.hint, icon: '?', check: (s) => (s.secrets ?? []).includes(x.id) })),
  // ---------------------------------------------------------------- Colosseum (3)
  { id: 'arena-1', group: 'Colosseum', name: 'Gladiator', desc: 'Win your first Colosseum bout.', icon: '闘', check: (s) => (s.arenaRank ?? 0) >= 1 },
  { id: 'arena-4', group: 'Colosseum', name: 'Crowd Favourite', desc: 'Win four Colosseum bouts.', icon: '📣', check: (s) => (s.arenaRank ?? 0) >= 4 },
  { id: 'arena-8', group: 'Colosseum', name: 'Champion', desc: 'Beat all eight gladiators.', icon: '🏆', check: (s) => (s.arenaRank ?? 0) >= 8 },
  // ---------------------------------------------------------------- merchants (6)
  ...PEDDLERS.map((p): Trophy => ({ id: `merchant-${p.id}`, group: 'Merchants', name: p.name, desc: `Meet ${p.name}.`, icon: '⚖', check: (s) => seen(s, `peddler-${p.id}`) })),
  { id: 'buy-good', group: 'Merchants', name: 'Customer', desc: 'Buy something from a lore merchant.', icon: '🪙' },
  // ---------------------------------------------------------------- lore (5)
  ...FAMOUS_GAMES.map((g): Trophy => ({ id: `lore-${g.id}`, group: 'Lore', name: g.title, desc: 'Find the golden stone that remembers it.', icon: '♔', check: (s) => famousCleared(s, g.id) })),
  // ---------------------------------------------------------------- trials (2)
  { id: 'trial-1', group: 'Trials', name: "Knight's Leap", desc: 'Clear a Trial of the Knight.', icon: '♘', check: (s) => trialsCleared(s) >= 1 },
  { id: 'trial-all', group: 'Trials', name: 'Every Leap', desc: 'Clear every Trial of the Knight.', icon: '🐎', check: (s) => trialsCleared(s) >= getWorld().entities.filter((e) => e.kind === 'dungeon').length },
  // ---------------------------------------------------------------- rating (4)
  ...[1200, 1500, 1800, 2100].map((r): Trophy => ({ id: `rating-${r}`, group: 'Rating', name: `${r}`, desc: `Reach a peak rating of ${r}.`, icon: '📈', check: (s) => (s.peakRating ?? s.rating) >= r })),
  // ---------------------------------------------------------------- relics (3)
  { id: 'relics-5', group: 'Relics', name: 'Collector', desc: 'Own five relics.', icon: '◆', check: (s) => relicCount(s) >= 5 },
  { id: 'relics-15', group: 'Relics', name: 'Curator', desc: 'Own fifteen relics.', icon: '💎', check: (s) => relicCount(s) >= 15 },
  { id: 'relics-all', group: 'Relics', name: 'The Whole Museum', desc: 'Own every relic.', icon: '🏛', check: (s) => relicCount(s) >= RELICS.filter((r) => !r.crown).length },
  // ---------------------------------------------------------------- style (2)
  { id: 'equip', group: 'Style', name: 'Drip', desc: 'Equip a cosmetic in your Collection.', icon: '👕' },
  { id: 'cosmetics-10', group: 'Style', name: 'Wardrobe', desc: 'Unlock ten cosmetics.', icon: '🎨', check: (s) => COSMETICS.filter((c) => (c.rating ?? 0) > 0 || c.arena).filter((c) => isUnlocked(c, s.peakRating ?? s.rating, s.rewards)).length >= 10 },
  // ---------------------------------------------------------------- brilliancies (7)
  ...([
    ['queen_sac', 'Queen Sacrifice', 'Sacrifice your queen and make it work.'],
    ['smothered_mate', 'Smothered', 'Deliver a smothered mate.'],
    ['back_rank_mate', 'Luft', 'Mate on the back rank.'],
    ['royal_fork', 'Family Fork', 'Fork the king and queen with a knight.'],
    ['comeback', 'Never Resign', 'Come back from a lost position.'],
    ['greek_gift', 'The Greek Gift', 'Sacrifice a bishop on h7 (or h2).'],
    ['underpromotion', 'Humble Promotion', 'Promote to something other than a queen.'],
  ] as const).map(([m, name, desc]): Trophy => ({ id: `moment-${m}`, group: 'Brilliancies', name, desc, icon: '!!', check: (s) => seen(s, `${m}-player`) })),
  // ---------------------------------------------------------------- title screen easter eggs (9)
  { id: 'title-glitch', group: 'Title Screen', name: 'Glitch in the Matrix', desc: 'Something about that 1 in GAMB1T...', icon: '1', secret: true },
  { id: 'title-konami', group: 'Title Screen', name: 'Up Up Down Down', desc: 'A very old code still works here.', icon: '🎮', secret: true },
  { id: 'title-holyhell', group: 'Title Screen', name: 'New Response Just Dropped', desc: 'Type the words every chess forum knows.', icon: '⌨', secret: true },
  { id: 'title-bongcloud', group: 'Title Screen', name: 'Ke2', desc: 'Type the most disrespectful move.', icon: '☁', secret: true },
  { id: 'title-kanji', group: 'Title Screen', name: 'Kingdom of Sixty-Four', desc: 'Touch the old name of the realm.', icon: '六', secret: true },
  { id: 'title-trailer', group: 'Title Screen', name: 'Coming Soon to a Board Near You', desc: 'Watch the v1-beta trailer.', icon: '🎬' },
  { id: 'title-changelog', group: 'Title Screen', name: 'Patch Notes Enjoyer', desc: 'Read the changelog.', icon: '📜' },
  { id: 'title-github', group: 'Title Screen', name: 'Open Source', desc: 'Visit the GitHub repository.', icon: '🐙' },
  { id: 'title-zugzwang', group: 'Title Screen', name: 'Zugzwang', desc: 'Do absolutely nothing on the title screen for 64 seconds.', icon: '⏳', secret: true },
];

export const TROPHIES = T;
export const TROPHY_BY_ID: Record<string, Trophy> = Object.fromEntries(T.map((t) => [t.id, t]));

const KEY = 'gamb1t-trophies';

export function earnedTrophies(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}

function store(ids: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* private mode */
  }
}

let notify: ((t: Trophy, count: number) => void) | null = null;
export function onTrophy(fn: (t: Trophy, count: number) => void) {
  notify = fn;
}

/** Unlock one trophy by id (events). Returns true if it was new. */
export function unlockTrophy(id: string) {
  const t = TROPHY_BY_ID[id];
  if (!t) return false;
  const have = earnedTrophies();
  if (have.includes(id)) return false;
  have.push(id);
  store(have);
  notify?.(t, have.length);
  return true;
}

/** Re-check every trophy that can be read from a save. */
export function checkTrophies(s: AdventureState | null) {
  if (!s) return;
  const have = new Set(earnedTrophies());
  for (const t of T) {
    if (have.has(t.id) || !t.check) continue;
    let ok = false;
    try {
      ok = t.check(s);
    } catch {
      ok = false;
    }
    if (ok) unlockTrophy(t.id);
  }
}
