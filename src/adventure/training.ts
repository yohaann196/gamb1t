import type { AdventureState } from './state';
import { getWorld, START_POS } from './world';

/**
 * "Ashes of the Academy": the training ground at the start of the journey.
 * Passant, the ghost of en passant, teaches every system; Witty Alien crashes
 * the lesson for a bullet test. Each step has an objective and (usually) a place.
 */

export interface TrainingStep {
  id: 'move' | 'quests' | 'puzzle' | 'bullet' | 'thrones' | 'shrine';
  title: string;
  /** the objective, shown in the HUD */
  goal: string;
  /** what Passant says when the step begins */
  passant: string;
}

export const TRAINING: TrainingStep[] = [
  { id: 'move', title: 'Find Your Feet', goal: 'Walk to the blue light. WASD to move, mouse to look, Shift to sprint, Space to jump.', passant: 'First lesson: walking. You have done it before. Follow my light.' },
  { id: 'quests', title: 'The Quest Log', goal: 'Press Tab (or J) to open your Quest log, then close it.', passant: 'Everything this realm offers lives in your Quest log. Thrones, secrets, merchants, me. Open it. Go on.' },
  { id: 'puzzle', title: 'The Puzzle Stone', goal: 'Reach the Puzzle Stone and find the winning move.', passant: 'Pawns, knights and bishops do not play whole games. They ambush you with a puzzle. Find the winning blow before they strike back.' },
  { id: 'bullet', title: 'A Visitor', goal: 'Survive a one-minute bullet game against... whoever that is.', passant: 'Rooks and queens play fast. Bullet: one minute each. And capturing, checking and sacrificing fills your Energy, which powers your techniques. Keys 1, 2, 3.' },
  { id: 'thrones', title: 'How Thrones Fall', goal: 'Listen to Passant.', passant: 'Now the important part. Listen carefully. I will only say it once. Well, it is in the Quest log too.' },
  { id: 'shrine', title: 'The Shrine of Passant', goal: 'Light the nearby Shrine of Passant (walk up and press E).', passant: 'Last lesson. Light my shrine. If you ever fall in battle, I bring you back there. Free of charge. Mostly.' },
];

/** Where each step happens (in world coordinates), if anywhere. */
export function trainingTarget(s: AdventureState): { x: number; z: number; label: string } | null {
  const step = TRAINING[s.training ?? -1];
  if (!step) return null;
  const [sx, sz] = START_POS;
  if (step.id === 'move') return { x: sx, z: sz - 16, label: "Passant's light" };
  if (step.id === 'puzzle') return { x: sx + 12, z: sz - 26, label: 'The Puzzle Stone' };
  if (step.id === 'shrine') {
    const shrine = nearestShrine();
    return shrine ? { x: shrine.x, z: shrine.z, label: 'Shrine of Passant' } : null;
  }
  return null;
}

export function nearestShrine() {
  const [sx, sz] = START_POS;
  let best = null as null | { x: number; z: number; id: string };
  let bd = Infinity;
  for (const e of getWorld().entities)
    if (e.kind === 'shrine') {
      const d = Math.hypot(e.x - sx, e.z - sz);
      if (d < bd) {
        bd = d;
        best = { x: e.x, z: e.z, id: e.id };
      }
    }
  return best;
}
