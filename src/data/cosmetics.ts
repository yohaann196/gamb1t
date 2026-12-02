/**
 * Cosmetics: the point of climbing the rating ladder. Each item unlocks at a
 * peak rating, or as a Colosseum reward. Equipped in the Collection menu.
 */

export type CosmeticSlot = 'board' | 'pieces' | 'font' | 'outfit' | 'view';

export interface Cosmetic {
  id: string;
  slot: CosmeticSlot;
  name: string;
  desc: string;
  /** peak rating needed (ignored for arena-only rewards) */
  rating?: number;
  /** granted by a Colosseum win instead of rating */
  arena?: boolean;
  /** bought from a wandering lore merchant (name shown when locked) */
  shop?: string;
  /** preview swatch */
  swatch: [string, string];
}

export const COSMETICS: Cosmetic[] = [
  // boards
  { id: 'board-classic', slot: 'board', name: 'Tournament Wood', desc: 'The board every legend learned on.', rating: 0, swatch: ['#efe2c2', '#8a5a3c'] },
  { id: 'board-walnut', slot: 'board', name: 'Dark Walnut', desc: 'Deep, warm, serious.', arena: true, swatch: ['#d8b98a', '#5a3820'] },
  { id: 'board-tourney', slot: 'board', name: 'Club Green', desc: 'The vinyl roll-up board of every chess club the Seven closed.', rating: 1100, swatch: ['#eeeed2', '#769656'] },
  { id: 'board-marble', slot: 'board', name: 'Palace Marble', desc: 'Cold white stone and black veins.', arena: true, swatch: ['#f2f2f2', '#4a4a52'] },
  { id: 'board-ice', slot: 'board', name: 'Frostglass', desc: 'Carved from Frostfang ice.', rating: 1400, swatch: ['#e0f4ff', '#5fa8d3'] },
  { id: 'board-jade', slot: 'board', name: 'Imperial Jade', desc: 'Polished jade from the eastern courts.', arena: true, swatch: ['#d8f3dc', '#2d6a4f'] },
  { id: 'board-obsidian', slot: 'board', name: 'Obsidian & Ember', desc: 'Forged in the Ember Peaks.', rating: 1800, swatch: ['#5a4a4a', '#1a0f0f'] },
  { id: 'board-alien', slot: 'board', name: 'Alien Green', desc: 'Straight from the mothership. Faintly glowing. Do not lick.', arena: true, swatch: ['#d8ffd0', '#2f6b3a'] },
  { id: 'board-turk', slot: 'board', name: 'Automaton Brass', desc: "Brass and walnut from the Mechanical Turk's cabinet. Something inside is breathing.", arena: true, shop: 'the Mechanical Turk', swatch: ['#f0d9a8', '#7a4a2a'] },
  { id: 'board-neon', slot: 'board', name: 'Gotham Neon', desc: 'Streamer setup. Lights on.', rating: 2200, swatch: ['#ff4d6d', '#14142a'] },
  // pieces
  { id: 'pieces-classic', slot: 'pieces', name: 'Staunton', desc: 'Ivory and ebony.', rating: 0, swatch: ['#fdf6e3', '#1b1224'] },
  { id: 'pieces-glass', slot: 'pieces', name: 'Crystal', desc: 'Clear glass that catches the light.', arena: true, swatch: ['#dff3ff', '#4a5a7a'] },
  { id: 'pieces-ink', slot: 'pieces', name: 'Sumi Ink', desc: 'Brushed in black ink and rice paper.', rating: 1300, swatch: ['#f4efe6', '#111111'] },
  { id: 'pieces-gold', slot: 'pieces', name: 'Royal Gold', desc: 'Gold and silver, fit for a throne.', arena: true, swatch: ['#ffd166', '#9aa4b2'] },
  { id: 'pieces-anarchy', slot: 'pieces', name: 'Anarchy Set', desc: 'Hot pink and electric violet. Holy hell.', arena: true, shop: 'the Knook', swatch: ['#ffc8dd', '#7209b7'] },
  { id: 'pieces-crimson', slot: 'pieces', name: 'Gotham Crimson', desc: 'Your colours, on every piece.', rating: 2000, swatch: ['#ffe5ea', '#c42e4c'] },
  // fonts
  { id: 'font-default', slot: 'font', name: 'Cinzel', desc: 'The default carved serif.', rating: 0, swatch: ['#ffd166', '#1b1224'] },
  { id: 'font-classic', slot: 'font', name: 'Old Scorebook', desc: 'Like the old printed scoresheets.', arena: true, swatch: ['#f4efe6', '#3a2a22'] },
  { id: 'font-mono', slot: 'font', name: 'Engine Mono', desc: 'Monospace, like a terminal running an engine.', rating: 1200, swatch: ['#06d6a0', '#0b0712'] },
  { id: 'font-manga', slot: 'font', name: 'Manga Shout', desc: 'Everything in comic-book caps.', rating: 1600, swatch: ['#ff3355', '#ffffff'] },
  // board view
  { id: 'view-3d', slot: 'view', name: '3D Board', desc: 'Toon-shaded pieces on a living board.', rating: 0, swatch: ['#9ad1ff', '#1b1224'] },
  { id: 'view-2d', slot: 'view', name: '2D Board', desc: 'A flat, classic board view for serious calculation.', arena: true, swatch: ['#eeeed2', '#769656'] },
  // outfits
  { id: 'outfit-default', slot: 'outfit', name: 'Gotham Navy', desc: 'Navy jacket, red undershirt. The classic.', rating: 0, swatch: ['#262a44', '#c42e4c'] },
  { id: 'outfit-midnight', slot: 'outfit', name: 'Midnight Stream', desc: 'All black, for late-night content.', rating: 1250, swatch: ['#15151c', '#6c63ff'] },
  { id: 'outfit-crimson', slot: 'outfit', name: 'Crimson Challenger', desc: 'Red from head to boot. Hard to miss.', rating: 1700, swatch: ['#9d0208', '#ffba08'] },
  { id: 'outfit-royal', slot: 'outfit', name: 'Throne Breaker', desc: 'Armour fitted from a fallen throne.', rating: 2300, swatch: ['#1d3557', '#e9c46a'] },
  { id: 'outfit-bongcloud', slot: 'outfit', name: 'Bongcloud Drip', desc: 'Cloud-white and lavender. For kings who walk on move two.', arena: true, shop: 'the Bongcloud', swatch: ['#f8f7ff', '#c8b6ff'] },
  { id: 'outfit-champion', slot: 'outfit', name: 'Colosseum Champion', desc: 'White and gold. Only the champion wears it.', arena: true, swatch: ['#f4f1de', '#e9c46a'] },
];

export const COSMETIC_BY_ID: Record<string, Cosmetic> = Object.fromEntries(COSMETICS.map((c) => [c.id, c]));

export const DEFAULT_COSMETICS: Record<CosmeticSlot, string> = {
  board: 'board-classic',
  pieces: 'pieces-classic',
  font: 'font-default',
  outfit: 'outfit-default',
  view: 'view-3d',
};

/** Is an item unlocked for this player? */
export function isUnlocked(c: Cosmetic, peakRating: number, rewards: string[]) {
  if (c.arena) return rewards.includes(c.id);
  return peakRating >= (c.rating ?? 0);
}

/** Items newly unlocked by reaching a new peak rating. */
export function unlockedBetween(before: number, after: number) {
  return COSMETICS.filter((c) => !c.arena && (c.rating ?? 0) > before && (c.rating ?? 0) <= after);
}

/** Board square colours for each board skin. */
export const BOARD_SKINS: Record<string, { light: string; dark: string; frame: string; emissive?: string }> = {
  'board-classic': { light: '#efe2c2', dark: '#8a5a3c', frame: '#4a2f1f' },
  'board-walnut': { light: '#d8b98a', dark: '#5a3820', frame: '#2e1d10' },
  'board-tourney': { light: '#eeeed2', dark: '#769656', frame: '#3a4a2a' },
  'board-marble': { light: '#f2f2f2', dark: '#4a4a52', frame: '#2a2a30' },
  'board-ice': { light: '#e0f4ff', dark: '#5fa8d3', frame: '#2a5a7a', emissive: '#1a3a5a' },
  'board-jade': { light: '#d8f3dc', dark: '#2d6a4f', frame: '#1b4332' },
  'board-obsidian': { light: '#5a4a4a', dark: '#1a0f0f', frame: '#0a0505', emissive: '#3a0a00' },
  'board-neon': { light: '#2a2a4a', dark: '#14142a', frame: '#ff4d6d', emissive: '#ff4d6d' },
  'board-alien': { light: '#d8ffd0', dark: '#2f6b3a', frame: '#1b2b22', emissive: '#3aff5a' },
  'board-turk': { light: '#f0d9a8', dark: '#7a4a2a', frame: '#d4a373', emissive: '#2a1a00' },
  /** Planet Draughtonia's checkerboard (not collectable) */
  'board-draughtonia': { light: '#efe3ff', dark: '#4b2a7a', frame: '#1e0f33', emissive: '#2a0f4a' },
};

/** Piece body colours (white side, black side) for each piece skin. */
export const PIECE_SKINS: Record<string, { white: string; black: string; glass?: boolean; metal?: boolean }> = {
  'pieces-classic': { white: '#fdf6e3', black: '#2a2030' },
  'pieces-glass': { white: '#dff3ff', black: '#4a5a7a', glass: true },
  'pieces-ink': { white: '#f4efe6', black: '#111111' },
  'pieces-gold': { white: '#ffd166', black: '#9aa4b2', metal: true },
  'pieces-crimson': { white: '#ffe5ea', black: '#c42e4c' },
  'pieces-anarchy': { white: '#ffc8dd', black: '#7209b7' },
};

export const FONT_SKINS: Record<string, string> = {
  'font-default': 'Cinzel, serif',
  'font-classic': '"Noto Serif JP", Georgia, serif',
  'font-mono': 'ui-monospace, "SFMono-Regular", Menlo, monospace',
  'font-manga': 'Bangers, Impact, sans-serif',
};

/** Hero outfit recolours applied over the default look. */
export const OUTFITS: Record<string, Record<string, string>> = {
  'outfit-default': {},
  'outfit-midnight': { Green: '#15151c', LightGreen: '#6c63ff', Brown2: '#101016', Brown: '#1d1d26', Black: '#0b0b10' },
  'outfit-crimson': { Green: '#9d0208', LightGreen: '#ffba08', Brown2: '#3a0a0a', Brown: '#6a040f', Black: '#1a0505' },
  'outfit-royal': { Green: '#1d3557', LightGreen: '#e9c46a', Brown2: '#14213d', Brown: '#e9c46a', Black: '#0b132b', Grey: '#e9c46a' },
  'outfit-bongcloud': { Green: '#f8f7ff', LightGreen: '#c8b6ff', Brown2: '#9d8df1', Brown: '#e0c3fc', Black: '#5a4a8a', Grey: '#ffffff' },
  'outfit-champion': { Green: '#f4f1de', LightGreen: '#e9c46a', Brown2: '#3d405b', Brown: '#e9c46a', Black: '#3d405b', Grey: '#e9c46a' },
};
