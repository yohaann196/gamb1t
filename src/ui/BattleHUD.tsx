import { useEffect, useReducer, useRef, useState } from 'react';
import type { Move } from 'chess.js';
import type { MoveQuality } from '../chess/battleSession';
import { battle, leaveBattle } from '../app/flow';
import { useUI } from './store';
import { LEGEND_BY_ID } from '../data/legends';
import { Portrait } from './Portrait';
import { npcSpec } from '../cutscene/portrait/portrait';
import { hashString } from '../core/rng';
import { pieceUnicode } from '../chess/util';
import { TERRAIN_RULES } from '../chess/setup';
import { sfx } from '../audio/audio';
import { HERO, TECH_BY_ID } from '../adventure/state';
import { Board2D } from './Board2D';
import { BadgeIntro, BadgeStrip, BossAbility, computeBadges, Loadout, OracleBanner } from './BattleWidgets';

export function BattleHUD() {
  const adv = useUI((s) => s.adv)!;
  useUI((s) => s.rev);
  const cutsceneOn = useUI((s) => !!s.cutscene);
  const [, force] = useReducer((x) => x + 1, 0);
  const [selected, setSelected] = useState<string | null>(null);
  const [targets, setTargets] = useState<Move[]>([]);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [bubble, setBubble] = useState<{ text: string; mood: 'smug' | 'shock' } | null>(null);
  const prevEval = useRef<number | null>(null);
  const [intro, setIntro] = useState(false);
  const introShown = useRef<string | null>(null);
  const lastRev = useRef(0);
  const b = battle;

  useEffect(() => {
    if (!b) return;
    const unsub = b.session.subscribe(() => force());
    return () => {
      unsub();
    };
  }, [b]);

  // opponent reacts to big swings
  const said = useRef(new Set<string>());
  useEffect(() => {
    said.current = new Set();
  }, [b]);
  useEffect(() => {
    if (!b) return;
    const cur = b.session.evalCp;
    const prev = prevEval.current;
    prevEval.current = cur;
    if (cur === null || prev === null || b.session.status === 'over') return;
    const opp = b.info.opponentLegend ? LEGEND_BY_ID[b.info.opponentLegend] : null;
    // never the same line twice in one battle: once the pool is used up, they go quiet
    const pick = (arr: string[]) => {
      const fresh = arr.filter((x) => !said.current.has(x));
      const line = fresh.length ? fresh[Math.floor(Math.random() * fresh.length)] : null;
      if (line) said.current.add(line);
      return line;
    };
    let next: { text: string; mood: 'smug' | 'shock' } | null = null;
    let text: string | null = null;
    if (prev - cur > 250 && cur < 150 && (text = pick(opp ? opp.lines.taunt : ['Ha! A mistake!', 'Got you.']))) next = { text, mood: 'smug' };
    else if (cur - prev > 250 && cur > -150 && (text = pick(['W-wait...', 'Hmm?!', 'That was not the plan.', 'Impossible!', 'No, no, no...', 'I did not see that.']))) next = { text, mood: 'shock' };
    if (next) {
      setBubble(next);
      const t = setTimeout(() => setBubble(null), 3000);
      return () => clearTimeout(t);
    }
  }, [b?.session.evalCp]);

  // hotkeys: 1-3 techniques, Esc cancels targeting
  useEffect(() => {
    if (!b) return;
    const onKey = (e: KeyboardEvent) => {
      if (useUI.getState().cutscene) return;
      const n = +e.key;
      if (n >= 1 && n <= 3) {
        const t = b.session.techniques[n - 1];
        if (t) b.session.useTechnique(t.id);
      }
      if (e.key === 'Escape') b.session.cancelTarget();
      const h = b.session.hintArrow;
      if (e.key === 'Enter' && h && b.session.status === 'player') {
        b.session.playerMove(h.from, h.to, h.promotion);
        setSelected(null);
        setTargets([]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [b]);

  // board clicks
  useEffect(() => {
    if (!b) return;
    const { session, stage } = b;
    stage.onSquareHover = (sq) => setHover(sq);
    stage.onSquareClick = async (sq) => {
      if (session.targetMode) {
        await session.target(sq);
        stage.setPosition(session.fen);
        return;
      }
      if (session.status === 'thinking' && useUI.getState().settings.premoves !== false) {
        // premove: pick one of your pieces, then any square; click it again (or empty board) to cancel
        const own = session.chess.get(sq as any);
        if (selected && sq !== selected) {
          session.setPremove(selected, sq);
          setSelected(null);
          setTargets([]);
          sfx('click');
        } else if (own && own.color === session.player && sq !== selected) {
          session.setPremove(null);
          setSelected(sq);
          setTargets([]);
          sfx('hover');
        } else {
          session.setPremove(null);
          setSelected(null);
        }
        return;
      }
      if (session.status !== 'player') return;
      const piece = session.chess.get(sq as any);
      const hint = session.hintArrow;
      if (!selected && hint && sq === hint.to) {
        session.playerMove(hint.from, hint.to, hint.promotion);
        return;
      }
      if (selected) {
        const mv = targets.find((m) => m.to === sq);
        if (mv) {
          if (mv.promotion) return setPromo({ from: mv.from, to: mv.to });
          setSelected(null);
          setTargets([]);
          session.playerMove(mv.from, mv.to);
          return;
        }
      }
      if (piece && piece.color === session.player) {
        if (session.frozen.has(sq)) {
          useUI.getState().toast('That piece is frozen!', 'bad');
          sfx('error');
          return;
        }
        setSelected(sq);
        setTargets(session.legalFrom(sq));
        sfx('hover');
      } else {
        setSelected(null);
        setTargets([]);
      }
    };
  }, [b, selected, targets]);

  // board decorations every render
  useEffect(() => {
    if (!b) return;
    const { session, stage } = b;
    if (session.boardRev !== lastRev.current) {
      lastRev.current = session.boardRev;
      stage.setPosition(session.fen);
      setSelected(null);
      setTargets([]);
    }
    const lm = session.lastMove;
    let check: string | null = null;
    if (session.chess.inCheck()) for (const row of session.chess.board()) for (const p of row) if (p && p.type === 'k' && p.color === session.turn) check = p.square;
    // the Oracle's move: its piece glows as if picked up, and its square is lit
    const h = session.status === 'player' && !selected ? session.hintArrow : null;
    stage.highlight({
      selected: selected ?? h?.from ?? null,
      targets: h ? [h.to] : targets.filter((m) => !m.captured).map((m) => m.to),
      captures: targets.filter((m) => m.captured).map((m) => m.to),
      lastMove: lm ? [lm.from, lm.to] : null,
      check,
      threats: session.warnings(),
      hover: session.status === 'player' ? hover : null,
    });
    stage.clearArrows();
    if (session.premove) stage.arrow(session.premove.from, session.premove.to, '#7db8ff');
    if (session.hintArrow) stage.arrow(session.hintArrow.from, session.hintArrow.to, '#52d18a');
    if (session.threatArrow) stage.arrow(session.threatArrow.from, session.threatArrow.to, '#ff5d73');
    stage.setFog(session.visible());
    stage.setFrozen([...session.frozen.keys()]);
    stage.setTargets(session.targetSquares(), session.targetMode?.tech === 'freeze' ? '#7df9ff' : '#c77dff');
  });

  // the rules badges pop in once, right after the intro cutscene
  useEffect(() => {
    if (!b || cutsceneOn || !b.session.started || introShown.current === b.info.id || b.session.sanHistory.length > 0) return;
    introShown.current = b.info.id;
    setIntro(true);
  });

  if (!b) return null;
  const { session, info } = b;
  const badges = computeBadges(info, session, adv);
  const opp = info.opponentLegend ? LEGEND_BY_ID[info.opponentLegend] : null;
  const oppSpec = opp ? opp.portrait : info.opponentPortrait ?? npcSpec(hashString(info.opponentName));
  const me = session.player;
  const them = session.enemy;
  const thinking = session.status === 'thinking';
  const outcome = b.outcome;
  const moves: string[][] = [];
  for (let i = 0; i < session.sanHistory.length; i += 2) moves.push(session.sanHistory.slice(i, i + 2));
  const boss = info.kind === 'boss' || info.kind === 'final';
  const phases = info.phases.length;
  const accent = opp?.color ?? info.opponentColor ?? '#ff5d73';
  const grades = useUI.getState().settings.moveGrades !== false;

  return (
    <>
      {adv.cosmetics?.view === 'view-2d' && (
        <Board2D chess={session.chess} orientation={session.player} selected={selected} targets={targets} lastMove={session.lastMove} premove={session.premove} boardSkin={adv.cosmetics.board} pieceSkin={adv.cosmetics.pieces} onClick={(sq) => b!.stage.onSquareClick?.(sq)} />
      )}
      {/* fighting-game header */}
      <div className="fg-header">
        <Fighter spec={info.playerPortrait ?? HERO.portrait} name={info.playerName?.split(' ')[0] ?? HERO.short} sub={info.playerName ? 'You' : `${adv.rating}`} hp={session.hp(me)} color={info.playerColorHex ?? HERO.color} captured={session.capturedPieces[them]} capColor={them} active={session.turn === me && session.status !== 'over'} expr={session.evalCp !== null && session.evalCp < -300 ? 'grit' : 'determined'} />
        <div className="fg-center">
          {session.clock > 0 && session.status === 'player' ? (
            <div className={`fg-clock ${session.clockLeft < 5 ? 'danger' : ''}`}>{session.clockLeft.toFixed(1)}</div>
          ) : (
            <div className="fg-turn">{session.status === 'player' ? 'YOUR MOVE' : thinking ? '…' : session.status === 'over' ? '' : ''}</div>
          )}
          {session.bank && (
            <div className="game-clocks">
              <span className={`gc ${session.turn === me && session.status !== 'over' ? 'on' : ''} ${session.bank[me] < 20 ? 'low' : ''}`}>{fmtClock(session.bank[me])}</span>
              <span className="gc-sep">{info.clock ? `${Math.round(info.clock.base / 60)}+${info.clock.inc}` : ''}</span>
              <span className={`gc ${session.turn === them && session.status !== 'over' ? 'on' : ''} ${session.bank[them] < 20 ? 'low' : ''}`}>{fmtClock(session.bank[them])}</span>
            </div>
          )}
          <BadgeStrip badges={badges.filter((x) => x.icon !== '◆')} />
          {session.extraMoves > 0 && <div className="fg-buff">時 TIME STOP READY</div>}
          {session.fury > 0 && <div className="fg-debuff">FURY ×{session.fury}</div>}
        </div>
        <Fighter right spec={oppSpec} name={info.opponentName.split(',')[0]} sub={opp?.title ?? `${info.opponentRating}`} hp={session.hp(them)} color={accent} captured={session.capturedPieces[me]} capColor={me} active={session.turn === them && session.status !== 'over'} thinking={thinking && session.turn === them} expr={bubble ? (bubble.mood === 'smug' ? 'smug' : 'shock') : session.phaseIdx >= 0 ? 'angry' : 'smirk'} phases={boss ? phases : 0} phaseIdx={session.phaseIdx} />
      </div>
      {info.phases.length > 0 && <BossAbility info={info} session={session} color={accent} />}
      {boss && session.status !== 'over' && !cutsceneOn && (
        <div className="boss-bar" style={{ ['--bb' as string]: accent }}>
          <div className="bb-name">
            {info.opponentName.split(',')[0]}
            {opp?.title && <span className="bb-title">{opp.title}</span>}
          </div>
          <div className="bb-track">
            <div className="bb-trail" style={{ width: `${session.hp(them) * 100}%` }} />
            <div className="bb-fill" style={{ width: `${session.hp(them) * 100}%` }} />
            {info.phases
              .filter((ph) => ph.atMaterial < 1)
              .map((ph, i) => (
                <span key={i} className={`bb-notch ${session.hp(them) <= ph.atMaterial ? 'passed' : ''}`} style={{ left: `${ph.atMaterial * 100}%` }} title={ph.name} />
              ))}
          </div>
          {session.phaseIdx >= 0 && info.phases[session.phaseIdx] && <div className="bb-phase">{info.phases[session.phaseIdx].name}</div>}
        </div>
      )}
      {bubble && <div className="speech" style={{ position: 'fixed', top: 118, right: 40, zIndex: 11 }}>{bubble.text}</div>}
      {intro && !cutsceneOn && <BadgeIntro badges={badges} onDone={() => setIntro(false)} />}

      <Loadout session={session} adv={adv} info={info} targetMode={!!session.targetMode} />
      {!cutsceneOn && grades && <QualityPop pop={session.qualityPop} />}
      {!cutsceneOn && !intro && <OracleBanner session={session} adv={adv} />}

      {/* side: moves */}
      <div className="panel interactive battle-side">
        <div style={{ maxHeight: 220, overflowY: 'auto', fontSize: 12.5, fontFamily: 'ui-monospace, monospace' }}>
          {moves.map((m, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '26px 1fr 1fr', background: i % 2 ? 'rgba(255,255,255,0.03)' : undefined }}>
              <span className="muted">{i + 1}.</span>
              <span>{m[0]}{grades && <QualityGlyph q={session.quality[i * 2]} />}</span>
              <span>{m[1] ?? ''}{grades && <QualityGlyph q={session.quality[i * 2 + 1]} />}</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          {!boss && !info.clock && <button className="btn small" style={{ flex: 1 }} disabled={session.status !== 'player'} onClick={() => { if (!session.offerDraw()) useUI.getState().toast('Your offer is refused.', 'bad'); }}>½ Draw</button>}
          <button className="btn small red" style={{ flex: 1 }} disabled={session.status === 'over'} onClick={() => { if (confirm('Yield this battle?')) session.resign(); }}>🏳 Yield</button>
        </div>
        <button className="btn small ghost" style={{ width: '100%', marginTop: 6 }} onClick={() => b.stage.resetView()}>⟲ Camera</button>
      </div>

      {adv.stats.fights < 2 && session.status !== 'over' && (
        <div className="panel" style={{ position: 'fixed', bottom: boss ? 100 : 14, left: 14, padding: '8px 14px', fontSize: 12, zIndex: 10, maxWidth: 360 }}>
          Click a piece, then a highlighted square. Capture, check and sacrifice to earn <b style={{ color: '#7df9ff' }}>⚡ Energy</b>, then spend it on techniques with <span className="hint-key">1</span><span className="hint-key">2</span><span className="hint-key">3</span>. Right-drag orbits the camera.
        </div>
      )}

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

      {session.status === 'over' && outcome && !cutsceneOn && (
        <div className="modal-backdrop" style={{ background: 'rgba(8,5,14,0.35)' }}>
          <div className="modal panel result" style={{ width: 520, textAlign: 'center' }}>
            <div className="result-title" style={{ color: outcome.result.result === 'win' ? '#ffd166' : outcome.result.result === 'loss' ? '#ff5d73' : '#adb5bd' }}>
              {outcome.result.result === 'win' ? 'VICTORY' : outcome.result.result === 'loss' ? 'DEFEAT' : /stalemate/i.test(outcome.result.reason) ? 'STALEMATE' : 'DRAW'}
            </div>
            <div className="title-font muted">{outcome.result.reason}</div>
            <EvalGraph trail={session.evalTrail} quality={session.quality} won={outcome.result.result} />
            <div style={{ margin: '14px 0', fontSize: 14 }}>
              {outcome.lines.map((l, i) => <div key={i} style={{ margin: '4px 0' }}>{l}</div>)}
              {session.moments.filter((m) => m.by === 'player').length > 0 && (
                <div className="gold-text" style={{ fontSize: 12, marginTop: 8 }}>Highlights: {[...new Set(session.moments.filter((m) => m.by === 'player').map((m) => m.id.replace(/_/g, ' ')))].join(', ')}</div>
              )}
            </div>
            <button className="btn gold big" onClick={() => leaveBattle()}>Continue</button>
          </div>
        </div>
      )}
    </>
  );
}

function Fighter(p: { spec: any; name: string; sub: string; hp: number; color: string; captured: string[]; capColor: 'w' | 'b'; active: boolean; right?: boolean; thinking?: boolean; expr: any; phases?: number; phaseIdx?: number }) {
  const lagRef = useRef(p.hp);
  const [lag, setLag] = useState(p.hp);
  useEffect(() => {
    const t = setTimeout(() => {
      lagRef.current = p.hp;
      setLag(p.hp);
    }, 500);
    return () => clearTimeout(t);
  }, [p.hp]);
  return (
    <div className={`fighter ${p.right ? 'right' : ''} ${p.active ? 'active' : ''}`}>
      <div className="fighter-portrait" style={{ borderColor: p.color }}>
        <Portrait spec={p.spec} expr={p.expr} size={74} flip={p.right} />
      </div>
      <div className="fighter-body">
        <div className="fighter-name">
          {p.name} <span className="muted" style={{ fontSize: 11 }}>{p.sub}</span>
          {p.thinking && <span className="gold-text"> · thinking</span>}
        </div>
        <div className="hpbar">
          <div className="hp-lag" style={{ width: `${lag * 100}%` }} />
          <div className="hp-fill" style={{ width: `${p.hp * 100}%`, background: `linear-gradient(90deg, ${p.color}, #ffffff)` }} />
        </div>
        {p.phases ? (
          <div className="phase-pips">
            {Array.from({ length: p.phases + 1 }, (_, i) => <span key={i} className={`pip ${i <= (p.phaseIdx ?? -1) + 1 ? 'on' : ''}`} style={{ background: i <= (p.phaseIdx ?? -1) + 1 ? p.color : undefined }} />)}
          </div>
        ) : null}
        <div className="captured">{p.captured.map((t, i) => <span key={i}>{pieceUnicode(t, p.capColor)}</span>)}</div>
      </div>
    </div>
  );
}

function fmtClock(t: number) {
  if (t < 20) return t.toFixed(1);
  const m = Math.floor(t / 60);
  const sec = Math.floor(t % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

// ---------------------------------------------------------------- move grades

const QUALITY: Record<MoveQuality, { glyph: string; label: string }> = {
  brilliant: { glyph: '!!', label: 'Brilliant' },
  best: { glyph: '★', label: 'Best move' },
  good: { glyph: '', label: 'Good' },
  inaccuracy: { glyph: '?!', label: 'Inaccuracy' },
  mistake: { glyph: '?', label: 'Mistake' },
  blunder: { glyph: '??', label: 'Blunder' },
};

function QualityGlyph({ q }: { q?: MoveQuality }) {
  if (!q || !QUALITY[q].glyph) return null;
  return <span className={`mq mq-${q}`} title={QUALITY[q].label}>{QUALITY[q].glyph}</span>;
}

/** A short pop-up when the player plays something brilliant, or something they will regret. */
function QualityPop({ pop }: { pop: { ply: number; q: MoveQuality; san: string } | null }) {
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!pop) return;
    setShown(pop.ply);
    sfx(pop.q === 'brilliant' ? 'relic' : pop.q === 'blunder' ? 'bad' : 'error');
    const t = setTimeout(() => setShown(null), 2200);
    return () => clearTimeout(t);
  }, [pop?.ply]);
  if (!pop || shown !== pop.ply) return null;
  return (
    <div className={`mq-pop mq-${pop.q}`} key={pop.ply}>
      <span className="mq-pop-glyph">{QUALITY[pop.q].glyph}</span>
      <span className="mq-pop-label">{QUALITY[pop.q].label}</span>
      <span className="mq-pop-san">{pop.san}</span>
    </div>
  );
}

/** The game at a glance: the engine's evaluation after every move, with your notable moves marked. */
function EvalGraph({ trail, quality, won }: { trail: number[]; quality: Record<number, MoveQuality>; won: string }) {
  const pts: [number, number][] = [];
  trail.forEach((v, i) => v !== undefined && pts.push([i, v]));
  if (pts.length < 4) return null;
  const n = Math.max(...pts.map((p) => p[0]));
  const W = 440;
  const H = 70;
  const x = (i: number) => (i / Math.max(1, n)) * W;
  // squash the evaluation so the ±3 pawn range uses most of the height
  const y = (v: number) => H / 2 - (Math.tanh(v / 400) * H) / 2.1;
  const line = pts.map(([i, v]) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `0,${H / 2} ${line} ${x(n).toFixed(1)},${H / 2}`;
  return (
    <div className="eval-graph">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <defs>
          <clipPath id="eg-top"><rect x="0" y="0" width={W} height={H / 2} /></clipPath>
          <clipPath id="eg-bot"><rect x="0" y={H / 2} width={W} height={H / 2} /></clipPath>
        </defs>
        <polygon points={area} fill="rgba(255,255,255,0.78)" clipPath="url(#eg-top)" />
        <polygon points={area} fill="rgba(255,93,115,0.35)" clipPath="url(#eg-bot)" />
        <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="rgba(255,255,255,0.25)" strokeDasharray="3 3" />
        {Object.entries(quality).map(([ply, q]) => {
          const i = Number(ply) + 1;
          const v = trail[i];
          if (v === undefined || (q !== 'brilliant' && q !== 'blunder' && q !== 'mistake')) return null;
          return <circle key={ply} cx={x(i)} cy={y(v)} r={4} className={`eg-dot mq-${q}`} />;
        })}
      </svg>
      <div className="eg-legend muted">
        <span>your advantage ↑</span>
        <span>{won === 'win' ? 'you converted it' : won === 'loss' ? 'where it slipped away' : 'evenly fought'}</span>
      </div>
    </div>
  );
}
