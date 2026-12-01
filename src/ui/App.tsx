import { useEffect } from 'react';
import { useUI } from './store';
import { Title } from './Title';
import { NewGame } from './NewGame';
import { WorldHUD } from './WorldHUD';
import { Modals } from './Modals';
import { BattleHUD } from './BattleHUD';
import { PuzzleHUD } from './PuzzleHUD';
import { CutsceneOverlay } from './Cutscene';
import { quitToTitle } from '../app/flow';
import { LEGEND_BY_ID } from '../data/legends';
import { player, regionsOf } from '../core/game';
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
      {screen === 'world' && <WorldHUD />}
      {screen === 'battle' && <BattleHUD />}
      {screen === 'puzzle' && <PuzzleHUD />}
      {screen === 'ending' && <Ending />}
      <Modals />
      <CutsceneOverlay />
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.text}
          </div>
        ))}
      </div>
      {busy && (
        <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(8,5,14,0.45)', zIndex: 70, pointerEvents: 'auto' }}>
          <div className="panel title-font" style={{ padding: '16px 28px', fontSize: 20 }}>
            {busy}
          </div>
        </div>
      )}
    </>
  );
}

function Ending() {
  const game = useUI((s) => s.game)!;
  const p = player(game);
  const L = LEGEND_BY_ID[p.legendId];
  const v = game.victory!;
  const win = v.kind !== 'defeat';
  const TITLE: Record<string, string> = { domination: 'World Champion', crown: 'The Crown Restored', alliance: 'The Great Alliance', legend: 'Immortal Legend', defeat: 'Checkmate' };
  return (
    <div className="interactive" style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(8,5,14,0.7)' }}>
      <div className="panel" style={{ padding: 30, textAlign: 'center', width: 560 }}>
        <Portrait spec={L.portrait} expr={win ? 'smile' : 'sad'} size={170} style={{ margin: '0 auto' }} />
        <h1 style={{ color: win ? '#ffd166' : '#ff5d73', fontSize: 44, margin: '12px 0 0' }}>{TITLE[v.kind]}</h1>
        <div className="muted">{L.name} · Turn {game.turn}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, margin: '18px 0', fontSize: 13 }}>
          <Stat label="Final rating" value={p.rating} />
          <Stat label="Regions" value={regionsOf(game, p.id).length} />
          <Stat label="Relics" value={p.relics.length} />
          <Stat label="Battles won" value={game.stats.battlesWon} />
          <Stat label="Puzzles solved" value={game.stats.puzzlesSolved} />
          <Stat label="Sacrifices" value={game.stats.sacrifices} />
        </div>
        <button
          className="btn gold big"
          onClick={() => {
            deleteSave('auto');
            quitToTitle();
          }}
        >
          Return to title
        </button>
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
