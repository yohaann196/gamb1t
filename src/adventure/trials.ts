/** Each realm's Trial bends the Knight's Leap in its own way. */
export type TrialTwist = 'classic' | 'crumble' | 'vanish' | 'dark' | 'timed' | 'ice';

export const TRIAL_TWISTS: Record<TrialTwist, { name: string; rule: string }> = {
  classic: { name: "The Knight's Leap", rule: 'Leap like a knight from tile to tile. Do not fall.' },
  crumble: { name: 'Falling Petals', rule: 'Every tile crumbles two seconds after you land on it. Keep moving.' },
  vanish: { name: 'Burning Bridges', rule: 'Every tile you leave sinks into the lava. There is no going back.' },
  dark: { name: 'Lights Out', rule: 'Darkness swallows the board. Only the tiles you can reach still glow.' },
  timed: { name: 'The Sandglass', rule: 'Forty seconds from your first leap to reach the far tile, or the sand swallows you.' },
  ice: { name: 'Thin Ice', rule: 'Each tile cracks when you land on it, and breaks the second time.' },
};

/** Which twist each realm's Trials use. */
export const REALM_TWIST: Record<string, TrialTwist> = { sakura: 'crumble', forest: 'dark', snow: 'ice', volcano: 'vanish', marsh: 'dark', desert: 'timed' };
