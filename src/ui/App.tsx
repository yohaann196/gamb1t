import { useEffect, useState } from 'react';
import { ENDINGS, endingFor, recordEnding, seenEndings } from '../adventure/endings';
import { checkTrophies } from '../data/trophies';
import { MUSIC_ARTIST, MUSIC_LICENSE, TRACKS } from '../audio/music';
import { LEGEND_BY_ID } from '../data/legends';
import { useUI } from './store';
import { Title } from './Title';
import { NewGame } from './NewGame';
import { AdventureHUD } from './AdventureHUD';
import { Modals } from './Modals';
import { BattleHUD } from './BattleHUD';
import { PuzzleHUD } from './PuzzleHUD';
import { CutsceneOverlay } from './Cutscene';
import { RaceHUD } from './RaceHUD';
import { CheckersHUD } from './CheckersHUD';
import { ChatPanel, QuipBubble } from './Chat';
import { quitToTitle, restartJourney } from '../app/flow';
import { HERO } from '../adventure/state';
import { Portrait } from './Portrait';
import { deleteSave } from '../core/save';
import { setVolumes, unlockAudio } from '../audio/audio';
import { runtime } from '../app/runtime';

export function App() {
  const screen = useUI((s) => s.screen);
  const toasts = useUI((s) => s.toasts);
  const busy = useUI((s) => s.busy);
  const settings = useUI((s) => s.settings);

  useEffect(() => {
    setVolumes(settings.sfx, settings.music);
    if (runtime.pipeline) {
      runtime.pipeline.setQuality(settings.quality);
      runtime.pipeline.inkEnabled = settings.ink;
    }
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock);
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  return (
    <>
      <div key={screen} className="screen-fade" />
      {screen === 'title' && <Title />}
      {screen === 'newgame' && <NewGame />}
      {screen === 'world' && <AdventureHUD />}
      {screen === 'dungeon' && <AdventureHUD dungeon />}
      {screen === 'battle' && <BattleHUD />}
      {screen === 'puzzle' && <PuzzleHUD />}
      {screen === 'race' && <RaceHUD />}
      {screen === 'checkers' && <CheckersHUD />}
      {screen === 'ending' && <Ending />}
      <Modals />
      <ChatPanel />
      <QuipBubble />
      <CutsceneOverlay />
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>
        ))}
      </div>
      {busy && (
        <div className="busy">
          <div className="busy-kanji">六十四</div>
          <div className="title-font">{busy}</div>
        </div>
      )}
    </>
  );
}

function Ending() {
  const adv = useUI((s) => s.adv)!;
  const e = endingFor(adv);
  const [seen] = useState(() => {
    recordEnding(e.id);
    checkTrophies(adv);
    return seenEndings();
  });
  const [credits, setCredits] = useState(false);
  const spared = Object.entries(adv.bosses).filter(([id, x]) => id !== 'mugnus' && x === 'spared').map(([id]) => LEGEND_BY_ID[id]?.name.split(' ').slice(-1)[0]);
  const absorbed = Object.entries(adv.bosses).filter(([id, x]) => id !== 'mugnus' && x === 'absorbed').map(([id]) => LEGEND_BY_ID[id]?.name.split(' ').slice(-1)[0]);
  return (
    <div className="interactive ending">
      <div className="end-card" style={{ borderColor: e.color }}>
        <div className="end-kicker">ENDING {e.n} OF {ENDINGS.length}</div>
        <h1 className="end-title" style={{ color: e.color }}>{e.title}</h1>
        <div className="end-sub">{e.subtitle}</div>
        <p className="end-text">{e.text}</p>
        <div className="end-why">
          <div><b>Spared:</b> {spared.length ? spared.join(', ') : 'nobody'}</div>
          <div><b>Absorbed:</b> {absorbed.length ? absorbed.join(', ') : 'nobody'}</div>
          <div><b>Witty Alien:</b> {adv.wittyFate === 'redeemed' ? 'befriended on the mothership, then redeemed' : 'never befriended, sealed away in orbit'}</div>
        </div>
        <details className="end-seen">
          <summary>
            You have seen <b>{seen.length}</b> of {ENDINGS.length} endings
          </summary>
          <ul>
            {ENDINGS.filter((x) => seen.includes(x.id)).map((x) => (
              <li key={x.id} style={{ color: x.color }}>
                {x.n}. {x.title} · <span>{x.subtitle}</span>
              </li>
            ))}
          </ul>
        </details>
        <div className="end-grid">
          {ENDINGS.map((x) => {
            const got = seen.includes(x.id);
            return (
              <div key={x.id} className={`end-slot ${x.id === e.id ? 'now' : ''} ${got ? 'got' : ''}`} style={{ borderColor: got ? x.color : undefined }}>
                <div className="es-n">{x.n}</div>
                <div className="es-name" style={{ color: got ? x.color : undefined }}>{got ? x.title : '???'}</div>
                <div className="es-sub">{got ? x.subtitle : x.hint}</div>
              </div>
            );
          })}
        </div>
        <div className="end-stats">
          <Stat label="Final rating" value={adv.rating} />
          <Stat label="Fights won" value={adv.stats.wins} />
          <Stat label="Puzzles solved" value={adv.stats.puzzles} />
          <Stat label="Secrets found" value={(adv.secrets ?? []).length} />
          <Stat label="Colosseum rank" value={adv.arenaRank ?? 0} />
          <Stat label="Relics" value={adv.relics.length} />
        </div>
        <div className="end-part2">
          <b>STORY ARC · PART 1 COMPLETE.</b> Part 2 is coming soon. Collect all 100 trophies (title screen) to unlock the grand finale.
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          <button className="btn big" onClick={() => setCredits(true)}>Credits</button>
          <button className="btn big" onClick={() => { deleteSave('auto'); quitToTitle(); }}>Title screen</button>
          <button className="btn gold big" onClick={() => restartJourney()}>↺ Restart</button>
        </div>
      </div>
      {credits && (
        <div className="credits-roll" onClick={() => setCredits(false)}>
          <div className="cr-inner">
            <h1>GAMB1T</h1>
            <div className="cr-sec">A game about dethroning the Seven</div>
            <div className="cr-sec">Music</div>
            {Object.values(TRACKS).map((t) => (
              <div key={t.file}>"{t.title}" · {MUSIC_ARTIST}</div>
            ))}
            <div className="cr-small">{MUSIC_LICENSE}</div>
            <div className="cr-sec">3D characters</div>
            <div>Quaternius (CC0)</div>
            <div className="cr-sec">Chess engine</div>
            <div>Stockfish (GPLv3) · chess.js</div>
            <div className="cr-sec">Puzzles</div>
            <div>Mined from Stockfish self-play</div>
            <div className="cr-sec">Starring</div>
            <div>GothamChess · Passant · Witty Alien · the Seven · and you</div>
            <div className="cr-small" style={{ marginTop: 30 }}>All legends are parody characters with changed names. Click to close.</div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div style={{ padding: 8, background: 'rgba(255,255,255,0.05)', borderRadius: 8 }}>
      <div className="title-font" style={{ fontSize: 22 }}>{value}</div>
      <div className="muted" style={{ fontSize: 11 }}>{label}</div>
    </div>
  );
}
