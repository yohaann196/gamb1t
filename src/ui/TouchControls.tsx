import { useEffect, useRef, useState } from 'react';
import { getWorldStage } from '../app/flow';

/** On-screen joystick, action buttons and drag-to-look for phones and tablets. */
export function TouchControls() {
  const [touch] = useState(() => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window));
  const knob = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const look = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!touch) return;
    const R = 52;
    const onStart = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        const el = t.target as HTMLElement;
        if (el.closest('.tc-btn') || el.closest('.interactive')) continue;
        if (!stick.current && t.clientX < window.innerWidth * 0.4 && t.clientY > window.innerHeight * 0.35) {
          stick.current = { id: t.identifier, x: t.clientX, y: t.clientY };
          if (base.current) {
            base.current.style.display = 'block';
            base.current.style.transform = `translate(${t.clientX - R}px, ${t.clientY - R}px)`;
          }
        } else if (!look.current) look.current = { id: t.identifier, x: t.clientX, y: t.clientY };
      }
    };
    const onMove = (e: TouchEvent) => {
      const w = getWorldStage();
      for (const t of Array.from(e.changedTouches)) {
        if (stick.current?.id === t.identifier) {
          let dx = t.clientX - stick.current.x;
          let dy = t.clientY - stick.current.y;
          const d = Math.hypot(dx, dy);
          if (d > R) {
            dx = (dx / d) * R;
            dy = (dy / d) * R;
          }
          if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
          w?.touchMove.set(dx / R, dy / R);
          e.preventDefault();
        } else if (look.current?.id === t.identifier) {
          w?.touchLook(t.clientX - look.current.x, t.clientY - look.current.y);
          look.current.x = t.clientX;
          look.current.y = t.clientY;
        }
      }
    };
    const onEnd = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (stick.current?.id === t.identifier) {
          stick.current = null;
          getWorldStage()?.touchMove.set(0, 0);
          if (knob.current) knob.current.style.transform = '';
          if (base.current) base.current.style.display = 'none';
        }
        if (look.current?.id === t.identifier) look.current = null;
      }
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
      getWorldStage()?.touchMove.set(0, 0);
    };
  }, [touch]);

  if (!touch) return null;
  const act = (a: 'jump' | 'dodge' | 'strike' | 'interact' | 'lock') => (e: React.TouchEvent | React.MouseEvent) => {
    e.preventDefault();
    getWorldStage()?.touchAction(a);
  };
  return (
    <>
      <div ref={base} className="tc-stick" style={{ display: 'none' }}>
        <div ref={knob} className="tc-knob" />
      </div>
      <div className="tc-buttons">
        <button className="tc-btn big" onTouchStart={act('strike')}>⚔</button>
        <button className="tc-btn" onTouchStart={act('jump')}>⤒</button>
        <button className="tc-btn" onTouchStart={act('dodge')}>⟳</button>
        <button className="tc-btn small" onTouchStart={act('interact')}>E</button>
        <button className="tc-btn small" onTouchStart={act('lock')}>◎</button>
      </div>
    </>
  );
}
