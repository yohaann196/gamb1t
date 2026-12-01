import type { PortraitSpec } from '../data/legends';
import type { Expression } from './portrait/portrait';
import type { PieceType } from '../core/types';

export type PanelBg = 'speed' | 'radial' | 'tone' | 'flame' | 'sparkle' | 'dark' | 'sky' | 'storm' | 'gold' | 'blood' | 'ice' | 'board';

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
}

export type Shot =
  | { type: 'title'; text: string; sub?: string; color?: string; bg?: PanelBg; duration: number }
  | { type: 'panels'; layout: 'single' | 'split' | 'triple' | 'diagonal' | 'stack'; panels: Panel[]; duration: number; shake?: number }
  | { type: 'impact'; text?: string; sub?: string; duration: number }
  | { type: 'dialogue'; speaker: string; portrait: PortraitSpec; expr?: Expression; text: string; side?: 'left' | 'right'; bg?: PanelBg; duration?: number }
  | { type: 'flash'; color?: string; duration: number }
  | { type: 'board'; focus?: string; mode: 'orbit' | 'dolly' | 'low' | 'top'; duration: number; slowmo?: number; caption?: string };

export interface CutsceneScript {
  id: string;
  shots: Shot[];
  /** accent colour for speed lines / ui */
  accent?: string;
  onEnd?: () => void;
}
