/**
 * Procedural audio: synthesized sound effects and a small generative music
 * system (pads + arpeggios over modal chord progressions). No asset files.
 */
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

export function sfx(name: SfxName) {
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
      noise(0.05, 0.12, 700 + Math.random() * 400);
      break;
    case 'promote':
      [523.2, 784, 1046.5].forEach((f, i) => tone(f, 0.4, 'sine', 0.2, i * 0.06));
      break;
  }
}

// ---------------------------------------------------------------- music

export type Mood = 'title' | 'world' | 'battle' | 'tense' | 'victory' | 'none';

const MOODS: Record<Exclude<Mood, 'none'>, { root: number; scale: number[]; prog: number[][]; tempo: number; arp: boolean; drum: boolean }> = {
  title: { root: 146.8, scale: [0, 2, 3, 5, 7, 8, 10], prog: [[0, 2, 4], [5, 0, 2], [3, 5, 0], [4, 6, 1]], tempo: 70, arp: true, drum: false },
  world: { root: 130.8, scale: [0, 2, 4, 5, 7, 9, 11], prog: [[0, 2, 4], [3, 5, 0], [5, 0, 2], [4, 6, 1]], tempo: 84, arp: true, drum: false },
  battle: { root: 110, scale: [0, 2, 3, 5, 7, 8, 10], prog: [[0, 2, 4], [5, 0, 2], [6, 1, 3], [4, 6, 1]], tempo: 120, arp: true, drum: true },
  tense: { root: 103.8, scale: [0, 1, 3, 5, 7, 8, 10], prog: [[0, 2, 4], [1, 3, 5], [0, 2, 4], [6, 1, 3]], tempo: 100, arp: true, drum: true },
  victory: { root: 130.8, scale: [0, 2, 4, 5, 7, 9, 11], prog: [[0, 2, 4], [4, 6, 1], [5, 0, 2], [3, 5, 0]], tempo: 96, arp: true, drum: false },
};

let currentMood: Mood = 'none';
let musicTimer: number | null = null;
let step = 0;

function note(root: number, scale: number[], deg: number, oct = 0) {
  const n = scale.length;
  const o = Math.floor(deg / n) + oct;
  const semis = scale[((deg % n) + n) % n] + 12 * o;
  return root * Math.pow(2, semis / 12);
}

function pad(freq: number, dur: number) {
  const c = ac();
  if (!c || !musicGain) return;
  const t = c.currentTime;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 900;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.12, t + dur * 0.3);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  f.connect(g).connect(musicGain);
  for (const det of [-6, 6]) {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = freq;
    o.detune.value = det;
    o.connect(f);
    o.start(t);
    o.stop(t + dur + 0.1);
  }
}

function pluck(freq: number, when: number, gain = 0.1) {
  const c = ac();
  if (!c || !musicGain) return;
  const t = c.currentTime + when;
  const o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
  o.connect(g).connect(musicGain);
  o.start(t);
  o.stop(t + 0.5);
}

function drum(when: number, kick: boolean) {
  const c = ac();
  if (!c || !musicGain) return;
  const t = c.currentTime + when;
  if (kick) {
    const o = c.createOscillator();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    const g = c.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(musicGain);
    o.start(t);
    o.stop(t + 0.25);
  } else {
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(c, 0.12);
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 5000;
    const g = c.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    src.connect(f).connect(g).connect(musicGain);
    src.start(t);
  }
}

export function playMusic(mood: Mood) {
  if (mood === currentMood) return;
  currentMood = mood;
  if (musicTimer !== null) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
  if (mood === 'none') return;
  const m = MOODS[mood];
  step = 0;
  const bar = (60 / m.tempo) * 4;
  const tick = () => {
    const c = ac();
    if (!c || c.state !== 'running') return;
    const chord = m.prog[step % m.prog.length];
    for (const d of chord) pad(note(m.root, m.scale, d, 0), bar * 1.05);
    pad(note(m.root, m.scale, chord[0], -1), bar * 1.05);
    if (m.arp) {
      const beat = 60 / m.tempo;
      for (let i = 0; i < 8; i++) {
        const deg = chord[i % 3] + (i >= 4 ? m.scale.length : 0);
        pluck(note(m.root, m.scale, deg, 1), (i * beat) / 2, 0.06 + (i % 4 === 0 ? 0.03 : 0));
      }
    }
    if (m.drum) {
      const beat = 60 / m.tempo;
      for (let i = 0; i < 4; i++) {
        drum(i * beat, i % 2 === 0);
        drum(i * beat + beat / 2, false);
      }
    }
    step++;
  };
  tick();
  musicTimer = window.setInterval(tick, bar * 1000);
}
