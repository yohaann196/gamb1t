import type { PortraitSpec } from '../data/legends';
import type { BaseId, Look } from './character';
import { Rng, hashString } from '../core/rng';

/**
 * Character looks: which base parts each character wears and how every
 * material is recoloured. Material names come from the base models:
 *  adventurer: Green (vest) · LightGreen (shirt) · Brown2 (trousers) · Brown (belts) · Black/Grey (boots) · Skin · Hair · Eyebrows · Eye · Gold
 *  medieval:   LightBrown (tunic/hood) · DarkBrown (leather) · Black (cloth) · White · Brown · Metal · Gold · Skin
 *  king:       Blue (robe) · Beige (sash) · Metal / Metal_Dark (armour) · DarkBrown · Hair_White · Gold (crown) · Skin
 */

const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, '0')).join('');
};

/** GothamChess: dark hair and stubble, navy jacket, red undershirt and a red scarf. */
export const HERO_LOOK: Look = {
  head: 'adventurer',
  body: 'adventurer',
  legs: 'adventurer',
  feet: 'adventurer',
  sword: true,
  noBeard: true,
  colors: {
    Skin: '#f7dcc6',
    Hair: '#3a2a22',
    Eyebrows: '#1e1511',
    Green: '#262a44',
    LightGreen: '#c42e4c',
    Brown2: '#22222e',
    Brown: '#2b2b38',
    Black: '#1a1418',
    Grey: '#5a5560',
    Gold: '#ffd166',
  },
};

type Style = 'royal' | 'armour' | 'rogue' | 'scholar';

/** Hand-tuned outfits for the named legends. */
const LEGEND_STYLE: Record<string, { style: Style; glow?: string; sword?: boolean }> = {
  mugnus: { style: 'royal', glow: '#9ad1ff', sword: true },
  kasparoth: { style: 'armour', glow: '#ff7b00', sword: true },
  tahl: { style: 'rogue', glow: '#c77dff' },
  fyscher: { style: 'rogue', sword: true },
  nakamora: { style: 'armour', glow: '#90e0ef', sword: true },
  karpoff: { style: 'royal', sword: true },
  anandar: { style: 'scholar', glow: '#ffd166' },
  capablanqua: { style: 'scholar' },
  morphey: { style: 'rogue' },
  polgara: { style: 'armour', sword: true },
  alekhin: { style: 'royal' },
  yifang: { style: 'scholar' },
};

export function lookFromPortrait(spec: PortraitSpec, opts: { style?: Style; sword?: boolean; glow?: string; scarf?: string; scale?: number } = {}): Look {
  const style = opts.style ?? 'rogue';
  const head: BaseId = spec.accessory === 'crown' ? 'king' : spec.fem ? 'medieval' : 'adventurer';
  const body: BaseId = style === 'royal' ? 'king' : style === 'armour' ? 'medieval' : 'adventurer';
  const legs: BaseId = style === 'royal' ? 'king' : style === 'armour' ? 'medieval' : 'adventurer';
  const feet: BaseId = style === 'royal' || style === 'armour' ? legs : 'adventurer';
  const o = spec.outfit;
  const t = spec.trim;
  const hair = spec.hair;
  const colors: Record<string, string> = {
    Skin: spec.skin,
    Hair: hair,
    Hair_White: spec.age === 'elder' || head !== 'king' ? hair : hair,
    Eyebrows: shade(hair, -0.3),
    // adventurer
    Green: o,
    LightGreen: style === 'scholar' ? shade(o, 0.55) : t,
    Brown2: shade(o, -0.55),
    Brown: shade(o, -0.35),
    Black: shade(o, -0.7),
    Grey: shade(t, -0.4),
    // medieval
    LightBrown: o,
    DarkBrown: shade(o, -0.5),
    White: t,
    // king
    Blue: o,
    Beige: t,
    Gold: t,
    Metal: shade(t, -0.25),
    Metal_Dark: shade(o, -0.6),
  };
  if (spec.fem) {
    // the hooded head's hood takes the outfit colour, the face frame the hair
    colors.Black = shade(o, -0.5);
    colors.Brown = hair;
  }
  return { head, body, legs, feet, colors, sword: opts.sword ?? false, glow: opts.glow, scarf: opts.scarf, scale: opts.scale };
}

export function legendLook(id: string, spec: PortraitSpec): Look {
  const st = LEGEND_STYLE[id] ?? { style: 'rogue' as Style };
  return lookFromPortrait(spec, { style: st.style, sword: st.sword, glow: st.glow, scale: id === 'mugnus' ? 1.06 : 1 });
}

/** A deterministic random look (guards, gladiators, townsfolk). */
export function randomLook(seed: string, opts: { armoured?: boolean; color?: string; sword?: boolean; fem?: boolean } = {}): Look {
  const rng = new Rng(hashString(seed));
  const skins = ['#f1d0b5', '#e3b894', '#c99a72', '#a8774f', '#7d5434', '#f6dcc8'];
  const hairs = ['#1a1412', '#2b2220', '#4a3020', '#6b4a2a', '#9a7b4f', '#c8a36a', '#d9d4cc'];
  const outfits = ['#3d405b', '#5f0f40', '#264653', '#6a4c93', '#2d3142', '#7f5539', '#1b4332'];
  const o = opts.color ?? rng.pick(outfits);
  const spec = {
    skin: rng.pick(skins),
    hair: rng.pick(hairs),
    outfit: o,
    trim: shade(o, 0.45),
    fem: opts.fem ?? rng.chance(0.3),
    age: rng.chance(0.2) ? 'elder' : 'adult',
    accessory: 'none',
  } as unknown as PortraitSpec;
  return lookFromPortrait(spec, { style: opts.armoured ? 'armour' : rng.pick(['rogue', 'scholar', 'armour'] as Style[]), sword: opts.sword ?? true });
}
