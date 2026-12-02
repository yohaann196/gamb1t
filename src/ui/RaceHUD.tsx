import { useEffect, useReducer, useState } from 'react';
import type { Move } from 'chess.js';
import { leaveRace, race } from '../app/flow';
import { useUI } from './store';
import { Portrait } from './Portrait';
import { HERO } from '../adventure/state';
import { pieceUnicode } from '../chess/util';
import { THEME_LABEL } from '../puzzles/puzzles';
import { Board2D } from './Board2D';
import { FORMATS } from '../chess/formats';

/** The Colosseum's head-to-head Puzzle Battle. */
export function RaceHUD() {
  const [, force] = useReducer((x) => x + 1, 0);
  const adv = useUI((s) => s.adv)!;
  const cutscene = useUI((s) => !!s.cutscene);
  const [selected, setSelected] = useState<string | null>(null);
  const [targets, setTargets] = useState<Move[]>([]);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const [flash, setFlash] = useState<{ who: 'me' | 'them'; why: string; id: number } | null>(null);
  const rc = race;

  useEffect(() => {
    if (!rc) return;
    const un = rc.race.subscribe(() => force());
    const iv = setInterval(() => force(), 200);
    const onPoint = (e: Event) => {
      const d = (e as CustomEvent).detail;
      setFlash({ ...d, id: Date.now() });
      setTimeout(() => setFlash(null), 1100);
      setSelected(null);
      setTargets([]);
    };
    window.addEventListener('gamb1t-race-point', onPoint);
    return () => {
      un();
      clearInterval(iv);
      window.removeEventListener('gamb1t-race-point', onPoint);
    };
  }, [rc]);

  // board clicks
  useEffect(() => {
    if (!rc) return;
    const { stage } = rc;
    stage.onSquareClick = (sq) => {
      const s = rc.race.session;
      if (!s || s.status !== 'player' || rc.race.status !== 'running') return;
      if (selected) {
        const mv = targets.find((m) => m.to === sq);
        if (mv) {
          if (mv.promotion) return setPromo({ from: mv.from, to: mv.to });
          setSelected(null);
          setTargets([]);
          rc.race.move(mv.from, mv.to);
          return;
        }
      }
      const piece = s.chess.get(sq as any);
      if (piece && piece.color === s.solver) {
        setSelected(sq);
        setTargets(s.legalFrom(sq));
      } else {
        setSelected(null);
        setTargets([]);
      }
    };
  }, [rc, selected, targets]);

  useEffect(() => {
    if (!rc?.race.session) return;
    const s = rc.race.session;
    const lm = s.lastMove;
    rc.stage.highlight({ selected, targets: targets.filter((m) => !m.captured).map((m) => m.to), captures: targets.filter((m) => m.captured).map((m) => m.to), lastMove: lm ? [lm.from, lm.to] : null });
  });

  if (!rc) return null;
  const r = rc.race;
  const g = rc.gladiator;
  const s = r.session;
  const mm = Math.floor(r.timeLeft / 60);
  const ss = Math.floor(r.timeLeft % 60).toString().padStart(2, '0');
  const over = r.status === 'won' || r.status === 'lost';
  return (
    <>
      {adv.cosmetics?.view === 'view-2d' && s && (
        <Board2D chess={s.chess} orientation="w" selected={selected} targets={targets} lastMove={s.lastMove} boardSkin={adv.cosmetics.board} pieceSkin={adv.cosmetics.pieces} onClick={(sq) => rc.stage.onSquareClick?.(sq)} />
      )}
      <div className="race-head">
        <div className="race-side">
          <div className="race-face" style={{ borderColor: HERO.color }}>
            <Portrait spec={HERO.portrait} expr={r.strikes >= 2 ? 'grit' : 'determined'} size={64} />
          </div>
          <div>
            <div className="race-name">{HERO.short}</div>
            <div className="race-strikes">
              {[0, 1, 2].map((i) => (
                <span key={i} className={i < r.strikes ? 'on' : ''}>✕</span>
              ))}
            </div>
          </div>
          <div className="race-score" style={{ color: HERO.color }}>{r.me}</div>
        </div>
        <div className="race-mid">
          <div className="race-fmt">{FORMATS.race.icon} PUZZLE BATTLE · #{r.n}</div>
          <div className={`race-time ${r.timeLeft < 20 && !r.suddenDeath ? 'low' : ''}`}>{r.suddenDeath ? 'SUDDEN DEATH' : `${mm}:${ss}`}</div>
          {s && <div className="race-theme">{s.puzzle.themes.slice(0, 2).map((t) => THEME_LABEL[t] ?? t).join(' · ')} · rated {s.puzzle.rating}</div>}
        </div>
        <div className="race-side right">
          <div className="race-score" style={{ color: g.spec.trim }}>{r.them}</div>
          <div style={{ flex: 1 }}>
            <div className="race-name">{g.name}</div>
            <div className="race-opp">
              <div className="race-opp-fill" style={{ width: `${Math.min(100, r.oppProgress * 100)}%`, background: g.spec.trim }} />
              <span>{r.oppProgress > 0.8 ? 'almost there…' : 'solving…'}</span>
            </div>
          </div>
          <div className="race-face" style={{ borderColor: g.spec.trim }}>
            <Portrait spec={g.spec} expr={r.oppProgress > 0.75 ? 'smirk' : 'determined'} size={64} flip />
          </div>
        </div>
      </div>
      {s && !over && <div className="race-turn">{s.status === 'player' ? 'YOUR MOVE · find the best move for White' : '…'}</div>}
      {flash && !cutscene && (
        <div key={flash.id} className={`race-flash ${flash.who}`}>
          {flash.who === 'me' ? '+1 YOU' : `+1 ${g.name.split(' ')[0].toUpperCase()}`}
          <div className="race-why">{flash.why}</div>
        </div>
      )}
      {promo && (
        <div className="modal-backdrop">
          <div className="modal panel" style={{ textAlign: 'center' }}>
            <h2>Promote to…</h2>
            <div style={{ display: 'flex', gap: 10 }}>
              {(['q', 'r', 'b', 'n'] as const).map((t) => (
                <button key={t} className="btn" style={{ fontSize: 46, padding: '6px 18px' }} onClick={() => { r.move(promo.from, promo.to, t); setPromo(null); setSelected(null); setTargets([]); }}>
                  {pieceUnicode(t, 'w')}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {over && !cutscene && (
        <div className="modal-backdrop" style={{ background: 'rgba(8,5,14,0.45)' }}>
          <div className="modal panel result" style={{ width: 480, textAlign: 'center' }}>
            <div className="result-title" style={{ color: r.status === 'won' ? '#ffd166' : '#ff5d73' }}>{r.status === 'won' ? 'VICTORY' : 'DEFEAT'}</div>
            <div className="title-font muted">{r.reason}</div>
            <div style={{ fontSize: 34, margin: '10px 0', fontFamily: 'Bangers, Impact, sans-serif' }}>
              <span style={{ color: HERO.color }}>{r.me}</span> – <span style={{ color: g.spec.trim }}>{r.them}</span>
            </div>
            <button className="btn gold big" onClick={() => leaveRace()}>Continue</button>
          </div>
        </div>
      )}
    </>
  );
}
