import type { PortraitSpec } from '../data/legends';

/**
 * Special events: step back into a real chess moment and play it yourself.
 * Real people appear under lightly changed names, like everyone in GAMB1T.
 */
export interface EventSide {
  id: string;
  name: string;
  role: string;
  color: string;
  spec: PortraitSpec;
  line: string;
}

export interface EventLevel {
  id: string;
  name: string;
  rating: number;
}

export interface SpecialEvent {
  id: string;
  title: string;
  subtitle: string;
  when: string;
  where: string;
  facts: string[];
  blurb: string;
  sides: [EventSide, EventSide];
}

const sp = (skin: string, hair: string, outfit: string, trim: string, extra: Partial<PortraitSpec> = {}): PortraitSpec =>
  ({ skin, hair, hairStyle: 'short', eyes: '#2b1d12', eyeShape: 'round', accessory: 'none', outfit, trim, age: 'young', ...extra }) as PortraitSpec;

export const EVENT_LEVELS: EventLevel[] = [
  { id: 'commentator', name: 'Commentator', rating: 1200 },
  { id: 'club', name: 'Club', rating: 1600 },
  { id: 'master', name: 'Master', rating: 2200 },
  { id: 'champion', name: 'World Championship', rating: 2750 },
];

export const SPECIAL_EVENTS: SpecialEvent[] = [
  {
    id: 'wcc2026',
    title: 'World Championship 2026',
    subtitle: 'Gukesh vs Sindaroff',
    when: '24 November – 12 December 2026',
    where: 'Cologny, Geneva, Switzerland',
    facts: ['14 classical games', 'Gukesh: the defending world champion', 'Sindaroff: the challenger, winner of the 2026 Candidates'],
    blurb: 'The title is on the line in Geneva. Take either seat and play the game the whole chess world is watching, with Gotham on commentary.',
    sides: [
      {
        id: 'gukesh',
        name: 'Gukesh Dommarajan',
        role: 'Defending World Champion',
        color: '#e07a5f',
        spec: sp('#a8774f', '#121212', '#f4f1de', '#e07a5f'),
        line: 'I have defended this title before. Calm is a weapon. I intend to use it.',
      },
      {
        id: 'sindarov',
        name: 'Javokhir Sindaroff',
        role: 'Challenger',
        color: '#4cc9f0',
        spec: sp('#d9a982', '#2a1a12', '#1b263b', '#4cc9f0', { eyeShape: 'sharp' }),
        line: 'Everyone said I was too young for the Candidates. Then I won it. Now I want the crown.',
      },
    ],
  },
];

export const EVENT_BY_ID: Record<string, SpecialEvent> = Object.fromEntries(SPECIAL_EVENTS.map((e) => [e.id, e]));
