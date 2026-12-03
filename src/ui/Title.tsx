import { COSMETICS } from '../data/cosmetics';
import { loadWardrobe, owns } from '../data/wardrobe';
import { useEffect, useRef, useState } from 'react';
import { earnedTrophies, unlockTrophy } from '../data/trophies';
import { useUI } from './store';
import { TitleArt } from './TitleArt';
import { storyProgress } from './Modals';
import { loadProfile } from '../data/profile';
import { runtime } from '../app/runtime';
import { continueGame, getTitleWorld } from '../app/flow';
import { listSaves, loadGame } from '../core/save';
import { playMusic, sfx, unlockAudio } from '../audio/audio';



const REPO_URL = 'https://github.com/yohaann196/gamb1t';
const TRAILER_URL = `${REPO_URL}/blob/HEAD/media/v1-beta-trailer-2.mp4`;
const TRAILER_FILE = 'media/v1-beta-trailer-2.mp4';
const CHANGELOG = [
  'Items: a career wardrobe of skins (easier to earn, shared by every mode) and a relic catalogue',
  'Rated Match: quick pure-chess games near your rating, the fastest way to climb',
  'Profile: a career rating every game moves, records, campaigns and backups',
  'Special Events: World Championship 2026, Gukesh vs Sindaroff',
  'Story Log with a Chapter 2 sneak peek (The Rifting Age)',
  'Bosses never skip a phase: Second Wind when mated early',
  "A much stronger engine; Oracle's Eye shows the best move and says why",
  'Every move graded (!! to ??), an eval graph after each game, accuracy on your profile',
  'Pure chess: no terrain modifiers or thinned squads',
  "Gotham's Rook Rage, Crown relics, and all 32 relics obtainable",
  'Open-world overhaul: hearts, glider, lock-on, perfect dodges, day and night',
  'Controller and touch support',
];
const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];

export function Title() {
  const set = useUI((s) => s.set);
  const openModal = useUI((s) => s.openModal);
  const [saves] = useState(listSaves());
  const auto = saves.find((s) => s.slot === 'auto');
  const [story] = useState(() => storyProgress(loadGame('auto')));
  const [profile] = useState(() => loadProfile());
  const [wardrobe] = useState(() => loadWardrobe());
  const ownedSkins = COSMETICS.filter((c) => owns(wardrobe, c)).length;
  const [trailer, setTrailer] = useState(false);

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

  // "press any key" splash first (it also unlocks audio), then the menu
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (awake) return;
    const wake = (e: Event) => {
      if (e instanceof KeyboardEvent && ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
      unlockAudio();
      playMusic('title');
      sfx('sting');
      setAwake(true);
    };
    window.addEventListener('keydown', wake, { once: true });
    window.addEventListener('pointerdown', wake, { once: true });
    return () => {
      window.removeEventListener('keydown', wake);
      window.removeEventListener('pointerdown', wake);
    };
  }, [awake]);

  // the few things you came here to do; everything else lives in the small bar underneath
  const items: { id: string; label: string; sub?: string; act: () => void }[] = [
    ...(auto ? [{ id: 'continue', label: 'Continue', sub: `${story.pct}% · ${auto.region || 'The Realm'} · rated ${auto.rating}`, act: () => continueGame('auto') }] : []),
    { id: 'new', label: 'New Journey', sub: 'Chapter 1 · Dethrone the Seven', act: () => set({ screen: 'newgame' }) },
    { id: 'match', label: 'Rated Match', sub: `One quick game near your level · career ${profile.rating}`, act: () => openModal({ kind: 'match' }) },
    { id: 'events', label: 'Special Events', sub: 'Geneva 2026 · Gukesh vs Sindaroff', act: () => openModal({ kind: 'events' }) },
    { id: 'load', label: 'Load Game', act: () => openModal({ kind: 'saves' }) },
  ];
  const extras: { id: string; label: string; badge?: string; act: () => void }[] = [
    { id: 'profile', label: 'Profile', badge: `${profile.rating}`, act: () => openModal({ kind: 'profile' }) },
    { id: 'items', label: 'Items', badge: wardrobe.fresh.length ? `${wardrobe.fresh.length} new` : `${ownedSkins}/${COSMETICS.length}`, act: () => openModal({ kind: 'items' }) },
    { id: 'trophies', label: 'Trophies', badge: `${trophies}/100`, act: () => openModal({ kind: 'trophies' }) },
    { id: 'story', label: 'Story', act: () => openModal({ kind: 'storylog' }) },
    { id: 'codex', label: 'Codex', act: () => openModal({ kind: 'codex' }) },
    { id: 'settings', label: 'Settings', act: () => openModal({ kind: 'settings' }) },
  ];
  const [sel, setSel] = useState(0);
  useEffect(() => {
    if (!awake) return;
    const onNav = (e: KeyboardEvent) => {
      if (useUI.getState().modal) return;
      if (e.key === 'ArrowDown' || e.key === 's') {
        setSel((i) => (i + 1) % items.length);
        sfx('hover');
      } else if (e.key === 'ArrowUp' || e.key === 'w') {
        setSel((i) => (i - 1 + items.length) % items.length);
        sfx('hover');
      } else if (e.key === 'Enter') go(items[selRef.current]?.act ?? (() => {}));
    };
    window.addEventListener('keydown', onNav);
    return () => window.removeEventListener('keydown', onNav);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awake, items.length]);
  const selRef = useRef(0);
  selRef.current = sel;

  return (
    <div className={`title-screen interactive ${ready ? 'ready' : ''} ${awake ? 'awake' : ''}`}>
      <TitleArt />
      <div className="title-logo">
        <div onClick={egg.kanji} className="tl-kanji">六十四の王国</div>
        <h1 className={glitch ? 'title-glitch' : ''}>
          GAMB<span onClick={egg.one} className="tl-one">1</span>T
        </h1>
        <div className="tl-sub">Dethrone the Seven</div>
        <div className="tl-arc">Chapter 1</div>
      </div>
      {!awake ? (
        <div className="press-any">Press any key</div>
      ) : (
        <nav className="title-menu">
          {items.map((it, i) => (
            <button
              key={it.id}
              className={`tm-item ${i === sel ? 'on' : ''}`}
              onMouseEnter={() => {
                if (i !== sel) sfx('hover');
                setSel(i);
              }}
              onClick={() => go(it.act)}
            >
              <span className="tm-mark">◆</span>
              <span className="tm-label">{it.label}</span>
              {it.sub && i === sel && <span className="tm-sub">{it.sub}</span>}
            </button>
          ))}
          <div className="tm-extras">
            {extras.map((x) => (
              <button key={x.id} className="tx-item" onMouseEnter={() => sfx('hover')} onClick={() => go(x.act)}>
                {x.label}
                {x.badge && <span className={`tx-badge ${x.badge.endsWith('new') ? 'new' : ''}`}>{x.badge}</span>}
              </button>
            ))}
          </div>
        </nav>
      )}
      <div className="title-banner">
        <a
          className="tb-trailer"
          href={TRAILER_URL}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => {
            e.preventDefault();
            unlockTrophy('title-trailer');
            setTrailer(true);
          }}
        >
          <span className="tb-play">▶</span>
          <b>Watch the trailer</b>
        </a>
        <div className="tb-arc">Chapter 2 coming soon</div>
      </div>
      {trailer && (
        <div className="trailer-modal" onClick={() => setTrailer(false)}>
          <div className="tm-box" onClick={(e) => e.stopPropagation()}>
            <video
              src={TRAILER_FILE}
              controls
              autoPlay
              playsInline
              onPlay={() => playMusic('none')}
              onError={() => {
                // not deployed next to the game (local dev): open it on GitHub instead
                window.open(TRAILER_URL, '_blank');
                setTrailer(false);
              }}
            />
            <div className="tm-row">
              <b>GAMB1T · v1-beta trailer</b>
              <a href={TRAILER_URL} target="_blank" rel="noreferrer">Open on GitHub</a>
              <button className="btn small" onClick={() => { setTrailer(false); playMusic('title'); }}>Close</button>
            </div>
          </div>
        </div>
      )}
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
          Open source on GitHub
        </a>
      </div>
    </div>
  );
}
