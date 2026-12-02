import * as THREE from 'three';
import { Pipeline } from '../render/pipeline';
import type { Stage } from '../render/stage';

/**
 * Owns the WebGL pipeline and the active Stage, runs the frame loop,
 * and routes input to the active stage.
 */
class Runtime {
  pipeline!: Pipeline;
  stage: Stage | null = null;
  private last = performance.now();
  private started = false;
  private ndc = new THREE.Vector2();
  time = 0;
  timeScale = 1;
  /** callbacks run every frame (cutscene timelines, etc.) */
  tickers = new Set<(dt: number, t: number) => void>();
  /** when true, pointer events are not routed to the stage (UI modal open) */
  inputBlocked = false;
  /** skip 3D rendering (e.g. while an opaque cutscene covers the screen) */
  renderPaused = false;
  /** recording mode: the rAF loop idles and frames are stepped explicitly with step() */
  manual = false;

  /** Advance and render exactly one frame (used by the video recorder). */
  step(dt: number, render = true) {
    this.time += dt;
    for (const t of this.tickers) t(dt, this.time);
    if (this.stage && !this.renderPaused) {
      this.stage.update(dt, this.time);
      if (render) this.pipeline.render(this.time);
    }
  }

  init(canvas: HTMLCanvasElement) {
    if (this.started) return;
    this.started = true;
    this.pipeline = new Pipeline(canvas);
    window.addEventListener('resize', () => this.pipeline.resize());
    const toNdc = (e: PointerEvent | MouseEvent) => {
      this.ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      return this.ndc;
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.inputBlocked) this.stage?.onPointerDown?.(e, toNdc(e));
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.inputBlocked) this.stage?.onPointerMove?.(e, toNdc(e));
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!this.inputBlocked) this.stage?.onPointerUp?.(e, toNdc(e));
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.inputBlocked) this.stage?.onWheel?.(e);
        e.preventDefault();
      },
      { passive: false },
    );
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      this.stage?.onKey?.(e, true);
    });
    window.addEventListener('keyup', (e) => this.stage?.onKey?.(e, false));
    window.addEventListener('blur', () => this.stage?.onKey?.(new KeyboardEvent('keyup', { key: '*' }), false));
    const loop = () => {
      if (this.manual) {
        this.last = performance.now();
        requestAnimationFrame(loop);
        return;
      }
      const now = performance.now();
      const raw = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      const dt = raw * this.timeScale;
      this.time += dt;
      for (const t of this.tickers) t(dt, this.time);
      if (this.stage && !this.renderPaused) {
        this.stage.update(dt, this.time);
        this.pipeline.render(this.time);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** Switch the active stage. Stages are not disposed here; their owners decide. */
  setStage(stage: Stage | null) {
    if (this.stage && this.stage !== stage) this.stage.onDeactivate?.();
    this.stage = stage;
    if (stage) {
      stage.onActivate?.();
      this.pipeline.setView(stage.scene, stage.camera);
    }
  }
}

export const runtime = new Runtime();
