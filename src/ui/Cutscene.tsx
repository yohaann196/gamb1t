import { useEffect, useRef } from 'react';
import { useUI } from './store';
import { CutscenePlayer } from '../cutscene/player';
import { cutsceneBoardShot, cutsceneWorldShot, endCutscene } from '../app/flow';
import { runtime } from '../app/runtime';

export function CutsceneOverlay() {
  const script = useUI((s) => s.cutscene);
  const ref = useRef<HTMLCanvasElement>(null);
  const player = useRef<CutscenePlayer | null>(null);
  const boardShot = useRef(false);
  const overlay = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!script || !ref.current) return;
    const p = new CutscenePlayer(ref.current, script, {
      onBoardShot: (s) => {
        boardShot.current = true;
        if (overlay.current) overlay.current.style.background = 'transparent';
        cutsceneBoardShot(s.mode, s.focus, s.duration);
      },
      onWorldShot: (s) => {
        if (overlay.current) overlay.current.style.background = 'transparent';
        cutsceneWorldShot(s.focus, s.move ?? 'orbit', s.duration);
      },
      onEnd: () => endCutscene(),
    });
    player.current = p;
    // board shots show the 3D scene through a transparent overlay
    const checkBg = setInterval(() => {
      if (!overlay.current) return;
      const idx = (p as any).shotIdx as number;
      const isBoard = script.shots[idx]?.type === 'board' || script.shots[idx]?.type === 'world';
      overlay.current.style.background = isBoard ? 'transparent' : '#000';
      runtime.renderPaused = !isBoard && idx < script.shots.length;
    }, 30);
    p.start();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') p.finish();
      else if (e.key === ' ' || e.key === 'Enter') p.advance();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      runtime.renderPaused = false;
      clearInterval(checkBg);
      window.removeEventListener('keydown', onKey);
      p.dispose();
    };
  }, [script]);

  if (!script) return null;
  return (
    <div ref={overlay} className="cutscene" onClick={() => player.current?.advance()}>
      <canvas ref={ref} />
      <button className="btn small skip" onClick={(e) => { e.stopPropagation(); player.current?.finish(); }}>
        Skip ▸▸
      </button>
    </div>
  );
}
