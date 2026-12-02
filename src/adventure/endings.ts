import type { AdventureState } from './state';

/**
 * The six endings: how you treated the Seven (spare all, absorb all, or both),
 * times what became of Witty Alien after the true final battle.
 */

export type Path = 'peacemaker' | 'champion' | 'devourer';
export type Fate = 'redeemed' | 'caged';

export interface EndingDef {
  id: string;
  n: number;
  path: Path;
  fate: Fate;
  title: string;
  subtitle: string;
  text: string;
  /** how to get it (shown while locked) */
  hint: string;
  color: string;
}

const PATH = {
  peacemaker: { title: 'The Peacemaker King', hint: 'Spare every one of the Seven.', color: '#ffd166' },
  champion: { title: 'The New Champion', hint: 'Spare some of the Seven, absorb the others.', color: '#9ad1ff' },
  devourer: { title: 'The Devourer', hint: 'Absorb every one of the Seven.', color: '#ff5d73' },
} as const;

const FATE = {
  redeemed: { subtitle: 'The Alien Redeemed', hint: 'Befriend Witty Alien on the mothership before the truth comes out.' },
  caged: { subtitle: 'The Alien Sealed Away', hint: 'Face the truth about Witty Alien without ever befriending him.' },
} as const;

const TEXT: Record<string, string> = {
  'peacemaker-redeemed': 'Every legend lives. The kings go home from the shelf, and Witty co-streams on Thursdays. The Sixty-Four has never been louder, or happier.',
  'peacemaker-caged': 'Every legend lives, and the one who deceived them circles the moon in his own saucer. Peace, with one empty chair at the table.',
  'champion-redeemed': 'Some legends sit at your table; some burn inside you. Witty returns the stolen kings and stays to commentate your reign.',
  'champion-caged': 'Some spared, some consumed, and the alien sealed away. A balanced crown, and a very quiet sky.',
  'devourer-redeemed': 'You hold the power of all seven thrones. Even Witty, freed and forgiven, keeps a careful distance. Someone is always coming for the crown.',
  'devourer-caged': 'All seven powers are yours, and the only being who ever saw it coming is locked in orbit. The board has a new tyrant. It is you.',
};

export const ENDINGS: EndingDef[] = (['peacemaker', 'champion', 'devourer'] as const).flatMap((path, i) =>
  (['redeemed', 'caged'] as const).map((fate, j) => ({
    id: `${path}-${fate}`,
    n: i * 2 + j + 1,
    path,
    fate,
    title: PATH[path].title,
    subtitle: FATE[fate].subtitle,
    text: TEXT[`${path}-${fate}`],
    hint: `${PATH[path].hint} ${FATE[fate].hint}`,
    color: PATH[path].color,
  })),
);

export function endingFor(s: AdventureState): EndingDef {
  const path = (s.ending as Path) ?? 'champion';
  const fate: Fate = s.wittyFate ?? 'caged';
  return ENDINGS.find((e) => e.path === path && e.fate === fate)!;
}

const KEY = 'gamb1t-endings';

/** Endings this player has seen, across every playthrough. */
export function seenEndings(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function recordEnding(id: string) {
  try {
    const seen = new Set(seenEndings());
    seen.add(id);
    localStorage.setItem(KEY, JSON.stringify([...seen]));
  } catch {
    /* private mode: fine */
  }
}
