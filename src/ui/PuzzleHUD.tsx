import { useEffect, useReducer, useState } from 'react';
import type { Move } from 'chess.js';
import { finishPuzzle, puzzle } from '../app/flow';
import { THEME_LABEL } from '../puzzles/puzzles';
import { pieceUnicode } from '../chess/util';
import { sfx } from '../audio/audio';
import { useUI } from './store';

export function PuzzleHUD() {
  const [, force] = useReducer((x) => x + 1, 0);
  useUI((s) => s.rev);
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
      setFeedback('✓ Correct!');
    } else if (r === 'solved') {
      sfx('win');
      setFeedback(null);
    } else if (r === 'wrong') {
      sfx('bad');
      setFeedback(pz.session.status === 'failed' ? null : '✗ Not the move. Try again!');
      if (pz.session.status !== 'failed') pz.stage.setPosition(pz.session.fen);
    }
    setTimeout(() => setFeedback(null), 1400);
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
    stage.highlight({
      selected,
      targets: targets.filter((m) => !m.captured).map((m) => m.to),
      captures: targets.filter((m) => m.captured).map((m) => m.to),
      lastMove: lm ? [lm.from, lm.to] : null,
    });
    stage.clearArrows();
    if (session.hint) stage.arrow(session.hint.from, session.hint.to, '#52d18a');
  });

  if (!pz) return null;
  const { session } = pz;
  const s = session.status;
  const themes = session.puzzle.themes.filter((t) => THEME_LABEL[t] && !['oneMove', 'short', 'long', 'veryLong', 'opening', 'middlegame'].includes(t));
  return (
    <>
      <div className="panel interactive" style={{ position: 'fixed', top: 14, left: '50%', transform: 'translateX(-50%)', padding: '12px 22px', textAlign: 'center', minWidth: 360, zIndex: 10 }}>
        <div className="title-font gold-text" style={{ fontSize: 22 }}>{pz.title}</div>
        <div style={{ fontSize: 13 }}>{pz.subtitle}</div>
        <div style={{ marginTop: 6, fontSize: 14, fontWeight: 700 }}>
          {s === 'intro' || s === 'opponent' ? 'Watch…' : s === 'player' ? `${session.solver === 'w' ? 'White' : 'Black'} to move — find the best move` : ''}
          {session.puzzle.intro && <div style={{ fontWeight: 400, fontStyle: 'italic', fontSize: 12.5, maxWidth: 420, margin: '4px auto 0' }}>{session.puzzle.intro}</div>}
        </div>
        <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
          Rated ~{session.puzzle.rating} · {session.solverMovesDone}/{session.solverMovesTotal} moves
          {session.retries > 0 && ` · ${session.retries} retry left`}
          {session.message && <div className="gold-text">{session.message}</div>}
        </div>
      </div>
      {feedback && (
        <div style={{ position: 'fixed', top: '42%', left: '50%', transform: 'translate(-50%,-50%)', fontFamily: 'Bangers', fontSize: 64, color: feedback.startsWith('✓') ? '#52d18a' : '#ff5d73', textShadow: '4px 4px 0 #000', zIndex: 20, pointerEvents: 'none', animation: 'popin .25s' }}>
          {feedback}
        </div>
      )}
      {(s === 'solved' || s === 'failed') && (
        <div className="modal-backdrop" style={{ background: 'rgba(8,5,14,0.35)' }}>
          <div className="modal panel" style={{ textAlign: 'center', width: 440 }}>
            <div style={{ fontFamily: 'Bangers', fontSize: 64, color: s === 'solved' ? '#52d18a' : '#ff5d73', textShadow: '4px 4px 0 #000' }}>{s === 'solved' ? 'SOLVED!' : 'FAILED'}</div>
            {themes.length > 0 && <div className="muted" style={{ fontSize: 13 }}>{themes.map((t) => THEME_LABEL[t]).join(' · ')}</div>}
            {s === 'failed' && (
              <button className="btn small" style={{ marginTop: 10 }} onClick={() => { pz.session.showSolution(); }}>
                Show the next solution move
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
        <button className="btn" disabled={s !== 'player'} onClick={() => { if (confirm('Give up this puzzle?')) { session.status = 'failed'; force(); } }}>
          Give up
        </button>
      </div>
    </>
  );
}
