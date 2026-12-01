export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Side = 'w' | 'b';

export type Biome =
  | 'ocean'
  | 'coast'
  | 'beach'
  | 'plains'
  | 'grass'
  | 'forest'
  | 'hills'
  | 'mountain'
  | 'snow'
  | 'desert'
  | 'marsh'
  | 'tundra';

/** The battlefield type a region's chess battles are fought on. */
export type BattleTerrain = 'plains' | 'forest' | 'mountain' | 'marsh' | 'desert' | 'snow';

export interface Tile {
  col: number;
  row: number;
  biome: Biome;
  /** 0..1 elevation */
  h: number;
  /** owning region index, -1 if none (water) */
  region: number;
  river: boolean;
  poi?: string;
}

export interface WorldMap {
  w: number;
  h: number;
  tiles: Tile[];
}

export type BuildingId = 'infirmary' | 'academy' | 'watchtower' | 'forge' | 'market' | 'walls';

export interface Region {
  id: number;
  name: string;
  center: number;
  tiles: number[];
  owner: string | null; // faction id, null = free hold
  isCapital: boolean;
  /** Original capital of this faction id */
  capitalOf?: string;
  terrain: BattleTerrain;
  buildings: BuildingId[];
  /** Slots missing from the garrison (from sieges, raids, past battles). */
  garrisonMissing: string[];
  /** Strength (rating) of the local warden for free holds. */
  wardenRating: number;
  wardenName: string;
  /** Siege pressure accumulated against this region. */
  siege: number;
  /** Base income */
  wealth: number;
  /** turns until the region may be attacked again (truce after a battle) */
  truce: number;
}

export interface Troop {
  id: string;
  type: PieceType;
  /** Home square from White's perspective, e.g. 'g1'. */
  slot: string;
  rank: number; // 0 Recruit, 1 Veteran, 2 Elite, 3 Legend
  xp: number;
  /** turns until healed. 0 = healthy, -1 = dead/missing (needs recruiting) */
  injured: number;
  name: string;
}

export interface Army {
  id: string;
  faction: string;
  tile: number;
  troops: Troop[];
  moves: number;
  maxMoves: number;
  name: string;
  /** drills (puzzle training sessions) used this turn */
  drills: number;
}

export type Treaty = 'war' | 'peace' | 'alliance';

export interface Relation {
  respect: number; // -100..100
  grudge: number; // 0..100
  fear: number; // 0..100
  treaty: Treaty;
  treatyTurns: number;
}

export interface Faction {
  id: string;
  legendId: string;
  color: string;
  isPlayer: boolean;
  gold: number;
  insight: number;
  morale: number; // 0..100
  rating: number;
  ratingDev: number;
  relics: string[];
  alive: boolean;
  capital: number; // region id
  rel: Record<string, Relation>;
  met: boolean;
  duelsWon: string[];
  /** Personality knobs for strategic AI (copied from legend). */
  aggression: number;
}

export type PoiKind = 'ruin' | 'shrine' | 'vault' | 'master' | 'cache' | 'obelisk';

export interface Poi {
  id: string;
  tile: number;
  kind: PoiKind;
  name: string;
  solved: boolean;
  relic?: string;
  /** puzzle difficulty offset relative to player rating */
  difficulty: number;
}

export interface LogEntry {
  turn: number;
  text: string;
  kind: 'info' | 'battle' | 'diplo' | 'relic' | 'event' | 'warn';
}

export interface HeroState {
  tile: number;
  stamina: number;
  maxStamina: number;
}

export interface GameStats {
  battlesWon: number;
  battlesLost: number;
  battlesDrawn: number;
  puzzlesSolved: number;
  puzzlesFailed: number;
  sacrifices: number;
  cutscenesSeen: string[];
  regionsTaken: number;
}

export interface GameState {
  version: number;
  seed: number;
  turn: number;
  playerId: string;
  difficulty: string;
  map: WorldMap;
  regions: Region[];
  factions: Faction[];
  armies: Army[];
  pois: Poi[];
  /** fog: 0 unseen, 1 seen */
  explored: number[];
  flags: Record<string, number | boolean | string>;
  eventCooldowns: Record<string, number>;
  log: LogEntry[];
  nextId: number;
  hero: HeroState;
  stats: GameStats;
  rngState: number;
  victory?: { kind: string; winner: string };
  /** queue of things the UI must present: incoming battles, cutscenes, story events */
  pending: PendingItem[];
  /** factions the player has already seen a "first meeting" scene for */
  dialogueSeen: string[];
}

export interface BattleInfo {
  id: string;
  kind: 'conquest' | 'field' | 'defense' | 'duel' | 'vault';
  attacker: string;
  defender: string | null;
  attackerArmy: string;
  defenderArmy: string | null;
  region: number | null;
  tile: number;
  terrain: BattleTerrain;
  /** which color the player controls, null if AI vs AI */
  playerColor: Side | null;
  opponentRating: number;
  opponentName: string;
  opponentLegend: string | null;
  whiteMissing: string[];
  blackMissing: string[];
  seed: number;
  /** extra notes shown on the pre-battle screen */
  notes: string[];
}

export type PendingItem =
  | { kind: 'battle'; battle: BattleInfo }
  | { kind: 'cutscene'; id: string; ctx: Record<string, string> }
  | { kind: 'event'; eventId: string; data: Record<string, string | number> };

