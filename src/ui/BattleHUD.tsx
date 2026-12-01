import { useEffect, useReducer, useRef, useState } from 'react';
import type { Move } from 'chess.js';
import { battle, leaveBattle } from '../app/flow';
import { useUI } from './store';
import { LEGEND_BY_ID } from '../data/legends';
import { player } from '../core/game';
import { Portrait } from './Portrait';
import { npcSpec } from '../cutscene/portrait/portrait';
import { hashString } from '../core/rng';
import { pieceUnicode } from '../chess/util';
import { TERRAIN_RULES } from '../chess/setup';
import { sfx } from '../audio/audio';

export function BattleHUD() {
  const game = useUI((s) => s.game)!;
  useUI((s) => s.rev);
  const cutsceneOn = useUI((s) => !!s.cutscene);
  const [, force] = useReducer((x) => x + 1, 0);
  const [selected, setSelected] = useState<string | null>(null);
  const [targets, setTargets] = useState<Move[]>([]);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [bubble, setBubble] = useState<{ text: string; mood: 'smug' | 'shock' } | null>(null);
  const prevEval = useRef<number | null>(null);
  const b = battle;

  // opponent reacts to big swings in the evaluation
  useEffect(() => {
    if (!b) return;
    const cur = b.session.evalCp;
    const prev = prevEval.current;
    prevEval.current = cur;
    if (cur === null || prev === null || b.session.status === 'over') return;
    const opp = b.info.opponentLegend ? LEGEND_BY_ID[b.info.opponentLegend] : null;
    const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];
    let next: { text: string; mood: 'smug' | 'shock' } | null = null;
    if (prev - cur > 250 && cur < 150) next = { text: opp ? pick(opp.lines.taunt) : pick(['Ha! A mistake!', 'Got you.', 'Thank you very much.']), mood: 'smug' };
    else if (cur - prev > 250 && cur > -150) next = { text: pick(['W-wait...', 'Hmm?!', 'That was... not the plan.', opp ? '...' : 'Curses!']), mood: 'shock' };
    if (next) {
      setBubble(next);
      const t = setTimeout(() => setBubble(null), 3200);
      return () => clearTimeout(t);
    }
  }, [b?.session.evalCp]);

  useEffect(() => {
    if (!b) return;
    const unsub = b.session.subscribe(() => force());
    return () => {
      unsub();
    };
  }, [b]);

  // hotkeys
  useEffect(() => {
    if (!b) return;
    const onKey = (e: KeyboardEvent) => {
      if (useUI.getState().cutscene) return;
      const k = e.key.toLowerCase();
      if (k === 'h') b.session.useHint();
      if (k === 't') b.session.useThreat();
      if (k === 'r' && b.session.rally()) b.stage.setPosition(b.session.fen);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [b]);

  // board clicks
  useEffect(() => {
    if (!b) return;
    const { session, stage } = b;
    stage.onSquareHover = (sq) => setHover(sq);
    stage.onSquareClick = (sq) => {
      if (session.status !== 'player') return;
      const piece = session.chess.get(sq as any);
      if (selected) {
        const mv = targets.find((m) => m.to === sq);
        if (mv) {
          if (mv.promotion) {
            setPromo({ from: mv.from, to: mv.to });
            return;
          }
          setSelected(null);
          setTargets([]);
          session.playerMove(mv.from, mv.to);
          return;
        }
      }
      if (piece && piece.color === session.player) {
        setSelected(sq);
        setTargets(session.legalFrom(sq));
        sfx('hover');
      } else {
        setSelected(null);
        setTargets([]);
      }
    };
  }, [b, selected, targets]);

  // highlights & fog every render
  useEffect(() => {
    if (!b) return;
    const { session, stage } = b;
    const lm = session.lastMove;
    let check: string | null = null;
    if (session.chess.inCheck()) {
      for (const row of session.chess.board()) for (const p of row) if (p && p.type === 'k' && p.color === session.turn) check = p.square;
    }
    stage.highlight({
      selected,
      targets: targets.filter((m) => !m.captured).map((m) => m.to),
      captures: targets.filter((m) => m.captured).map((m) => m.to),
      lastMove: lm ? [lm.from, lm.to] : null,
      check,
      threats: session.warnings(),
      hover: session.status === 'player' ? hover : null,
    });
    stage.clearArrows();
    if (session.hintArrow) stage.arrow(session.hintArrow.from, session.hintArrow.to, '#52d18a');
    if (session.threatArrow) stage.arrow(session.threatArrow.from, session.threatArrow.to, '#ff5d73');
    stage.setFog(session.visible());
  });

  if (!b) return null;
  const { session, info } = b;
  const p = player(game);
  const L = LEGEND_BY_ID[p.legendId];
  const opp = info.opponentLegend ? LEGEND_BY_ID[info.opponentLegend] : null;
  const oppSpec = opp ? opp.portrait : npcSpec(hashString(info.opponentName));
  const me = session.player;
  const them = me === 'w' ? 'b' : 'w';
  const ev = session.evalCp ?? 0;
  const evalPct = session.evalMate !== null ? (session.evalMate > 0 ? 97 : 3) : 50 + Math.max(-47, Math.min(47, ev / 20));
  const moves: string[][] = [];
  for (let i = 0; i < session.sanHistory.length; i += 2) moves.push(session.sanHistory.slice(i, i + 2));
  const thinking = session.status === 'thinking';
  const outcome = b.outcome;

  return (
    <>
      {/* players */}
      <div className="interactive" style={{ position: 'fixed', top: 12, left: 12, right: 12, display: 'flex', justifyContent: 'space-between', pointerEvents: 'none', zIndex: 10 }}>
        <PlayerCard spec={L.portrait} name={L.name} rating={p.rating} color={me} captured={session.capturedPieces[them]} active={session.turn === me && session.status !== 'over'} expr={session.evalCp !== null && session.evalCp < -300 ? 'grit' : session.evalCp !== null && session.evalCp > 300 ? 'smirk' : 'determined'} />
        <div className="panel" style={{ padding: '8px 16px', textAlign: 'center', alignSelf: 'flex-start' }}>
          <div className="title-font gold-text" style={{ fontSize: 14 }}>{TERRAIN_RULES[info.terrain].name}</div>
          <div className="muted" style={{ fontSize: 11, maxWidth: 260 }}>{TERRAIN_RULES[info.terrain].desc}</div>
          {session.setup.notes.map((n, i) => <div key={i} style={{ fontSize: 11, color: '#ffd166' }}>{n}</div>)}
        </div>
        <PlayerCard spec={oppSpec} name={info.opponentName.split(',')[0]} rating={info.opponentRating} color={them} captured={session.capturedPieces[me]} active={session.turn === them && session.status !== 'over'} right thinking={thinking && session.turn === them} expr={bubble ? (bubble.mood === 'smug' ? 'smug' : 'shock') : session.evalCp !== null && session.evalCp > 300 ? 'grit' : 'smirk'} />
      </div>
      {bubble && (
        <div className="speech" style={{ position: 'fixed', top: 112, right: 26, zIndex: 11 }}>
          {bubble.text}
        </div>
      )}

      {/* eval bar */}
      {session.aids.evalBar && (
        <div style={{ position: 'fixed', left: 14, top: '28%', height: '44%', width: 16, borderRadius: 8, overflow: 'hidden', border: '2px solid #1b1224', background: '#2b2633', zIndex: 10 }}>
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: `${evalPct}%`, background: '#f4ecdc', transition: 'height .4s' }} />
        </div>
      )}

      {/* right panel */}
      <div className="panel interactive" style={{ position: 'fixed', right: 12, top: 150, width: 230, padding: 12, zIndex: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <button className="btn" disabled={session.status !== 'player' || session.aids.hints <= 0 || session.aids.noHints} onClick={() => session.useHint()} title={session.aids.noHints ? 'The heat haze forbids hints' : 'Show the best move'}>
            💡 Hint ({session.aids.noHints ? '—' : session.aids.hints}) <span className="hint-key">H</span>
          </button>
          {session.aids.seeThreat > 0 && (
            <button className="btn" disabled={session.status !== 'player'} onClick={() => session.useThreat()}>
              👁 Threat sight ({session.aids.seeThreat})
            </button>
          )}
          {session.aids.rally > 0 && (
            <button
              className="btn"
              disabled={!session.canRally()}
              onClick={() => {
                if (session.rally()) {
                  b.stage.setPosition(session.fen);
                  setSelected(null);
                  setTargets([]);
                  sfx('promote');
                }
              }}
            >
              ↺ Rally ({session.aids.rally})
            </button>
          )}
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn small" style={{ flex: 1 }} disabled={session.status !== 'player'} onClick={() => { if (!session.offerDraw()) useUI.getState().toast('Your offer is declined.', 'bad'); }}>
              ½ Draw
            </button>
            <button className="btn small red" style={{ flex: 1 }} disabled={session.status === 'over'} onClick={() => { if (confirm('Resign this battle?')) session.resign(); }}>
              🏳 Resign
            </button>
          </div>
          <button className="btn small ghost" onClick={() => b.stage.resetView()}>⟲ Reset camera</button>
        </div>
        <div style={{ marginTop: 10, maxHeight: 260, overflowY: 'auto', fontSize: 13, fontFamily: 'ui-monospace, monospace' }}>
          {moves.map((m, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '28px 1fr 1fr', padding: '1px 0', background: i % 2 ? 'rgba(255,255,255,0.03)' : undefined }}>
              <span className="muted">{i + 1}.</span>
              <span>{m[0]}</span>
              <span>{m[1] ?? ''}</span>
            </div>
          ))}
        </div>
        <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
          {session.status === 'player' ? 'Your move.' : session.status === 'thinking' ? `${info.opponentName.split(',')[0]} is thinking…` : session.status === 'over' ? 'Battle over.' : ''}
          {session.aids.warnTypes.length > 0 && <div>Veterans warn you of hanging pieces (red).</div>}
        </div>
      </div>

      {game.stats.battlesWon + game.stats.battlesLost + game.stats.battlesDrawn < 2 && session.status !== 'over' && (
        <div className="panel" style={{ position: 'fixed', bottom: 14, left: '50%', transform: 'translateX(-50%)', padding: '8px 16px', fontSize: 12.5, zIndex: 10 }}>
          Click a piece, then a highlighted square · <span className="hint-key">Right-drag</span> orbit · <span className="hint-key">Wheel</span> zoom · Checkmate the enemy king to win
        </div>
      )}

      {/* promotion */}
      {promo && (
        <div className="modal-backdrop">
          <div className="modal panel" style={{ textAlign: 'center' }}>
            <h2>Promote to…</h2>
            <div style={{ display: 'flex', gap: 10 }}>
              {(['q', 'r', 'b', 'n'] as const).map((t) => (
                <button key={t} className="btn" style={{ fontSize: 46, padding: '6px 18px' }} onClick={() => { session.playerMove(promo.from, promo.to, t); setPromo(null); setSelected(null); setTargets([]); }}>
                  {pieceUnicode(t, me)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* result */}
      {session.status === 'over' && outcome && !cutsceneOn && <ResultPanel />}
    </>
  );
}

function PlayerCard({ spec, name, rating, color, captured, active, right, thinking, expr }: { spec: any; name: string; rating: number; color: 'w' | 'b'; captured: string[]; active: boolean; right?: boolean; thinking?: boolean; expr: any }) {
  const opp = color === 'w' ? 'b' : 'w';
  return (
    <div className="panel" style={{ display: 'flex', flexDirection: right ? 'row-reverse' : 'row', gap: 10, padding: 8, alignItems: 'center', border: active ? '2px solid #ffd166' : undefined, boxShadow: active ? '0 0 20px rgba(255,209,102,0.35)' : undefined, transition: 'all .2s' }}>
      <Portrait spec={spec} size={64} expr={expr} flip={right} />
      <div style={{ textAlign: right ? 'right' : 'left' }}>
        <div className="title-font" style={{ fontWeight: 700 }}>{name}</div>
        <div className="muted" style={{ fontSize: 12 }}>
          {color === 'w' ? 'White' : 'Black'} · {rating}
          {thinking && <span className="gold-text"> · thinking…</span>}
        </div>
        <div style={{ fontSize: 18, letterSpacing: -2, minHeight: 22 }}>{captured.map((t, i) => <span key={i}>{pieceUnicode(t, opp)}</span>)}</div>
      </div>
    </div>
  );
}

function ResultPanel() {
  const b = battle!;
  const o = b.outcome!;
  const r = o.result;
  const ap = o.applied;
  const game = useUI.getState().game!;
  const region = b.info.region !== null ? game.regions[b.info.region] : null;
  const title = r.result === 'win' ? 'VICTORY' : r.result === 'loss' ? 'DEFEAT' : 'STALEMATE';
  const color = r.result === 'win' ? '#ffd166' : r.result === 'loss' ? '#ff5d73' : '#adb5bd';
  return (
    <div className="modal-backdrop" style={{ background: 'rgba(8,5,14,0.4)' }}>
      <div className="modal panel" style={{ width: 520, textAlign: 'center' }}>
        <div style={{ fontFamily: 'Bangers', fontSize: 72, color, textShadow: '4px 4px 0 #000', lineHeight: 1 }}>{title}</div>
        <div className="title-font muted">{r.reason}</div>
        <div style={{ margin: '14px 0', fontSize: 14 }}>
          {b.info.kind === 'duel' ? (
            <div>{r.result === 'win' ? 'The duel is yours. Your rival bows.' : 'The duel is lost, but the lesson remains.'}</div>
          ) : ap?.regionCaptured && region ? (
            <div className="good" style={{ fontWeight: 700 }}>{b.info.playerColor === 'w' ? `${region.name} is yours!` : `${region.name} has fallen.`}</div>
          ) : region ? (
            <div>{b.info.playerColor === 'w' ? `${region.name} holds.` : `${region.name} stands firm!`}</div>
          ) : null}
          {ap && (
            <div style={{ marginTop: 6 }}>
              Rating <b className={ap.ratingDelta >= 0 ? 'good' : 'bad'}>{ap.ratingDelta >= 0 ? '+' : ''}{ap.ratingDelta}</b>
              {ap.goldGained > 0 && <> · <span className="gold-text">+{ap.goldGained} gold</span></>}
            </div>
          )}
          {ap && (b.info.playerColor === 'w' ? ap.injuredAttacker : ap.injuredDefender).length > 0 && (
            <div style={{ marginTop: 8, fontSize: 12.5 }} className="bad">
              Wounded: {(b.info.playerColor === 'w' ? ap.injuredAttacker : ap.injuredDefender).join(', ')}
            </div>
          )}
          {b.session.moments.filter((m) => m.by === 'player').length > 0 && (
            <div style={{ marginTop: 8, fontSize: 12 }} className="gold-text">
              Highlights: {[...new Set(b.session.moments.filter((m) => m.by === 'player').map((m) => m.id.replace(/_/g, ' ')))].join(', ')}
            </div>
          )}
        </div>
        <button className="btn gold big" onClick={() => leaveBattle()}>Return to the realm</button>
      </div>
    </div>
  );
}
