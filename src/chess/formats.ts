import type { BattleInfo, PhaseEffect } from '../core/types';

/**
 * Every fight in the game uses one of these formats. They are the same on every
 * difficulty (the engine's strength is what scales), and they are announced
 * with badges before the first move so nothing is ever hidden.
 */

export type FormatId = 'puzzle' | 'bullet' | 'blitz' | 'boss' | 'final' | 'duel' | 'race';

export interface Format {
  id: FormatId;
  name: string;
  /** short badge text, e.g. "BLITZ 3+2" */
  badge: string;
  icon: string;
  color: string;
  clock?: { base: number; inc: number };
  /** total phases, counting the opening phase */
  phases?: number;
  rule: string;
}

export const FORMATS: Record<FormatId, Format> = {
  puzzle: { id: 'puzzle', name: 'Puzzle', badge: 'PUZZLE', icon: '🧩', color: '#9ad1ff', rule: 'Find the winning blow. Miss it and they strike back.' },
  bullet: { id: 'bullet', name: 'Bullet', badge: 'BULLET 1+0', icon: '⚡', color: '#ff5d73', clock: { base: 60, inc: 0 }, rule: 'One minute each, no increment. If your clock hits zero, you lose.' },
  blitz: { id: 'blitz', name: 'Blitz', badge: 'BLITZ 3+0', icon: '⏱', color: '#ffd166', clock: { base: 180, inc: 0 }, rule: 'Three minutes each, no increment.' },
  boss: { id: 'boss', name: 'Boss Blitz', badge: 'BLITZ 3+2', icon: '👑', color: '#ff9aa8', clock: { base: 180, inc: 2 }, phases: 3, rule: 'Three minutes, +2 seconds per move. The boss changes the rules at each new phase.' },
  final: { id: 'final', name: 'Final Boss', badge: 'BLITZ 3+2', icon: '♚', color: '#9ad1ff', clock: { base: 180, inc: 2 }, phases: 5, rule: 'Three minutes, +2 seconds per move, and five phases. Everything they have.' },
  duel: { id: 'duel', name: 'Honour Duel', badge: 'RAPID 5+0', icon: '⚔', color: '#c77dff', clock: { base: 300, inc: 0 }, rule: 'Full sets, no techniques, no tricks. Five minutes each.' },
  race: { id: 'race', name: 'Puzzle Battle', badge: 'PUZZLE RACE 3:00', icon: '🏁', color: '#06d6a0', clock: { base: 180, inc: 0 }, rule: 'Both of you get the same puzzle. First to solve it wins it. Three wrong moves and you are out.' },
};

export interface Badge {
  icon: string;
  title: string;
  text: string;
  color: string;
}

/** Plain-language description of a boss ability. */
export function describeEffect(e: PhaseEffect): string {
  switch (e.kind) {
    case 'drain':
      return `Your clock runs ${e.factor}× faster.`;
    case 'steal':
      return `Steals ${e.seconds} seconds from your clock.`;
    case 'stopClock':
      return `Their clock stops for their next ${e.moves} moves.`;
    case 'noIncrement':
      return 'You no longer gain time after your moves.';
    case 'bonusInc':
      return `They gain +${e.seconds}s after every move.`;
    case 'reinforce':
      return `Summons ${e.count} extra ${({ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const)[e.piece]}${e.count > 1 ? 's' : ''} onto their side.`;
    case 'restore':
      return `Brings back ${e.count} of their captured piece${e.count > 1 ? 's' : ''}.`;
    case 'freeze':
      return `Freezes ${e.count} of your pieces for ${e.turns} turns (they cannot move).`;
    case 'fury':
      return `They move twice in a row${e.moves > 1 ? ` (${e.moves} times)` : ''}.`;
    case 'darkness':
      return 'Darkness: you only see squares your pieces can reach.';
    case 'clock':
      return `You get only ${e.seconds} seconds per move.`;
    case 'noEnPassant':
      return 'En passant is outlawed: you cannot capture en passant.';
  }
}

/** Short icon for an ability. */
export function effectIcon(e: PhaseEffect): string {
  return ({ drain: '⏩', steal: '⏳', stopClock: '⏸', noIncrement: '⊘', bonusInc: '⏱', reinforce: '✚', restore: '↺', freeze: '❄', fury: '⚔', darkness: '◐', clock: '⌛', noEnPassant: '⛔' } as const)[e.kind];
}

/** The badges announced before a battle and kept in the strip during it. */
export function battleBadges(info: BattleInfo, extras: { relics: { name: string; text: string; color: string }[]; techniquesJammed?: boolean; timeBonus?: number }): Badge[] {
  const f = FORMATS[info.format ?? 'blitz'];
  const out: Badge[] = [{ icon: f.icon, title: f.badge, text: f.rule, color: f.color }];
  const phases = info.phases.length + 1;
  if (info.phases.length) out.push({ icon: '👑', title: `${phases} PHASES`, text: 'At 70% and 40% of their army (and later, for the King) they unleash a new ability. Watch the panel under their name.', color: '#ff9aa8' });
  if (info.terrain !== 'plains') {
    const t: Record<string, [string, string, string]> = {
      forest: ['🌲', 'CHESS960', 'The back ranks are shuffled. Your opening knowledge will not help.'],
      mountain: ['⛰', 'HIGH GROUND', 'The defender gets an extra pawn.'],
      marsh: ['🌫', 'FOG OF WAR', 'You only see squares your pieces can reach.'],
      desert: ['☀', 'SCORCHING SUN', "Oracle's Eye is blinded. The enemy plays a little worse in the heat."],
      snow: ['❄', 'FROZEN FIELD', 'Cold, slow and grinding.'],
    };
    const x = t[info.terrain];
    if (x) out.push({ icon: x[0], title: x[1], text: x[2], color: '#9ad1ff' });
  }
  if (info.whiteMissing.length) out.push({ icon: '🩹', title: `${info.whiteMissing.length} WOUNDED`, text: 'Your wounded troops sit this battle out. Rest at a shrine to heal them.', color: '#ff5d73' });
  if (info.blackMissing.length) out.push({ icon: '⚑', title: 'THINNED SQUAD', text: `They start without ${info.blackMissing.length} pieces.`, color: '#06d6a0' });
  if (extras.techniquesJammed) out.push({ icon: '⊘', title: 'TECHNIQUES JAMMED', text: 'Pure chess this time: no techniques.', color: '#adb5bd' });
  if (extras.timeBonus) out.push({ icon: '⏱', title: `+${extras.timeBonus}s`, text: 'Bonus time from your relics or items.', color: '#ffd166' });
  for (const r of extras.relics) out.push({ icon: '◆', title: r.name.toUpperCase(), text: r.text, color: r.color });
  for (const n of info.notes.filter((n) => n.startsWith('!'))) out.push({ icon: '✦', title: 'SPECIAL RULE', text: n.slice(1), color: '#7ddc6b' });
  return out;
}
