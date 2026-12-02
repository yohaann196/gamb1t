/**
 * Audio: synthesized sound effects, and a real recorded soundtrack (music.ts).
 */
import { PLAYLISTS, TRACKS, type MusicCue, type TrackId } from './music';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let volumes = { sfx: 0.7, music: 0.5 };

function ac(): AudioContext | null {
  if (ctx) return ctx;
  try {
    const C = window.AudioContext || (window as any).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = volumes.sfx;
    sfxGain.connect(master);
    musicGain = ctx.createGain();
    musicGain.gain.value = volumes.music * 0.35;
    musicGain.connect(master);
  } catch {
    ctx = null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ac();
  if (c && c.state === 'suspended') c.resume();
}

export function setVolumes(sfx: number, music: number) {
  volumes = { sfx, music };
  if (sfxGain) sfxGain.gain.value = sfx;
  if (musicGain) musicGain.gain.value = music * 0.35;
  applyMusicVolume();
}

function noiseBuffer(c: AudioContext, dur: number) {
  const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number, when = 0, glide?: number, dest?: AudioNode) {
  const c = ac();
  if (!c || !sfxGain) return;
  const t = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest ?? sfxGain);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(dur: number, gain: number, filterFreq: number, when = 0, type: BiquadFilterType = 'lowpass', sweep?: number) {
  const c = ac();
  if (!c || !sfxGain) return;
  const t = c.currentTime + when;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, dur);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(filterFreq, t);
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(sfxGain);
  src.start(t);
}

export type SfxName =
  | 'move' | 'capture' | 'check' | 'impact' | 'whoosh' | 'sting' | 'flash' | 'click' | 'win' | 'lose'
  | 'relic' | 'turn' | 'march' | 'error' | 'good' | 'bad' | 'hover' | 'promote' | 'step';

export function sfx(name: SfxName, surface?: string) {
  const c = ac();
  if (!c) return;
  switch (name) {
    case 'move':
      tone(180, 0.08, 'triangle', 0.35);
      noise(0.06, 0.25, 1800);
      break;
    case 'capture':
      tone(140, 0.18, 'square', 0.25, 0, 70);
      noise(0.2, 0.5, 2500, 0, 'lowpass', 300);
      break;
    case 'check':
      tone(880, 0.15, 'sawtooth', 0.12);
      tone(660, 0.2, 'sawtooth', 0.1, 0.08);
      break;
    case 'impact':
      tone(70, 0.6, 'sine', 0.9, 0, 35);
      noise(0.5, 0.8, 4000, 0, 'lowpass', 120);
      tone(1200, 0.12, 'square', 0.1, 0, 300);
      break;
    case 'whoosh':
      noise(0.35, 0.35, 400, 0, 'bandpass', 3500);
      break;
    case 'sting':
      [261.6, 329.6, 392, 523.2].forEach((f, i) => tone(f, 1.4, 'sawtooth', 0.07, i * 0.04));
      tone(65, 1.2, 'sine', 0.5);
      break;
    case 'flash':
      tone(2000, 0.25, 'sine', 0.15, 0, 800);
      break;
    case 'click':
      tone(520, 0.05, 'triangle', 0.2);
      break;
    case 'hover':
      tone(900, 0.03, 'sine', 0.05);
      break;
    case 'win':
      [523.2, 659.3, 784, 1046.5].forEach((f, i) => tone(f, 0.5, 'triangle', 0.25, i * 0.12));
      [523.2, 659.3, 784].forEach((f) => tone(f, 1.6, 'sawtooth', 0.06, 0.5));
      break;
    case 'lose':
      [392, 349.2, 311.1, 261.6].forEach((f, i) => tone(f, 0.55, 'triangle', 0.22, i * 0.2));
      break;
    case 'relic':
      [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, 0.6, 'sine', 0.15, i * 0.07));
      break;
    case 'turn':
      tone(196, 0.3, 'triangle', 0.25);
      tone(294, 0.4, 'triangle', 0.2, 0.12);
      break;
    case 'march':
      for (let i = 0; i < 3; i++) noise(0.07, 0.35, 900, i * 0.13);
      break;
    case 'error':
      tone(160, 0.18, 'square', 0.15);
      tone(120, 0.2, 'square', 0.15, 0.1);
      break;
    case 'good':
      tone(660, 0.12, 'triangle', 0.25);
      tone(990, 0.2, 'triangle', 0.22, 0.09);
      break;
    case 'bad':
      tone(300, 0.25, 'sawtooth', 0.12, 0, 150);
      break;
    case 'step':
      // footsteps by surface
      if (surface === 'snow') noise(0.09, 0.16, 2600 + Math.random() * 600, 0, 'bandpass', 1400);
      else if (surface === 'desert') noise(0.08, 0.1, 2400 + Math.random() * 500, 0, 'highpass');
      else if (surface === 'marsh') {
        noise(0.12, 0.14, 500 + Math.random() * 200, 0, 'lowpass', 220);
        tone(140, 0.08, 'sine', 0.05, 0.02, 90);
      } else if (surface === 'volcano') noise(0.05, 0.16, 1500 + Math.random() * 500, 0, 'bandpass');
      else if (surface === 'stone') {
        tone(240 + Math.random() * 60, 0.03, 'triangle', 0.06);
        noise(0.03, 0.1, 3000, 0, 'highpass');
      } else noise(0.05, 0.12, 700 + Math.random() * 400);
      break;
    case 'promote':
      [523.2, 784, 1046.5].forEach((f, i) => tone(f, 0.4, 'sine', 0.2, i * 0.06));
      break;
  }
}

// ---------------------------------------------------------------- music

/**
 * Real recorded tracks (see music.ts), streamed with HTMLAudioElements and
 * crossfaded. Moods such as "battle" rotate through a playlist.
 */
export type Mood = MusicCue;

let current: { id: string; el: HTMLAudioElement } | null = null;
let currentCue: string = 'none';
const rotation: Record<string, number> = {};
const fades = new Set<number>();
/** test/video hook: every track change, with a timestamp */
export const musicLog: { t: number; track: string }[] = [];

function musicVolume() {
  return Math.min(1, volumes.music * 0.8);
}

function fade(el: HTMLAudioElement, to: number, ms: number, then?: () => void) {
  const from = el.volume;
  const t0 = performance.now();
  const id = window.setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
    if (k >= 1) {
      clearInterval(id);
      fades.delete(id);
      then?.();
    }
  }, 50);
  fades.add(id);
}

function resolveCue(cue: MusicCue): TrackId | null {
  if (cue === 'none') return null;
  if (cue in PLAYLISTS) {
    const list = PLAYLISTS[cue as keyof typeof PLAYLISTS];
    const i = (rotation[cue] = ((rotation[cue] ?? -1) + 1) % list.length);
    return list[i];
  }
  return cue as TrackId;
}

export function playMusic(cue: Mood) {
  if (cue === currentCue) return;
  currentCue = cue;
  const id = resolveCue(cue);
  if (current && current.id === id) return;
  musicLog.push({ t: performance.now(), track: id ?? 'none' });
  const old = current;
  current = null;
  if (old) fade(old.el, 0, 1200, () => {
    old.el.pause();
    old.el.src = '';
  });
  if (!id) return;
  const el = new Audio(`${import.meta.env.BASE_URL ?? './'}music/${TRACKS[id].file}`);
  el.loop = true;
  el.volume = 0;
  el.preload = 'auto';
  current = { id, el };
  const start = () => {
    el.play().then(() => fade(el, musicVolume(), 1500)).catch(() => {
      // autoplay blocked until the first click: retry then
      const retry = () => {
        window.removeEventListener('pointerdown', retry);
        if (current?.el === el) el.play().then(() => fade(el, musicVolume(), 1500)).catch(() => {});
      };
      window.addEventListener('pointerdown', retry);
    });
  };
  start();
}

/** The track that is playing right now (for the credits). */
export function nowPlaying(): TrackId | null {
  return (current?.id as TrackId) ?? null;
}

function applyMusicVolume() {
  if (current) current.el.volume = musicVolume();
}

// ---------------------------------------------------------------- ambience

/**
 * A quiet living soundscape under the music: a wind bed everywhere, birdsong
 * by day, crickets at night, a low rumble in the Ember Peaks and a drone in
 * the haunted forest. Everything is synthesised and very soft.
 */
let amb: { wind: GainNode; windF: BiquadFilterNode; rumble: GainNode; drone: GainNode; timer: number } | null = null;
let ambState = { region: '', night: 0, on: false };

function startAmbience() {
  const c = ac();
  if (!c || !master || amb) return;
  const out = c.createGain();
  out.gain.value = 0.5;
  out.connect(master);
  const noise = c.createBufferSource();
  noise.buffer = noiseBuffer(c, 4);
  noise.loop = true;
  const windF = c.createBiquadFilter();
  windF.type = 'bandpass';
  windF.frequency.value = 420;
  windF.Q.value = 0.6;
  const wind = c.createGain();
  wind.gain.value = 0;
  noise.connect(windF).connect(wind).connect(out);
  noise.start();
  const rumbleSrc = c.createBufferSource();
  rumbleSrc.buffer = noiseBuffer(c, 4);
  rumbleSrc.loop = true;
  const rf = c.createBiquadFilter();
  rf.type = 'lowpass';
  rf.frequency.value = 90;
  const rumble = c.createGain();
  rumble.gain.value = 0;
  rumbleSrc.connect(rf).connect(rumble).connect(out);
  rumbleSrc.start();
  const o1 = c.createOscillator();
  const o2 = c.createOscillator();
  o1.frequency.value = 55;
  o2.frequency.value = 82.6;
  o1.type = o2.type = 'sine';
  const drone = c.createGain();
  drone.gain.value = 0;
  o1.connect(drone);
  o2.connect(drone);
  drone.connect(out);
  o1.start();
  o2.start();
  // birds and crickets: little scheduled calls
  const timer = window.setInterval(() => {
    if (!ambState.on || !sfxGain) return;
    const r = ambState.region;
    const day = ambState.night < 0.5;
    const birdy = day && (r === 'meadow' || r === 'sakura' || r === 'marsh' || r === 'desert');
    if (birdy && Math.random() < 0.35) {
      const f = 1800 + Math.random() * 1600;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) tone(f * (1 + Math.random() * 0.2), 0.07, 'sine', 0.025, i * 0.11, f * 1.3, out);
    }
    if (!day && r !== 'volcano' && r !== 'citadel' && Math.random() < 0.7) {
      for (let i = 0; i < 4; i++) tone(4200, 0.025, 'square', 0.006, i * 0.05, undefined, out);
    }
  }, 900);
  amb = { wind, windF, rumble, drone, timer };
}

/** Called by the open world a few times a second. */
export function setAmbience(region: string | null, night: number, sprinting = false) {
  ambState = { region: region ?? '', night, on: !!region };
  if (!region) {
    if (amb) {
      const c = ac()!;
      for (const g of [amb.wind, amb.rumble, amb.drone]) g.gain.setTargetAtTime(0, c.currentTime, 0.4);
    }
    return;
  }
  startAmbience();
  const c = ac();
  if (!c || !amb) return;
  const windy = region === 'snow' ? 0.09 : region === 'desert' ? 0.07 : 0.04;
  amb.wind.gain.setTargetAtTime(windy + (sprinting ? 0.03 : 0), c.currentTime, 0.6);
  amb.windF.frequency.setTargetAtTime(region === 'snow' ? 700 : 420, c.currentTime, 1);
  amb.rumble.gain.setTargetAtTime(region === 'volcano' ? 0.22 : 0, c.currentTime, 0.8);
  amb.drone.gain.setTargetAtTime(region === 'forest' ? 0.025 : region === 'citadel' ? 0.02 : 0, c.currentTime, 1);
}
