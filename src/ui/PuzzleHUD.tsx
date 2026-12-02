import { useEffect, useReducer, useState } from 'react';
import type { Move } from 'chess.js';
import { finishPuzzle, puzzle } from '../app/flow';
import { THEME_LABEL } from '../puzzles/puzzles';
import { pieceUnicode } from '../chess/util';
import { sfx } from '../audio/audio';
import { useUI } from './store';
import { Portrait } from './Portrait';
import { HERO } from '../adventure/state';
import { Board2D } from './Board2D';

/** Skirmishes, meditations and trial studies: a puzzle framed as a fight. */
export function PuzzleHUD() {
  const [, force] = useReducer((x) => x + 1, 0);
  useUI((s) => s.rev);
  const adv = useUI((s) => s.adv)!;
  const [selected, setSelected] = useState<string | null>(null);
  const [targets, setTargets] = useState<Move[]>([]);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const pz = puzzle;

  useEffect(() => {
    if (!pz) return;
    return pz.session.subscribe(() => force()) as unknown as () => void;
  }, [pz]);

  const submit = async (from: string, to: string, promotion?: string) => {
    if (!pz) return;
    setSelected(null);
    setTargets([]);
    const r = await pz.session.move(from, to, promotion);
    if (r === 'correct') {
      sfx('good');
      setFeedback('NICE!');
    } else if (r === 'solved') {
      sfx('win');
      setFeedback(null);
    } else if (r === 'wrong') {
      sfx('bad');
      setFeedback(pz.session.status === 'failed' ? null : 'MISSED! TRY AGAIN');
      if (pz.session.status !== 'failed') pz.stage.setPosition(pz.session.fen);
    }
    setTimeout(() => setFeedback(null), 1300);
  };

  useEffect(() => {
    if (!pz) return;
    const { session, stage } = pz;
    stage.onSquareClick = (sq) => {
      if (session.status !== 'player') return;
      const piece = session.chess.get(sq as any);
      if (selected) {
        const mv = targets.find((m) => m.to === sq);
        if (mv) {
          if (mv.promotion) return setPromo({ from: mv.from, to: mv.to });
          submit(mv.from, mv.to);
          return;
        }
      }
      if (piece && piece.color === session.solver) {
        setSelected(sq);
        setTargets(session.legalFrom(sq));
      } else {
        setSelected(null);
        setTargets([]);
      }
    };
  }, [pz, selected, targets]);

  useEffect(() => {
    if (!pz) return;
    const { session, stage } = pz;
    const lm = session.lastMove;
    stage.highlight({ selected, targets: targets.filter((m) => !m.captured).map((m) => m.to), captures: targets.filter((m) => m.captured).map((m) => m.to), lastMove: lm ? [lm.from, lm.to] : null });
    stage.clearArrows();
    if (session.hint) stage.arrow(session.hint.from, session.hint.to, '#52d18a');
  });

  if (!pz) return null;
  const { session } = pz;
  const s = session.status;
  const total = session.solverMovesTotal;
  const enemyHp = 1 - session.solverMovesDone / Math.max(1, total);
  const themes = session.puzzle.themes.filter((t) => THEME_LABEL[t] && !['oneMove', 'short', 'long', 'veryLong', 'opening', 'middlegame'].includes(t));
  return (
    <>
      {adv.cosmetics?.view === 'view-2d' && (
        <Board2D chess={session.chess} orientation={session.solver} selected={selected} targets={targets} lastMove={session.lastMove} boardSkin={adv.cosmetics.board} pieceSkin={adv.cosmetics.pieces} onClick={(sq) => pz!.stage.onSquareClick?.(sq)} />
      )}
      <div className="fg-header">
        <div className="fighter active">
          <div className="fighter-portrait" style={{ borderColor: HERO.color }}>
            <Portrait spec={HERO.portrait} expr="determined" size={74} />
          </div>
          <div className="fighter-body">
            <div className="fighter-name">{HERO.short}</div>
            <div className="hpbar"><div className="hp-fill" style={{ width: `${(adv.hero.hp / adv.hero.maxHp) * 100}%`, background: `linear-gradient(90deg, ${HERO.color}, #fff)` }} /></div>
            <div className="muted" style={{ fontSize: 11 }}>{session.retries > 0 ? `${session.retries} retry left` : 'One chance'}</div>
          </div>
        </div>
        <div className="fg-center">
          <div className="fg-turn">{s === 'player' ? `${session.solver === 'w' ? 'WHITE' : 'BLACK'} TO STRIKE` : s === 'intro' || s === 'opponent' ? '…' : ''}</div>
          <div className="fg-terrain">{pz.subtitle}</div>
        </div>
        <div className="fighter right">
          <div className="fighter-portrait enemy-piece" style={{ borderColor: '#ff3355' }}>
            <span>{pieceUnicode(pz.enemy?.piece ?? 'k', session.solver === 'w' ? 'b' : 'w')}</span>
          </div>
          <div className="fighter-body">
            <div className="fighter-name">{pz.title}</div>
            <div className="hpbar"><div className="hp-fill" style={{ width: `${enemyHp * 100}%`, background: 'linear-gradient(90deg, #ff3355, #fff)' }} /></div>
            <div className="muted" style={{ fontSize: 11 }}>Rated ~{session.puzzle.rating} · {total} blow{total > 1 ? 's' : ''} to win</div>
          </div>
        </div>
      </div>
      {session.puzzle.intro && <div className="study-intro">{session.puzzle.intro}</div>}
      {session.message && <div className="study-intro gold-text">{session.message}</div>}
      {feedback && <div className="feedback" style={{ color: feedback === 'NICE!' ? '#52d18a' : '#ff5d73' }}>{feedback}</div>}
      {(s === 'solved' || s === 'failed') && (
        <div className="modal-backdrop" style={{ background: 'rgba(8,5,14,0.3)' }}>
          <div className="modal panel result" style={{ textAlign: 'center', width: 440 }}>
            <div className="result-title" style={{ color: s === 'solved' ? '#52d18a' : '#ff5d73' }}>{s === 'solved' ? 'VICTORY' : 'DEFEATED'}</div>
            {themes.length > 0 && <div className="muted" style={{ fontSize: 13 }}>{themes.map((t) => THEME_LABEL[t]).join(' · ')}</div>}
            {s === 'failed' && (
              <button className="btn small" style={{ marginTop: 10 }} onClick={() => pz.session.showSolution()}>
                Show the winning move
              </button>
            )}
            <div style={{ marginTop: 16 }}>
              <button className="btn gold big" onClick={() => finishPuzzle(s === 'solved')}>Continue</button>
            </div>
          </div>
        </div>
      )}
      {promo && (
        <div className="modal-backdrop">
          <div className="modal panel" style={{ textAlign: 'center' }}>
            <h2>Promote to…</h2>
            <div style={{ display: 'flex', gap: 10 }}>
              {(['q', 'r', 'b', 'n'] as const).map((t) => (
                <button key={t} className="btn" style={{ fontSize: 46, padding: '6px 18px' }} onClick={() => { submit(promo.from, promo.to, t); setPromo(null); }}>
                  {pieceUnicode(t, session.solver)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="interactive" style={{ position: 'fixed', right: 14, bottom: 14, zIndex: 10 }}>
        <button className="btn" disabled={s !== 'player'} onClick={() => { if (confirm('Give up this fight?')) { session.status = 'failed'; force(); } }}>
          Give up
        </button>
      </div>
    </>
  );
}
