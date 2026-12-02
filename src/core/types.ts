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
  | { kind: 'restore'; count: number };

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
  opponentRating: number;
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
  /** portrait for non-legend opponents (guards, gladiators) */
  opponentPortrait?: import('../data/legends').PortraitSpec;
  /** accent colour for non-legend opponents */
  opponentColor?: string;
  /** real chess clock: seconds per side + increment per move */
  clock?: { base: number; inc: number };
}
