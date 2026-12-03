import { useEffect, useRef, useState } from 'react';
import type { BattleSession } from '../chess/battleSession';
import type { BattleInfo, BossPhase } from '../core/types';
import { battleBadges, describeEffect, effectIcon, FORMATS, type Badge } from '../chess/formats';
import { TECH_BY_ID, type AdventureState } from '../adventure/state';
import { RELIC_BY_ID } from '../data/relics';
import { sfx } from '../audio/audio';
import { useUI } from './store';

/**
 * Battle widgets:
 *  - BadgeIntro: the format/rules badges that pop in before the first move
 *  - BadgeStrip: the same badges, small, under the clocks for the whole game
 *  - BossAbility: what the boss's current phase does, in plain words
 *  - Loadout: Energy, techniques and relics, always visible on the left
 */

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

export function computeBadges(info: BattleInfo, session: BattleSession, adv: AdventureState): Badge[] {
  const relics = adv.relics
    .map((id) => RELIC_BY_ID[id])
    .filter(Boolean)
    .slice(0, 4)
    .map((r) => ({ name: r.name, text: r.effectText, color: r.color }));
  return battleBadges(info, { relics, techniquesJammed: session.techniques.length === 0 && adv.techniques.length > 0, timeBonus: session.aids.timeBonus });
}

/** Big badges popping in one by one when the board appears. */
export function BadgeIntro({ badges, onDone }: { badges: Badge[]; onDone: () => void }) {
  useEffect(() => {
    useUI.getState().set({ holdClock: true });
    badges.forEach((_, i) => setTimeout(() => sfx(i === 0 ? 'sting' : 'click'), 350 + i * 420));
    const t = setTimeout(onDone, 1400 + badges.length * 420 + 1400);
    return () => {
      clearTimeout(t);
      useUI.getState().set({ holdClock: false });
    };
  }, []);
  return (
    <div className="badge-intro" onClick={onDone}>
      <div className="bi-title">THE RULES OF THIS BATTLE</div>
      <div className="bi-row">
        {badges.map((b, i) => (
          <div key={i} className={`bi-badge ${i === 0 ? 'main' : ''}`} style={{ animationDelay: `${0.35 + i * 0.42}s`, borderColor: b.color }}>
            <div className="bi-icon" style={{ color: b.color }}>{b.icon}</div>
            <div className="bi-name" style={{ color: b.color }}>{b.title}</div>
            <div className="bi-text">{b.text}</div>
          </div>
        ))}
      </div>
      <div className="bi-skip">click to start</div>
    </div>
  );
}

/** Small persistent badges (hover for the explanation). */
export function BadgeStrip({ badges }: { badges: Badge[] }) {
  return (
    <div className="badge-strip">
      {badges.map((b, i) => (
        <span key={i} className="bs-badge" style={{ borderColor: b.color, color: b.color }} title={b.text}>
          {b.icon} {b.title}
        </span>
      ))}
    </div>
  );
}

/** The boss's phases: current ability spelled out, upcoming phases as locked pips. */
export function BossAbility({ info, session, color }: { info: BattleInfo; session: BattleSession; color: string }) {
  const all: { name: string; desc: string[]; icons: string[]; kinds: string[]; at: number }[] = [
    { name: info.phaseOne?.name ?? 'Opening', desc: [info.phaseOne?.desc ?? 'No special rules yet.'], icons: ['♟'], kinds: [], at: 1 },
    ...info.phases.map((p: BossPhase) => ({ name: p.name, desc: p.effects.map(describeEffect), icons: p.effects.map(effectIcon), kinds: p.effects.map((e) => e.kind), at: p.atMaterial })),
  ];
  const cur = session.phaseIdx + 1;
  const ph = all[cur];
  const clockFx: string[] = [];
  if (session.drainFactor > 1) clockFx.push(`⏩ Your clock ×${session.drainFactor}`);
  if (session.playerIncOff) clockFx.push('⊘ No increment');
  if (session.enemyIncBonus) clockFx.push(`⏱ Them +${session.enemyIncBonus}s/move`);
  if (session.stopClockMoves) clockFx.push(`⏸ Their clock stopped (${session.stopClockMoves})`);
  return (
    <div className="boss-ability" style={{ borderColor: color }}>
      <div className="ba-head">
        <span className="ba-phase" style={{ background: color }}>PHASE {ROMAN[cur]}</span>
        <span className="ba-name">{ph.name}</span>
        <span className="ba-icons">{ph.icons.join(' ')}</span>
      </div>
      {ph.desc.map((d, i) =>
        session.broken.has(ph.kinds[i]) ? (
          <div key={i} className="ba-desc broken">
            <s>{d}</s> <b>BROKEN BY PASSANT</b>
          </div>
        ) : (
          <div key={i} className="ba-desc">{d}</div>
        ),
      )}
      {session.broken.has('noEnPassant') && <div className="ba-super">e.p. HOLY HELL: capturing en passant now freezes their army and gives +30 Energy.</div>}
      {clockFx.length > 0 && <div className="ba-clock">{clockFx.join(' · ')}</div>}
      <div className="ba-pips">
        {all.map((p, i) => (
          <span key={i} className={`ba-pip ${i < cur ? 'past' : i === cur ? 'now' : 'next'}`} style={i === cur ? { background: color } : undefined} title={i > cur ? `Phase ${ROMAN[i]}: ${p.name} — at ${Math.round(p.at * 100)}% of their army. ${p.desc.join(' ')}` : `${p.name}: ${p.desc.join(' ')}`}>
            {ROMAN[i]}
          </span>
        ))}
        {all[cur + 1] && <span className="ba-next">next at {Math.round(all[cur + 1].at * 100)}% of their army</span>}
      </div>
    </div>
  );
}

/** Energy, techniques and relics: what you have, always visible. */
export function Loadout({ session, adv, info, targetMode }: { session: BattleSession; adv: AdventureState; info: BattleInfo; targetMode: boolean }) {
  const [pops, setPops] = useState<{ id: number; text: string; good: boolean }[]>([]);
  const pid = useRef(1);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail as { delta: number; why: string };
      const p = { id: pid.current++, text: d.delta > 0 ? `+${d.delta} ⚡ ${d.why}` : d.why, good: d.delta > 0 };
      setPops((x) => [...x.slice(-3), p]);
      setTimeout(() => setPops((x) => x.filter((y) => y.id !== p.id)), 2200);
    };
    window.addEventListener('gamb1t-energy', on);
    return () => window.removeEventListener('gamb1t-energy', on);
  }, []);
  const energy = Math.round(session.ki);
  const costs = session.techniques.map((t) => t.cost).filter((c) => c < 100);
  const fmt = FORMATS[info.format ?? 'blitz'];
  const relics = adv.relics.map((id) => RELIC_BY_ID[id]).filter(Boolean);
  const live: string[] = [];
  if (session.aids.freeHints) live.push(`👁 ${session.aids.freeHints} free Oracle`);
  if (session.aids.freeThreat) live.push(`⚠ ${session.aids.freeThreat} free Threat Sight`);
  if (session.aids.freeRally) live.push(`↺ ${session.aids.freeRally} free Rally`);
  if (session.aids.evalBar) live.push('📊 Eval bar');
  if (session.aids.warnTypes.length) live.push(`🛡 Hanging-piece warnings (${session.aids.warnTypes.length} types)`);
  return (
    <div className="loadout">
      <div className="lo-sec">
        <div className="lo-label">
          ⚡ ENERGY <b>{energy}</b>/100
        </div>
        <div className={`lo-meter ${energy >= 100 ? 'rage-full' : ''}`} title="Earn Energy by capturing, checking and sacrificing. Spend it on techniques (keys 1-3).">
          <div className="lo-fill" style={{ width: `${energy}%` }} />
          {costs.map((c, i) => (
            <div key={i} className={`lo-notch ${energy >= c ? 'ok' : ''}`} style={{ left: `${c}%` }} title={`${TECH_BY_ID[session.techniques[i]?.id]?.name ?? ''}: ${c}`} />
          ))}
        </div>
        <div className="lo-hint">{energy >= 100 ? <b className="rage-text">FULL POWER: unleash a technique!</b> : 'Capture, check and sacrifice to earn Energy.'}</div>
        <div className="lo-pops">
          {pops.map((p) => (
            <div key={p.id} className={`lo-pop ${p.good ? 'good' : ''}`}>{p.text}</div>
          ))}
        </div>
      </div>
      {session.techniques.length > 0 ? (
        <div className="lo-sec">
          <div className="lo-title">TECHNIQUES</div>
          {session.techniques.map((t, i) => {
            const T = TECH_BY_ID[t.id];
            const can = session.canUse(t.id);
            const free = (t.id === 'oracle' && session.aids.freeHints > 0) || (t.id === 'threat' && (session.aids.freeThreat ?? 0) > 0) || (t.id === 'rally' && (session.aids.freeRally ?? 0) > 0);
            return (
              <button key={t.id} className={`lo-tech ${can ? 'ready' : ''} ${t.id === 'oracle' ? 'big' : ''} ${session.targetMode?.tech === t.id ? 'active' : ''}`} disabled={!can} onClick={() => session.useTechnique(t.id)}>
                <span className="lo-key">{i + 1}</span>
                <span className="lo-kanji">{T.kanji}</span>
                <span className="lo-tbody">
                  <span className="lo-tname">{T.name}</span>
                  <span className="lo-tdesc">{T.desc}</span>
                </span>
                <span className="lo-cost">{free ? 'FREE' : `${t.cost}⚡`}</span>
              </button>
            );
          })}
          {targetMode && <div className="lo-target">Choose a square on the board · Esc cancels</div>}
        </div>
      ) : (
        <div className="lo-sec lo-muted">⊘ Techniques are off for this battle ({fmt.name}).</div>
      )}
      {(relics.length > 0 || live.length > 0) && (
        <div className="lo-sec">
          <div className="lo-title">RELICS & AIDS</div>
          {live.map((l, i) => (
            <div key={i} className="lo-aid">{l}</div>
          ))}
          <div className="lo-relics">
            {relics.map((r) => (
              <span key={r.id} className="lo-relic" style={{ borderColor: r.color }} title={`${r.name}: ${r.effectText}`}>
                <span style={{ color: r.color }}>◆</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Oracle's Eye, made obvious: a nudge when it would help, and once used, the
 * best move spelled out with one-click (or Enter) to play it.
 */
export function OracleBanner({ session, adv }: { session: BattleSession; adv: AdventureState }) {
  const h = session.hintArrow;
  if (session.status !== 'player' || session.targetMode) return null;
  if (h) {
    return (
      <div className="oracle-banner">
        <div className="ob-eye">👁</div>
        <div>
          <div className="ob-k">THE ORACLE SEES THE BEST MOVE</div>
          <div className="ob-move">{h.san ?? `${h.from} → ${h.to}`}</div>
          {h.note && <div className="ob-note">{h.note}</div>}
          <div className="ob-how">
            Your piece on <b>{h.from}</b> is glowing. Click the lit square <b>{h.to}</b>, or press <span className="hint-key">Enter</span>
          </div>
        </div>
      </div>
    );
  }
  const idx = session.techniques.findIndex((t) => t.id === 'oracle');
  if (idx < 0 || !session.canUse('oracle')) return null;
  const struggling = session.evalCp !== null && session.evalCp < -150;
  const learning = adv.stats.fights < 6 && session.oracleUses === 0;
  if (!struggling && !learning) return null;
  return (
    <button className="oracle-nudge" onClick={() => session.useTechnique('oracle')}>
      <span className="on-eye">👁</span>
      <span>
        {struggling ? 'In trouble?' : 'Stuck?'} Press <span className="hint-key">{idx + 1}</span> or click here: <b>Oracle's Eye</b> shows you the best move
      </span>
    </button>
  );
}
