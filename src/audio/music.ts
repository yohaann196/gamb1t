/**
 * The soundtrack: real recorded music by Kevin MacLeod (incompetech.com),
 * licensed under Creative Commons: By Attribution 4.0
 * (http://creativecommons.org/licenses/by/4.0/). Files live in public/music.
 */

export const MUSIC_ARTIST = 'Kevin MacLeod (incompetech.com)';
export const MUSIC_LICENSE = 'Creative Commons: By Attribution 4.0 (creativecommons.org/licenses/by/4.0)';

export const TRACKS = {
  title: { title: "Magistar", file: 'title.mp3' },
  training: { title: "Delightful D", file: 'training.mp3' },
  meadow: { title: "Fantasia Fantasia", file: 'meadow.mp3' },
  sakura: { title: "Big Mojo", file: 'sakura.mp3' },
  forest: { title: "Ethernight Club", file: 'forest.mp3' },
  snow: { title: "Ice Flow", file: 'snow.mp3' },
  volcano: { title: "Ouroboros", file: 'volcano.mp3' },
  marsh: { title: "Rising Tide", file: 'marsh.mp3' },
  desert: { title: "Desert of Lost Souls", file: 'desert.mp3' },
  citadel: { title: "Eternal Terminal", file: 'citadel.mp3' },
  battle1: { title: "Cyborg Ninja", file: 'battle1.mp3' },
  battle2: { title: "Voltaic", file: 'battle2.mp3' },
  battle3: { title: "Exit the Premises", file: 'battle3.mp3' },
  battle4: { title: "Cut and Run", file: 'battle4.mp3' },
  guard: { title: "Go Cart", file: 'guard.mp3' },
  boss1: { title: "Killers", file: 'boss1.mp3' },
  boss2: { title: "Undaunted", file: 'boss2.mp3' },
  boss3: { title: "Urban Gauntlet", file: 'boss3.mp3' },
  final: { title: "Final Battle of the Dark Wizards", file: 'final.mp3' },
  alien: { title: "Space Fighter Loop", file: 'alien.mp3' },
  orbit: { title: "Hiding Your Reality", file: 'orbit.mp3' },
  checkers: { title: "Mega Hyper Ultrastorm", file: 'checkers.mp3' },
  race: { title: "Raving Energy", file: 'race.mp3' },
  victory: { title: "Who Likes to Party", file: 'victory.mp3' },
  ending: { title: "Frozen Star", file: 'ending.mp3' },
} as const;

export type TrackId = keyof typeof TRACKS;

/** Situations that rotate through several tracks. */
export const PLAYLISTS = {
  battle: ['battle1', 'battle2', 'battle3', 'battle4'],
  boss: ['boss1', 'boss2', 'boss3'],
} as const satisfies Record<string, readonly TrackId[]>;

export type MusicCue = TrackId | keyof typeof PLAYLISTS | 'none';
