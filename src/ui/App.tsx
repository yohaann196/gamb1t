import { useEffect } from 'react';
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
import { quitToTitle } from '../app/flow';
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
  const TITLE: Record<string, string> = { peacemaker: 'The Peacemaker King', devourer: 'The Devourer', champion: 'The New Champion' };
  const spared = Object.values(adv.bosses).filter((x) => x === 'spared').length;
  return (
    <div className="interactive ending">
      <div className="panel" style={{ padding: 30, textAlign: 'center', width: 600 }}>
        <Portrait spec={HERO.portrait} expr="smile" size={180} style={{ margin: '0 auto' }} />
        <div className="title-font" style={{ letterSpacing: '0.3em', color: '#ffd166', marginTop: 12 }}>ALL SEVEN THRONES FALLEN</div>
        <h1 style={{ color: '#ffd166', fontSize: 42, margin: '6px 0 0' }}>{TITLE[adv.ending ?? 'champion']}</h1>
        <div className="muted">{HERO.name}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, margin: '18px 0', fontSize: 13 }}>
          <Stat label="Final rating" value={adv.rating} />
          <Stat label="Fights won" value={adv.stats.wins} />
          <Stat label="Puzzles solved" value={adv.stats.puzzles} />
          <Stat label="Legends spared" value={spared} />
          <Stat label="Relics" value={adv.relics.length} />
          <Stat label="Times fallen" value={adv.stats.deaths} />
        </div>
        <button className="btn gold big" onClick={() => { deleteSave('auto'); quitToTitle(); }}>Return to title</button>
      </div>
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
