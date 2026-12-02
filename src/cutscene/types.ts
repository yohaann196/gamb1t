import type { PortraitSpec } from '../data/legends';
import type { Expression } from './portrait/portrait';
import type { PieceType } from '../core/types';

export type PanelBg = 'speed' | 'radial' | 'tone' | 'flame' | 'sparkle' | 'dark' | 'sky' | 'storm' | 'gold' | 'blood' | 'ice' | 'board' | 'aura' | 'void' | 'sunset' | 'sakura' | 'forest' | 'snowfield' | 'lava' | 'dunes' | 'swamp' | 'throne';

export type Particles = 'petals' | 'embers' | 'snow' | 'sparkles' | 'ash' | 'rain' | 'leaves' | 'motes' | 'shards';

export type Transition = 'cut' | 'wipe' | 'iris' | 'ink' | 'shatter' | 'flash' | 'slide';

export interface Panel {
  portrait?: PortraitSpec;
  expr?: Expression;
  crop?: 'bust' | 'face' | 'eyes' | 'mouth';
  flip?: boolean;
  bg?: PanelBg;
  bgColor?: string;
  /** speech bubble text */
  text?: string;
  speaker?: string;
  /** huge onomatopoeia / kanji */
  sfx?: string;
  /** draw a chess piece illustration instead of a portrait */
  piece?: PieceType;
  pieceColor?: 'w' | 'b';
  /** relic icon / gem */
  relicColor?: string;
  caption?: string;
  /** animate the mouth while the bubble shows */
  talk?: boolean;
  aura?: string;
  glow?: string;
}

interface ShotBase {
  /** stream chat messages scrolling over the shot ("user: message") */
  chat?: string[];
  transition?: Transition;
  particles?: Particles;
  /** colour used by particles / aura / slash */
  tint?: string;
}

export interface Actor2 {
  portrait: PortraitSpec;
  name: string;
  color: string;
  expr?: Expression;
}

export type Shot = ShotBase &
  (
    | { type: 'title'; text: string; sub?: string; color?: string; bg?: PanelBg; duration: number; actor?: Actor2 }
    | { type: 'panels'; layout: 'single' | 'split' | 'triple' | 'diagonal' | 'stack' | 'quad'; panels: Panel[]; duration: number; shake?: number }
    | { type: 'impact'; text?: string; sub?: string; duration: number }
    | { type: 'dialogue'; speaker: string; portrait: PortraitSpec; expr?: Expression; text: string; side?: 'left' | 'right'; bg?: PanelBg; duration?: number; other?: { portrait: PortraitSpec; expr?: Expression } }
    | { type: 'flash'; color?: string; duration: number }
    | { type: 'board'; focus?: string; mode: 'orbit' | 'dolly' | 'low' | 'top'; duration: number; slowmo?: number; caption?: string }
    /** live 3D shot of the open world: the camera orbits a character in place (bosses on their thrones) */
    | { type: 'world'; focus: string; move?: 'orbit' | 'push' | 'rise'; duration: number; text?: string; speaker?: string; color?: string }
    /** cinematic close-up of one character with camera move, talking mouth, aura */
    | { type: 'closeup'; actor: Actor2; crop?: 'bust' | 'face' | 'eyes'; move?: 'push' | 'pull' | 'panUp' | 'panDown' | 'drift'; bg?: PanelBg; text?: string; aura?: string; glow?: string; duration: number; shake?: number; flip?: boolean }
    /** black silhouette with glowing eyes on a radiant background */
    | { type: 'silhouette'; actor: Actor2; text?: string; sub?: string; duration: number }
    /** two fighters rush in from both sides and collide */
    | { type: 'clash'; left: Actor2; right: Actor2; text?: string; duration: number }
    /** a katana slash splits the screen */
    | { type: 'slash'; text?: string; sub?: string; duration: number }
    /** huge shout, letters slam in one by one */
    | { type: 'shout'; text: string; sub?: string; actor?: Actor2; bg?: PanelBg; duration: number }
    /** sepia memory panel */
    | { type: 'flashback'; text: string; actor?: Actor2; piece?: PieceType; duration: number }
    /** establishing shot of a place */
    | { type: 'scene'; bg: PanelBg; title?: string; caption?: string; piece?: PieceType; pieceColor?: 'w' | 'b'; duration: number }
    /** a row of characters revealed one by one (rosters, epilogues) */
    | { type: 'lineup'; actors: Actor2[]; title?: string; caption?: string; silhouette?: boolean; duration: number }
  );

export interface CutsceneScript {
  id: string;
  shots: Shot[];
  /** accent colour for speed lines / ui */
  accent?: string;
  onEnd?: () => void;
}
