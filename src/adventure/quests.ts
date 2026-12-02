import type { AdventureState } from './state';
import { getWorld, REGION_BY_ID, REGIONS, type WorldEntity } from './world';
import { LEGEND_BY_ID } from '../data/legends';
import { RELICS } from '../data/relics';
import { GLADIATORS, GUARDS, SIGHTINGS } from './story';
import { COSMETICS } from '../data/cosmetics';
import { SECRETS } from '../chess/secrets';
import { PEDDLERS } from './peddlers';
import { FAMOUS_GAMES } from './famous';
import { REALM_TWIST, TRIAL_TWISTS } from './trials';
import { TRAINING, trainingTarget } from './training';

/**
 * The quest log: every activity in the game, computed from the save. One place
 * to see how much there is to do, and to pin a goal to the compass.
 */

export interface QuestStep {
  text: string;
  done: boolean;
}

export interface Quest {
  id: string;
  group: 'Main' | 'Passant' | 'Side';
  title: string;
  hook: string;
  color: string;
  progress: [number, number];
  done: boolean;
  steps?: QuestStep[];
  /** where the next step happens (for tracking) */
  target?: { x: number; z: number; label: string };
  /** a legend's bio, shown when opened */
  bio?: string;
  icon: string;
}

const near = (s: AdventureState, ents: WorldEntity[]) => {
  let best: WorldEntity | undefined;
  let bd = Infinity;
  for (const e of ents) {
    const d = Math.hypot(e.x - s.hero.x, e.z - s.hero.z);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
};

export function computeQuests(s: AdventureState): Quest[] {
  const ents = getWorld().entities;
  const q: Quest[] = [];
  const thrones = REGIONS.filter((r) => r.boss && r.boss !== 'mugnus');
  const beaten = thrones.filter((r) => s.bosses[r.boss!]).length;

  // ---- main: one quest per throne
  for (const r of thrones) {
    const id = r.boss!;
    const L = LEGEND_BY_ID[id];
    const g = (s.guards ?? []).filter((x) => x.startsWith(id + ':')).length;
    const done = !!s.bosses[id];
    const nextGuard = ents.find((e) => e.kind === 'guard' && e.data.startsWith(id + ':') && !(s.guards ?? []).includes(e.data));
    const boss = ents.find((e) => e.kind === 'boss' && e.data === id)!;
    q.push({
      id: `throne-${id}`,
      group: 'Main',
      title: `Dethrone ${L.name}`,
      hook: `${r.name} · ${L.title}`,
      color: L.color,
      progress: [g + (done ? 1 : 0), 3],
      done,
      icon: r.kanji,
      bio: L.bio,
      steps: [
        { text: `Defeat ${GUARDS[id][0].name}, ${GUARDS[id][0].title}`, done: (s.guards ?? []).includes(GUARDS[id][0].id) },
        { text: `Defeat ${GUARDS[id][1].name}, ${GUARDS[id][1].title}`, done: (s.guards ?? []).includes(GUARDS[id][1].id) },
        { text: `Take the throne from ${L.name}${done ? ` (${s.bosses[id]})` : ''}`, done },
      ],
      target: done ? undefined : nextGuard ? { x: nextGuard.x, z: nextGuard.z, label: `Guard of ${L.name}` } : { x: boss.x, z: boss.z, label: `${L.name}'s throne` },
    });
  }
  const citadel = ents.find((e) => e.kind === 'boss' && e.data === 'mugnus')!;
  const mugnusGuards = (s.guards ?? []).filter((x) => x.startsWith('mugnus:')).length;
  q.push({
    id: 'citadel',
    group: 'Main',
    title: 'The Last Throne',
    hook: 'Gather six crown shards, break the barrier, and face King Mugnus.',
    color: LEGEND_BY_ID.mugnus.color,
    progress: [Math.min(6, s.shards.length) + mugnusGuards + (s.bosses.mugnus ? 1 : 0), 9],
    done: !!s.bosses.mugnus,
    icon: '王',
    bio: LEGEND_BY_ID.mugnus.bio,
    steps: [
      { text: `Gather the crown shards (${Math.min(6, s.shards.length)}/6)`, done: s.shards.length >= 6 },
      { text: 'Defeat the King\'s two guards', done: mugnusGuards >= 2 },
      { text: 'Dethrone King Mugnus', done: !!s.bosses.mugnus },
    ],
    target: s.shards.length >= 6 && !s.bosses.mugnus ? { x: citadel.x, z: citadel.z, label: 'The Citadel' } : undefined,
  });

  if (s.twist) {
    const beam = ents.find((e) => e.kind === 'ufo' && e.data === '3');
    q.push({
      id: 'orbit',
      group: 'Main',
      title: 'The Voice from the Sky',
      hook: s.wittyFate ? `Witty Alien was ${s.wittyFate}.` : 'Witty Alien was behind everything, and he stole the Crown. Chase him into orbit.',
      color: '#7ddc6b',
      progress: [1 + (s.wittyFate ? 1 : 0), 2],
      done: !!s.wittyFate,
      icon: '星',
      steps: [
        { text: 'Learn who really shattered the Crown', done: true },
        { text: 'Follow the beam into orbit and defeat Witty Alien', done: !!s.wittyFate },
      ],
      target: !s.wittyFate && beam ? { x: beam.x, z: beam.z, label: 'The orbital beam' } : undefined,
    });
  }

  // ---- Passant's story
  const seen = (k: string) => s.cutscenesSeen.includes(k);
  const restored = thrones.filter((r) => seen(`passant-${r.boss}`)).length;
  const lastShrine = ents.find((e) => e.id === s.lastShrine);
  q.push({
    id: 'passant',
    group: 'Passant',
    title: 'The Sixty-Fifth Move',
    hook: 'A ghost pawn haunts the shrines. The Seven banned him. Bring him back.',
    color: '#2bd9ff',
    progress: [(seen('passant-backstory') || seen('passant-first') ? 1 : 0) + restored + (seen('passant-reveal') ? 1 : 0) + (s.bosses.mugnus ? 1 : 0), 9],
    done: !!s.bosses.mugnus,
    icon: 'e.p.',
    steps: [
      { text: 'Meet Passant (rest at a shrine, or fall in battle)', done: seen('passant-backstory') || seen('passant-first') },
      { text: `Restore his power: rest after each throne falls (${restored}/6)`, done: restored >= 6 },
      { text: 'Learn the secret of the sixty-fifth move', done: seen('passant-reveal') },
      { text: 'Make en passant legal again', done: !!s.bosses.mugnus },
    ],
    target: beaten > restored && lastShrine ? { x: lastShrine.x, z: lastShrine.z, label: 'Rest at a shrine' } : undefined,
  });

  // ---- side quests
  const alien = s.alien ?? 0;
  const ufo = ents.find((e) => e.kind === 'ufo' && e.data === String(alien));
  q.push({
    id: 'alien',
    group: 'Side',
    title: 'Close Encounters',
    hook: beaten === 0 ? 'Dethrone your first legend, then watch the skies...' : 'Strange green lights have been seen over the realm.',
    color: '#7ddc6b',
    progress: [alien, 4],
    done: alien >= 4,
    icon: '👽',
    steps: [...SIGHTINGS.map((x, i) => ({ text: x.title, done: alien > i })), { text: 'Chess on the mothership', done: alien >= 4 }],
    target: beaten >= 1 && ufo && alien < 4 ? { x: ufo.x, z: ufo.z, label: alien === 3 ? 'The mothership' : 'Strange lights' } : undefined,
  });
  const col = ents.find((e) => e.kind === 'colosseum');
  const rank = s.arenaRank ?? 0;
  q.push({
    id: 'colosseum',
    group: 'Side',
    title: 'The Colosseum',
    hook: rank >= GLADIATORS.length ? 'You are the Champion.' : `Next bout: ${GLADIATORS[rank].name}, ${GLADIATORS[rank].title}`,
    color: '#ffd166',
    progress: [rank, GLADIATORS.length],
    done: rank >= GLADIATORS.length,
    icon: '闘',
    steps: GLADIATORS.map((g, i) => ({ text: `${g.name}: ${g.title}`, done: rank > i })),
    target: col && rank < GLADIATORS.length ? { x: col.x, z: col.z, label: 'The Colosseum' } : undefined,
  });
  const wanderers = ents.filter((e) => e.kind === 'wanderer');
  const wLeft = wanderers.filter((e) => !s.cleared.includes(e.id));
  const wNext = near(s, wLeft);
  q.push({
    id: 'wanderers',
    group: 'Side',
    title: 'Wandering Legends',
    hook: 'Five rival legends roam the realm. Each wants something you carry. Beat them and take their relics.',
    color: '#c77dff',
    progress: [wanderers.length - wLeft.length, wanderers.length],
    done: wLeft.length === 0,
    icon: '旅',
    steps: wanderers.map((e) => ({ text: `${LEGEND_BY_ID[e.data].name} (${REGION_BY_ID[e.region].name})`, done: s.cleared.includes(e.id) })),
    target: wNext ? { x: wNext.x, z: wNext.z, label: LEGEND_BY_ID[wNext.data].name } : undefined,
  });
  const trials = ents.filter((e) => e.kind === 'dungeon');
  const tLeft = trials.filter((e) => !s.cleared.includes(e.id));
  const tNext = near(s, tLeft);
  q.push({
    id: 'trials',
    group: 'Side',
    title: 'Trials of the Knight',
    hook: 'Floating sanctums where you can only move like a knight. Each realm bends the rules its own way.',
    color: '#9ad1ff',
    progress: [trials.length - tLeft.length, trials.length],
    done: tLeft.length === 0,
    icon: '♞',
    steps: trials.map((e) => {
      const tw = TRIAL_TWISTS[REALM_TWIST[e.region] ?? 'classic'];
      return { text: `${REGION_BY_ID[e.region].name}: ${tw.name}. ${tw.rule}`, done: s.cleared.includes(e.id) };
    }),
    target: tNext ? { x: tNext.x, z: tNext.z, label: 'A Trial' } : undefined,
  });
  const relicsTotal = RELICS.filter((r) => !r.crown).length;
  const relicChests = ents.filter((e) => e.kind === 'chest' && e.data === 'relic' && !s.cleared.includes(e.id));
  const rNext = near(s, relicChests);
  const relicCount = s.relics.filter((id) => !RELICS.find((r) => r.id === id)?.crown).length;
  q.push({
    id: 'relics',
    group: 'Side',
    title: 'Relic Hunter',
    hook: 'Relics hide in chests, trials and the hands of wandering legends.',
    color: '#e9c46a',
    progress: [relicCount, relicsTotal],
    done: relicCount >= relicsTotal,
    icon: '◆',
    target: rNext ? { x: rNext.x, z: rNext.z, label: 'A relic chest' } : undefined,
  });
  const met = PEDDLERS.filter((p) => s.cutscenesSeen.includes(`peddler-${p.id}`));
  const pNext = near(s, ents.filter((e) => e.kind === 'peddler' && !met.some((p) => p.id === e.data)));
  q.push({
    id: 'peddlers',
    group: 'Side',
    title: 'Legends of the Lore',
    hook: 'Five creatures of chess history roam the realm as merchants, each selling something nobody else does.',
    color: '#d4a373',
    progress: [met.length, PEDDLERS.length],
    done: met.length >= PEDDLERS.length,
    icon: '⚖',
    steps: PEDDLERS.map((p) => ({ text: met.includes(p) ? `${p.name}: ${p.title}` : `??? (somewhere in ${REGION_BY_ID[p.region].name})`, done: met.includes(p) })),
    target: pNext ? { x: pNext.x, z: pNext.z, label: 'A wandering merchant' } : undefined,
  });
  const echoes = ents.filter((e) => e.kind === 'lore' && e.data.startsWith('famous-'));
  const eLeft = echoes.filter((e) => !s.cleared.includes(e.id));
  const eNext = near(s, eLeft);
  q.push({
    id: 'echoes',
    group: 'Side',
    title: 'Echoes of Immortal Games',
    hook: 'Five golden stones remember the most famous games ever played.',
    color: '#e9c46a',
    progress: [echoes.length - eLeft.length, echoes.length],
    done: eLeft.length === 0,
    icon: '♔',
    steps: FAMOUS_GAMES.map((g) => {
      const e = echoes.find((x) => x.data === `famous-${g.id}`);
      const done = !!e && s.cleared.includes(e.id);
      return { text: done ? `${g.title} (${g.where})` : `??? (a golden stone in ${REGION_BY_ID[g.region].name})`, done };
    }),
    target: eNext ? { x: eNext.x, z: eNext.z, label: 'A golden lore stone' } : undefined,
  });
  const found = s.secrets ?? [];
  q.push({
    id: 'secrets',
    group: 'Side',
    title: 'Secrets of the Sixty-Four',
    hook: 'Famous traps, memes and legends of chess history. Play them on the board to find them.',
    color: '#ff70a6',
    progress: [found.length, SECRETS.length],
    done: found.length >= SECRETS.length,
    icon: '?',
    steps: SECRETS.map((x) => (found.includes(x.id) ? { text: `${x.name}: ${x.what}`, done: true } : { text: `??? (${x.hint})`, done: false })),
  });
  const peak = s.peakRating ?? s.rating;
  const nextUnlock = COSMETICS.filter((c) => !c.arena && (c.rating ?? 0) > peak).sort((a, b) => (a.rating ?? 0) - (b.rating ?? 0))[0];
  q.push({
    id: 'ladder',
    group: 'Side',
    title: 'Climb the Ladder',
    hook: nextUnlock ? `Reach ${nextUnlock.rating} rating to unlock ${nextUnlock.name}.` : 'Every rating reward unlocked. Legendary.',
    color: '#06d6a0',
    progress: nextUnlock ? [peak, nextUnlock.rating!] : [1, 1],
    done: !nextUnlock,
    icon: '↑',
  });
  return q;
}

/** The tracked quest's next target, if any. */
export function trackedTarget(s: AdventureState) {
  const tr = trainingTarget(s);
  if (tr) return { ...tr, title: `Training: ${TRAINING[s.training!].title}`, color: '#2bd9ff' };
  if (!s.tracked) return null;
  const q = computeQuests(s).find((x) => x.id === s.tracked);
  if (!q || q.done || !q.target) return null;
  return { ...q.target, title: q.title, color: q.color };
}
