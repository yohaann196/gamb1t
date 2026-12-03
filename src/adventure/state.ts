import { DEFAULT_COSMETICS, type CosmeticSlot } from '../data/cosmetics';
import type { Army, BossPhase, PieceType } from '../core/types';
import { Rng } from '../core/rng';
import { makeTroops } from '../army/troops';
import type { PortraitSpec, Legend } from '../data/legends';
import { START_POS, type BiomeId } from './world';

export const SAVE_VERSION = 6;

/** The hero: a lone challenger out to dethrone the seven crowned legends. */
export const HERO: Pick<Legend, 'name' | 'title' | 'portrait' | 'lines' | 'color'> & { short: string } = {
  name: 'Levy "GothamChess" Rozzman',
  short: 'GothamChess',
  title: 'Slayer of Grandmasters',
  color: '#ff4d6d',
  portrait: { skin: '#f1d0b5', hair: '#2a1d17', hairStyle: 'swept', eyes: '#3d2b1f', eyeShape: 'sharp', accessory: 'none', outfit: '#2c2c44', trim: '#ff4d6d', age: 'adult', facialHair: 'stubble' } as PortraitSpec,
  lines: {
    greet: ['Ladies and gentlemen, we have a game.', 'You are a legend. I am here to change that.'],
    taunt: ['That move? Oh no. Oh no no no.', 'And the position... is collapsing.'],
    win: ['And THAT is how you dethrone a legend.', 'Checkmate. Absolutely incredible.'],
    lose: ['Okay. Okay. We go again.', 'That was... educational. Rematch.'],
    sacrifice: ['THE ROOK! IT IS GONE! AND IT IS BRILLIANT!', 'Take it. I dare you. Take the rook.', 'Ladies and gentlemen, the queen... is sacrificed!'],
    ally: ['Welcome to the team.'],
  },
};

export interface Technique {
  id: string;
  name: string;
  kanji: string;
  desc: string;
  ki: number;
  /** boss that grants it, or 'start' */
  source: string;
}

export const TECHNIQUES: Technique[] = [
  { id: 'oracle', name: "Oracle's Eye", kanji: '眼', desc: 'Reveal the strongest move.', ki: 30, source: 'start' },
  { id: 'threat', name: 'Threat Sight', kanji: '察', desc: "See your opponent's most dangerous idea.", ki: 20, source: 'nakamora' },
  { id: 'phantom', name: 'Phantom Step', kanji: '幻', desc: 'Swap two of your own pieces (not the king).', ki: 60, source: 'tahl' },
  { id: 'rally', name: 'Eternal Rally', kanji: '戻', desc: 'Take back your last move and the reply.', ki: 50, source: 'fyscher' },
  { id: 'timestop', name: 'Iron Initiative', kanji: '時', desc: 'Stop time: make two moves in a row (no captures of the king).', ki: 100, source: 'kasparoth' },
  { id: 'freeze', name: 'Constriction', kanji: '縛', desc: 'Bind an enemy piece. It cannot move for 3 turns.', ki: 40, source: 'karpoff' },
  { id: 'summon', name: 'Lightning Levy', kanji: '雷', desc: 'Summon a pawn onto an empty square of your third rank.', ki: 70, source: 'anandar' },
];
export const TECH_BY_ID = Object.fromEntries(TECHNIQUES.map((t) => [t.id, t])) as Record<string, Technique>;

/** Boss phase scripts: how each crowned legend bends the rules as the fight turns. */
export const BOSS_PHASES: Record<string, BossPhase[]> = {
  nakamora: [
    { name: 'Bullet Mode', atMaterial: 0.7, effects: [{ kind: 'drain', factor: 2 }], line: 'Chat, it is BULLET time. Your clock just got twice as fast. Mine did not.', sky: 'blood' },
    { name: 'Premove Frenzy', atMaterial: 0.4, effects: [{ kind: 'fury', moves: 1 }, { kind: 'drain', factor: 2.5 }], line: 'I already premoved this. Watch me move twice!' },
  ],
  tahl: [
    { name: 'The Dark Forest', atMaterial: 0.7, effects: [{ kind: 'darkness' }], line: 'Come, my friend. Into the forest, where you cannot see.', sky: 'night' },
    { name: "Magician's Return", atMaterial: 0.4, effects: [{ kind: 'restore', count: 1 }, { kind: 'reinforce', piece: 'n', count: 1 }, { kind: 'darkness' }], line: 'Sacrificed pieces return from the dark!' },
  ],
  fyscher: [
    { name: 'Best by Test', atMaterial: 0.7, effects: [{ kind: 'freeze', count: 2, turns: 3 }, { kind: 'stopClock', moves: 3 }], line: 'Your pieces are frozen. My clock is frozen. Like the snow. Like your plan.', sky: 'snow' },
    { name: 'The Lone Prodigy', atMaterial: 0.4, effects: [{ kind: 'restore', count: 2 }, { kind: 'bonusInc', seconds: 5 }], line: "I don't need help. I never needed help. I need TIME, and I have it." },
  ],
  kasparoth: [
    { name: 'Iron Initiative', atMaterial: 0.7, effects: [{ kind: 'fury', moves: 1 }, { kind: 'steal', seconds: 20 }], line: 'The initiative is MINE. Your time is mine. Two moves. Now!', sky: 'blood' },
    { name: 'The Beast Unleashed', atMaterial: 0.4, effects: [{ kind: 'reinforce', piece: 'p', count: 2 }, { kind: 'steal', seconds: 20 }], line: 'You will remember this game. I will take every second you have!' },
  ],
  karpoff: [
    { name: 'Constriction', atMaterial: 0.7, effects: [{ kind: 'freeze', count: 2, turns: 4 }], line: 'Slowly. Your pieces have nowhere to go.', sky: 'storm' },
    { name: 'The Boa Tightens', atMaterial: 0.4, effects: [{ kind: 'reinforce', piece: 'p', count: 3 }, { kind: 'noIncrement' }], line: 'Every move, a little less air. And no more time.' },
  ],
  anandar: [
    { name: 'Lightning Tiger', atMaterial: 0.7, effects: [{ kind: 'bonusInc', seconds: 5 }, { kind: 'fury', moves: 1 }], line: 'Quick now. Quicker! The Tiger gains time with every strike.', sky: 'blood' },
    { name: 'Five Crowns', atMaterial: 0.4, effects: [{ kind: 'restore', count: 1 }, { kind: 'reinforce', piece: 'b', count: 1 }, { kind: 'steal', seconds: 15 }], line: 'I have worn five crowns. I will not lose the sixth.' },
  ],
  mugnus: [
    { name: 'Eternal Winter', atMaterial: 0.75, effects: [{ kind: 'freeze', count: 2, turns: 4 }, { kind: 'darkness' }], line: "Let's play. I have all night. You have less.", sky: 'snow' },
    { name: 'The Grind', atMaterial: 0.55, effects: [{ kind: 'restore', count: 2 }, { kind: 'noIncrement' }], line: 'Equal? Only on paper. Your increment is gone. Now the real game begins.', sky: 'storm' },
    { name: 'King of Sixty-Four', atMaterial: 0.35, effects: [{ kind: 'fury', moves: 1 }, { kind: 'reinforce', piece: 'q', count: 1 }, { kind: 'drain', factor: 1.5 }], line: 'I am the King. The board itself obeys me!', sky: 'blood' },
    { name: 'En Passant Is Illegal', atMaterial: 0.15, effects: [{ kind: 'noEnPassant' }, { kind: 'fury', moves: 1 }, { kind: 'drain', factor: 2 }], line: 'In my kingdom, en passant is ILLEGAL. It always was. It always will be.', sky: 'night' },
  ],
};

/** Phase I of each boss: how they open, before any ability fires. */
export const PHASE_ONE: Record<string, { name: string; desc: string }> = {
  nakamora: { name: 'Speed Demon', desc: 'Plays instantly. At 70% of his army, Bullet Mode doubles the speed of your clock.' },
  tahl: { name: 'Into the Forest', desc: 'Loves sacrifices. At 70% he turns out the lights: you only see what your pieces reach.' },
  fyscher: { name: 'The Prepared Mind', desc: 'Deep preparation. At 70% he freezes two of your pieces and his own clock.' },
  kasparoth: { name: 'The Beast Awakens', desc: 'Pure aggression. At 70% he moves twice and steals 20 seconds from you.' },
  karpoff: { name: 'The Squeeze', desc: 'Slow and suffocating. At 70% he binds your pieces; at 40% he takes away your increment.' },
  anandar: { name: 'Gentle Tiger', desc: 'Polite and lightning fast. At 70% he gains +5 seconds after every move.' },
  mugnus: { name: 'The King Sits', desc: 'Five phases. Winter, the Grind, the King, and a final rule he will not tell you about.' },
};

/** Base rating offsets for each boss relative to the player's starting rating. */
/** No boss is 'the first one': every throne starts equal and grows with each throne you take. */
/** How far above your current rating King Mugnus can ever be. */
export const MUGNUS_CAP = 250;

export const BOSS_OFFSET: Record<string, number> = { nakamora: 120, tahl: 120, fyscher: 120, kasparoth: 120, karpoff: 120, anandar: 120, mugnus: 320 };

export interface AdventureState {
  version: number;
  seed: number;
  difficulty: string;
  rating: number;
  startRating: number;
  hero: { x: number; z: number; yaw: number; hp: number; maxHp: number; ki: number };
  gold: number;
  insight: number;
  elixirs: number;
  retinue: Army;
  techniques: string[];
  equipped: string[];
  relics: string[];
  shards: string[];
  bosses: Record<string, 'spared' | 'absorbed'>;
  shrines: string[];
  lastShrine: string;
  /** defeated enemies (respawn when resting) */
  defeated: string[];
  /** permanently cleared: dungeons, elites, chests, lore, wanderers */
  cleared: string[];
  visited: BiomeId[];
  seenPuzzles: string[];
  cutscenesSeen: string[];
  stats: { fights: number; wins: number; losses: number; puzzles: number; sacrifices: number; deaths: number; playMinutes: number };
  ending?: string;
  /** throne guards beaten, e.g. 'tahl:0' */
  guards: string[];
  /** gladiators beaten in the Colosseum (ladder position) */
  arenaRank: number;
  /** best rating ever reached (cosmetics never re-lock) */
  peakRating: number;
  /** cosmetics earned in the Colosseum */
  rewards: string[];
  /** equipped cosmetics by slot */
  cosmetics: Record<CosmeticSlot, string>;
  /** Witty Alien questline: sightings won (0-3), 4 = mothership beaten, he's your companion */
  alien: number;
  /** training ground step (index into TRAINING); undefined or -1 when finished or skipped */
  training?: number;
  /** the post-Mugnus twist has happened (Witty Alien stole the Crown) */
  twist?: boolean;
  /** how the true final battle ended for Witty */
  wittyFate?: 'redeemed' | 'caged';
  /** random Witty ambushes fought */
  ambushes?: number;
  /** quest pinned to the HUD tracker */
  tracked?: string;
  /** consumable goods bought from the wandering merchants */
  items: Record<string, number>;
  /** chess secrets and easter eggs discovered (see chess/secrets.ts) */
  secrets: string[];
  /** hidden Lost Pawns collected in the open world (ids) */
  lostPawns?: string[];
}

export function newAdventure(opt: { rating: number; difficulty: string; seed?: number }): AdventureState {
  const seed = opt.seed ?? Math.floor(Math.random() * 1e9);
  const rng = new Rng(seed);
  return {
    version: SAVE_VERSION,
    seed,
    difficulty: opt.difficulty,
    rating: opt.rating,
    startRating: opt.rating,
    hero: { x: START_POS[0], z: START_POS[1], yaw: Math.PI, hp: 100, maxHp: 100, ki: 40 },
    gold: 60,
    insight: 15,
    elixirs: 2,
    retinue: { id: 'retinue', name: 'The Gotham Guard', troops: makeTroops(rng, 'g', 0) },
    techniques: ['oracle'],
    equipped: ['oracle'],
    relics: ['gotham_rook'],
    shards: [],
    bosses: {},
    shrines: [],
    lastShrine: '',
    defeated: [],
    cleared: [],
    visited: [],
    seenPuzzles: [],
    cutscenesSeen: [],
    stats: { fights: 0, wins: 0, losses: 0, puzzles: 0, sacrifices: 0, deaths: 0, playMinutes: 0 },
    guards: [],
    arenaRank: 0,
    peakRating: opt.rating,
    rewards: [],
    cosmetics: { ...DEFAULT_COSMETICS },
    alien: 0,
    items: {},
    secrets: [],
    lostPawns: [],
  };
}

/** Bring an older save up to date (fills new fields instead of discarding it). */
export function migrateAdventure(raw: any): AdventureState | null {
  if (!raw || typeof raw !== 'object' || typeof raw.version !== 'number') return null;
  if (raw.version < 5 || raw.version > SAVE_VERSION) return null;
  const s = raw as AdventureState;
  s.guards ??= [];
  s.lostPawns ??= [];
  if (!s.relics.includes('gotham_rook')) s.relics.unshift('gotham_rook');
  s.arenaRank ??= 0;
  s.peakRating ??= Math.max(s.rating ?? 0, s.startRating ?? 0);
  s.rewards ??= [];
  s.cosmetics = { ...DEFAULT_COSMETICS, ...(s.cosmetics ?? {}) };
  s.alien ??= 0;
  s.items ??= {};
  s.secrets ??= [];
  // injuries were removed from the game: everyone is back on their feet
  for (const t of s.retinue?.troops ?? []) t.injured = 0;
  s.version = SAVE_VERSION;
  return s;
}

export const DIFFICULTIES = [
  { id: 'squire', name: 'Squire', rating: 600, desc: 'New to the board. Forgiving foes, generous Energy.' },
  { id: 'knight', name: 'Knight', rating: 1000, desc: 'You know the rules and a few tricks.' },
  { id: 'lord', name: 'Lord', rating: 1400, desc: 'Club player. The legends will test you.' },
  { id: 'grandmaster', name: 'Grandmaster', rating: 1900, desc: 'Serious opposition. Bosses do not forgive.' },
  { id: 'legend', name: 'Legend', rating: 2400, desc: 'For the immortals.' },
] as const;

export function eloExpected(a: number, b: number) {
  return 1 / (1 + Math.pow(10, (b - a) / 400));
}

export function updateRating(s: AdventureState, opp: number, score: number, k = 24) {
  const d = Math.round(k * (score - eloExpected(s.rating, opp)));
  s.rating = Math.max(100, s.rating + d);
  s.peakRating = Math.max(s.peakRating ?? s.rating, s.rating);
  return d;
}

/** Rating of a boss given progress so far (later bosses are tougher). */
export function bossRating(s: AdventureState, legendId: string) {
  const beaten = Object.keys(s.bosses).length;
  const r = Math.max(300, s.startRating + (BOSS_OFFSET[legendId] ?? 100) + beaten * 45 + Math.max(0, s.rating - s.startRating) * 0.5);
  // the King is a clear step up, never a wall: at most MUGNUS_CAP above you
  return legendId === 'mugnus' ? Math.min(r, s.rating + MUGNUS_CAP) : r;
}

export function techCost(s: AdventureState, id: string) {
  const t = TECH_BY_ID[id];
  const absorbed = s.bosses[t.source] === 'absorbed';
  return Math.round(t.ki * (absorbed ? 0.7 : 1));
}

export const PIECE_ENEMY: Record<string, { name: string; title: string; ratingOffset: number; gold: number; piece: PieceType }> = {
  p: { name: 'Pawn Footsoldier', title: '"The Seven pay me to break your fingers."', ratingOffset: -250, gold: 8, piece: 'p' },
  n: { name: 'Knight Rider', title: '"Look left. Wrong. I am already behind you."', ratingOffset: -100, gold: 14, piece: 'n' },
  b: { name: 'Bishop Zealot', title: '"The long diagonal ends at your throat."', ratingOffset: -60, gold: 14, piece: 'b' },
  r: { name: 'Rook Golem', title: 'Elite: "I flatten clubs. I will flatten you."', ratingOffset: -150, gold: 40, piece: 'r' },
  q: { name: 'Queen Witch', title: 'Elite: "Every line is mine. Every escape is closed."', ratingOffset: -80, gold: 55, piece: 'q' },
};
