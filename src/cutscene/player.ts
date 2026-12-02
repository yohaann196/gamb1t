import type { Actor2, CutsceneScript, Panel, PanelBg, Particles, Shot, Transition } from './types';
import { portraitDataUrl, type Expression, type PortraitOpts } from './portrait/portrait';
import type { PortraitSpec } from '../data/legends';
import type { PieceType } from '../core/types';
import { sfx } from '../audio/audio';

/**
 * Anime cutscene engine. Draws shots on a 2D canvas: manga panels, cinematic
 * close-ups with talking/blinking portraits, silhouettes, clashes, katana
 * slashes, shouts, flashbacks, establishing shots and lineups, with transitions
 * (wipe, iris, ink, shatter, flash, slide), particles and impact effects.
 */

// ------------------------------------------------------------------ image cache

const imgCache = new Map<string, HTMLImageElement>();

function key(spec: PortraitSpec, expr: Expression, o: PortraitOpts) {
  return JSON.stringify([spec, expr, !!o.flip, !!o.blink, !!o.talk, o.glow ?? '']);
}

function getImg(spec: PortraitSpec, expr: Expression, o: PortraitOpts = {}): HTMLImageElement {
  const k = key(spec, expr, o);
  let img = imgCache.get(k);
  if (!img) {
    img = new Image();
    img.src = portraitDataUrl(spec, expr, o);
    imgCache.set(k, img);
  }
  return img;
}

/**
 * Resolves once an image has loaded or failed. Listeners stack (never overwrite
 * each other) and a timeout guarantees a slow image can never stall a cutscene.
 */
function loaded(img: HTMLImageElement, timeoutMs = 1500) {
  if (img.complete) return Promise.resolve();
  return new Promise<void>((res) => {
    const done = () => res();
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
    setTimeout(done, timeoutMs);
  });
}

const CROPS = {
  bust: [0, 0, 200, 240],
  face: [30, 26, 140, 166],
  eyes: [44, 86, 112, 50],
  mouth: [66, 124, 68, 48],
} as const;

type Rect = { x: number; y: number; w: number; h: number; poly?: [number, number][] };

export interface PlayerHooks {
  onBoardShot?(shot: Extract<Shot, { type: 'board' }>): void;
  onWorldShot?(shot: Extract<Shot, { type: 'world' }>): void;
  onEnd(): void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  vr: number;
  life: number;
}

const ease = (k: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
const easeIn = (k: number) => Math.pow(Math.min(1, Math.max(0, k)), 2.2);

export class CutscenePlayer {
  private ctx: CanvasRenderingContext2D;
  private shotIdx = 0;
  private t = 0;
  private raf = 0;
  private last = 0;
  private done = false;
  private shake = 0;
  private chroma = 0;
  private typed = 0;
  private prev: HTMLCanvasElement = document.createElement('canvas');
  private transT = 1;
  private transition: Transition = 'cut';
  private particles: Particle[] = [];
  private pkind: Particles | null = null;
  private shards: { x: number; y: number; pts: [number, number][]; vx: number; vy: number; vr: number; rot: number }[] = [];
  private flags = new Set<string>();
  private W = 0;
  private H = 0;

  constructor(private canvas: HTMLCanvasElement, private script: CutsceneScript, private hooks: PlayerHooks) {
    this.ctx = canvas.getContext('2d')!;
  }

  async start() {
    try {
      await this.preload();
    } catch (e) {
      console.error('cutscene preload failed', e);
    }
    if (this.done) return;
    this.resize();
    this.enterShot(true);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Stop drawing without reporting the cutscene as finished (component teardown). */
  dispose() {
    this.done = true;
    cancelAnimationFrame(this.raf);
  }

  private async preload() {
    const wanted: HTMLImageElement[] = [];
    const want = (spec: PortraitSpec, expr: Expression, flip?: boolean) => {
      wanted.push(getImg(spec, expr, { flip }), getImg(spec, expr, { flip, blink: true }), getImg(spec, expr, { flip, talk: true }));
    };
    for (const s of this.script.shots) {
      if (s.type === 'panels') for (const p of s.panels) if (p.portrait) {
        want(p.portrait, p.expr ?? 'neutral', p.flip);
        if (p.glow) wanted.push(getImg(p.portrait, p.expr ?? 'neutral', { flip: p.flip, glow: p.glow }));
      }
      if (s.type === 'dialogue') {
        want(s.portrait, s.expr ?? 'neutral', s.side === 'right');
        if (s.other) want(s.other.portrait, s.other.expr ?? 'neutral', s.side !== 'right');
      }
      if (s.type === 'closeup') {
        want(s.actor.portrait, s.actor.expr ?? 'neutral', s.flip);
        if (s.glow) wanted.push(getImg(s.actor.portrait, s.actor.expr ?? 'neutral', { flip: s.flip, glow: s.glow }));
      }
      if (s.type === 'silhouette') wanted.push(getImg(s.actor.portrait, s.actor.expr ?? 'smirk', {}));
      if (s.type === 'clash') {
        want(s.left.portrait, s.left.expr ?? 'shout', false);
        want(s.right.portrait, s.right.expr ?? 'shout', true);
      }
      if (s.type === 'shout' && s.actor) want(s.actor.portrait, s.actor.expr ?? 'shout', false);
      if (s.type === 'flashback' && s.actor) want(s.actor.portrait, s.actor.expr ?? 'neutral', false);
      if (s.type === 'lineup') for (const a of s.actors) wanted.push(getImg(a.portrait, a.expr ?? 'smirk', {}));
    }
    await Promise.all([...new Set(wanted)].map((img) => loaded(img)));
    try {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
    } catch {
      /* ignore */
    }
  }

  private get shot(): Shot | undefined {
    return this.script.shots[this.shotIdx];
  }

  private duration(s: Shot) {
    if (s.type === 'dialogue') return s.duration ?? Math.max(2.6, 1.3 + s.text.length * 0.05);
    if ((s.type === 'closeup' || s.type === 'world') && s.text) return Math.max(s.duration, 1.2 + s.text.length * 0.045);
    return s.duration;
  }

  private resize() {
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = c.clientWidth || window.innerWidth;
    this.H = c.clientHeight || window.innerHeight;
    if (c.width !== Math.round(this.W * dpr) || c.height !== Math.round(this.H * dpr)) {
      c.width = Math.round(this.W * dpr);
      c.height = Math.round(this.H * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private enterShot(first = false) {
    const s = this.shot;
    if (!s) return;
    // snapshot the outgoing frame for transitions
    const tr: Transition = s.transition ?? (first ? 'cut' : s.type === 'impact' || s.type === 'flash' || s.type === 'slash' ? 'cut' : 'wipe');
    this.transition = first ? 'cut' : tr;
    if (!first) {
      this.prev.width = this.canvas.width;
      this.prev.height = this.canvas.height;
      this.prev.getContext('2d')!.drawImage(this.canvas, 0, 0);
      if (tr === 'shatter') this.makeShards();
    }
    this.transT = 0;
    this.t = 0;
    this.typed = 0;
    this.flags.clear();
    if (s.particles !== undefined || this.pkind !== (s.particles ?? null)) {
      this.pkind = s.particles ?? null;
      if (this.pkind === null) this.particles = [];
    }
    switch (s.type) {
      case 'impact':
        this.shake = 26;
        this.chroma = 1;
        sfx('impact');
        break;
      case 'panels':
        this.shake = s.shake ?? 0;
        sfx('whoosh');
        break;
      case 'title':
      case 'scene':
        sfx('sting');
        break;
      case 'flash':
        sfx('flash');
        break;
      case 'board':
        this.hooks.onBoardShot?.(s);
        break;
      case 'world':
        this.hooks.onWorldShot?.(s);
        break;
      case 'silhouette':
        sfx('sting');
        break;
      case 'clash':
      case 'slash':
      case 'shout':
        sfx('whoosh');
        break;
      case 'closeup':
        this.shake = s.shake ?? 0;
        break;
    }
    if (tr === 'shatter') sfx('impact');
  }

  advance() {
    const s = this.shot;
    if (!s) return;
    const textLen = s.type === 'dialogue' ? s.text.length : (s.type === 'closeup' || s.type === 'world') && s.text ? s.text.length : 0;
    if (textLen && this.typed < textLen) {
      this.typed = textLen;
      return;
    }
    this.next();
  }

  private next() {
    this.shotIdx++;
    if (this.shotIdx >= this.script.shots.length) this.finish();
    else this.enterShot();
  }

  finish() {
    if (this.done) return;
    this.done = true;
    cancelAnimationFrame(this.raf);
    this.hooks.onEnd();
  }

  private frame = (now: number) => {
    if (this.done) return;
    const dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    this.transT += dt;
    const s = this.shot;
    if (!s) return this.finish();
    if (s.type === 'dialogue' || ((s.type === 'closeup' || s.type === 'world') && s.text)) {
      const text = s.type === 'dialogue' ? s.text : s.text!;
      const ch = text[Math.floor(this.typed)] ?? '';
      this.typed = Math.min(text.length, this.typed + dt * (/[.,!?—]/.test(ch) ? 12 : 42));
    }
    if (this.t >= this.duration(s)) {
      this.next();
      if (this.done) return;
    }
    this.resize();
    try {
      this.updateParticles(dt);
      this.draw(dt);
    } catch (e) {
      // never freeze on a broken frame: report it once and move on to the next shot
      if (!this.flags.has('err')) console.error('cutscene shot failed', this.shot?.type, e);
      this.ctx.restore?.();
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.next();
      if (this.done) return;
      this.flags.add('err');
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  // ================================================================== drawing

  private draw(dt: number) {
    const ctx = this.ctx;
    const { W, H } = this;
    const s = this.shot!;
    const k = this.t / this.duration(s);
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    if (this.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= Math.pow(0.02, dt);
    }
    switch (s.type) {
      case 'title':
        this.drawTitle(s, W, H, k);
        break;
      case 'panels':
        this.drawPanels(s, W, H);
        break;
      case 'impact':
        this.drawImpact(s, W, H, k);
        break;
      case 'dialogue':
        this.drawDialogue(s, W, H);
        break;
      case 'flash':
        ctx.fillStyle = s.color ?? '#ffffff';
        ctx.globalAlpha = 1 - k;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
        break;
      case 'board':
        this.drawLetterbox(W, H, s.caption, k);
        break;
      case 'world': {
        const bar = this.letterbox(W, H, 0.12);
        if (s.text) this.subtitle(s.speaker, s.text.slice(0, Math.floor(this.typed)), W, H, s.color, bar);
        break;
      }
      case 'closeup':
        this.drawCloseup(s, W, H, k);
        break;
      case 'silhouette':
        this.drawSilhouette(s, W, H, k);
        break;
      case 'clash':
        this.drawClash(s, W, H, k);
        break;
      case 'slash':
        this.drawSlash(s, W, H, k);
        break;
      case 'shout':
        this.drawShout(s, W, H);
        break;
      case 'flashback':
        this.drawFlashback(s, W, H, k);
        break;
      case 'scene':
        this.drawScene(s, W, H, k);
        break;
      case 'lineup':
        this.drawLineup(s, W, H);
        break;
    }
    this.drawParticles();
    if (s.chat?.length) this.drawChat(s.chat, W, H);
    ctx.restore();
    this.drawTransition(W, H);
    if (this.chroma > 0.02) {
      // chromatic aberration ghosting on impacts
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = this.chroma * 0.35;
      ctx.drawImage(this.canvas, 0, 0, this.canvas.width, this.canvas.height, -8 * this.chroma, 0, W, H);
      ctx.drawImage(this.canvas, 0, 0, this.canvas.width, this.canvas.height, 8 * this.chroma, 0, W, H);
      ctx.restore();
      this.chroma *= Math.pow(0.01, dt);
    }
  }

  // ------------------------------------------------------------------ stream chat overlay

  private drawChat(lines: string[], W: number, H: number) {
    const ctx = this.ctx;
    const shown = Math.min(lines.length, Math.floor(this.t / 0.32) + 1);
    const fs = Math.max(13, Math.min(17, W * 0.012));
    const w = Math.min(360, W * 0.3);
    const lh = fs * 1.55;
    const x = W - w - W * 0.02;
    const y0 = H * 0.16;
    ctx.save();
    ctx.fillStyle = 'rgba(14, 10, 24, 0.78)';
    ctx.strokeStyle = 'rgba(145, 70, 255, 0.85)';
    ctx.lineWidth = 2;
    const h = lh * Math.min(shown, 9) + fs * 2.2;
    ctx.beginPath();
    ctx.roundRect?.(x, y0, w, h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.font = `800 ${fs * 0.8}px Inter, sans-serif`;
    ctx.fillStyle = '#bf94ff';
    ctx.textAlign = 'left';
    ctx.fillText('STREAM CHAT', x + 12, y0 + fs * 1.2);
    const COLORS = ['#ff7a7a', '#7ad7ff', '#ffd166', '#9dff8a', '#ff9ecd', '#c9a7ff', '#ffb37a'];
    const visible = lines.slice(Math.max(0, shown - 9), shown);
    visible.forEach((line, i) => {
      const [user, ...rest] = line.split(': ');
      const msg = rest.join(': ');
      const yy = y0 + fs * 2.4 + i * lh;
      let hsh = 0;
      for (const c of user) hsh = (hsh * 31 + c.charCodeAt(0)) >>> 0;
      ctx.font = `800 ${fs}px Inter, sans-serif`;
      ctx.fillStyle = msg ? COLORS[hsh % COLORS.length] : '#ffd166';
      const uw = msg ? ctx.measureText(user + ': ').width : 0;
      if (msg) ctx.fillText(user + ':', x + 12, yy);
      ctx.font = `600 ${fs}px Inter, sans-serif`;
      ctx.fillStyle = '#f4efe6';
      let text = msg || user;
      while (ctx.measureText(text).width > w - 24 - uw && text.length > 3) text = text.slice(0, -2);
      ctx.fillText(text, x + 12 + uw, yy);
    });
    ctx.restore();
  }

  // ------------------------------------------------------------------ transitions

  private makeShards() {
    const { W, H } = this;
    this.shards = [];
    const cols = 6;
    const rows = 4;
    const jitter = () => (Math.random() - 0.5) * 0.6;
    const grid: [number, number][][] = [];
    for (let j = 0; j <= rows; j++) {
      grid.push([]);
      for (let i = 0; i <= cols; i++) grid[j].push([((i + (i > 0 && i < cols ? jitter() : 0)) / cols) * W, ((j + (j > 0 && j < rows ? jitter() : 0)) / rows) * H]);
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const a = grid[j][i];
        const b = grid[j][i + 1];
        const c = grid[j + 1][i + 1];
        const d = grid[j + 1][i];
        for (const tri of [[a, b, c], [a, c, d]] as [number, number][][]) {
          const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3;
          const cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
          this.shards.push({ x: cx, y: cy, pts: tri.map(([x, y]) => [x - cx, y - cy]), vx: (cx - W / 2) * (1.5 + Math.random()), vy: (cy - H / 2) * (1.5 + Math.random()) - 200, vr: (Math.random() - 0.5) * 8, rot: 0 });
        }
      }
  }

  private drawTransition(W: number, H: number) {
    const tr = this.transition;
    if (tr === 'cut') return;
    const DUR = tr === 'shatter' ? 0.9 : tr === 'ink' ? 0.6 : 0.42;
    const k = this.transT / DUR;
    if (k >= 1) return;
    const ctx = this.ctx;
    const pw = this.prev.width;
    const ph = this.prev.height;
    ctx.save();
    if (tr === 'flash') {
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, W, H);
    } else if (tr === 'shatter') {
      const t = this.transT;
      for (const s of this.shards) {
        ctx.save();
        ctx.translate(s.x + s.vx * t, s.y + s.vy * t + 900 * t * t);
        ctx.rotate(s.vr * t);
        ctx.beginPath();
        ctx.moveTo(s.pts[0][0], s.pts[0][1]);
        ctx.lineTo(s.pts[1][0], s.pts[1][1]);
        ctx.lineTo(s.pts[2][0], s.pts[2][1]);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(this.prev, 0, 0, pw, ph, -s.x, -s.y, W, H);
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      }
    } else {
      // draw the old frame, minus the revealed region of the new frame
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      const e = ease(k);
      if (tr === 'wipe') {
        const x = -W * 0.3 + e * W * 1.6;
        ctx.moveTo(x, 0);
        ctx.lineTo(x - W * 0.3, H);
        ctx.lineTo(-W, H);
        ctx.lineTo(-W, 0);
        ctx.closePath();
      } else if (tr === 'iris') {
        ctx.moveTo(W / 2 + 1, H / 2);
        ctx.arc(W / 2, H / 2, e * Math.hypot(W, H) * 0.6, 0, Math.PI * 2, true);
      } else if (tr === 'ink') {
        for (let i = 0; i < 9; i++) {
          const cx = ((i * 0.37 + 0.1) % 1) * W;
          const cy = ((i * 0.61 + 0.2) % 1) * H;
          const r = e * Math.max(W, H) * (0.35 + (i % 3) * 0.12);
          ctx.moveTo(cx + r, cy);
          ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
        }
      } else if (tr === 'slide') {
        ctx.restore();
        ctx.save();
        ctx.drawImage(this.prev, 0, 0, pw, ph, -e * W, 0, W, H);
        ctx.restore();
        return;
      }
      ctx.clip('evenodd');
      ctx.drawImage(this.prev, 0, 0, pw, ph, 0, 0, W, H);

    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ particles

  private spawn(kind: Particles) {
    const { W, H } = this;
    const p: Particle = { x: Math.random() * W, y: -20, vx: 0, vy: 0, r: 4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 4, life: 6 };
    switch (kind) {
      case 'petals':
        p.vx = 60 + Math.random() * 80;
        p.vy = 50 + Math.random() * 60;
        p.r = 5 + Math.random() * 5;
        p.x = Math.random() * W * 1.2 - W * 0.2;
        break;
      case 'snow':
        p.vx = (Math.random() - 0.3) * 40;
        p.vy = 40 + Math.random() * 60;
        p.r = 2 + Math.random() * 4;
        break;
      case 'embers':
        p.y = H + 10;
        p.vx = (Math.random() - 0.5) * 40;
        p.vy = -(60 + Math.random() * 120);
        p.r = 1.5 + Math.random() * 3;
        break;
      case 'ash':
        p.vx = 20 + Math.random() * 30;
        p.vy = 20 + Math.random() * 40;
        p.r = 2 + Math.random() * 3;
        break;
      case 'rain':
        p.vx = -120;
        p.vy = 900 + Math.random() * 300;
        p.r = 14 + Math.random() * 14;
        break;
      case 'leaves':
        p.vx = 80 + Math.random() * 60;
        p.vy = 40 + Math.random() * 50;
        p.r = 5 + Math.random() * 4;
        break;
      case 'sparkles':
      case 'motes':
        p.y = Math.random() * H;
        p.vx = (Math.random() - 0.5) * 20;
        p.vy = -10 - Math.random() * 25;
        p.r = kind === 'sparkles' ? 3 + Math.random() * 6 : 2 + Math.random() * 5;
        p.life = 2 + Math.random() * 2;
        break;
      case 'shards':
        p.x = W / 2;
        p.y = H / 2;
        const a = Math.random() * Math.PI * 2;
        p.vx = Math.cos(a) * (300 + Math.random() * 400);
        p.vy = Math.sin(a) * (300 + Math.random() * 400);
        p.r = 4 + Math.random() * 10;
        p.life = 1.2;
        break;
    }
    this.particles.push(p);
  }

  private updateParticles(dt: number) {
    const kind = this.pkind;
    if (kind) {
      const rate = kind === 'rain' ? 160 : kind === 'shards' ? 40 : kind === 'sparkles' || kind === 'motes' ? 18 : 30;
      const n = Math.random() < (rate * dt) % 1 ? Math.ceil(rate * dt) : Math.floor(rate * dt);
      if (this.particles.length < 320) for (let i = 0; i < n; i++) this.spawn(kind);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += (p.vx + (kind === 'petals' || kind === 'leaves' ? Math.sin(this.t * 2 + i) * 40 : 0)) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.life <= 0 || p.y > this.H + 40 || p.y < -60 || p.x > this.W + 60) this.particles.splice(i, 1);
    }
  }

  private drawParticles() {
    const ctx = this.ctx;
    const kind = this.pkind;
    if (!kind && !this.particles.length) return;
    const tint = this.shot?.tint;
    for (const p of this.particles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      switch (kind) {
        case 'petals':
          ctx.fillStyle = '#ffb7d0';
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffe3ee';
          ctx.beginPath();
          ctx.ellipse(-p.r * 0.2, -p.r * 0.1, p.r * 0.4, p.r * 0.2, 0, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'leaves':
          ctx.fillStyle = '#7bc45a';
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r, p.r * 0.4, 0, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'embers':
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = tint ?? '#ff8a3d';
          ctx.shadowColor = '#ffb703';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(0, 0, p.r, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'snow':
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.beginPath();
          ctx.arc(0, 0, p.r, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'ash':
          ctx.fillStyle = 'rgba(80,70,70,0.8)';
          ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
          break;
        case 'rain':
          ctx.strokeStyle = 'rgba(200,220,255,0.6)';
          ctx.lineWidth = 1.5;
          ctx.rotate(-p.rot + 0.12);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, p.r);
          ctx.stroke();
          break;
        case 'sparkles':
          ctx.globalAlpha = Math.min(1, p.life);
          this.star(0, 0, p.r, tint ?? '#fff6c8');
          break;
        case 'motes':
          ctx.globalAlpha = Math.min(1, p.life) * 0.7;
          ctx.fillStyle = tint ?? '#c9b8ff';
          ctx.shadowColor = tint ?? '#c9b8ff';
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(0, 0, p.r, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'shards':
          ctx.globalAlpha = Math.min(1, p.life);
          ctx.fillStyle = tint ?? '#fff';
          ctx.beginPath();
          ctx.moveTo(0, -p.r);
          ctx.lineTo(p.r * 0.5, p.r);
          ctx.lineTo(-p.r * 0.5, p.r * 0.6);
          ctx.fill();
          break;
      }
      ctx.restore();
    }
  }

  // ------------------------------------------------------------------ portraits

  /** The current animation frame for a character: blinks and talking mouth. */
  private frameImg(spec: PortraitSpec, expr: Expression, opts: { flip?: boolean; talk?: boolean; glow?: string; seed?: number }): HTMLImageElement {
    const seed = opts.seed ?? 0;
    const tt = this.t + seed * 1.7;
    const blink = tt % 3.1 > 2.95;
    if (opts.glow) return getImg(spec, expr, { flip: opts.flip, glow: opts.glow });
    if (blink) return getImg(spec, expr, { flip: opts.flip, blink: true });
    if (opts.talk && Math.floor(tt * 9) % 2 === 0) return getImg(spec, expr, { flip: opts.flip, talk: true });
    return getImg(spec, expr, { flip: opts.flip });
  }

  private drawImgCrop(img: HTMLImageElement, crop: keyof typeof CROPS, r: Rect, zoom: number, offX = 0, offY = 0, fit: 'cover' | 'width' | 'height' = 'cover') {
    const [sx, sy, sw, sh] = CROPS[crop];
    const scale = (fit === 'width' ? r.w / sw : fit === 'height' ? r.h / sh : Math.max(r.w / sw, r.h / sh)) * zoom;
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = r.x + (r.w - dw) / 2 + offX;
    const dy = r.y + (r.h - dh) / 2 + offY + (crop === 'bust' ? r.h * 0.06 : 0);
    const k = img.naturalWidth ? img.naturalWidth / 200 : 1;
    try {
      this.ctx.drawImage(img, sx * k, sy * k, sw * k, sh * k, dx, dy, dw, dh);
    } catch {
      /* not ready */
    }
  }

  private drawAura(cx: number, cy: number, w: number, h: number, color: string) {
    const ctx = this.ctx;
    const t = this.t;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.1, cx, cy, Math.max(w, h) * 0.75);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.55 + Math.sin(t * 12) * 0.1;
    ctx.fillStyle = g;
    ctx.fillRect(cx - w, cy - h, w * 2, h * 2);
    // flame tongues
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = color;
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2;
      const flick = 0.75 + 0.35 * Math.sin(t * 9 + i * 2.7) + 0.2 * Math.sin(t * 17 + i);
      const rx = w * 0.42;
      const ry = h * 0.5;
      const bx = cx + Math.cos(a) * rx;
      const by = cy + Math.sin(a) * ry;
      const len = (60 + 70 * flick) * (Math.sin(a) < 0 ? 1.4 : 0.6);
      ctx.beginPath();
      ctx.moveTo(bx - Math.sin(a) * 14, by + Math.cos(a) * 14);
      ctx.quadraticCurveTo(bx + Math.cos(a) * len * 0.5, by - len * 0.6, bx + Math.cos(a) * len * 0.3, by - len);
      ctx.quadraticCurveTo(bx + Math.cos(a) * len * 0.2, by - len * 0.4, bx + Math.sin(a) * 14, by - Math.cos(a) * 14);
      ctx.fill();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ backgrounds

  private bg(kind: PanelBg | undefined, r: Rect, color: string | undefined) {
    const ctx = this.ctx;
    const accent = color ?? this.script.accent ?? '#ff3355';
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const t = this.t;
    const grad = (stops: [number, string][], vertical = true) => {
      const g = vertical ? ctx.createLinearGradient(0, r.y, 0, r.y + r.h) : ctx.createLinearGradient(r.x, 0, r.x + r.w, 0);
      for (const [o, c] of stops) g.addColorStop(o, c);
      ctx.fillStyle = g;
      ctx.fillRect(r.x, r.y, r.w, r.h);
    };
    const ridge = (base: number, amp: number, freq: number, color: string, phase = 0, shift = 0) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y + r.h);
      for (let x = 0; x <= r.w + 10; x += 10) {
        const X = x + shift;
        const y = r.y + r.h * base - (Math.sin(X * freq + phase) * 0.6 + Math.sin(X * freq * 2.3 + phase * 2) * 0.3 + Math.abs(Math.sin(X * freq * 0.5 + phase)) * 0.5) * amp;
        ctx.lineTo(r.x + x, y);
      }
      ctx.lineTo(r.x + r.w, r.y + r.h);
      ctx.closePath();
      ctx.fill();
    };
    const pan = t * 12;
    switch (kind) {
      case 'speed': {
        ctx.fillStyle = '#fff';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.fillStyle = '#111';
        for (let i = 0; i < 80; i++) {
          const y = r.y + ((i * 97.3) % r.h);
          const w = 1 + (i % 4);
          const len = r.w * (0.25 + ((i * 13) % 7) / 10);
          const x0 = r.x + ((i * 53 + t * 2400 * ((i % 3) + 1)) % (r.w + len)) - len;
          ctx.fillRect(x0, y, len, w);
        }
        break;
      }
      case 'radial':
      case undefined: {
        const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(r.w, r.h) * 0.7);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(1, accent);
        ctx.fillStyle = g;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        this.focusLines(cx, cy, r, '#000', 0.5);
        break;
      }
      case 'tone': {
        ctx.fillStyle = '#f4f1ea';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.fillStyle = '#3a3a3a';
        for (let y = r.y; y < r.y + r.h; y += 7)
          for (let x = r.x + ((y / 7) % 2) * 3.5; x < r.x + r.w; x += 7) {
            const d = Math.hypot(x - cx, y - cy) / Math.max(r.w, r.h);
            const rad = 2.6 * Math.min(1, d * 1.6);
            if (rad > 0.3) {
              ctx.beginPath();
              ctx.arc(x, y, rad, 0, 6.283);
              ctx.fill();
            }
          }
        break;
      }
      case 'flame': {
        grad([[0, '#6a040f'], [0.6, '#ff7b00'], [1, '#ffef5a']]);
        ctx.fillStyle = 'rgba(255,240,180,0.55)';
        for (let i = 0; i < 26; i++) {
          const x = r.x + ((i * 61) % r.w);
          const hh = r.h * (0.3 + 0.4 * Math.abs(Math.sin(t * 6 + i)));
          ctx.beginPath();
          ctx.moveTo(x - 18, r.y + r.h);
          ctx.quadraticCurveTo(x + Math.sin(t * 9 + i) * 20, r.y + r.h - hh * 0.6, x, r.y + r.h - hh);
          ctx.quadraticCurveTo(x + 10, r.y + r.h - hh * 0.5, x + 18, r.y + r.h);
          ctx.fill();
        }
        break;
      }
      case 'sparkle':
      case 'gold': {
        const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(r.w, r.h) * 0.8);
        g.addColorStop(0, kind === 'gold' ? '#fff6c8' : '#ffffff');
        g.addColorStop(1, kind === 'gold' ? '#d4a017' : '#ff9ecd');
        ctx.fillStyle = g;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * 0.3);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        for (let i = 0; i < 16; i++) {
          ctx.rotate(Math.PI / 8);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.max(r.w, r.h), -40);
          ctx.lineTo(Math.max(r.w, r.h), 40);
          ctx.fill();
        }
        ctx.restore();
        for (let i = 0; i < 22; i++) this.star(r.x + ((i * 83.7) % r.w), r.y + ((i * 47.3 + t * 40) % r.h), 4 + (i % 4) * 3, '#fff');
        break;
      }
      case 'dark':
      case 'storm':
      case 'blood':
      case 'void': {
        ctx.fillStyle = kind === 'blood' ? '#2b0006' : kind === 'storm' ? '#1d2233' : kind === 'void' ? '#05030a' : '#0d0a14';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        if (kind === 'storm' && Math.sin(t * 7) > 0.9) {
          ctx.strokeStyle = '#e0f0ff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          let x = r.x + r.w * 0.7;
          let y = r.y;
          ctx.moveTo(x, y);
          while (y < r.y + r.h) {
            x += (Math.random() - 0.5) * 60;
            y += 30;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        if (kind !== 'void') this.focusLines(cx, cy, r, kind === 'blood' ? '#c1121f' : '#3d3a5c', 0.6);
        break;
      }
      case 'aura': {
        ctx.fillStyle = '#07040d';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        this.focusLines(cx, cy, r, accent, 0.35);
        this.drawAura(cx, cy + r.h * 0.1, r.w * 0.5, r.h * 0.7, accent);
        break;
      }
      case 'sky': {
        grad([[0, '#4a8fe7'], [1, '#cfeaff']]);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        for (let i = 0; i < 6; i++) {
          const x = r.x + ((i * 173 + t * 30) % (r.w + 200)) - 100;
          const y = r.y + r.h * (0.2 + (i % 3) * 0.18);
          for (let j = 0; j < 4; j++) {
            ctx.beginPath();
            ctx.arc(x + j * 28, y + Math.sin(j) * 6, 22 + (j % 2) * 8, 0, 6.283);
            ctx.fill();
          }
        }
        break;
      }
      case 'sunset': {
        grad([[0, '#2a1a5e'], [0.45, '#c0407a'], [0.75, '#ff9e5a'], [1, '#ffd6a5']]);
        ctx.fillStyle = 'rgba(255,240,200,0.9)';
        ctx.beginPath();
        ctx.arc(cx, r.y + r.h * 0.62, r.h * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ridge(0.78, r.h * 0.12, 0.006, '#3b1f4a', 1, pan * 0.3);
        ridge(0.9, r.h * 0.08, 0.01, '#1f1030', 3, pan * 0.6);
        break;
      }
      case 'sakura': {
        grad([[0, '#ffc6dc'], [0.7, '#ffe7f0'], [1, '#fff6f9']]);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.arc(r.x + r.w * 0.78, r.y + r.h * 0.28, r.h * 0.1, 0, Math.PI * 2);
        ctx.fill();
        ridge(0.75, r.h * 0.1, 0.007, '#f49ac1', 0, pan * 0.3);
        ridge(0.88, r.h * 0.08, 0.012, '#d16a98', 2, pan * 0.6);
        for (let i = 0; i < 6; i++) {
          const x = r.x + ((i * 211 - pan) % (r.w + 200) + r.w + 200) % (r.w + 200) - 100;
          ctx.fillStyle = '#5b3a32';
          ctx.fillRect(x - 4, r.y + r.h * 0.8, 8, r.h * 0.2);
          ctx.fillStyle = '#ff8fb8';
          ctx.beginPath();
          ctx.arc(x, r.y + r.h * 0.78, 40, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'forest': {
        grad([[0, '#141028'], [0.6, '#2a2244'], [1, '#0d1a12']]);
        for (let layer = 0; layer < 3; layer++) {
          ctx.fillStyle = ['#2a3a3a', '#1a2a26', '#0c1410'][layer];
          for (let i = 0; i < 18; i++) {
            const x = r.x + ((i * 97 + layer * 41 - pan * (layer + 1) * 0.4) % (r.w + 120) + r.w + 120) % (r.w + 120) - 60;
            const h = r.h * (0.35 + 0.15 * ((i * 7 + layer) % 3)) * (0.7 + layer * 0.15);
            ctx.beginPath();
            ctx.moveTo(x, r.y + r.h - h);
            ctx.lineTo(x + 34 + layer * 10, r.y + r.h);
            ctx.lineTo(x - 34 - layer * 10, r.y + r.h);
            ctx.fill();
          }
        }
        ctx.fillStyle = 'rgba(160,140,255,0.12)';
        ctx.fillRect(r.x, r.y + r.h * 0.6, r.w, r.h * 0.4);
        break;
      }
      case 'snowfield': {
        grad([[0, '#7f9cc7'], [0.6, '#dbe7f6'], [1, '#ffffff']]);
        ridge(0.6, r.h * 0.3, 0.006, '#b8c8e0', 1, pan * 0.2);
        ridge(0.78, r.h * 0.2, 0.009, '#e8f0fa', 2, pan * 0.4);
        break;
      }
      case 'lava': {
        grad([[0, '#1a0505'], [0.55, '#6a1010'], [1, '#ff5a1a']]);
        ctx.fillStyle = '#1a0a0a';
        ctx.beginPath();
        ctx.moveTo(r.x + r.w * 0.25, r.y + r.h);
        ctx.lineTo(r.x + r.w * 0.45, r.y + r.h * 0.4);
        ctx.lineTo(r.x + r.w * 0.55, r.y + r.h * 0.4);
        ctx.lineTo(r.x + r.w * 0.8, r.y + r.h);
        ctx.fill();
        ctx.strokeStyle = `rgba(255,${120 + Math.sin(t * 6) * 40},40,0.9)`;
        ctx.lineWidth = 4;
        for (let i = 0; i < 7; i++) {
          ctx.beginPath();
          let x = r.x + r.w * (0.4 + i * 0.03);
          let y = r.y + r.h * 0.45;
          ctx.moveTo(x, y);
          for (let j = 0; j < 6; j++) {
            x += Math.sin(i * 3 + j) * 18;
            y += r.h * 0.09;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        break;
      }
      case 'dunes': {
        grad([[0, '#ff9e5a'], [0.5, '#ffd08a'], [1, '#f0b860']]);
        ridge(0.7, r.h * 0.12, 0.005, '#e8a85a', 0, pan * 0.3);
        ridge(0.85, r.h * 0.1, 0.008, '#d48a3a', 2, pan * 0.6);
        break;
      }
      case 'swamp': {
        grad([[0, '#3a4a40'], [0.6, '#5a6e52'], [1, '#2a3a28']]);
        ctx.strokeStyle = '#1a2018';
        ctx.lineWidth = 5;
        for (let i = 0; i < 8; i++) {
          const x = r.x + ((i * 171 - pan * 0.5) % (r.w + 100) + r.w + 100) % (r.w + 100) - 50;
          ctx.beginPath();
          ctx.moveTo(x, r.y + r.h);
          ctx.lineTo(x + 6, r.y + r.h * 0.55);
          ctx.lineTo(x + 30, r.y + r.h * 0.45);
          ctx.moveTo(x + 6, r.y + r.h * 0.65);
          ctx.lineTo(x - 22, r.y + r.h * 0.55);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(200,220,190,0.2)';
        ctx.fillRect(r.x, r.y + r.h * 0.65, r.w, r.h * 0.35);
        break;
      }
      case 'throne': {
        grad([[0, '#0a0618'], [0.7, '#2a1a4a'], [1, '#4a2a6a']]);
        for (let i = 0; i < 6; i++) {
          const x = r.x + r.w * (0.08 + i * 0.17);
          ctx.fillStyle = '#1a1030';
          ctx.fillRect(x - 18, r.y + r.h * 0.15, 36, r.h * 0.85);
          ctx.fillStyle = '#d4af37';
          ctx.fillRect(x - 22, r.y + r.h * 0.15, 44, 8);
        }
        const g = ctx.createRadialGradient(cx, r.y + r.h * 0.4, 10, cx, r.y + r.h * 0.4, r.h * 0.6);
        g.addColorStop(0, 'rgba(255,209,102,0.45)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        break;
      }
      case 'ice': {
        grad([[0, '#e0fbfc'], [1, '#5fa8d3']], false);
        this.focusLines(cx, cy, r, '#ffffff', 0.5);
        break;
      }
      case 'board': {
        const sz = Math.max(r.w, r.h) / 8;
        for (let i = 0; i < 10; i++)
          for (let j = 0; j < 9; j++) {
            ctx.fillStyle = (i + j) % 2 ? '#8a5a3c' : '#efe2c2';
            ctx.fillRect(r.x + i * sz - ((t * 30) % (sz * 2)), r.y + j * sz, sz, sz);
          }
        break;
      }
    }
  }

  private focusLines(cx: number, cy: number, r: Rect, color: string, alpha: number) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    const R = Math.hypot(r.w, r.h);
    const n = 90;
    const inner = Math.min(r.w, r.h) * 0.28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.sin(i * 12.9 + Math.floor(this.t * 12)) * 0.02;
      const w = 0.004 + ((i * 7) % 5) * 0.002;
      const ri = inner * (0.8 + ((i * 31) % 10) / 20);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * ri, cy + Math.sin(a) * ri);
      ctx.lineTo(cx + Math.cos(a - w) * R, cy + Math.sin(a - w) * R);
      ctx.lineTo(cx + Math.cos(a + w) * R, cy + Math.sin(a + w) * R);
      ctx.fill();
    }
    ctx.restore();
  }

  private star(x: number, y: number, r: number, c: string) {
    const ctx = this.ctx;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  }

  private letterbox(W: number, H: number, amount = 0.11) {
    const ctx = this.ctx;
    const k = Math.min(1, this.t * 5);
    const bar = H * amount * k;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, bar);
    ctx.fillRect(0, H - bar, W, bar);
    return bar;
  }

  private bigText(text: string, x: number, y: number, size: number, fill: string, opts: { font?: string; stroke?: string; strokeW?: number; align?: CanvasTextAlign; rot?: number } = {}) {
    const ctx = this.ctx;
    const jp = /[　-鿿]/.test(text);
    ctx.save();
    ctx.translate(x, y);
    if (opts.rot) ctx.rotate(opts.rot);
    ctx.font = opts.font ?? (jp ? `900 ${size}px "Noto Serif JP", serif` : `${size}px Bangers, Impact, sans-serif`);
    ctx.textAlign = opts.align ?? 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * (opts.strokeW ?? 0.14);
    ctx.strokeStyle = opts.stroke ?? '#111';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = fill;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  private fitSize(text: string, base: number, maxW: number, font: (s: number) => string) {
    this.ctx.font = font(base);
    const w = this.ctx.measureText(text).width;
    return w > maxW ? base * (maxW / w) : base;
  }

  private wrap(text: string, maxW: number): string[] {
    const ctx = this.ctx;
    const words = text.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  /** Bottom subtitle box with a name plate. */
  private subtitle(name: string | undefined, text: string, W: number, H: number, color = '#ffd166', bar = 0) {
    const ctx = this.ctx;
    const fs = Math.max(16, Math.min(28, W * 0.02));
    ctx.font = `700 ${fs}px Inter, sans-serif`;
    const lines = this.wrap(text, Math.min(W * 0.7, 900));
    const lh = fs * 1.35;
    const boxH = lines.length * lh + fs * 1.4;
    const y = H - bar - boxH - H * 0.03;
    ctx.save();
    const g = ctx.createLinearGradient(0, y, 0, y + boxH);
    g.addColorStop(0, 'rgba(8,5,14,0)');
    g.addColorStop(0.25, 'rgba(8,5,14,0.75)');
    g.addColorStop(1, 'rgba(8,5,14,0.85)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y - fs, W, boxH + fs * 1.6);
    ctx.textAlign = 'center';
    if (name) {
      ctx.font = `900 ${fs * 0.9}px Cinzel, serif`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = fs * 0.28;
      ctx.strokeStyle = '#0b0712';
      ctx.strokeText(name.toUpperCase(), W / 2, y + fs * 0.2);
      ctx.fillStyle = color;
      ctx.fillText(name.toUpperCase(), W / 2, y + fs * 0.2);
    }
    ctx.font = `700 ${fs}px Inter, sans-serif`;
    ctx.fillStyle = '#fff';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 6;
    lines.forEach((l, i) => ctx.fillText(l, W / 2, y + fs * 1.45 + i * lh));
    ctx.restore();
  }

  // ------------------------------------------------------------------ shot renderers

  private drawLetterbox(W: number, H: number, caption: string | undefined, k: number) {
    const bar = this.letterbox(W, H, 0.12);
    if (caption) {
      const ctx = this.ctx;
      ctx.font = `700 ${Math.round(H * 0.035)}px Cinzel, serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.globalAlpha = Math.min(1, k * 4);
      ctx.fillText(caption, W / 2, H - bar / 2 + H * 0.012);
      ctx.globalAlpha = 1;
    }
  }

  private drawCloseup(s: Extract<Shot, { type: 'closeup' }>, W: number, H: number, k: number) {
    const ctx = this.ctx;
    const full: Rect = { x: 0, y: 0, w: W, h: H };
    this.bg(s.bg ?? 'aura', full, s.aura ?? s.actor.color);
    if (s.aura) this.drawAura(W / 2, H * 0.62, W * 0.42, H * 0.75, s.aura);
    const crop = s.crop ?? 'face';
    const move = s.move ?? 'push';
    const zoom = move === 'push' ? 1 + ease(k) * 0.18 : move === 'pull' ? 1.22 - ease(k) * 0.2 : 1.06;
    const offY = move === 'panUp' ? (1 - ease(k)) * H * 0.25 : move === 'panDown' ? -(1 - ease(k)) * H * 0.2 : 0;
    const offX = move === 'drift' ? Math.sin(this.t * 0.6) * W * 0.03 : 0;
    const talking = !!s.text && this.typed < (s.text?.length ?? 0);
    const img = this.frameImg(s.actor.portrait, s.actor.expr ?? 'neutral', { flip: s.flip, talk: talking, glow: s.glow });
    const r: Rect = crop === 'eyes' ? { x: 0, y: H * 0.25, w: W, h: H * 0.5 } : crop === 'bust' ? { x: 0, y: H * 0.04, w: W, h: H * 0.96 } : { x: 0, y: H * 0.02, w: W, h: H * 1.05 };
    if (crop !== 'eyes') {
      // soft rim light behind the character
      const g = ctx.createRadialGradient(W / 2 + offX, H * 0.5, H * 0.1, W / 2 + offX, H * 0.5, H * 0.75);
      g.addColorStop(0, 'rgba(255,255,255,0.28)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    this.drawImgCrop(img, crop, r, zoom, offX, offY, crop === 'eyes' ? 'width' : 'height');
    const bar = this.letterbox(W, H, 0.1);
    if (s.text) this.subtitle(s.actor.name, s.text.slice(0, Math.floor(this.typed)), W, H, s.actor.color, bar);
  }

  private drawSilhouette(s: Extract<Shot, { type: 'silhouette' }>, W: number, H: number, k: number) {
    const ctx = this.ctx;
    const c = s.actor.color;
    const g = ctx.createRadialGradient(W / 2, H * 0.55, 10, W / 2, H * 0.55, Math.max(W, H) * 0.7);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, c);
    g.addColorStop(1, '#05030a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    this.focusLines(W / 2, H * 0.55, { x: 0, y: 0, w: W, h: H }, '#000', 0.6);
    // the character as a pure black silhouette
    const img = getImg(s.actor.portrait, s.actor.expr ?? 'smirk', {});
    const ph = H * (0.95 + ease(k) * 0.06);
    const pw = (ph * 200) / 240;
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(pw));
    off.height = Math.max(1, Math.round(ph));
    const o = off.getContext('2d')!;
    try {
      o.drawImage(img, 0, 0, pw, ph);
    } catch {
      /* ignore */
    }
    o.globalCompositeOperation = 'source-in';
    o.fillStyle = '#05030a';
    o.fillRect(0, 0, pw, ph);
    ctx.drawImage(off, W / 2 - pw / 2, H - ph * 0.98);
    // glowing eyes
    const eyeY = H - ph * 0.98 + ph * (112 / 240);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = c;
    ctx.shadowBlur = 25;
    ctx.fillStyle = '#ffffff';
    const flicker = 0.7 + Math.sin(this.t * 20) * 0.3;
    for (const ex of [78, 122]) {
      ctx.globalAlpha = Math.min(1, this.t * 2) * flicker;
      ctx.beginPath();
      ctx.ellipse(W / 2 - pw / 2 + (ex / 200) * pw, eyeY, pw * 0.05, pw * 0.014, ex < 100 ? 0.15 : -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    const bar = this.letterbox(W, H, 0.12);
    if (s.text && this.t > 0.6) {
      const a = Math.min(1, (this.t - 0.6) * 3);
      ctx.globalAlpha = a;
      const size = this.fitSize(s.text, H * 0.11, W * 0.85, (z) => `900 ${z}px Cinzel, serif`);
      ctx.font = `900 ${size}px Cinzel, serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = size * 0.08;
      ctx.strokeStyle = '#000';
      ctx.strokeText(s.text, W / 2, H - bar - H * 0.12);
      ctx.save();
      ctx.shadowColor = c;
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(s.text, W / 2, H - bar - H * 0.12);
      ctx.restore();
      if (s.sub) {
        ctx.font = `700 ${size * 0.3}px Inter, sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.fillText(s.sub, W / 2, H - bar - H * 0.05);
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawClash(s: Extract<Shot, { type: 'clash' }>, W: number, H: number, k: number) {
    const ctx = this.ctx;
    const hit = 0.32;
    const kk = this.t / this.duration(s);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    const approach = Math.min(1, easeIn(kk / hit));
    const after = kk > hit;
    if (after && !this.flags.has('hit')) {
      this.flags.add('hit');
      this.shake = 34;
      this.chroma = 1;
      sfx('impact');
      for (let i = 0; i < 40; i++) this.particles.push({ x: W / 2, y: H / 2, vx: (Math.random() - 0.5) * 1400, vy: (Math.random() - 0.5) * 900, r: 3 + Math.random() * 8, rot: 0, vr: 6, life: 0.9 });
    }
    const push = after ? Math.sin(this.t * 40) * 6 : 0;
    // left fighter panel
    const mid = W / 2;
    const lx = -W * 0.55 + approach * W * 0.55 + push;
    const rx = W * 0.55 - approach * W * 0.55 - push;
    const half = (side: 'l' | 'r') => {
      ctx.save();
      ctx.beginPath();
      if (side === 'l') {
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx + mid + W * 0.06, 0);
        ctx.lineTo(lx + mid - W * 0.06, H);
        ctx.lineTo(lx, H);
      } else {
        ctx.moveTo(rx + mid + W * 0.06, 0);
        ctx.lineTo(rx + W, 0);
        ctx.lineTo(rx + W, H);
        ctx.lineTo(rx + mid - W * 0.06, H);
      }
      ctx.closePath();
      ctx.clip();
      const a = side === 'l' ? s.left : s.right;
      this.bg('speed', { x: 0, y: 0, w: W, h: H }, a.color);
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = a.color;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      const img = this.frameImg(a.portrait, a.expr ?? 'shout', { flip: side === 'r', seed: side === 'l' ? 0 : 3 });
      const r: Rect = side === 'l' ? { x: lx, y: 0, w: mid, h: H } : { x: rx + mid, y: 0, w: mid, h: H };
      this.drawImgCrop(img, 'face', r, 1.05 + (after ? 0.05 : 0));
      ctx.restore();
    };
    half('l');
    half('r');
    // collision: a soft burst of light where the two meet
    if (approach >= 0.98) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const burst = ctx.createRadialGradient(mid, H / 2, 0, mid, H / 2, H * 0.55);
      burst.addColorStop(0, 'rgba(255,255,255,0.85)');
      burst.addColorStop(0.25, this.script.accent ?? '#ffd166');
      burst.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = after ? Math.max(0, 0.9 - (kk - hit) * 2) : 0.6;
      ctx.fillStyle = burst;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (after && kk < hit + 0.06) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(0, 0, W, H);
    }
    // names
    ctx.save();
    ctx.globalAlpha = approach;
    this.bigText(s.left.name.toUpperCase(), W * 0.04, H * 0.1, H * 0.045, s.left.color, { font: `900 ${H * 0.045}px Cinzel, serif`, align: 'left', strokeW: 0.12 });
    this.bigText(s.right.name.toUpperCase(), W * 0.96, H * 0.9, H * 0.045, s.right.color, { font: `900 ${H * 0.045}px Cinzel, serif`, align: 'right', strokeW: 0.12 });
    ctx.restore();
    if (after && s.text) {
      const pop = Math.min(1, (kk - hit) * 8);
      this.bigText(s.text, W / 2, H / 2, H * 0.3 * (2 - pop), this.script.accent ?? '#ff3355', { rot: -0.08 });
    }
    void k;
  }

  private drawSlash(s: Extract<Shot, { type: 'slash' }>, W: number, H: number, k: number) {
    const ctx = this.ctx;
    const cut = 0.22;
    const t = this.t / this.duration(s);
    // background revealed behind the split: a dark void with a burst of colour
    this.bg('void', { x: 0, y: 0, w: W, h: H }, undefined);
    {
      const acc = this.script.accent ?? '#ff3355';
      const g = ctx.createRadialGradient(W / 2, H * 0.46, 10, W / 2, H * 0.46, Math.max(W, H) * 0.6);
      g.addColorStop(0, acc);
      g.addColorStop(0.35, 'rgba(40,8,20,0.6)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalAlpha = t > cut ? Math.min(0.85, (t - cut) * 3) : 0;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      this.focusLines(W / 2, H * 0.46, { x: 0, y: 0, w: W, h: H }, '#000', 0.7);
      ctx.restore();
    }
    if (s.text && t > cut) {
      const a = Math.min(1, (t - cut) * 5);
      ctx.globalAlpha = a;
      this.bigText(s.text, W / 2, H * 0.46, H * 0.34, this.script.accent ?? '#ff3355', { stroke: '#fff', strokeW: 0.05 });
      if (s.sub) {
        ctx.font = `900 ${H * 0.04}px Cinzel, serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.fillText(s.sub, W / 2, H * 0.78);
      }
      ctx.globalAlpha = 1;
    }
    // the previous frame, cut in two along the diagonal
    const pw = this.prev.width;
    const ph = this.prev.height;
    const sep = t > cut ? ease((t - cut) / 0.5) * H * 0.35 : 0;
    const A: [number, number] = [W * 1.1, -H * 0.1];
    const B: [number, number] = [-W * 0.1, H * 1.1];
    const nx = 0.6;
    const ny = 0.8;
    for (const side of [1, -1]) {
      ctx.save();
      ctx.translate(side * nx * sep, side * ny * sep * -0.3 + side * sep * 0.4);
      ctx.beginPath();
      if (side === 1) {
        ctx.moveTo(A[0], A[1]);
        ctx.lineTo(W * 1.2, H * 1.2);
        ctx.lineTo(B[0], B[1]);
      } else {
        ctx.moveTo(A[0], A[1]);
        ctx.lineTo(-W * 0.2, -H * 0.2);
        ctx.lineTo(B[0], B[1]);
      }
      ctx.closePath();
      ctx.clip();
      if (pw) ctx.drawImage(this.prev, 0, 0, pw, ph, 0, 0, W, H);
      ctx.restore();
    }
    // the blade flash
    if (t < cut + 0.15) {
      const sweep = Math.min(1, t / cut);
      ctx.save();
      ctx.strokeStyle = '#fff';
      ctx.shadowColor = this.script.accent ?? '#9ad1ff';
      ctx.shadowBlur = 40;
      ctx.lineWidth = 6 + (t > cut ? 30 * (1 - (t - cut) / 0.15) : 0);
      ctx.beginPath();
      ctx.moveTo(A[0], A[1]);
      ctx.lineTo(A[0] + (B[0] - A[0]) * sweep, A[1] + (B[1] - A[1]) * sweep);
      ctx.stroke();
      ctx.restore();
    }
    if (t > cut && !this.flags.has('cut')) {
      this.flags.add('cut');
      this.shake = 24;
      this.chroma = 0.8;
      sfx('impact');
    }
    void k;
  }

  private drawShout(s: Extract<Shot, { type: 'shout' }>, W: number, H: number) {
    const ctx = this.ctx;
    const accent = s.actor?.color ?? this.script.accent ?? '#ff3355';
    this.bg(s.bg ?? 'aura', { x: 0, y: 0, w: W, h: H }, accent);
    if (s.actor) {
      ctx.save();
      ctx.globalAlpha = 0.4;
      const img = this.frameImg(s.actor.portrait, s.actor.expr ?? 'shout', { talk: true });
      this.drawImgCrop(img, 'bust', { x: 0, y: H * 0.05, w: W, h: H }, 1.05 + this.t * 0.04, 0, 0, 'height');
      ctx.restore();
    }
    const chars = [...s.text];
    const jp = /[　-鿿]/.test(s.text);
    let size = H * (jp ? 0.26 : 0.2);
    const font = (z: number) => (jp ? `900 ${z}px "Noto Serif JP", serif` : `${z}px Bangers, Impact, sans-serif`);
    size = this.fitSize(s.text, size, W * 0.9, font);
    ctx.font = font(size);
    const total = ctx.measureText(s.text).width;
    let x = W / 2 - total / 2;
    chars.forEach((ch, i) => {
      const t0 = 0.12 + i * 0.07;
      const lt = this.t - t0;
      const cw = ctx.measureText(ch).width;
      if (lt > 0) {
        if (!this.flags.has(`c${i}`)) {
          this.flags.add(`c${i}`);
          this.shake = Math.max(this.shake, 12);
          if (i % 2 === 0) sfx('move');
        }
        const pop = Math.min(1, lt * 9);
        const sc = 1 + (1 - pop) * 1.8;
        ctx.save();
        ctx.globalAlpha = pop;
        ctx.translate(x + cw / 2, H * 0.5 + Math.sin(i * 1.7) * size * 0.06);
        ctx.scale(sc, sc);
        ctx.rotate((i % 2 ? 1 : -1) * 0.05);
        this.bigText(ch, 0, 0, size, accent, { font: font(size), strokeW: 0.16 });
        ctx.restore();
      }
      x += cw;
    });
    if (s.sub && this.t > 0.12 + chars.length * 0.07) {
      ctx.font = `900 ${H * 0.04}px Cinzel, serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.shadowColor = '#000';
      ctx.shadowBlur = 8;
      ctx.fillText(s.sub, W / 2, H * 0.78);
      ctx.shadowBlur = 0;
    }
  }

  private drawFlashback(s: Extract<Shot, { type: 'flashback' }>, W: number, H: number, k: number) {
    const ctx = this.ctx;
    const g = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, Math.max(W, H) * 0.7);
    g.addColorStop(0, '#f3e2c0');
    g.addColorStop(1, '#5a3d22');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.filter = 'grayscale(1) sepia(0.85) contrast(1.1)';
    if (s.actor) {
      const img = getImg(s.actor.portrait, s.actor.expr ?? 'neutral', {});
      this.drawImgCrop(img, 'bust', { x: W * 0.3, y: H * 0.03, w: W * 0.4, h: H * 0.6 }, 1 + k * 0.05, 0, 0, 'height');
    } else if (s.piece) this.drawPiece(s.piece, 'w', { x: W * 0.3, y: H * 0.1, w: W * 0.4, h: H * 0.7 });
    else {
      // an ink-brush ensō circle, drawn stroke by stroke
      const R = Math.min(W, H) * 0.26;
      const sweep = Math.min(1, k * 2.2) * Math.PI * 1.85;
      ctx.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        const a0 = -Math.PI * 0.4 + (sweep * i) / 26;
        const a1 = -Math.PI * 0.4 + (sweep * (i + 1)) / 26;
        ctx.strokeStyle = 'rgba(40,24,12,0.75)';
        ctx.lineWidth = R * (0.16 - 0.1 * (i / 26)) * (0.8 + 0.2 * Math.sin(i * 1.7));
        ctx.beginPath();
        ctx.arc(W / 2, H * 0.42, R, a0, a1 + 0.02);
        ctx.stroke();
      }
    }
    ctx.restore();
    // film grain & scratches
    ctx.fillStyle = 'rgba(60,40,20,0.15)';
    for (let i = 0; i < 300; i++) ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2);
    ctx.strokeStyle = 'rgba(255,250,230,0.35)';
    for (let i = 0; i < 3; i++) {
      const x = (Math.sin(this.t * 3 + i * 7) * 0.5 + 0.5) * W;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 8, H);
      ctx.stroke();
    }
    // vignette
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(30,15,5,0.75)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
    const fs = Math.max(18, Math.min(30, W * 0.022));
    ctx.font = `italic 600 ${fs}px "Noto Serif JP", Cinzel, serif`;
    ctx.textAlign = 'center';
    const lines = this.wrap(s.text, W * 0.7);
    const shown = Math.floor(Math.min(1, k * 1.6) * s.text.length);
    let count = 0;
    lines.forEach((l, i) => {
      const part = l.slice(0, Math.max(0, shown - count));
      count += l.length + 1;
      ctx.fillStyle = '#fff6e0';
      ctx.shadowColor = '#000';
      ctx.shadowBlur = 8;
      ctx.fillText(part, W / 2, H * 0.76 + i * fs * 1.4);
    });
    ctx.shadowBlur = 0;
  }

  private drawScene(s: Extract<Shot, { type: 'scene' }>, W: number, H: number, k: number) {
    const ctx = this.ctx;
    this.bg(s.bg, { x: 0, y: 0, w: W, h: H }, undefined);
    if (s.piece) {
      ctx.save();
      const g = ctx.createRadialGradient(W / 2, H * 0.58, 10, W / 2, H * 0.58, H * 0.4);
      g.addColorStop(0, 'rgba(255,240,200,0.45)');
      g.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 0.92;
      this.drawPiece(s.piece, s.pieceColor ?? 'b', { x: W * 0.35, y: H * 0.3, w: W * 0.3, h: H * 0.5 });
      ctx.restore();
    }
    const bar = this.letterbox(W, H, 0.12);
    if (s.title) {
      const a = Math.min(1, Math.max(0, (this.t - 0.3) * 2.5));
      ctx.globalAlpha = a;
      const sf = (z: number) => (/\d/.test(s.title!) ? `${z * 1.3}px Bangers, Impact, sans-serif` : `900 ${z}px Cinzel, serif`);
      const size = this.fitSize(s.title, H * 0.085, W * 0.86, sf);
      ctx.font = sf(size);
      ctx.textAlign = 'center';
      const ty = (s.piece ? H * 0.24 : H * 0.44) + (1 - a) * 20;
      // a soft dark band so the title reads on any backdrop
      const band = ctx.createLinearGradient(0, ty - size * 1.1, 0, ty + size * 0.6);
      band.addColorStop(0, 'rgba(0,0,0,0)');
      band.addColorStop(0.5, 'rgba(8,4,16,0.42)');
      band.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = band;
      ctx.fillRect(0, ty - size * 1.1, W, size * 1.7);
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * 0.13;
      ctx.strokeStyle = '#07040d';
      ctx.strokeText(s.title, W / 2, ty);
      ctx.shadowColor = 'rgba(255,209,102,0.55)';
      ctx.shadowBlur = size * 0.35;
      ctx.fillStyle = '#fff';
      ctx.fillText(s.title, W / 2, ty);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
    if (s.caption) {
      const a = Math.min(1, Math.max(0, (this.t - 0.9) * 2));
      ctx.globalAlpha = a;
      const fs = Math.max(16, Math.min(26, W * 0.019));
      ctx.font = `italic 600 ${fs}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      const lines = this.wrap(s.caption, W * 0.7);
      const cy = H - bar - H * 0.1;
      const cb = ctx.createLinearGradient(0, cy - fs * 1.6, 0, cy + lines.length * fs * 1.4);
      cb.addColorStop(0, 'rgba(0,0,0,0)');
      cb.addColorStop(0.45, 'rgba(8,4,16,0.5)');
      cb.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cb;
      ctx.fillRect(0, cy - fs * 1.6, W, lines.length * fs * 1.4 + fs * 1.6);
      ctx.fillStyle = '#fff';
      ctx.shadowColor = '#000';
      ctx.shadowBlur = 10;
      lines.forEach((l, i) => ctx.fillText(l, W / 2, cy + i * fs * 1.4));
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
    void k;
  }

  private drawLineup(s: Extract<Shot, { type: 'lineup' }>, W: number, H: number) {
    const ctx = this.ctx;
    ctx.fillStyle = '#07040d';
    ctx.fillRect(0, 0, W, H);
    const n = s.actors.length;
    const slant = W * 0.04;
    const sw = (W + slant) / n;
    s.actors.forEach((a, i) => {
      const t0 = 0.15 + i * 0.22;
      const lt = this.t - t0;
      if (lt <= 0) return;
      if (!this.flags.has(`a${i}`)) {
        this.flags.add(`a${i}`);
        sfx('whoosh');
        this.shake = Math.max(this.shake, 6);
      }
      const k = ease(lt * 4);
      const x0 = i * sw - slant;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x0 + slant, 0);
      ctx.lineTo(x0 + sw + slant - 4, 0);
      ctx.lineTo(x0 + sw - 4, H);
      ctx.lineTo(x0, H);
      ctx.closePath();
      ctx.clip();
      ctx.translate(0, (1 - k) * H * 0.3);
      ctx.globalAlpha = k;
      if (s.silhouette) {
        const cx = x0 + (sw + slant) / 2;
        const g = ctx.createRadialGradient(cx, H * 0.48, 4, cx, H * 0.48, Math.max(sw, H * 0.5));
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.3, a.color);
        g.addColorStop(1, '#07040d');
        ctx.fillStyle = g;
      } else {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, a.color);
        g.addColorStop(1, '#07040d');
        ctx.fillStyle = g;
      }
      ctx.fillRect(x0, 0, sw + slant, H);
      const img = getImg(a.portrait, a.expr ?? 'smirk', {});
      if (s.silhouette) {
        const off = document.createElement('canvas');
        off.width = Math.round(sw + slant);
        off.height = H;
        const o = off.getContext('2d')!;
        const r: Rect = { x: 0, y: H * 0.1, w: sw + slant, h: H * 0.9 };
        const [sx, sy, swd, shd] = CROPS.bust;
        const scale = Math.max(r.w / swd, r.h / shd);
        const kk = img.naturalWidth ? img.naturalWidth / 200 : 1;
        try {
          o.drawImage(img, sx * kk, sy * kk, swd * kk, shd * kk, (r.w - swd * scale) / 2, r.y, swd * scale, shd * scale);
        } catch {
          /* ignore */
        }
        o.globalCompositeOperation = 'source-in';
        o.fillStyle = '#05030a';
        o.fillRect(0, 0, off.width, off.height);
        ctx.drawImage(off, x0, 0);
        ctx.fillStyle = a.color;
        ctx.shadowColor = a.color;
        ctx.shadowBlur = 16;
        const ey = H * 0.1 + ((112 / 240) * (swd * scale) * 240) / 200;
        const exL = x0 + (sw + slant) / 2 - swd * scale * 0.11;
        ctx.fillRect(exL - 10, ey - 2, 18, 4);
        ctx.fillRect(exL + swd * scale * 0.22 - 8, ey - 2, 18, 4);
        ctx.shadowBlur = 0;
      } else this.drawImgCrop(img, 'bust', { x: x0, y: H * 0.1, w: sw + slant, h: H * 0.9 }, 1);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate(x0 + sw / 2 + slant / 2, H * 0.86);
      ctx.rotate(-Math.PI / 2);
      ctx.font = `900 ${Math.min(28, sw * 0.16)}px Cinzel, serif`;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff';
      ctx.shadowColor = '#000';
      ctx.shadowBlur = 8;
      ctx.fillText(s.silhouette ? '???' : a.name.toUpperCase(), 0, 0);
      ctx.restore();
    });
    const bar = this.letterbox(W, H, 0.1);
    if (s.title) {
      ctx.font = `900 ${H * 0.05}px Cinzel, serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.fillText(s.title, W / 2, bar - H * 0.02 > 0 ? bar * 0.75 : H * 0.07);
    }
    if (s.caption) {
      ctx.font = `600 ${Math.max(15, H * 0.026)}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText(s.caption, W / 2, H - bar * 0.4);
    }
  }

  // ------------------------------------------------------------------ classic shots

  private layout(kind: string, n: number, W: number, H: number): Rect[] {
    const m = Math.min(W, H) * 0.025;
    const g = m * 0.7;
    if (kind === 'single' || n === 1) return [{ x: m, y: m, w: W - 2 * m, h: H - 2 * m }];
    if (kind === 'split' && n === 2) {
      const sl = W * 0.08;
      return [
        { x: m, y: m, w: W / 2, h: H - 2 * m, poly: [[m, m], [W / 2 + sl - g, m], [W / 2 - sl - g, H - m], [m, H - m]] },
        { x: W / 2 - sl, y: m, w: W / 2, h: H - 2 * m, poly: [[W / 2 + sl + g, m], [W - m, m], [W - m, H - m], [W / 2 - sl + g, H - m]] },
      ];
    }
    if (kind === 'diagonal') {
      const top: [number, number][] = [[m, m], [W - m, m], [W - m, H * 0.38], [m, H * 0.62]];
      const bot: [number, number][] = [[m, H * 0.62 + g * 2], [W - m, H * 0.38 + g * 2], [W - m, H - m], [m, H - m]];
      return [
        { x: m, y: m, w: W - 2 * m, h: H * 0.62, poly: top },
        { x: m, y: H * 0.38, w: W - 2 * m, h: H * 0.62 - m, poly: bot },
      ].slice(0, n);
    }
    if (kind === 'stack') {
      const h = (H - 2 * m - g * (n - 1)) / n;
      return Array.from({ length: n }, (_, i) => ({ x: m, y: m + i * (h + g), w: W - 2 * m, h }));
    }
    if (kind === 'quad') {
      const w = (W - 2 * m - g) / 2;
      const h = (H - 2 * m - g) / 2;
      const sk = W * 0.03;
      const quad: Rect[] = [
        { x: m, y: m, w, h, poly: [[m, m], [m + w + sk, m], [m + w - sk, m + h], [m, m + h]] },
        { x: m + w + g, y: m, w, h, poly: [[m + w + sk + g, m], [W - m, m], [W - m, m + h], [m + w - sk + g, m + h]] },
        { x: m, y: m + h + g, w, h, poly: [[m, m + h + g], [m + w - sk, m + h + g], [m + w + sk, H - m], [m, H - m]] },
        { x: m + w + g, y: m + h + g, w, h, poly: [[m + w - sk + g, m + h + g], [W - m, m + h + g], [W - m, H - m], [m + w + sk + g, H - m]] },
      ];
      return quad.slice(0, n);
    }
    const lw = W * 0.55;
    const tri: Rect[] = [
      { x: m, y: m, w: lw, h: H - 2 * m, poly: [[m, m], [lw + W * 0.05, m], [lw - W * 0.05, H - m], [m, H - m]] },
      { x: lw - W * 0.03, y: m, w: W - lw, h: H / 2 - m, poly: [[lw + W * 0.05 + g, m], [W - m, m], [W - m, H / 2 - g / 2], [lw + g, H / 2 - g / 2]] },
      { x: lw - W * 0.06, y: H / 2, w: W - lw + W * 0.05, h: H / 2 - m, poly: [[lw + g, H / 2 + g / 2], [W - m, H / 2 + g / 2], [W - m, H - m], [lw - W * 0.05 + g, H - m]] },
    ];
    return tri.slice(0, n);
  }

  private drawPanels(s: Extract<Shot, { type: 'panels' }>, W: number, H: number) {
    const ctx = this.ctx;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    const rects = this.layout(s.layout, s.panels.length, W, H);
    s.panels.forEach((p, i) => {
      const r = rects[i];
      if (!r) return;
      const appear = Math.min(1, Math.max(0, (this.t - i * 0.26) / 0.22));
      if (appear <= 0) return;
      if (!this.flags.has(`p${i}`)) {
        this.flags.add(`p${i}`);
        if (i > 0) {
          sfx('whoosh');
          this.shake = Math.max(this.shake, (s.shake ?? 0) * 0.6);
        }
      }
      ctx.save();
      ctx.globalAlpha = appear;
      ctx.translate((1 - ease(appear)) * (i % 2 ? 80 : -80), (1 - ease(appear)) * 20);
      ctx.beginPath();
      if (r.poly) {
        ctx.moveTo(r.poly[0][0], r.poly[0][1]);
        for (const [x, y] of r.poly.slice(1)) ctx.lineTo(x, y);
        ctx.closePath();
      } else ctx.rect(r.x, r.y, r.w, r.h);
      ctx.save();
      ctx.clip();
      this.bg(p.bg, r, p.bgColor);
      if (p.aura) this.drawAura(r.x + r.w / 2, r.y + r.h * 0.65, r.w * 0.45, r.h * 0.8, p.aura);
      if (p.piece) this.drawPiece(p.piece, p.pieceColor ?? 'w', r);
      else if (p.relicColor) this.drawRelic(p.relicColor, r);
      else if (p.portrait) {
        const talking = !!p.text && p.talk !== false && this.t - i * 0.26 < 1.6;
        const img = this.frameImg(p.portrait, p.expr ?? 'neutral', { flip: p.flip, talk: talking, glow: p.glow, seed: i });
        const crop = p.crop ?? 'bust';
        const zoom = 1 + this.t * 0.04;
        this.drawImgCrop(img, crop, r, zoom, Math.sin(this.t * 0.7 + i) * 4, 0, crop === 'eyes' || crop === 'mouth' ? 'width' : 'cover');
      }
      if (p.sfx) this.drawSfx(p.sfx, r, i);
      ctx.restore();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#111';
      ctx.stroke();
      if (p.text) this.bubble(p.text, r, p.speaker, i);
      if (p.caption) this.captionBox(p.caption, r);
      ctx.restore();
    });
  }

  private drawPiece(type: PieceType, color: 'w' | 'b', r: Rect) {
    const ctx = this.ctx;
    const glyph: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
    const size = Math.min(r.w, r.h) * 0.85 * (1 + this.t * 0.05);
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2 + size * 0.05);
    ctx.rotate(Math.sin(this.t * 2) * 0.03 - 0.06);
    ctx.font = `${size}px "Noto Serif JP", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = size * 0.05;
    ctx.strokeStyle = color === 'w' ? '#111' : '#fff';
    ctx.strokeText(glyph[type], 0, 0);
    ctx.fillStyle = color === 'w' ? '#fdf6e3' : '#1b1224';
    ctx.fillText(glyph[type], 0, 0);
    ctx.restore();
  }

  private drawRelic(color: string, r: Rect) {
    const ctx = this.ctx;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2 + Math.sin(this.t * 2) * 6;
    const s = Math.min(r.w, r.h) * 0.3;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(cx, cy, s * 0.2, cx, cy, s * 2.6);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    // light rays
    ctx.translate(cx, cy);
    ctx.rotate(this.t * 0.25);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(s * 3, -s * 0.12);
      ctx.lineTo(s * 3, s * 0.12);
      ctx.fill();
    }
    ctx.restore();
    // the gem: a cut brilliant seen from the side
    ctx.save();
    ctx.translate(cx, cy);
    const w = s;
    const top = -s * 0.55;
    const girdle = -s * 0.1;
    const tip = s * 1.0;
    const facets: [number, number][][] = [
      [[-w * 0.55, top], [w * 0.55, top], [w * 0.3, girdle], [-w * 0.3, girdle]],
      [[-w * 0.55, top], [-w * 0.3, girdle], [-w, girdle]],
      [[w * 0.55, top], [w, girdle], [w * 0.3, girdle]],
      [[-w, girdle], [-w * 0.3, girdle], [0, tip]],
      [[-w * 0.3, girdle], [w * 0.3, girdle], [0, tip]],
      [[w * 0.3, girdle], [w, girdle], [0, tip]],
    ];
    const shades = [0.35, 0.15, -0.1, -0.05, 0.2, -0.3];
    facets.forEach((f, i) => {
      ctx.beginPath();
      ctx.moveTo(f[0][0], f[0][1]);
      for (const [x, y] of f.slice(1)) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.fillStyle = shades[i] > 0 ? `rgba(255,255,255,${shades[i]})` : `rgba(0,0,0,${-shades[i]})`;
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.stroke();
    });
    this.star(-w * 0.25, top + s * 0.12, s * 0.16 * (0.7 + 0.3 * Math.sin(this.t * 6)), '#ffffff');
    ctx.restore();
  }

  private drawSfx(text: string, r: Rect, i: number) {
    const ctx = this.ctx;
    const jp = /[　-鿿]/.test(text);
    const font = (z: number) => (jp ? `900 ${z}px "Noto Serif JP", serif` : `${z}px Bangers, Impact, sans-serif`);
    let size = Math.min(r.w, r.h) * (jp ? 0.3 : 0.24) * (1 + Math.max(0, 0.3 - this.t) * 2);
    size = this.fitSize(text, size, r.w * 0.8, font);
    ctx.save();
    ctx.translate(r.x + r.w * (i % 2 ? 0.3 : 0.7), r.y + r.h * 0.28);
    ctx.rotate(i % 2 ? -0.18 : 0.14);
    ctx.font = font(size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.16;
    ctx.strokeStyle = '#111';
    ctx.strokeText(text, 0, 0);
    ctx.lineWidth = size * 0.06;
    ctx.strokeStyle = '#fff';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = this.script.accent ?? '#ff3355';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  private bubble(text: string, r: Rect, speaker: string | undefined, i: number) {
    const ctx = this.ctx;
    const fs = Math.max(15, Math.min(28, r.w * 0.045));
    ctx.font = `700 ${fs}px Inter, sans-serif`;
    const maxW = Math.min(r.w * 0.6, 440);
    const lines = this.wrap(text, maxW);
    const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + fs * 1.6;
    const bh = lines.length * fs * 1.3 + fs * 1.2;
    const left = i % 2 === 0;
    const bx = left ? r.x + r.w * 0.06 : r.x + r.w - bw - r.w * 0.06;
    const by = r.y + r.h - bh - r.h * 0.08;
    const shout = text.includes('!');
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    if (shout) {
      // spiky shout bubble
      const cx = bx + bw / 2;
      const cy = by + bh / 2;
      const rx = bw / 2 + fs * 0.7;
      const ry = bh / 2 + fs * 0.6;
      for (let k = 0; k <= 28; k++) {
        const a = (k / 28) * Math.PI * 2;
        const rr = k % 2 ? 0.86 : 1.1;
        ctx.lineTo(cx + Math.cos(a) * rx * rr, cy + Math.sin(a) * ry * rr);
      }
    } else ctx.ellipse(bx + bw / 2, by + bh / 2, bw / 2 + fs * 0.4, bh / 2 + fs * 0.25, 0, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.textAlign = 'center';
    lines.forEach((l, j) => ctx.fillText(l, bx + bw / 2, by + fs * 1.35 + j * fs * 1.3));
    if (speaker) {
      ctx.font = `700 ${fs * 0.7}px Cinzel, serif`;
      const sw = ctx.measureText(speaker).width + 16;
      ctx.fillStyle = '#111';
      ctx.fillRect(bx + bw / 2 - sw / 2, by - fs * 0.75, sw, fs * 1.05);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(speaker, bx + bw / 2, by + fs * 0.05);
    }
    ctx.restore();
  }

  private captionBox(text: string, r: Rect) {
    const ctx = this.ctx;
    const fs = Math.max(14, Math.min(22, r.w * 0.032));
    ctx.font = `600 ${fs}px Cinzel, serif`;
    const lines = this.wrap(text, r.w * 0.62);
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 24;
    const h = lines.length * fs * 1.35 + 14;
    ctx.fillStyle = '#fffbe6';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3;
    ctx.fillRect(r.x + 14, r.y + 14, w, h);
    ctx.strokeRect(r.x + 14, r.y + 14, w, h);
    ctx.fillStyle = '#111';
    ctx.textAlign = 'left';
    lines.forEach((l, j) => ctx.fillText(l, r.x + 26, r.y + 14 + fs * 1.15 + j * fs * 1.35));
  }

  private drawImpact(s: Extract<Shot, { type: 'impact' }>, W: number, H: number, k: number) {
    const ctx = this.ctx;
    const inv = Math.floor(this.t * 12) % 2 === 0 && this.t < 0.3;
    ctx.fillStyle = inv ? '#000' : '#fff';
    ctx.fillRect(0, 0, W, H);
    this.focusLines(W / 2, H / 2, { x: 0, y: 0, w: W, h: H }, inv ? '#fff' : '#000', 0.9);
    if (s.text) {
      const jp = /[　-鿿]/.test(s.text);
      const font = (z: number) => (jp ? `900 ${z}px "Noto Serif JP", serif` : `${z}px Bangers, Impact, sans-serif`);
      let size = Math.min(W * (jp ? 0.22 : 0.16), H * 0.35) * (1 + Math.max(0, 0.25 - this.t) * 3);
      size = this.fitSize(s.text, size, W * 0.9, font);
      ctx.save();
      ctx.translate(W / 2, H * 0.48);
      ctx.rotate(-0.05);
      ctx.font = font(size);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * 0.14;
      ctx.strokeStyle = inv ? '#fff' : '#000';
      ctx.strokeText(s.text, 0, 0);
      ctx.fillStyle = this.script.accent ?? '#ff3355';
      ctx.fillText(s.text, 0, 0);
      ctx.restore();
    }
    if (s.sub) {
      const size = this.fitSize(s.sub, Math.round(H * 0.04), W * 0.9, (z) => `700 ${z}px Cinzel, serif`);
      ctx.font = `700 ${size}px Cinzel, serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = inv ? '#fff' : '#111';
      ctx.globalAlpha = Math.min(1, k * 3);
      ctx.fillText(s.sub, W / 2, H * 0.8);
      ctx.globalAlpha = 1;
    }
  }

  private drawTitle(s: Extract<Shot, { type: 'title' }>, W: number, H: number, k: number) {
    const ctx = this.ctx;
    this.bg(s.bg ?? 'dark', { x: 0, y: 0, w: W, h: H }, s.color);
    if (s.actor) {
      // the character towers behind the name, sliding in from the right
      const slide = ease(this.t / 0.5);
      ctx.save();
      ctx.globalAlpha = 0.9 * slide;
      const img = this.frameImg(s.actor.portrait, s.actor.expr ?? 'smirk', { flip: true });
      this.drawImgCrop(img, 'bust', { x: W * 0.52, y: H * 0.04, w: W * 0.48, h: H * 0.96 }, 1 + this.t * 0.03, (1 - slide) * W * 0.2, 0, 'height');
      const fade = ctx.createLinearGradient(0, 0, W, 0);
      fade.addColorStop(0.4, 'rgba(7,4,13,0.95)');
      fade.addColorStop(0.7, 'rgba(7,4,13,0.1)');
      fade.addColorStop(1, 'rgba(7,4,13,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    const bar = H * 0.14;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, bar);
    ctx.fillRect(0, H - bar, W, bar);
    const appear = Math.min(1, k * 5);
    let size = Math.min(W * 0.075, H * 0.12);
    const tx = s.actor ? W * 0.28 : W / 2;
    const tFont = (z: number) => (/\d/.test(s.text) ? `${z * 1.25}px Bangers, Impact, sans-serif` : `900 ${z}px Cinzel, serif`);
    size = this.fitSize(s.text, size, s.actor ? W * 0.5 : W * 0.86, tFont);
    ctx.save();
    ctx.translate(tx, H * 0.47);
    ctx.scale(1 + (1 - appear) * 0.5, 1 + (1 - appear) * 0.5);
    ctx.globalAlpha = appear;
    ctx.font = tFont(size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,0,80,0.6)';
    ctx.fillText(s.text, -3, 0);
    ctx.fillStyle = 'rgba(0,200,255,0.6)';
    ctx.fillText(s.text, 3, 0);
    ctx.lineWidth = size * 0.08;
    ctx.strokeStyle = '#000';
    ctx.strokeText(s.text, 0, 0);
    ctx.fillStyle = s.color ?? '#ffd166';
    ctx.fillText(s.text, 0, 0);
    if (s.sub) {
      const sub = this.fitSize(s.sub, size * 0.32, s.actor ? W * 0.5 : W * 0.8, (z) => `600 ${z}px Inter, sans-serif`);
      ctx.font = `600 ${sub}px Inter, sans-serif`;
      ctx.lineWidth = sub * 0.3;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeText(s.sub, 0, size * 0.95);
      ctx.fillStyle = '#fff';
      ctx.fillText(s.sub, 0, size * 0.95);
    }
    ctx.restore();
  }

  private drawDialogue(s: Extract<Shot, { type: 'dialogue' }>, W: number, H: number) {
    const ctx = this.ctx;
    this.bg(s.bg ?? 'tone', { x: 0, y: 0, w: W, h: H }, undefined);
    const right = s.side === 'right';
    const ph = H * 0.95;
    const pw = (ph * 200) / 240;
    const slide = ease(this.t / 0.35);
    // the listener, dimmed on the opposite side
    if (s.other) {
      ctx.save();
      ctx.globalAlpha = slide;
      ctx.filter = 'brightness(0.42) saturate(0.6)';
      const oimg = this.frameImg(s.other.portrait, s.other.expr ?? 'neutral', { flip: !right, seed: 5 });
      try {
        ctx.drawImage(oimg, right ? W * 0.02 : W - pw * 0.9 - W * 0.02, H - ph * 0.9, pw * 0.9, ph * 0.9);
      } catch {
        /* ignore */
      }
      ctx.restore();
    }
    const talking = this.typed < s.text.length;
    const img = this.frameImg(s.portrait, s.expr ?? 'neutral', { flip: right, talk: talking });
    const bob = talking ? Math.sin(this.t * 18) * 2 : 0;
    const px = right ? W - pw - W * 0.03 + (1 - slide) * 120 : W * 0.03 - (1 - slide) * 120;
    ctx.save();
    ctx.globalAlpha = slide;
    try {
      ctx.drawImage(img, px, H - ph + bob, pw, ph);
    } catch {
      /* ignore */
    }
    ctx.restore();
    // text box
    const bx = W * 0.06;
    const bw = W * 0.88;
    const bh = H * 0.25;
    const by = H - bh - H * 0.04;
    ctx.save();
    const g = ctx.createLinearGradient(0, by, 0, by + bh);
    g.addColorStop(0, 'rgba(26,16,42,0.94)');
    g.addColorStop(1, 'rgba(10,6,18,0.96)');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx + 20, by);
    ctx.lineTo(bx + bw, by);
    ctx.lineTo(bx + bw - 20, by + bh);
    ctx.lineTo(bx, by + bh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // name plate
    const fs = Math.max(17, Math.min(28, W * 0.02));
    ctx.font = `900 ${fs * 1.05}px Cinzel, serif`;
    const nw = ctx.measureText(s.speaker).width + 40;
    const nx = right ? bx + bw - nw - 40 : bx + 40;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(nx + 12, by - fs * 0.9);
    ctx.lineTo(nx + nw + 12, by - fs * 0.9);
    ctx.lineTo(nx + nw, by + fs * 0.35);
    ctx.lineTo(nx, by + fs * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1b1224';
    ctx.textAlign = 'left';
    ctx.fillText(s.speaker, nx + 20, by - fs * 0.05);
    ctx.font = `600 ${fs}px Inter, sans-serif`;
    ctx.fillStyle = '#f6efe2';
    const lines = this.wrap(s.text.slice(0, Math.floor(this.typed)), bw - 80);
    lines.forEach((l, i) => ctx.fillText(l, bx + 40, by + fs * 2.1 + i * fs * 1.45));
    if (this.typed >= s.text.length && Math.floor(this.t * 2) % 2 === 0) {
      ctx.fillStyle = '#ffd166';
      ctx.fillText('▼', bx + bw - 50, by + bh - 16);
    }
    ctx.restore();
    if (talking && s.text.includes('!') && Math.floor(this.typed) % 7 === 0) this.shake = Math.max(this.shake, 3);
  }
}

export type { Actor2, Panel };
