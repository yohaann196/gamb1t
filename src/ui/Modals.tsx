import { useState } from 'react';
import { useUI, type Modal } from './store';
import { autoResolveBattle, continueGame, explorePoi, fightBattle, quitToTitle, resolveEventChoice, startDrill, syncWorld, withdraw, afterModalClosed, DRILL_COST } from '../app/flow';
import { atWar, faction, hasPerk, player, regionsOf, relation, setTreaty, SAVE_VERSION, eloExpected } from '../core/game';
import { LEGENDS, LEGEND_BY_ID } from '../data/legends';
import { RELICS } from '../data/relics';
import { Portrait } from './Portrait';
import { TERRAIN_RULES } from '../chess/setup';
import { pieceUnicode } from '../chess/util';
import { slotType } from '../core/game';
import { EVENT_BY_ID } from '../narrative/events';
import { npcSpec } from '../cutscene/portrait/portrait';
import { deleteSave, listSaves, saveGame } from '../core/save';
import type { BattleInfo, GameState, PieceType } from '../core/types';
import { PIECE_NAMES, RANK_LABEL, typeRanks } from '../army/troops';
import { hashString } from '../core/rng';
import { MOMENT_TEXT } from '../cutscene/scripts';
import { setVolumes, sfx } from '../audio/audio';
import { runtime } from '../app/runtime';

export function Modals() {
  const modal = useUI((s) => s.modal);
  const game = useUI((s) => s.game);
  useUI((s) => s.rev);
  if (!modal) return null;
  const close = () => {
    useUI.getState().closeModal();
    afterModalClosed();
  };
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && modal.kind !== 'prebattle' && modal.kind !== 'event' && close()}>
      <ModalBody modal={modal} game={game} close={close} />
    </div>
  );
}

function ModalBody({ modal, game, close }: { modal: Modal; game: GameState | null; close: () => void }) {
  switch (modal.kind) {
    case 'prebattle':
      return <PreBattle b={modal.battle} game={game!} />;
    case 'event':
      return <EventModal game={game!} eventId={modal.eventId} data={modal.data} />;
    case 'diplomacy':
      return <Diplomacy game={game!} close={close} />;
    case 'codex':
      return <Codex tab={modal.tab ?? 'legends'} close={close} game={game} />;
    case 'settings':
      return <SettingsModal close={close} />;
    case 'poi':
      return <PoiModal game={game!} poiId={modal.poiId} close={close} />;
    case 'drill':
      return <DrillModal game={game!} armyId={modal.armyId} close={close} />;
    case 'saves':
      return <SavesModal game={game} close={close} />;
    case 'help':
      return <Help close={close} />;
    default:
      return (
        <div className="modal panel">
          <button className="btn small close" onClick={close}>✕</button>
        </div>
      );
  }
}

function MissingRow({ label, slots, color }: { label: string; slots: string[]; color: 'w' | 'b' }) {
  return (
    <div style={{ fontSize: 13, margin: '4px 0' }}>
      <span className="muted">{label}: </span>
      {slots.length ? slots.map((s, i) => <span key={i} title={s} style={{ fontSize: 18, marginRight: 2 }}>{pieceUnicode(slotType(s), color)}</span>) : <span className="good">full strength</span>}
    </div>
  );
}

function PreBattle({ b, game }: { b: BattleInfo; game: GameState }) {
  const p = player(game);
  const L = LEGEND_BY_ID[p.legendId];
  const opp = b.opponentLegend ? LEGEND_BY_ID[b.opponentLegend] : null;
  const oppSpec = opp ? opp.portrait : npcSpec(hashString(b.opponentName));
  const rule = TERRAIN_RULES[b.terrain];
  const defending = b.playerColor === 'b';
  const youMissing = defending ? b.blackMissing : b.whiteMissing;
  const themMissing = defending ? b.whiteMissing : b.blackMissing;
  const region = b.region !== null ? game.regions[b.region] : null;
  const odds = Math.round(eloExpected(p.rating + (themMissing.length - youMissing.length) * 40, b.opponentRating) * 100);
  return (
    <div className="modal panel" style={{ width: 760 }}>
      <div className="title-font gold-text" style={{ letterSpacing: '0.2em', fontSize: 13 }}>
        {defending ? '⚠ YOUR LANDS ARE UNDER ATTACK' : b.kind === 'conquest' ? 'SIEGE' : 'FIELD BATTLE'}
      </div>
      <h2>{region ? `The Battle for ${region.name}` : 'Battle in the Field'}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 18, alignItems: 'center', margin: '14px 0' }}>
        <div style={{ textAlign: 'center' }}>
          <Portrait spec={L.portrait} expr="determined" size={130} style={{ margin: '0 auto' }} />
          <div className="title-font" style={{ marginTop: 6, fontWeight: 700 }}>{L.name}</div>
          <div className="muted" style={{ fontSize: 12 }}>Rated {p.rating} · plays {defending ? 'Black' : 'White'}</div>
        </div>
        <div style={{ fontFamily: 'Bangers', fontSize: 54, color: '#ff5d73', textShadow: '3px 3px 0 #000' }}>VS</div>
        <div style={{ textAlign: 'center' }}>
          <Portrait spec={oppSpec} expr="smirk" size={130} flip style={{ margin: '0 auto' }} />
          <div className="title-font" style={{ marginTop: 6, fontWeight: 700 }}>{b.opponentName}</div>
          <div className="muted" style={{ fontSize: 12 }}>Rated {b.opponentRating}{opp ? ` · ${opp.style}` : ''}</div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <div style={{ padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.05)' }}>
          <b>⚔ {rule.name}</b>
          <div className="muted" style={{ fontSize: 12.5 }}>{rule.desc}</div>
          {b.notes.map((n, i) => <div key={i} style={{ fontSize: 12, marginTop: 4, color: '#ffd166' }}>• {n}</div>)}
        </div>
        <div style={{ padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.05)' }}>
          <MissingRow label="Your wounded (absent)" slots={youMissing} color={defending ? 'b' : 'w'} />
          <MissingRow label="Enemy missing" slots={themMissing} color={defending ? 'w' : 'b'} />
          <div style={{ fontSize: 12.5, marginTop: 6 }}>
            Estimated odds: <b className={odds >= 50 ? 'good' : 'bad'}>{odds}%</b>
          </div>
        </div>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>
        {defending ? 'Lose and the region falls; your defenders are wounded.' : 'Win to take the land. Lose and every piece captured is wounded, and the region holds.'} Checkmate decides everything.
      </p>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        {!defending && <button className="btn ghost" onClick={() => withdraw()}>Withdraw</button>}
        <button className="btn" onClick={() => autoResolveBattle(b)} title="Resolve instantly by ratings and material">Auto-resolve</button>
        <button className="btn gold big" onClick={() => { sfx('sting'); fightBattle(b); }}>⚔ Fight!</button>
      </div>
    </div>
  );
}

function EventModal({ game, eventId, data }: { game: GameState; eventId: string; data: Record<string, string | number> }) {
  const ev = EVENT_BY_ID[eventId];
  const [choices] = useState(() => ev.choices(game, data));
  const sp = ev.speaker(game, data);
  const spec = sp.legendId ? LEGEND_BY_ID[sp.legendId].portrait : sp.young ? { ...npcSpec(sp.npcSeed ?? 1), age: 'young' as const, facialHair: undefined, accessory: 'none' as const, eyeShape: 'round' as const } : npcSpec(sp.npcSeed ?? 1);
  const choose = (i: number) => {
    sfx('click');
    const out = choices[i].run(game);
    useUI.getState().set({ modal: null, modalStack: [] });
    resolveEventChoice(out);
  };
  return (
    <div className="modal parchment" style={{ width: 720 }}>
      <div style={{ display: 'flex', gap: 18 }}>
        <Portrait spec={spec} expr={sp.expr ?? 'neutral'} size={150} />
        <div style={{ flex: 1 }}>
          <h2 style={{ color: '#1b1224' }}>{ev.title(game, data)}</h2>
          <div className="title-font" style={{ fontSize: 13, color: '#6b4f2a' }}>{sp.name}</div>
          <p style={{ whiteSpace: 'pre-line', lineHeight: 1.55, fontSize: 14.5 }}>{ev.text(game, data)}</p>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
        {choices.map((c, i) => (
          <button key={i} className="btn" disabled={c.disabled} onClick={() => choose(i)} style={{ textAlign: 'left' }}>
            {c.label}
            {c.hint && <span style={{ fontWeight: 400, opacity: 0.7, marginLeft: 8, fontSize: 12 }}>— {c.hint}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function Diplomacy({ game, close }: { game: GameState; close: () => void }) {
  const p = player(game);
  const rivals = game.factions.filter((f) => !f.isPlayer);
  return (
    <div className="modal panel" style={{ width: 820 }}>
      <button className="btn small close" onClick={close}>✕</button>
      <h2>Diplomacy</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
        {rivals.map((f) => {
          const L = LEGEND_BY_ID[f.legendId];
          const r = relation(game, f.id, p.id);
          const known = f.met;
          const attitude = r.respect - r.grudge * 0.6 + r.fear * 0.3;
          const canPeace = known && f.alive && r.treaty === 'war' && attitude > 0 && r.treatyTurns >= 3;
          const canAlly = known && f.alive && r.treaty === 'peace' && r.respect >= 30;
          return (
            <div key={f.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.04)', opacity: f.alive ? 1 : 0.45 }}>
              <Portrait spec={known ? L.portrait : npcSpec(1)} size={60} expr={r.grudge > 40 ? 'angry' : attitude > 20 ? 'smile' : 'neutral'} />
              <div style={{ flex: 1 }}>
                <div className="title-font" style={{ fontWeight: 700, color: known ? f.color : '#888' }}>
                  {known ? `${L.name}, ${L.title}` : 'Unknown legend'} {!f.alive && '(defeated)'}
                </div>
                {known && (
                  <div style={{ fontSize: 12 }}>
                    <span className="tag" style={{ background: r.treaty === 'war' ? '#8f1f33' : r.treaty === 'alliance' ? '#1d6f42' : '#2c4f7a' }}>{r.treaty.toUpperCase()}</span>
                    Rating {f.rating} · {regionsOf(game, f.id).length} regions · Respect {r.respect} · Grudge {r.grudge} · Fear {r.fear}
                    {p.duelsWon.includes(f.id) && <span className="tag gold-text">Duel won</span>}
                  </div>
                )}
              </div>
              {known && f.alive && (
                <div style={{ display: 'flex', gap: 6 }}>
                  {canPeace && (
                    <button className="btn small" onClick={() => { setTreaty(game, p.id, f.id, 'peace'); useUI.getState().toast(`Peace with ${L.name}.`, 'good'); syncWorld(); }}>
                      Propose peace
                    </button>
                  )}
                  {r.treaty === 'war' && !canPeace && <span className="muted" style={{ fontSize: 11 }}>They refuse to talk</span>}
                  {canAlly && (
                    <button className="btn small gold" onClick={() => { setTreaty(game, p.id, f.id, 'alliance'); useUI.getState().toast(`Alliance with ${L.name}!`, 'good'); syncWorld(); }}>
                      Propose alliance
                    </button>
                  )}
                  {r.treaty !== 'war' && (
                    <button className="btn small red" onClick={() => { setTreaty(game, p.id, f.id, 'war'); relation(game, f.id, p.id).grudge += 25; useUI.getState().toast(`War declared on ${L.name}!`, 'bad'); syncWorld(); }}>
                      Declare war
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="muted" style={{ fontSize: 12 }}>
        Rivals respect victories and duels, fear your strength, and hold grudges for lost lands. {hasPerk(game, p.id, 'jade') && 'Jade Diplomacy doubles respect gains.'}
      </p>
      {void atWar}
    </div>
  );
}

function Codex({ tab: initial, close, game }: { tab: 'legends' | 'relics' | 'rules' | 'moments'; close: () => void; game: GameState | null }) {
  const [tab, setTab] = useState(initial);
  const owned = new Set(game ? player(game).relics : []);
  return (
    <div className="modal panel" style={{ width: 900 }}>
      <button className="btn small close" onClick={close}>✕</button>
      <h2>Codex</h2>
      <div style={{ display: 'flex', gap: 6, margin: '8px 0 14px' }}>
        {(['legends', 'relics', 'moments', 'rules'] as const).map((t) => (
          <button key={t} className={`btn small ${tab === t ? 'gold' : ''}`} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      {tab === 'legends' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
          {LEGENDS.map((l) => (
            <div key={l.id} style={{ display: 'flex', gap: 10, padding: 10, background: 'rgba(255,255,255,0.04)', borderRadius: 8 }}>
              <Portrait spec={l.portrait} size={70} />
              <div>
                <div className="title-font" style={{ color: l.color, fontWeight: 700 }}>{l.name}</div>
                <div className="muted" style={{ fontSize: 11 }}>{l.title} · {l.realm}</div>
                <div style={{ fontSize: 11.5, marginTop: 4 }}><b className="gold-text">{l.perk.name}:</b> {l.perk.desc}</div>
              </div>
            </div>
          ))}
        </div>
      )}
      {tab === 'relics' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {RELICS.map((r) => (
            <div key={r.id} style={{ padding: 10, background: 'rgba(255,255,255,0.04)', borderRadius: 8, border: `1px solid ${owned.has(r.id) ? r.color : 'transparent'}`, opacity: game && !owned.has(r.id) ? 0.55 : 1 }}>
              <div style={{ fontWeight: 700, color: r.color }}>{r.crown ? '♛ ' : '◆ '}{r.name}</div>
              <div style={{ fontSize: 11.5 }}>{r.effectText}</div>
              <div className="muted" style={{ fontSize: 11, fontStyle: 'italic', marginTop: 4 }}>{r.lore}</div>
            </div>
          ))}
        </div>
      )}
      {tab === 'moments' && (
        <div>
          <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Dramatic moves trigger cinematic moments. Can you perform them all?</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            {Object.entries(MOMENT_TEXT).map(([id, m]) => {
              const done = !!game?.stats.cutscenesSeen.includes(`${id}-player`);
              return (
                <div key={id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.04)', border: `1px solid ${done ? m.accent : 'transparent'}`, opacity: game && !done ? 0.6 : 1 }}>
                  <div style={{ fontFamily: 'Noto Serif JP, serif', fontWeight: 900, fontSize: 26, color: m.accent, minWidth: 90, textAlign: 'center' }}>{m.kanji}</div>
                  <div>
                    <div style={{ fontWeight: 800 }}>{done ? '✓ ' : ''}{m.title}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{m.sub[0]}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {tab === 'rules' && (
        <div style={{ fontSize: 13.5, lineHeight: 1.6, columns: 2 }}>
          <p><b className="gold-text">Armies are chess sets.</b> Every army has 16 troops: rooks, knights, bishops, a queen, pawns and a General (your king).</p>
          <p><b className="gold-text">Battles are chess games.</b> March into an enemy castle or army to fight. Win by checkmate to take the land.</p>
          <p><b className="gold-text">Wounds matter.</b> Pieces captured in battle may be wounded. Wounded troops are absent from your next starting position, so you fight at material odds until they heal. Lose and every captured piece is wounded; some fall for good and must be recruited.</p>
          <p><b className="gold-text">Puzzles train troops.</b> Drill an army: a puzzle solved by that piece type grants experience. Veterans warn you when they hang; Elite troops grant hint tokens; Legends grant a Rally (takeback).</p>
          <p><b className="gold-text">Terrain changes the rules.</b> Forest battles are Chess960, marshes have fog of war, mountains give the defender an extra pawn, snow freezes the rook pawns, deserts forbid hints.</p>
          <p><b className="gold-text">Sieges.</b> Armies camped near an enemy castle strip its garrison every turn.</p>
          <p><b className="gold-text">Explore.</b> Walk your hero (X) to find ruins, shrines, masters and Crown vaults. Very hard puzzles guard legendary relics.</p>
          <p><b className="gold-text">Cutscenes.</b> Sacrifice your rook, deliver a smothered mate, capture en passant... the realm notices.</p>
          <p><b className="gold-text">Rating is experience.</b> Every battle and puzzle moves your rating, and the world scales with you.</p>
        </div>
      )}
    </div>
  );
}

function SettingsModal({ close }: { close: () => void }) {
  const settings = useUI((s) => s.settings);
  const update = useUI((s) => s.updateSettings);
  const set = (p: Partial<typeof settings>) => {
    update(p);
    const s = { ...settings, ...p };
    setVolumes(s.sfx, s.music);
    runtime.pipeline?.setQuality(s.quality);
    if (runtime.pipeline) runtime.pipeline.inkEnabled = s.ink;
  };
  return (
    <div className="modal panel" style={{ width: 480 }}>
      <button className="btn small close" onClick={close}>✕</button>
      <h2>Settings</h2>
      <div className="stat-row"><span>Graphics quality</span>
        <span>{(['low', 'medium', 'high'] as const).map((q) => <button key={q} className={`btn small ${settings.quality === q ? 'gold' : ''}`} onClick={() => set({ quality: q })}>{q}</button>)}</span>
      </div>
      <div className="stat-row"><span>Ink outlines</span><input type="checkbox" checked={settings.ink} onChange={(e) => set({ ink: e.target.checked })} /></div>
      <div className="stat-row"><span>Cutscenes</span>
        <span>{(['all', 'short', 'off'] as const).map((q) => <button key={q} className={`btn small ${settings.cutscenes === q ? 'gold' : ''}`} onClick={() => set({ cutscenes: q })}>{q}</button>)}</span>
      </div>
      <div className="stat-row"><span>Music</span><input type="range" min={0} max={1} step={0.05} value={settings.music} onChange={(e) => set({ music: +e.target.value })} /></div>
      <div className="stat-row"><span>Sound effects</span><input type="range" min={0} max={1} step={0.05} value={settings.sfx} onChange={(e) => set({ sfx: +e.target.value })} /></div>
    </div>
  );
}

function PoiModal({ game, poiId, close }: { game: GameState; poiId: string; close: () => void }) {
  const poi = game.pois.find((x) => x.id === poiId)!;
  const relic = poi.relic ? RELICS.find((r) => r.id === poi.relic) : null;
  const p = player(game);
  const TEXT: Record<string, string> = {
    vault: 'Seven seals of gold, and in the centre a chessboard set with an ancient position. Solve it, and the vault will open.',
    ruin: 'Among the collapsed stones, a board of black marble still stands, its pieces frozen mid-combination. Something gleams beneath it.',
    shrine: 'Candles burn before a statue of Caissa. Pilgrims leave puzzles here as offerings.',
    master: 'An old master looks up from a worn board. "Show me what you know, and I will teach your soldiers what I know."',
    cache: 'A battered chest, half buried in the earth.',
    obelisk: 'Runes spiral up the obelisk. When you touch it, the horizon seems to come closer.',
  };
  return (
    <div className="modal parchment" style={{ width: 560 }}>
      <h2 style={{ color: '#1b1224' }}>{poi.name}</h2>
      <p style={{ lineHeight: 1.6 }}>{TEXT[poi.kind]}</p>
      {relic && <p style={{ fontWeight: 700 }}>{relic.crown ? '♛ A Crown shard lies within.' : '◆ A legendary relic lies within.'}</p>}
      {(poi.kind === 'ruin' || poi.kind === 'vault') && <p style={{ fontSize: 13 }}>Difficulty: <b>{poi.kind === 'vault' ? 'A classic study' : `~${p.rating + poi.difficulty}`}</b> · {poi.kind === 'vault' ? 'one retry' : 'one attempt'}</p>}
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <button className="btn" onClick={close}>Leave</button>
        {!poi.solved && <button className="btn gold" onClick={() => explorePoi(poi.id)}>{poi.kind === 'cache' || poi.kind === 'obelisk' ? 'Take it' : 'Attempt the puzzle'}</button>}
      </div>
    </div>
  );
}

function DrillModal({ game, armyId, close }: { game: GameState; armyId: string; close: () => void }) {
  const army = game.armies.find((a) => a.id === armyId)!;
  const p = player(game);
  const ranks = typeRanks(army);
  const free = hasPerk(game, p.id, 'machine') && army.drills === 0;
  return (
    <div className="modal panel" style={{ width: 640 }}>
      <button className="btn small close" onClick={close}>✕</button>
      <h2>Drill — {army.name}</h2>
      <p className="muted" style={{ fontSize: 13 }}>
        Pick a regiment to train. You'll face a puzzle solved by that piece type. Success grants experience to every {''}
        troop of that type. Cost: <b>{free ? 'free (Effortless Technique)' : `${DRILL_COST} insight`}</b> · You have {p.insight}.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10 }}>
        {(['p', 'n', 'b', 'r', 'q'] as PieceType[]).map((t) => {
          const troops = army.troops.filter((x) => x.type === t);
          const avgXp = Math.round(troops.reduce((s, x) => s + x.xp, 0) / troops.length);
          return (
            <button key={t} className="btn" style={{ padding: 12 }} disabled={(!free && p.insight < DRILL_COST) || army.drills >= 3} onClick={() => startDrill(army.id, t)}>
              <div style={{ fontSize: 40 }}>{pieceUnicode(t, 'w')}</div>
              <div style={{ fontWeight: 800 }}>{PIECE_NAMES[t]}s</div>
              <div style={{ fontSize: 11 }} className="gold-text">{RANK_LABEL[ranks[t]]}</div>
              <div style={{ fontSize: 10.5 }} className="muted">avg {avgXp} xp</div>
            </button>
          );
        })}
      </div>
      <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>
        Veteran: hanging-piece warnings for that type · Elite: +1 hint token per battle · Legend: +1 Rally (takeback)
      </p>
    </div>
  );
}

function SavesModal({ game, close }: { game: GameState | null; close: () => void }) {
  const [saves, setSaves] = useState(listSaves());
  return (
    <div className="modal panel" style={{ width: 560 }}>
      <button className="btn small close" onClick={close}>✕</button>
      <h2>{game ? 'Menu' : 'Load Game'}</h2>
      {game && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {['slot1', 'slot2', 'slot3'].map((s) => (
            <button key={s} className="btn" onClick={() => { saveGame(game, s); setSaves(listSaves()); useUI.getState().toast('Game saved.', 'good'); }}>
              Save to {s}
            </button>
          ))}
          <button className="btn" onClick={() => useUI.getState().openModal({ kind: 'settings' })}>Settings</button>
          <button className="btn red" onClick={() => { saveGame(game, 'auto'); useUI.getState().set({ modal: null, modalStack: [] }); quitToTitle(); }}>Save & quit to title</button>
        </div>
      )}
      {saves.length === 0 && <p className="muted">No saved games.</p>}
      {saves.map((m) => (
        <div key={m.slot} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <Portrait spec={LEGEND_BY_ID[m.legendId]?.portrait ?? LEGENDS[0].portrait} size={40} />
          <div style={{ flex: 1, fontSize: 13 }}>
            <b>{m.slot}</b> — {LEGEND_BY_ID[m.legendId]?.name} · turn {m.turn} · {m.regions} regions · rated {m.rating}
            <div className="muted" style={{ fontSize: 11 }}>{new Date(m.date).toLocaleString()}</div>
          </div>
          <button className="btn small gold" onClick={() => { useUI.getState().set({ modal: null, modalStack: [] }); if (!continueGame(m.slot)) useUI.getState().toast(`Save incompatible (v${SAVE_VERSION})`, 'bad'); }}>Load</button>
          <button className="btn small" onClick={() => { deleteSave(m.slot); setSaves(listSaves()); }}>✕</button>
        </div>
      ))}
    </div>
  );
}

function Help({ close }: { close: () => void }) {
  return (
    <div className="modal panel" style={{ width: 640 }}>
      <button className="btn small close" onClick={close}>✕</button>
      <h2>How to Play</h2>
      <div style={{ fontSize: 13.5, lineHeight: 1.7 }}>
        <div><span className="hint-key">Left-click</span> select · <span className="hint-key">Click blue hex</span> march · <span className="hint-key">Click red hex</span> attack</div>
        <div><span className="hint-key">WASD</span> / drag pan · <span className="hint-key">Wheel</span> zoom · <span className="hint-key">Q</span><span className="hint-key">E</span> or right-drag rotate</div>
        <div><span className="hint-key">Tab</span> cycle armies · <span className="hint-key">Enter</span> end turn · <span className="hint-key">X</span> explore with your hero · <span className="hint-key">F</span> investigate</div>
        <p>Train your armies with <b>drills</b> (puzzles), march them on enemy castles and <b>win the chess battle</b> to take the region. Wounded troops sit out your next battles, so heal them before attacking again.</p>
        <p>Explore with your hero to find <b>ruins</b> (relics), <b>vaults</b> (Crown shards), shrines and masters. Watch for envoys, betrayals and duels as rivals react to you.</p>
        <p>In battle: click a piece, then a highlighted square. Right-drag to orbit the camera. Use <b>hints</b>, <b>Rally</b> and <b>Threat sight</b> when you have them.</p>
      </div>
    </div>
  );
}
