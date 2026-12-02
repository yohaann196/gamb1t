import { useEffect, useRef, useState } from 'react';
import { earnedTrophies, unlockTrophy } from '../data/trophies';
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

const REPO_URL = 'https://github.com/yohaann196/gamb1t';
const TRAILER_URL = `${REPO_URL}/blob/main/media/v1-beta-trailer-1.mp4`;
const CHANGELOG = [
  'Real soundtrack: 25 tracks, a theme for every realm',
  'Witty Alien: the real Alien Gambit, the twist and the true final boss',
  'Checkers on Planet Draughtonia, mid-boss-fight',
  'Colosseum puzzle races against eight gladiators',
  'Five wandering lore merchants and twelve chess secrets',
  'Six endings, 100 trophies and a training ground',
  'Troop injuries removed; rivals are no longer polite',
];
const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];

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

  // ---- title-screen easter eggs
  const [trophies, setTrophies] = useState(() => earnedTrophies().length);
  const [glitch, setGlitch] = useState(false);
  const clicks = useRef({ one: 0, kanji: 0 });
  const earn = (id: string) => {
    if (unlockTrophy(id)) setTrophies(earnedTrophies().length);
  };
  const egg = {
    one: () => {
      if (++clicks.current.one >= 7) {
        setGlitch(true);
        setTimeout(() => setGlitch(false), 1600);
        earn('title-glitch');
      }
    },
    kanji: () => {
      if (++clicks.current.kanji >= 3) earn('title-kanji');
    },
  };
  useEffect(() => {
    let typed = '';
    let k = 0;
    let idle = window.setTimeout(() => earn('title-zugzwang'), 64000);
    const poke = () => {
      clearTimeout(idle);
      idle = window.setTimeout(() => earn('title-zugzwang'), 64000);
    };
    const onKey = (e: KeyboardEvent) => {
      poke();
      const key = e.key.toLowerCase();
      k = key === KONAMI[k] ? k + 1 : key === KONAMI[0] ? 1 : 0;
      if (k === KONAMI.length) {
        k = 0;
        earn('title-konami');
      }
      if (key.length === 1) typed = (typed + key).slice(-12);
      if (typed.replace(/\s/g, '').endsWith('holyhell')) earn('title-holyhell');
      if (typed.endsWith('ke2')) earn('title-bongcloud');
    };
    const onTrophyRefresh = () => setTrophies(earnedTrophies().length);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointermove', poke);
    window.addEventListener('pointerdown', poke);
    const iv = setInterval(onTrophyRefresh, 1000);
    return () => {
      clearTimeout(idle);
      clearInterval(iv);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', poke);
      window.removeEventListener('pointerdown', poke);
    };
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
        <div onClick={egg.kanji} style={{ pointerEvents: 'auto', cursor: 'default', fontFamily: 'Noto Serif JP, serif', fontWeight: 900, fontSize: 22, color: '#ffd166', letterSpacing: '0.6em', textShadow: '0 2px 0 #000' }}>六十四の王国</div>
        <h1 className={glitch ? 'title-glitch' : ''} style={{ fontSize: 'clamp(54px, 9vw, 128px)', margin: '4px 0 0', color: '#fff', textShadow: '0 0 30px rgba(255,209,102,0.55), 4px 4px 0 #1b1224, -2px -2px 0 #1b1224', fontWeight: 900 }}>
          GAMB<span onClick={egg.one} style={{ pointerEvents: 'auto', cursor: 'default', fontFamily: 'Bangers, sans-serif', color: '#ffd166', fontSize: '1.08em' }}>1</span>T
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
        <button className="btn trophy-btn" onClick={() => go(() => openModal({ kind: 'trophies' }))}>
          🏆 Trophies <b>{trophies}/100</b>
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
      <div className="title-banner">
        <div className="tb-tag">NEW · v1-beta</div>
        <a className="tb-trailer" href={TRAILER_URL} target="_blank" rel="noreferrer" onClick={() => unlockTrophy('title-trailer')}>
          <span className="tb-play">▶</span>
          <span>
            <b>Watch the v1-beta trailer</b>
            <span className="tb-sub">Seven thrones, one alien, a planet of checkers.</span>
          </span>
        </a>
        <div className="tb-arc">
          <b>Story Arc · Part 1</b> This is the first part of the GAMB1T saga. <b className="gold-text">Part 2 is coming soon.</b>
        </div>
      </div>
      <div className="title-foot">
        <details className="changelog" onToggle={(e) => (e.target as HTMLDetailsElement).open && unlockTrophy('title-changelog')}>
          <summary>Changelog · v1-beta</summary>
          <ul>
            {CHANGELOG.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </details>
        <a className="gh-link" href={REPO_URL} target="_blank" rel="noreferrer" onClick={() => unlockTrophy('title-github')}>
          🐙 GAMB1T is open source. <b>Contribute on GitHub</b>: code, art, music and bug reports are all welcome.
        </a>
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
