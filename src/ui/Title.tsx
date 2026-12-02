import { useEffect, useState } from 'react';
import { useUI } from './store';
import { runtime } from '../app/runtime';
import { continueGame, getTitleWorld } from '../app/flow';
import { listSaves } from '../core/save';
import { playMusic, sfx, unlockAudio } from '../audio/audio';


const FEATURES: [string, string, string][] = [
  ['♚', '7 Thrones', 'boss battles in phases'],
  ['⚔', '14 Guards', 'and their grudges'],
  ['闘', 'The Colosseum', 'puzzle battles'],
  ['👽', 'Witty Alien', 'the Alien Gambit'],
  ['⚖', '5 Lore Merchants', 'Turk to Knook'],
  ['♞', 'Trials', 'six twisted leaps'],
  ['?', '12 Secrets', 'traps and memes'],
  ['e.p.', 'Passant', 'holy hell'],
];

export function Title() {
  const set = useUI((s) => s.set);
  const openModal = useUI((s) => s.openModal);
  const [saves] = useState(listSaves());
  const auto = saves.find((s) => s.slot === 'auto');

  const [ready, setReady] = useState(false);
  useEffect(() => {
    // build the realm after the first paint, then fly over it
    const t = setTimeout(() => {
      runtime.setStage(getTitleWorld());
      setReady(true);
    }, 60);
    return () => clearTimeout(t);
  }, []);

  const go = (fn: () => void) => {
    unlockAudio();
    playMusic('title');
    sfx('click');
    fn();
  };

  return (
    <div className="interactive" style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: '6vh 0 7vh', background: ready ? 'radial-gradient(ellipse at center, transparent 40%, rgba(5,3,10,0.65))' : '#07050c', transition: 'background 1.2s' }}>
      <div style={{ textAlign: 'center', pointerEvents: 'none' }}>
        <div style={{ fontFamily: 'Noto Serif JP, serif', fontWeight: 900, fontSize: 22, color: '#ffd166', letterSpacing: '0.6em', textShadow: '0 2px 0 #000' }}>六十四の王国</div>
        <h1 style={{ fontSize: 'clamp(54px, 9vw, 128px)', margin: '4px 0 0', color: '#fff', textShadow: '0 0 30px rgba(255,209,102,0.55), 4px 4px 0 #1b1224, -2px -2px 0 #1b1224', fontWeight: 900 }}>
          GAMB<span style={{ fontFamily: 'Bangers, sans-serif', color: '#ffd166', fontSize: '1.08em' }}>1</span>T
        </h1>
        <div className="title-font" style={{ fontSize: 'clamp(14px, 1.6vw, 22px)', color: '#f4ead5', textShadow: '0 2px 4px #000', marginTop: -4 }}>
          Dethrone the Seven
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'stretch', minWidth: 280 }}>
        {auto && (
          <button className="btn gold big" onClick={() => go(() => continueGame('auto'))}>
            Continue
            <div style={{ fontSize: 12, fontFamily: 'Inter', fontWeight: 600, opacity: 0.8 }}>
              {auto.region || 'The Realm'} · {auto.shards}/6 shards · rated {auto.rating}
            </div>
          </button>
        )}
        <button className={`btn big ${auto ? '' : 'gold'}`} onClick={() => go(() => set({ screen: 'newgame' }))}>
          New Journey
        </button>
        <button className="btn" onClick={() => go(() => openModal({ kind: 'saves' }))}>
          Load Game
        </button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" style={{ flex: 1 }} onClick={() => go(() => openModal({ kind: 'codex' }))}>
            Codex
          </button>
          <button className="btn" style={{ flex: 1 }} onClick={() => go(() => openModal({ kind: 'settings' }))}>
            Settings
          </button>
        </div>
        <div className="muted" style={{ textAlign: 'center', fontSize: 11, marginTop: 6, textShadow: '0 1px 2px #000' }}>
          Seven crowned legends · One challenger
        </div>
      </div>
      <div className="title-features">
        {FEATURES.map(([icon, name, sub]) => (
          <div key={name} className="tf">
            <span className="tf-icon">{icon}</span>
            <b>{name}</b>
            <span>{sub}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
