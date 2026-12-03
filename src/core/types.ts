export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Side = 'w' | 'b';

/** The battlefield type a fight is staged on (also drives chess rule modifiers). */
export type BattleTerrain = 'plains' | 'forest' | 'mountain' | 'marsh' | 'desert' | 'snow';

export interface Troop {
  id: string;
  type: PieceType;
  /** Home square from White's perspective, e.g. 'g1'. */
  slot: string;
  rank: number; // 0 Recruit, 1 Veteran, 2 Elite, 3 Legend
  xp: number;
  /** fights until healed. 0 = healthy, -1 = fallen (needs a shrine to revive) */
  injured: number;
  name: string;
}

/** The hero's retinue: 16 pieces that fight with you. */
export interface Army {
  id: string;
  troops: Troop[];
  name: string;
}

/** A boss phase effect that bends the rules mid-battle. */
export type PhaseEffect =
  | { kind: 'reinforce'; piece: PieceType; count: number }
  | { kind: 'darkness' }
  | { kind: 'clock'; seconds: number }
  | { kind: 'fury'; moves: number }
  | { kind: 'freeze'; count: number; turns: number }
  | { kind: 'restore'; count: number }
  /** your clock runs this many times faster (until the next phase) */
  | { kind: 'drain'; factor: number }
  /** take seconds from your clock */
  | { kind: 'steal'; seconds: number }
  /** their clock is not charged for their next N moves */
  | { kind: 'stopClock'; moves: number }
  /** you lose your increment (until the next phase) */
  | { kind: 'noIncrement' }
  /** they gain extra increment (until the next phase) */
  | { kind: 'bonusInc'; seconds: number }
  /** you may not capture en passant (until the next phase) */
  | { kind: 'noEnPassant' };

export interface BossPhase {
  name: string;
  /** trigger when the boss's material drops to this fraction of its start (1 = immediately) */
  atMaterial: number;
  effects: PhaseEffect[];
  line: string;
  sky?: string;
}

export interface BattleInfo {
  id: string;
  kind: 'boss' | 'elite' | 'duel' | 'final';
  terrain: BattleTerrain;
  /** which colour the player controls */
  playerColor: Side;
  /** start from this position instead of the initial one (special-event moments) */
  startFen?: string;
  /** a throne guard: slow to resign */
  guard?: boolean;
  opponentRating: number;
  /** special events: who you play as (defaults to Levy) */
  playerName?: string;
  playerPortrait?: import('../data/legends').PortraitSpec;
  playerColorHex?: string;
  /** the rating used for Elo and strength when the displayed one is a bluff (Witty's 9999) */
  ratedAs?: number;
  opponentName: string;
  opponentLegend: string | null;
  whiteMissing: string[];
  blackMissing: string[];
  seed: number;
  notes: string[];
  phases: BossPhase[];
  /** what this fight is attached to in the world (boss id, enemy id, legend id) */
  ref: string;
  skyPreset?: string;
  /** standard format (see chess/formats.ts) */
  format?: import('../chess/formats').FormatId;
  /** name and description of the opening phase (phase I) */
  phaseOne?: { name: string; desc: string };
  /** portrait for non-legend opponents (guards, gladiators) */
  opponentPortrait?: import('../data/legends').PortraitSpec;
  /** accent colour for non-legend opponents */
  opponentColor?: string;
  /** real chess clock: seconds per side + increment per move */
  clock?: { base: number; inc: number };
}
