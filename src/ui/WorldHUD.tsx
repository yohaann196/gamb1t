import { useEffect } from 'react';
import { useUI } from './store';
import { armyAt, atWar, BUILDINGS, effects, faction, factionName, income, player, raiseArmy, recruit, recruitCost, regionAt, regionsOf, troopsSummary, build, sabotage, SABOTAGE_COST, legendTarget } from '../core/game';
import { LEGEND_BY_ID } from '../data/legends';
import { RELICS } from '../data/relics';
import { Portrait } from './Portrait';
import { endTurn, explorePoi, focusTile, interactPoi, selectArmy, syncWorld, toggleWalk } from '../app/flow';
import { RANK_LABEL } from '../army/troops';
import { pieceUnicode } from '../chess/util';
import type { Army, BuildingId, GameState } from '../core/types';
import { TERRAIN_RULES } from '../chess/setup';
import { sfx } from '../audio/audio';

export function WorldHUD() {
  const game = useUI((s) => s.game)!;
  useUI((s) => s.rev);
  const walk = useUI((s) => s.walk);
  const selArmy = useUI((s) => s.selectedArmy);
  const selTile = useUI((s) => s.selectedTile);
  const modal = useUI((s) => s.modal);
  const busy = useUI((s) => s.busy);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (useUI.getState().modal || useUI.getState().cutscene) return;
      const k = e.key.toLowerCase();
      if (k === 'enter' && !walk.active) endTurn();
      if (k === 'x') toggleWalk(!useUI.getState().walk.active);
      if (k === 'escape' && useUI.getState().walk.active) toggleWalk(false);
      if (k === 'f' && useUI.getState().walk.active && useUI.getState().walk.nearPoi) interactPoi(useUI.getState().walk.nearPoi!);
      if (k === 'tab') {
        e.preventDefault();
        const mine = game.armies.filter((a) => a.faction === game.playerId);
        if (!mine.length) return;
        const idx = mine.findIndex((a) => a.id === useUI.getState().selectedArmy);
        selectArmy(mine[(idx + 1) % mine.length].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, walk.active]);

  const p = player(game);
  const L = LEGEND_BY_ID[p.legendId];
  const inc = income(game, p.id);
  const crowns = p.relics.filter((r) => RELICS.find((x) => x.id === r)?.crown).length;
  const army = selArmy ? game.armies.find((a) => a.id === selArmy) : null;
  const region = selTile !== null ? regionAt(game, selTile) : null;
  const poiId = selTile !== null ? game.map.tiles[selTile]?.poi : undefined;
  const poi = poiId ? game.pois.find((x) => x.id === poiId) : null;

  return (
    <>
      <TopBar game={game} />
      {walk.active ? (
        <div className="panel interactive" style={{ position: 'fixed', bottom: 18, left: '50%', transform: 'translateX(-50%)', padding: '10px 18px', display: 'flex', gap: 16, alignItems: 'center', zIndex: 10 }}>
          <div>
            <div className="title-font gold-text" style={{ fontSize: 15 }}>Exploring</div>
            <div style={{ fontSize: 12 }}>
              <span className="hint-key">W</span>
              <span className="hint-key">A</span>
              <span className="hint-key">S</span>
              <span className="hint-key">D</span> walk · right-drag to look · Stamina: <b>{walk.steps}</b>
            </div>
          </div>
          {walk.nearPoi && (
            <button className="btn gold" onClick={() => interactPoi(walk.nearPoi!)}>
              <span className="hint-key" style={{ borderColor: '#2a1a05' }}>F</span> Investigate {game.pois.find((x) => x.id === walk.nearPoi)?.name}
            </button>
          )}
          <button className="btn" onClick={() => toggleWalk(false)}>
            Return to map <span className="hint-key">Esc</span>
          </button>
        </div>
      ) : (
        <>
          <div className="sidepanel panel interactive">
            {army ? <ArmyPanel army={army} game={game} /> : poi && game.explored[poi.tile] ? <PoiPanel game={game} poiId={poi.id} /> : region && game.explored[region.center] ? <RegionPanel game={game} regionId={region.id} /> : <Overview game={game} />}
          </div>
          <div className="bottombar panel interactive">
            <button className="btn" onClick={() => toggleWalk(true)} title="Walk the land with your hero (X)">
              🧭 Explore <span className="hint-key">X</span>
            </button>
            <button className="btn" onClick={() => useUI.getState().openModal({ kind: 'diplomacy' })}>
              🕊 Diplomacy
            </button>
            <button className="btn" onClick={() => useUI.getState().openModal({ kind: 'codex', tab: 'relics' })}>
              📜 Codex
            </button>
            <button className="btn" onClick={() => useUI.getState().openModal({ kind: 'help' })}>
              ?
            </button>
          </div>
          <LogFeed game={game} />
          <div className="endturn interactive">
            <button className="btn gold" disabled={!!busy || !!modal} onClick={() => endTurn()}>
              {game.pending.some((x) => x.kind === 'battle') ? '⚔ Defend!' : `End Turn ${game.turn}`}
              <div style={{ fontSize: 11, fontFamily: 'Inter', fontWeight: 600 }}>
                {inc.gold >= 0 ? '+' : ''}
                {inc.gold} gold · +{inc.insight} insight <span className="hint-key" style={{ borderColor: '#2a1a05' }}>Enter</span>
              </div>
            </button>
          </div>
        </>
      )}
      <HoverTip game={game} />
      <div style={{ position: 'fixed', left: 10, top: 64, display: 'flex', flexDirection: 'column', gap: 6, zIndex: 9 }} className="interactive">
        {game.armies
          .filter((a) => a.faction === game.playerId)
          .map((a) => {
            const sm = troopsSummary(a);
            return (
              <button key={a.id} className={`btn small ${selArmy === a.id ? 'gold' : ''}`} style={{ textAlign: 'left', minWidth: 170 }} onClick={() => selectArmy(a.id)}>
                ♚ {a.name}
                <div style={{ fontSize: 10, fontWeight: 500 }}>
                  {sm.healthy}/16 ready · {a.moves.toFixed(0)} moves
                </div>
              </button>
            );
          })}
        <div className="panel" style={{ padding: '6px 10px', fontSize: 11 }}>
          <Portrait spec={L.portrait} expr="neutral" size={40} style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: 6 }} />
          Crown shards <b className="gold-text">{crowns}/7</b>
        </div>
        {!walk.active && <Advisor game={game} />}
      </div>
    </>
  );
}

function TopBar({ game }: { game: GameState }) {
  const p = player(game);
  const L = LEGEND_BY_ID[p.legendId];
  const inc = income(game, p.id);
  return (
    <div className="topbar interactive">
      <div className="panel res">
        <div className="item title-font" style={{ color: L.color, textShadow: '0 1px 0 #000' }}>
          {L.name}
        </div>
        <div className="item" title="Gold: buildings, recruits, armies">
          <span className="icon" style={{ background: '#e9b949' }}>●</span>
          {p.gold}
          <small>
            ({inc.gold >= 0 ? '+' : ''}
            {inc.gold})
          </small>
        </div>
        <div className="item" title="Insight: spent on drills (puzzle training)">
          <span className="icon" style={{ background: '#6cb6ff' }}>✦</span>
          {p.insight}
          <small>(+{inc.insight})</small>
        </div>
        <div className="item" title="Morale: high morale grants hints; low morale slows armies and breeds rebellion">
          <span className="icon" style={{ background: p.morale > 60 ? '#52d18a' : p.morale > 30 ? '#e9b949' : '#ff5d73' }}>♥</span>
          {p.morale}
        </div>
        <div className="item" title="Your chess rating: rises with wins and solved puzzles">
          <span className="icon" style={{ background: '#c77dff' }}>★</span>
          {p.rating}
        </div>
        <div className="item">
          <small>Regions</small> {regionsOf(game, p.id).length}
        </div>
        <div className="item">
          <small>Turn</small> {game.turn}
        </div>
      </div>
      <div style={{ flex: 1 }} />
      <button className="btn" onClick={() => useUI.getState().openModal({ kind: 'saves' })}>
        ☰ Menu
      </button>
    </div>
  );
}

function TroopGrid({ army }: { army: Army }) {
  const order = ['a1', 'b1', 'c1', 'd1', 'e1', 'f1', 'g1', 'h1', 'a2', 'b2', 'c2', 'd2', 'e2', 'f2', 'g2', 'h2'];
  return (
    <div className="troop-grid">
      {order.map((sl) => {
        const t = army.troops.find((x) => x.slot === sl)!;
        return (
          <div key={sl} className={`troop ${t.injured > 0 ? 'injured' : ''} ${t.injured === -1 ? 'dead' : ''}`} title={`${t.name} — ${RANK_LABEL[t.rank]} (${t.xp} xp)${t.injured > 0 ? ` · wounded, ${t.injured} turn(s)` : t.injured === -1 ? ' · fallen' : ''}`}>
            {pieceUnicode(t.type, 'w')}
            {t.rank > 0 && <span className="rank">{'★'.repeat(t.rank)}</span>}
            {t.injured > 0 && <span className="turns">{t.injured}</span>}
          </div>
        );
      })}
    </div>
  );
}

function ArmyPanel({ army, game }: { army: Army; game: GameState }) {
  const mine = army.faction === game.playerId;
  const f = faction(game, army.faction)!;
  const L = LEGEND_BY_ID[f.legendId];
  const sm = troopsSummary(army);
  const region = regionAt(game, army.tile);
  const cost = recruitCost(army);
  return (
    <div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <Portrait spec={L.portrait} size={54} />
        <div>
          <h3>{army.name}</h3>
          <div className="muted" style={{ fontSize: 12 }}>
            {L.name} · strength {sm.strength.toFixed(0)}
          </div>
        </div>
      </div>
      <TroopGrid army={army} />
      <div className="stat-row">
        <span>Ready / wounded / fallen</span>
        <b>
          <span className="good">{sm.healthy}</span> / <span className="bad">{sm.wounded}</span> / {sm.fallen}
        </b>
      </div>
      {mine && (
        <>
          <div className="stat-row">
            <span>Moves</span>
            <b>
              {army.moves.toFixed(0)} / {army.maxMoves}
            </b>
          </div>
          <div className="stat-row">
            <span>Drills this turn</span>
            <b>{army.drills} / 3</b>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            <button className="btn gold" onClick={() => useUI.getState().openModal({ kind: 'drill', armyId: army.id })} disabled={army.drills >= 3}>
              ✦ Drill (puzzle)
            </button>
            <button
              className="btn"
              disabled={cost === 0}
              onClick={() => {
                const err = recruit(game, army.id);
                if (err) useUI.getState().toast(err, 'bad');
                else sfx('good');
                syncWorld();
              }}
            >
              Recruit{cost ? ` (${cost}g)` : ''}
            </button>
          </div>
          <p className="muted" style={{ fontSize: 11.5, marginTop: 10 }}>
            Click a blue hex to march, a red hex to attack. Wounded troops are missing from your starting position in battle. Heal them in your lands (Infirmaries heal faster).
          </p>
          {region && region.owner !== game.playerId && (
            <p style={{ fontSize: 12 }}>
              Standing in <b>{region.name}</b>: {atWar(game, game.playerId, region.owner) ? 'your presence besieges the garrison.' : 'at peace.'}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function RegionPanel({ game, regionId }: { game: GameState; regionId: number }) {
  const r = game.regions[regionId];
  const mine = r.owner === game.playerId;
  const f = r.owner ? faction(game, r.owner) : null;
  const L = f ? LEGEND_BY_ID[f.legendId] : null;
  const def = armyAt(game, r.center);
  const p = player(game);
  const rule = TERRAIN_RULES[r.terrain];
  return (
    <div>
      <h3>
        {r.isCapital ? '♛ ' : ''}
        {r.name}
      </h3>
      <div className="muted" style={{ fontSize: 12 }}>
        {L ? `${L.name}'s realm` : `Free hold of ${r.wardenName} (rated ${r.wardenRating})`}
      </div>
      <div style={{ marginTop: 8, padding: 8, borderRadius: 8, background: 'rgba(255,255,255,0.05)' }}>
        <div style={{ fontWeight: 700, fontSize: 13 }}>⚔ {rule.name}</div>
        <div style={{ fontSize: 12 }} className="muted">
          {rule.desc}
        </div>
      </div>
      <div className="stat-row">
        <span>Wealth</span>
        <b>+{r.wealth} gold</b>
      </div>
      <div className="stat-row">
        <span>Garrison</span>
        <b>{def ? `${def.name} (${troopsSummary(def).healthy}/16)` : `${16 - r.garrisonMissing.length}/16 pieces`}</b>
      </div>
      {r.siege > 0 && <div className="stat-row bad"><span>Under siege</span><b>{r.siege}</b></div>}
      {r.truce > 0 && <div className="stat-row"><span>Truce</span><b>{r.truce} turn(s)</b></div>}
      <div style={{ fontSize: 12, margin: '6px 0' }}>
        {r.buildings.length ? r.buildings.map((b) => <span key={b} className="tag">{BUILDINGS[b].name}</span>) : <span className="muted">No buildings</span>}
      </div>
      {mine && (
        <>
          <h4 style={{ margin: '10px 0 4px' }}>Build</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {(Object.keys(BUILDINGS) as BuildingId[])
              .filter((b) => !r.buildings.includes(b))
              .map((b) => (
                <button
                  key={b}
                  className="btn small"
                  style={{ textAlign: 'left' }}
                  disabled={p.gold < BUILDINGS[b].cost}
                  title={BUILDINGS[b].desc}
                  onClick={() => {
                    const e = build(game, r.id, b);
                    if (e) useUI.getState().toast(e, 'bad');
                    else sfx('good');
                    syncWorld();
                  }}
                >
                  {BUILDINGS[b].name} — {BUILDINGS[b].cost}g
                  <div style={{ fontWeight: 400, fontSize: 10.5, opacity: 0.75 }}>{BUILDINGS[b].desc}</div>
                </button>
              ))}
          </div>
          <button
            className="btn gold"
            style={{ marginTop: 8, width: '100%' }}
            onClick={() => {
              const e = raiseArmy(game, r.id);
              if (e) useUI.getState().toast(e, 'bad');
              else sfx('march');
              syncWorld();
            }}
          >
            Raise a new army (150g)
          </button>
        </>
      )}
      {!mine && (
        <>
          <p className="muted" style={{ fontSize: 12 }}>
            Select one of your armies, then click this castle to attack. Armies camped inside the region besiege it, stripping the garrison each turn.
          </p>
          {atWar(game, game.playerId, r.owner) && (
            <button
              className="btn small"
              title="Spies remove one garrison piece. Requires an army within 3 hexes."
              disabled={p.gold < SABOTAGE_COST}
              onClick={() => {
                const e = sabotage(game, r.id);
                if (e) useUI.getState().toast(e, 'bad');
                else {
                  sfx('good');
                  useUI.getState().toast('Your spies thin the garrison.', 'good');
                }
                syncWorld();
              }}
            >
              🗡 Sabotage garrison ({SABOTAGE_COST}g)
            </button>
          )}
        </>
      )}
      <button className="btn small" style={{ marginTop: 6 }} onClick={() => focusTile(r.center)}>
        Center view
      </button>
    </div>
  );
}

const POI_DESC: Record<string, string> = {
  vault: 'A sealed vault holding a shard of the Grandmaster\'s Crown. Its lock is a famous study of old.',
  ruin: 'Ruins where a legendary relic lies hidden. A very hard puzzle guards it.',
  shrine: 'A shrine to Caissa. Offer a puzzle for morale and insight.',
  master: 'A wandering master who teaches those who impress them.',
  cache: 'Something glints among the stones...',
  obelisk: 'An ancient obelisk. Touch it to see far.',
};

function PoiPanel({ game, poiId }: { game: GameState; poiId: string }) {
  const poi = game.pois.find((x) => x.id === poiId)!;
  const heroNear = (() => {
    const a = game.map.tiles[poi.tile];
    const h = game.map.tiles[game.hero.tile];
    const own = game.armies.some((ar) => ar.faction === game.playerId && ar.tile === poi.tile);
    return own || (Math.abs(a.col - h.col) <= 1 && Math.abs(a.row - h.row) <= 1);
  })();
  return (
    <div>
      <h3>{poi.name}</h3>
      <div className="muted" style={{ fontSize: 12 }}>{poi.kind.toUpperCase()}{poi.solved ? ' · explored' : ''}</div>
      <p style={{ fontSize: 13 }}>{POI_DESC[poi.kind]}</p>
      {!poi.solved && (heroNear ? <button className="btn gold" onClick={() => explorePoi(poi.id)}>Investigate</button> : <p className="muted" style={{ fontSize: 12 }}>Walk your hero here (🧭 Explore) or march an army onto it to investigate.</p>)}
    </div>
  );
}

function Overview({ game }: { game: GameState }) {
  const p = player(game);
  const fx = effects(game, p.id);
  return (
    <div>
      <h3>Your Realm</h3>
      <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
        Select an army (Tab) or a region to act.
      </div>
      <h4 style={{ margin: '8px 0 4px' }}>Relics</h4>
      {p.relics.length ? (
        p.relics.map((id) => {
          const r = RELICS.find((x) => x.id === id)!;
          return (
            <div key={id} style={{ fontSize: 12, marginBottom: 4 }}>
              <span style={{ color: r.color }}>◆</span> <b>{r.name}</b>
              <div className="muted">{r.effectText}</div>
            </div>
          );
        })
      ) : (
        <div className="muted" style={{ fontSize: 12 }}>
          None yet. Explore ruins and vaults.
        </div>
      )}
      {fx.hints > 0 && <div style={{ fontSize: 12 }}>+{fx.hints} hint token(s) per battle</div>}
      <h4 style={{ margin: '12px 0 4px' }}>Paths to victory</h4>
      <ul style={{ fontSize: 12, paddingLeft: 18, margin: 0, lineHeight: 1.6 }}>
        <li>Domination: defeat every rival legend</li>
        <li>The Crown: gather all 7 Crown shards</li>
        <li>Alliance: be allied with every surviving rival</li>
        <li>Legend: reach {legendTarget(game)} rating and win a duel against each rival ({p.duelsWon.length}/{game.factions.length - 1})</li>
      </ul>
    </div>
  );
}

function LogFeed({ game }: { game: GameState }) {
  const entries = game.log.slice(-30).reverse();
  return (
    <div className="logfeed panel interactive">
      {entries.map((e, i) => (
        <div key={i} className={e.kind}>
          <span className="muted">T{e.turn}</span> {e.text}
        </div>
      ))}
    </div>
  );
}

function HoverTip({ game }: { game: GameState }) {
  const hover = useUI((s) => s.hoverTile);
  const walk = useUI((s) => s.walk.active);
  if (hover === null || walk || !game.explored[hover]) return null;
  const t = game.map.tiles[hover];
  if (!t) return null;
  const r = t.region >= 0 ? game.regions[t.region] : null;
  const a = armyAt(game, hover);
  const poi = t.poi ? game.pois.find((x) => x.id === t.poi) : null;
  return (
    <div className="tooltip panel" style={{ left: 12, top: 'auto', bottom: 205 }}>
      <b style={{ textTransform: 'capitalize' }}>{t.biome}</b>
      {t.river && ' · river'}
      {r && (
        <div>
          {r.name} — {factionName(game, r.owner)}
        </div>
      )}
      {a && (
        <div>
          ♚ {a.name} ({troopsSummary(a).healthy}/16)
        </div>
      )}
      {poi && <div className="gold-text">◆ {poi.name}{poi.solved ? ' (explored)' : ''}</div>}
    </div>
  );
}

/** Contextual objective tracker: nudges new players through the core loop. */
export function Advisor({ game }: { game: GameState }) {
  const p = player(game);
  const relics = p.relics.length;
  const taken = game.stats.regionsTaken;
  const solved = game.stats.puzzlesSolved;
  const explored = game.pois.some((x) => x.solved);
  let step: { title: string; text: string } | null = null;
  if (solved === 0) step = { title: 'Train your troops', text: 'Select your army (Tab), then press “Drill”. Solve a puzzle to give that piece type experience.' };
  else if (taken === 0) step = { title: 'Claim your first land', text: 'With your army selected, click a nearby grey castle (red hex) to attack. Win the chess battle to take the region.' };
  else if (!explored) step = { title: 'Explore the realm', text: 'Press X to walk with your hero. Glowing beams mark ruins, shrines, masters and Crown vaults.' };
  else if (relics === 0) step = { title: 'Seek a relic', text: 'Ruins and vaults hide relics behind very hard puzzles. Each one changes how you play.' };
  else if (game.turn < 40) step = { title: 'Forge your legend', text: 'Expand, besiege rival castles, duel legends, and gather the seven Crown shards. Every path wins.' };
  if (!step) return null;
  return (
    <div className="panel" style={{ width: 230, padding: '10px 12px', fontSize: 12, borderColor: 'rgba(255,209,102,0.6)' }}>
      <div className="title-font gold-text" style={{ fontSize: 13, fontWeight: 700 }}>◈ {step.title}</div>
      <div style={{ marginTop: 3, lineHeight: 1.45 }}>{step.text}</div>
    </div>
  );
}
