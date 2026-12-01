import type { CutsceneScript, Panel, PanelBg, Shot } from './types';
import { portraitDataUrl } from './portrait/portrait';
import type { PieceType } from '../core/types';
import { sfx } from '../audio/audio';

/** Canvas-based manga/anime cutscene renderer with a simple shot timeline. */

const imgCache = new Map<string, HTMLImageElement>();

function loadImage(src: string): Promise<HTMLImageElement> {
  const hit = imgCache.get(src);
  if (hit && hit.complete) return Promise.resolve(hit);
  return new Promise((resolve) => {
    const img = hit ?? new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
    if (!hit) {
      img.src = src;
      imgCache.set(src, img);
    }
  });
}

function panelSrc(p: Panel) {
  return p.portrait ? portraitDataUrl(p.portrait, p.expr ?? 'neutral', { flip: p.flip }) : null;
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
  onEnd(): void;
}

export class CutscenePlayer {
  private ctx: CanvasRenderingContext2D;
  private shotIdx = 0;
  private t = 0;
  private raf = 0;
  private last = 0;
  private done = false;
  private shake = 0;
  private images: (HTMLImageElement | null)[][] = [];
  private typed = 0;

  constructor(private canvas: HTMLCanvasElement, private script: CutsceneScript, private hooks: PlayerHooks) {
    this.ctx = canvas.getContext('2d')!;
  }

  async start() {
    // preload all portraits
    this.images = await Promise.all(
      this.script.shots.map(async (s) => {
        if (s.type === 'panels') return Promise.all(s.panels.map((p) => (panelSrc(p) ? loadImage(panelSrc(p)!) : Promise.resolve(null))));
        if (s.type === 'dialogue') return [await loadImage(portraitDataUrl(s.portrait, s.expr ?? 'neutral', { flip: s.side === 'right' }))];
        return [];
      }),
    );
    try {
      await document.fonts.ready;
    } catch {
      /* ignore */
    }
    this.enterShot();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private get shot(): Shot | undefined {
    return this.script.shots[this.shotIdx];
  }

  private duration(s: Shot) {
    if (s.type === 'dialogue') return s.duration ?? Math.max(2.4, 1.2 + s.text.length * 0.045);
    return s.duration;
  }

  private enterShot() {
    const s = this.shot;
    if (!s) return;
    this.t = 0;
    this.typed = 0;
    if (s.type === 'impact') {
      this.shake = 26;
      sfx('impact');
    } else if (s.type === 'panels') {
      this.shake = s.shake ?? 0;
      sfx('whoosh');
    } else if (s.type === 'title') sfx('sting');
    else if (s.type === 'flash') sfx('flash');
    else if (s.type === 'board') this.hooks.onBoardShot?.(s);
  }

  /** Advance: finish typewriter first, then next shot. */
  advance() {
    const s = this.shot;
    if (!s) return;
    if (s.type === 'dialogue' && this.typed < s.text.length) {
      this.typed = s.text.length;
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
    const s = this.shot;
    if (!s) return this.finish();
    if (s.type === 'dialogue') this.typed = Math.min(s.text.length, this.typed + dt * 45);
    if (this.t >= this.duration(s)) {
      this.next();
      if (this.done) return;
    }
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  };

  // ---------------------------------------------------------------- drawing

  private draw() {
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = c.clientWidth;
    const H = c.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const s = this.shot!;
    const k = this.t / this.duration(s);
    ctx.save();
    if (this.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake *= 0.9;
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
      case 'flash': {
        ctx.fillStyle = s.color ?? '#ffffff';
        ctx.globalAlpha = 1 - k;
        ctx.fillRect(0, 0, W, H);
        break;
      }
      case 'board':
        this.drawLetterbox(W, H, s.caption, k);
        break;
    }
    ctx.restore();
  }

  private drawLetterbox(W: number, H: number, caption: string | undefined, k: number) {
    const ctx = this.ctx;
    const bar = H * 0.12 * Math.min(1, k * 6);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, bar);
    ctx.fillRect(0, H - bar, W, bar);
    if (caption) {
      ctx.font = `700 ${Math.round(H * 0.035)}px Cinzel, serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.globalAlpha = Math.min(1, k * 4);
      ctx.fillText(caption, W / 2, H - bar / 2 + H * 0.012);
      ctx.globalAlpha = 1;
    }
  }

  private bg(kind: PanelBg | undefined, r: Rect, color: string | undefined) {
    const ctx = this.ctx;
    const accent = color ?? this.script.accent ?? '#ff3355';
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const t = this.t;
    switch (kind) {
      case 'speed': {
        ctx.fillStyle = '#fff';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = '#111';
        const n = 70;
        for (let i = 0; i < n; i++) {
          const y = r.y + ((i * 97.3 + t * 2600 * ((i % 3) + 1)) % (r.h + 40)) - 20;
          ctx.lineWidth = 1 + (i % 4);
          ctx.beginPath();
          const len = r.w * (0.3 + ((i * 13) % 7) / 10);
          const x0 = r.x + ((i * 53) % r.w) - len / 2;
          ctx.moveTo(x0, y);
          ctx.lineTo(x0 + len, y);
          ctx.stroke();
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
        this.focusLines(cx, cy, r, '#000', 0.55);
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
        const g = ctx.createLinearGradient(0, r.y + r.h, 0, r.y);
        g.addColorStop(0, '#ffef5a');
        g.addColorStop(0.4, '#ff7b00');
        g.addColorStop(1, '#6a040f');
        ctx.fillStyle = g;
        ctx.fillRect(r.x, r.y, r.w, r.h);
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
        for (let i = 0; i < 22; i++) {
          const x = r.x + ((i * 83.7) % r.w);
          const y = r.y + ((i * 47.3 + t * 40) % r.h);
          this.star(x, y, 4 + (i % 4) * 3, '#fff');
        }
        break;
      }
      case 'dark':
      case 'storm':
      case 'blood': {
        ctx.fillStyle = kind === 'blood' ? '#2b0006' : kind === 'storm' ? '#1d2233' : '#0d0a14';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        if (kind === 'storm' && Math.sin(t * 7) > 0.92) {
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
        this.focusLines(cx, cy, r, kind === 'blood' ? '#c1121f' : '#3d3a5c', 0.6);
        break;
      }
      case 'sky': {
        const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
        g.addColorStop(0, '#4a8fe7');
        g.addColorStop(1, '#cfeaff');
        ctx.fillStyle = g;
        ctx.fillRect(r.x, r.y, r.w, r.h);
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
      case 'ice': {
        const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
        g.addColorStop(0, '#e0fbfc');
        g.addColorStop(1, '#5fa8d3');
        ctx.fillStyle = g;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        this.focusLines(cx, cy, r, '#ffffff', 0.5);
        break;
      }
      case 'board': {
        const sz = Math.max(r.w, r.h) / 8;
        for (let i = 0; i < 9; i++)
          for (let j = 0; j < 9; j++) {
            ctx.fillStyle = (i + j) % 2 ? '#8a5a3c' : '#efe2c2';
            ctx.fillRect(r.x + i * sz - ((t * 30) % sz), r.y + j * sz, sz, sz);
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
    // triple: big left, two stacked right (slanted)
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
      const appear = Math.min(1, Math.max(0, (this.t - i * 0.28) / 0.25));
      if (appear <= 0) return;
      ctx.save();
      // entrance: slide + fade
      ctx.globalAlpha = appear;
      ctx.translate((1 - appear) * (i % 2 ? 60 : -60), 0);
      ctx.beginPath();
      if (r.poly) {
        ctx.moveTo(r.poly[0][0], r.poly[0][1]);
        for (const [x, y] of r.poly.slice(1)) ctx.lineTo(x, y);
        ctx.closePath();
      } else ctx.rect(r.x, r.y, r.w, r.h);
      ctx.save();
      ctx.clip();
      this.bg(p.bg, r, p.bgColor);
      const img = this.images[this.shotIdx]?.[i];
      if (p.piece) this.drawPiece(p.piece, p.pieceColor ?? 'w', r);
      else if (p.relicColor) this.drawRelic(p.relicColor, r);
      else if (img) this.drawPortrait(img, p.crop ?? 'bust', r, i);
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

  private drawPortrait(img: HTMLImageElement, crop: keyof typeof CROPS, r: Rect, i: number) {
    const ctx = this.ctx;
    const [sx, sy, sw, sh] = CROPS[crop];
    // cover-fit with slow push-in
    const zoom = 1 + this.t * 0.04;
    // eye/mouth close-ups fit the panel width (cinematic strip); others cover the panel
    const scale = (crop === 'eyes' || crop === 'mouth' ? Math.min(Math.max(r.w / sw, r.h / sh), (r.w / sw) * 1.1) : Math.max(r.w / sw, r.h / sh)) * zoom;
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = r.x + (r.w - dw) / 2 + Math.sin(this.t * 0.7 + i) * 4;
    const dy = r.y + (r.h - dh) / 2 + (crop === 'bust' ? r.h * 0.06 : 0);
    const k = img.naturalWidth ? img.naturalWidth / 200 : 1;
    try {
      ctx.drawImage(img, sx * k, sy * k, sw * k, sh * k, dx, dy, dw, dh);
    } catch {
      /* image not ready */
    }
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
    const cy = r.y + r.h / 2;
    const s = Math.min(r.w, r.h) * 0.28 * (1 + Math.sin(this.t * 3) * 0.04);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.t * 0.4);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = i % 2 ? s * 0.6 : s;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(-s * 0.2, -s * 0.2, s * 0.18, 0, 6.283);
    ctx.fill();
    ctx.restore();
  }

  private drawSfx(text: string, r: Rect, i: number) {
    const ctx = this.ctx;
    const jp = /[　-鿿]/.test(text);
    const size = Math.min(r.w, r.h) * (jp ? 0.3 : 0.24) * (1 + Math.max(0, 0.3 - this.t) * 2);
    ctx.save();
    ctx.translate(r.x + r.w * (i % 2 ? 0.28 : 0.72), r.y + r.h * 0.3);
    ctx.rotate(i % 2 ? -0.18 : 0.14);
    ctx.font = jp ? `900 ${size}px "Noto Serif JP", serif` : `${size}px Bangers, Impact, sans-serif`;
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

  private bubble(text: string, r: Rect, speaker: string | undefined, i: number) {
    const ctx = this.ctx;
    const fs = Math.max(15, Math.min(28, r.w * 0.045));
    ctx.font = `700 ${fs}px Inter, sans-serif`;
    const maxW = Math.min(r.w * 0.55, 420);
    const lines = this.wrap(text, maxW);
    const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + fs * 1.6;
    const bh = lines.length * fs * 1.3 + fs * 1.2;
    const left = i % 2 === 0;
    const bx = left ? r.x + r.w * 0.06 : r.x + r.w - bw - r.w * 0.06;
    const by = r.y + r.h - bh - r.h * 0.08;
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(bx + bw / 2, by + bh / 2, bw / 2 + fs * 0.4, bh / 2 + fs * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.textAlign = 'center';
    lines.forEach((l, j) => ctx.fillText(l, bx + bw / 2, by + fs * 1.35 + j * fs * 1.3));
    if (speaker) {
      ctx.font = `700 ${fs * 0.7}px Cinzel, serif`;
      const sw = ctx.measureText(speaker).width + 16;
      ctx.fillStyle = '#111';
      ctx.fillRect(bx + bw / 2 - sw / 2, by - fs * 0.55, sw, fs * 1.05);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(speaker, bx + bw / 2, by + fs * 0.2);
    }
    ctx.restore();
  }

  private captionBox(text: string, r: Rect) {
    const ctx = this.ctx;
    const fs = Math.max(14, Math.min(22, r.w * 0.032));
    ctx.font = `600 ${fs}px Cinzel, serif`;
    const lines = this.wrap(text, r.w * 0.6);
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
      let size = Math.min(W * (jp ? 0.22 : 0.16), H * 0.35) * (1 + Math.max(0, 0.25 - this.t) * 3);
      ctx.font = jp ? `900 ${size}px "Noto Serif JP", serif` : `${size}px Bangers, Impact, sans-serif`;
      const tw = ctx.measureText(s.text).width;
      if (tw > W * 0.9) size *= (W * 0.9) / tw;
      ctx.save();
      ctx.translate(W / 2, H * 0.48);
      ctx.rotate(-0.05);
      ctx.font = jp ? `900 ${size}px "Noto Serif JP", serif` : `${size}px Bangers, Impact, sans-serif`;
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
      ctx.font = `700 ${Math.round(H * 0.04)}px Cinzel, serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = inv ? '#fff' : '#111';
      ctx.globalAlpha = Math.min(1, k * 3);
      ctx.fillText(s.sub, W / 2, H * 0.78);
      ctx.globalAlpha = 1;
    }
  }

  private drawTitle(s: Extract<Shot, { type: 'title' }>, W: number, H: number, k: number) {
    const ctx = this.ctx;
    this.bg(s.bg ?? 'dark', { x: 0, y: 0, w: W, h: H }, s.color);
    const bar = H * 0.14;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, bar);
    ctx.fillRect(0, H - bar, W, bar);
    const appear = Math.min(1, k * 5);
    let size = Math.min(W * 0.075, H * 0.12);
    ctx.font = `900 ${size}px Cinzel, serif`;
    const tw = ctx.measureText(s.text).width;
    if (tw > W * 0.86) size *= (W * 0.86) / tw;
    ctx.save();
    ctx.translate(W / 2, H * 0.47);
    ctx.scale(1 + (1 - appear) * 0.5, 1 + (1 - appear) * 0.5);
    ctx.globalAlpha = appear;
    ctx.font = `900 ${size}px Cinzel, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // chromatic offset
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
      ctx.font = `600 ${size * 0.32}px Inter, sans-serif`;
      ctx.fillStyle = '#fff';
      ctx.fillText(s.sub, 0, size * 0.95);
    }
    ctx.restore();
  }

  private drawDialogue(s: Extract<Shot, { type: 'dialogue' }>, W: number, H: number) {
    const ctx = this.ctx;
    this.bg(s.bg ?? 'tone', { x: 0, y: 0, w: W, h: H }, undefined);
    const img = this.images[this.shotIdx]?.[0];
    const right = s.side === 'right';
    const ph = H * 0.92;
    const pw = (ph * 200) / 240;
    const slide = Math.min(1, this.t / 0.3);
    const px = right ? W - pw - W * 0.04 + (1 - slide) * 80 : W * 0.04 - (1 - slide) * 80;
    if (img) {
      ctx.save();
      ctx.globalAlpha = slide;
      try {
        ctx.drawImage(img, px, H - ph, pw, ph);
      } catch {
        /* ignore */
      }
      ctx.restore();
    }
    // text box
    const bx = W * 0.06;
    const bw = W * 0.88;
    const bh = H * 0.24;
    const by = H - bh - H * 0.04;
    ctx.fillStyle = 'rgba(16,10,26,0.9)';
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 12);
    ctx.fill();
    ctx.stroke();
    const fs = Math.max(16, Math.min(26, W * 0.019));
    ctx.font = `700 ${fs * 1.05}px Cinzel, serif`;
    ctx.fillStyle = '#ffd166';
    ctx.textAlign = 'left';
    ctx.fillText(s.speaker, bx + 24, by + fs * 1.6);
    ctx.font = `500 ${fs}px Inter, sans-serif`;
    ctx.fillStyle = '#f6efe2';
    const lines = this.wrap(s.text.slice(0, Math.floor(this.typed)), bw - 48);
    lines.forEach((l, j) => ctx.fillText(l, bx + 24, by + fs * 3 + j * fs * 1.4));
    if (this.typed >= s.text.length && Math.floor(this.t * 2) % 2 === 0) {
      ctx.fillStyle = '#ffd166';
      ctx.fillText('▼', bx + bw - 34, by + bh - 16);
    }
  }
}
