import { useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import { useUI } from './store';
import { runtime } from '../app/runtime';
import { BattleStage } from '../render/battleStage';
import { continueGame } from '../app/flow';
import { listSaves } from '../core/save';
import { LEGEND_BY_ID } from '../data/legends';
import { playMusic, sfx, unlockAudio } from '../audio/audio';

// The Opera Game (1858) loops on the title screen.
const OPERA = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'.split(' ');

export function Title() {
  const set = useUI((s) => s.set);
  const openModal = useUI((s) => s.openModal);
  const [saves] = useState(listSaves());
  const auto = saves.find((s) => s.slot === 'auto');

  useEffect(() => {
    const stage = new BattleStage({ terrain: 'plains', whiteColor: '#ffd166', blackColor: '#8e44ad', orientation: 'w', seed: 64, showcase: true });
    stage.setPosition(new Chess().fen());
    runtime.setStage(stage);
    let c = new Chess();
    let i = 0;
    let alive = true;
    const step = () => {
      if (!alive) return;
      if (i >= OPERA.length) {
        setTimeout(() => {
          if (!alive) return;
          c = new Chess();
          i = 0;
          stage.setPosition(c.fen());
          setTimeout(step, 1500);
        }, 4000);
        return;
      }
      const m = c.move(OPERA[i++]);
      stage.animateMove(m as any);
      if (m.san.includes('#')) stage.celebrate('w');
      setTimeout(step, 1300);
    };
    const t = setTimeout(step, 1800);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, []);

  const go = (fn: () => void) => {
    unlockAudio();
    playMusic('title');
    sfx('click');
    fn();
  };

  return (
    <div className="interactive" style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: '6vh 0 7vh', background: 'radial-gradient(ellipse at center, transparent 40%, rgba(5,3,10,0.65))' }}>
      <div style={{ textAlign: 'center', pointerEvents: 'none' }}>
        <div style={{ fontFamily: 'Noto Serif JP, serif', fontWeight: 900, fontSize: 22, color: '#ffd166', letterSpacing: '0.6em', textShadow: '0 2px 0 #000' }}>六十四の王国</div>
        <h1 style={{ fontSize: 'clamp(54px, 9vw, 128px)', margin: '4px 0 0', color: '#fff', textShadow: '0 0 30px rgba(255,209,102,0.55), 4px 4px 0 #1b1224, -2px -2px 0 #1b1224', fontWeight: 900 }}>
          GAMB<span style={{ fontFamily: 'Bangers, sans-serif', color: '#ffd166', fontSize: '1.08em' }}>1</span>T
        </h1>
        <div className="title-font" style={{ fontSize: 'clamp(14px, 1.6vw, 22px)', color: '#f4ead5', textShadow: '0 2px 4px #000', marginTop: -4 }}>
          Realm of Sixty-Four
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'stretch', minWidth: 280 }}>
        {auto && (
          <button className="btn gold big" onClick={() => go(() => continueGame('auto'))}>
            Continue
            <div style={{ fontSize: 12, fontFamily: 'Inter', fontWeight: 600, opacity: 0.8 }}>
              {LEGEND_BY_ID[auto.legendId]?.name} · Turn {auto.turn} · {auto.regions} regions
            </div>
          </button>
        )}
        <button className={`btn big ${auto ? '' : 'gold'}`} onClick={() => go(() => set({ screen: 'newgame' }))}>
          New Campaign
        </button>
        <button className="btn" onClick={() => go(() => openModal({ kind: 'saves' }))}>
          Load Game
        </button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" style={{ flex: 1 }} onClick={() => go(() => openModal({ kind: 'codex', tab: 'legends' }))}>
            Codex
          </button>
          <button className="btn" style={{ flex: 1 }} onClick={() => go(() => openModal({ kind: 'settings' }))}>
            Settings
          </button>
        </div>
        <div className="muted" style={{ textAlign: 'center', fontSize: 11, marginTop: 6, textShadow: '0 1px 2px #000' }}>
          Puzzles train your troops · Chess conquers the land
        </div>
      </div>
    </div>
  );
}
