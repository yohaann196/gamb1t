import { useEffect, useReducer, useState } from 'react';
import { checkers, leaveCheckers } from '../app/flow';
import { useUI } from './store';
import { Portrait } from './Portrait';
import { HERO } from '../adventure/state';
import { ALIEN } from '../adventure/story';
import { sqName, type CMove } from '../checkers/checkers';

/** Planet Draughtonia: one game of checkers in the middle of the final battle. */
export function CheckersHUD() {
  const [, force] = useReducer((x) => x + 1, 0);
  const cutscene = useUI((s) => !!s.cutscene);
  const [sel, setSel] = useState<string | null>(null);
  const [opts, setOpts] = useState<CMove[]>([]);
  const c = checkers;

  useEffect(() => {
    if (!c) return;
    const un = c.session.subscribe(() => force());
    return () => {
      un();
    };
  }, [c]);

  useEffect(() => {
    if (!c) return;
    const { session, stage } = c;
    stage.onSquareClick = (sq) => {
      if (session.status !== 'player') return;
      const mv = opts.find((m) => sqName(m.path[m.path.length - 1]) === sq);
      if (sel && mv) {
        setSel(null);
        setOpts([]);
        void session.playerMove(mv);
        return;
      }
      const ms = session.movesFrom(sq);
      if (ms.length) {
        setSel(sq);
        setOpts(ms);
      } else {
        setSel(null);
        setOpts([]);
      }
    };
  }, [c, sel, opts]);

  useEffect(() => {
    if (!c) return;
    const s = c.session;
    const lm = s.lastMove;
    const forced = !sel && s.status === 'player' && s.mustCapture() ? s.movable() : [];
    c.stage.highlight({
      selected: sel,
      targets: opts.filter((m) => !m.caps.length).map((m) => sqName(m.path[m.path.length - 1])),
      captures: [...opts.filter((m) => m.caps.length).map((m) => sqName(m.path[m.path.length - 1])), ...forced],
      lastMove: lm ? [sqName(lm.from), sqName(lm.path[lm.path.length - 1])] : null,
    });
  });

  if (!c) return null;
  const s = c.session;
  const n = s.counts();
  const over = s.status === 'over';
  const pips = (k: { men: number; kings: number }, col: string) => (
    <div className="ck-pips">
      {Array.from({ length: k.men }).map((_, i) => (
        <span key={`m${i}`} className="ck-pip" style={{ background: col }} />
      ))}
      {Array.from({ length: k.kings }).map((_, i) => (
        <span key={`k${i}`} className="ck-pip king" style={{ background: col }}>♛</span>
      ))}
    </div>
  );
  return (
    <>
      <div className="ck-head">
        <div className="ck-side">
          <div className="race-face" style={{ borderColor: HERO.color }}>
            <Portrait spec={HERO.portrait} expr={n.you.total < n.alien.total ? 'grit' : 'determined'} size={64} />
          </div>
          <div>
            <div className="race-name">{HERO.short}</div>
            {pips(n.you, '#f1e6cf')}
          </div>
        </div>
        <div className="ck-mid">
          <div className="ck-planet">🪐 PLANET DRAUGHTONIA</div>
          <div className="ck-title">CHECKERS</div>
          <div className="ck-rule">{s.status === 'player' ? (s.mustCapture() ? 'You must jump! Captures are compulsory.' : 'Your move: diagonally forward, one square.') : over ? s.reason : 'Witty is thinking…'}</div>
        </div>
        <div className="ck-side right">
          <div>
            <div className="race-name">{ALIEN.name}</div>
            {pips(n.alien, ALIEN.color)}
          </div>
          <div className="race-face" style={{ borderColor: ALIEN.color }}>
            <Portrait spec={ALIEN.spec} expr={n.alien.total < n.you.total ? 'shock' : 'smirk'} size={64} flip />
          </div>
        </div>
      </div>
      <div className="ck-help panel">
        <b>How checkers works</b>
        <div>• Move one square diagonally forward onto a dark square.</div>
        <div>• Jump over an enemy disc to capture it. Jumps are compulsory, and chains must be finished.</div>
        <div>• Reach the far side to crown a king (moves backwards too).</div>
        <div>• Win by capturing or blocking every alien disc.</div>
        <div className="muted">Win: Witty loses 2 chess pieces and you gain 40 Energy. Lose: he gets 2 back.</div>
      </div>
      {over && !cutscene && (
        <div className="modal-backdrop" style={{ background: 'rgba(20,6,40,0.45)' }}>
          <div className="modal panel result" style={{ width: 460, textAlign: 'center' }}>
            <div className="result-title" style={{ color: s.result === 'win' ? '#ffd166' : s.result === 'draw' ? '#c77dff' : '#ff5d73' }}>{s.result === 'win' ? 'CHECKERS CHAMPION' : s.result === 'draw' ? 'DRAW' : 'OUT-CHECKERED'}</div>
            <div className="title-font muted">{s.reason}</div>
            <button className="btn gold big" style={{ marginTop: 12 }} onClick={() => leaveCheckers()}>
              Back to chess
            </button>
          </div>
        </div>
      )}
    </>
  );
}
