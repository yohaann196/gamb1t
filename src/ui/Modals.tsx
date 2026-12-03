import { useEffect, useRef, useState } from 'react';
import { useUI, type Modal } from './store';
import { seenEndings } from '../adventure/endings';
import { CHAPTERS } from '../adventure/chapters';
import { chapter2TeaserCutscene } from '../cutscene/scripts';
import { playCutscene, startRatedMatch, startSpecialEvent } from '../app/flow';
import { EVENT_BY_ID, EVENT_LEVELS, GENEVA_ROUNDS, loadMatch, saveMatch, SPECIAL_EVENTS } from '../adventure/events';
import { MATCH_CONTROLS, matchOpponent } from '../adventure/match';
import { accuracy, CATEGORY_LABEL, exportBackup, hardestCampaign, importBackup, loadProfile, ratingTitle, type GameCategory } from '../data/profile';
import { PEDDLER_BY_ID } from '../adventure/peddlers';
import { MUSIC_ARTIST, MUSIC_LICENSE, TRACKS } from '../audio/music';
import { earnedTrophies, TROPHIES, unlockTrophy } from '../data/trophies';
import {
  bossChoice, buy, buyGood, startTraining, playGrandFinale, restartJourney, closeModalAndResume, confirmFight, continueGame, quitToTitle, travelTo, getWorldStage, refreshLook,
} from '../app/flow';
import { LEGEND_BY_ID, LEGENDS } from '../data/legends';
import { RELICS, relicEffects } from '../data/relics';
import { Portrait } from './Portrait';
import { TERRAIN_RULES } from '../chess/setup';
import { pieceUnicode } from '../chess/util';
import { npcSpec } from '../cutscene/portrait/portrait';
import { deleteSave, listSaves, loadGame, saveGame } from '../core/save';
import type { BattleInfo, PieceType } from '../core/types';
import { PIECE_NAMES, RANK_LABEL, RANK_XP, typeRanks } from '../army/troops';
import { hashString } from '../core/rng';
import { setVolumes, sfx, unlockAudio } from '../audio/audio';
import { runtime } from '../app/runtime';
import { MOMENT_TEXT } from '../cutscene/scripts';
import { COSMETICS, DEFAULT_COSMETICS as DEFAULT_LOOK, isUnlocked, type Cosmetic, type CosmeticSlot } from '../data/cosmetics';
import { equipCosmetic, loadWardrobe, markSeen, owns } from '../data/wardrobe';
import { computeQuests, type Quest } from '../adventure/quests';
import { battleBadges, type FormatId } from '../chess/formats';
import { BadgeStrip } from './BattleWidgets';
import { eloExpected, HERO, techCost, TECH_BY_ID, TECHNIQUES, type AdventureState } from '../adventure/state';
import { getWorld, GRID, HALF, LOST_PAWN_COUNT, lostPawnSpots, REGION_BY_ID, REGIONS, WORLD_SIZE, biomeOf } from '../adventure/world';

export function Modals() {
  const modal = useUI((s) => s.modal);
  const adv = useUI((s) => s.adv);
  useUI((s) => s.rev);
  if (!modal) return null;
  const close = () => {
    sfx('click');
    const st = useUI.getState();
    if (st.modalStack.length) st.closeModal();
    else if (st.screen === 'world') closeModalAndResume();
    else st.set({ modal: null });
  };
  const sticky = modal.kind === 'choice' || modal.kind === 'prefight';
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !sticky && close()}>
      <ModalBody modal={modal} adv={adv} close={close} />
    </div>
  );
}

function ModalBody({ modal, adv, close }: { modal: Modal; adv: AdventureState | null; close: () => void }) {
  switch (modal.kind) {
    case 'prefight':
      return <PreFight b={modal.battle} adv={adv!} close={close} />;
    case 'shrine':
      return <Shrine adv={adv!} shrineId={modal.shrineId} close={close} />;
    case 'merchant':
      return <Merchant adv={adv!} close={close} />;
    case 'peddler':
      return <PeddlerShop adv={adv!} id={modal.id} close={close} />;
    case 'lore':
      return (
        <div className="modal parchment" style={{ width: 560 }}>
          <h2 style={{ color: '#1b1224' }}>{modal.title}</h2>
          <p style={{ fontSize: 16, lineHeight: 1.7, fontStyle: 'italic' }}>{modal.text}</p>
          <div style={{ textAlign: 'right' }}>
            <button className="btn" onClick={close}>Continue</button>
          </div>
        </div>
      );
    case 'reward':
      return (
        <div className="modal panel reward" style={{ width: 520, textAlign: 'center', borderColor: modal.color ?? 'var(--gold)' }}>
          <div className="reward-burst" style={{ color: modal.color ?? '#ffd166' }}>✦</div>
          <h2 style={{ color: modal.color ?? '#ffd166' }}>{modal.title}</h2>
          {modal.lines.map((l, i) => (
            <div key={i} style={{ fontSize: 14, margin: '6px 0', opacity: i ? 0.85 : 1 }}>{l}</div>
          ))}
          <button className="btn gold big" style={{ marginTop: 14 }} onClick={close}>Continue</button>
        </div>
      );
    case 'choice':
      return <Choice bossId={modal.bossId} />;
    case 'menu':
      return <Menu adv={adv!} tab={modal.tab ?? 'quests'} close={close} />;
    case 'saves':
      return <SavesModal adv={adv} close={close} />;
    case 'settings':
      return (
        <div className="modal panel" style={{ width: 520 }}>
          <button className="btn small close" onClick={close}>✕</button>
          <h2>Settings</h2>
          <SettingsBody />
        </div>
      );
    case 'trophies':
      return <TrophyRoom close={close} />;
    case 'part1':
      return <PartOneComplete close={close} />;
    case 'storylog':
      return <StoryLog close={close} />;
    case 'events':
      return <SpecialEvents close={close} />;
    case 'profile':
      return <ProfilePage close={close} />;
    case 'match':
      return <RatedMatch close={close} />;
    case 'items':
      return <ItemsPage close={close} />;
    case 'codex':
      return (
        <div className="modal panel" style={{ width: 900 }}>
          <button className="btn small close" onClick={close}>✕</button>
          <h2>Codex</h2>
          <FieldGuide />
          <h3 style={{ margin: '18px 0 8px' }}>The Legends</h3>
          <Legends />
        </div>
      );
    default:
      return null;
  }
}

// ---------------------------------------------------------------- pre-fight

function MissingRow({ label, slots, color }: { label: string; slots: string[]; color: 'w' | 'b' }) {
  const type = (s: string): string => (s[1] === '2' ? 'p' : ({ a: 'r', h: 'r', b: 'n', g: 'n', c: 'b', f: 'b', d: 'q', e: 'k' } as Record<string, string>)[s[0]]);
  return (
    <div style={{ fontSize: 13, margin: '4px 0' }}>
      <span className="muted">{label}: </span>
      {slots.length ? slots.map((s, i) => <span key={i} style={{ fontSize: 18, marginRight: 2 }}>{pieceUnicode(type(s), color)}</span>) : <span className="good">full strength</span>}
    </div>
  );
}

function PreFight({ b, adv, close }: { b: BattleInfo; adv: AdventureState; close: () => void }) {
  const opp = b.opponentLegend ? LEGEND_BY_ID[b.opponentLegend] : null;
  const spec = opp ? opp.portrait : b.opponentPortrait ?? npcSpec(hashString(b.opponentName));
  const rule = TERRAIN_RULES[b.terrain];
  const odds = Math.round(eloExpected(adv.rating - b.whiteMissing.length * 40, b.opponentRating) * 100);
  const boss = b.kind === 'boss' || b.kind === 'final';
  return (
    <div className="modal panel prefight" style={{ width: 800, borderColor: opp?.color }}>
      <div className="title-font" style={{ letterSpacing: '0.3em', fontSize: 13, color: opp?.color ?? '#ffd166' }}>
        {b.kind === 'final' ? 'THE FINAL THRONE' : boss ? 'A CROWNED LEGEND' : 'RIVAL DUEL'}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 18, alignItems: 'center', margin: '14px 0' }}>
        <div style={{ textAlign: 'center' }}>
          <Portrait spec={HERO.portrait} expr="determined" size={140} style={{ margin: '0 auto' }} />
          <div className="title-font" style={{ marginTop: 6, fontWeight: 700 }}>{HERO.short}</div>
          <div className="muted" style={{ fontSize: 12 }}>Rated {adv.rating} · plays {b.playerColor === 'w' ? 'White' : 'Black'}</div>
        </div>
        <div className="vs">VS</div>
        <div style={{ textAlign: 'center' }}>
          <Portrait spec={spec} expr="smirk" size={140} flip style={{ margin: '0 auto' }} />
          <div className="title-font" style={{ marginTop: 6, fontWeight: 700, color: opp?.color }}>{b.opponentName}</div>
          <div className="muted" style={{ fontSize: 12 }}>{opp?.title} · rated {b.opponentRating}</div>
        </div>
      </div>
      <div className="infobox" style={{ textAlign: 'center' }}>
        <BadgeStrip badges={battleBadges(b, { relics: adv.relics.map((id) => RELICS.find((r) => r.id === id)).filter(Boolean).slice(0, 4).map((r) => ({ name: r!.name, text: r!.effectText, color: r!.color })) })} />
        <div style={{ fontSize: 13, marginTop: 6 }}>
          Estimated odds <b className={odds >= 50 ? 'good' : 'bad'}>{odds}%</b> · hover a badge for details
        </div>
        {b.notes[0] && <div style={{ fontSize: 12.5, marginTop: 4, color: '#ffd166' }}>{b.notes[0]}</div>}
        {(b.phases.length > 0 || b.notes.length > 1) && (
          <details style={{ marginTop: 6, fontSize: 12 }}>
            <summary className="muted" style={{ cursor: 'pointer' }}>Details</summary>
            <div className="muted" style={{ fontSize: 12.5 }}>{rule.desc}</div>
            {b.notes.slice(1).map((n, i) => <div key={i} style={{ color: '#ffd166' }}>• {n}</div>)}
            {b.phases.map((p, i) => (
              <div key={i} style={{ color: '#ff9aa8' }}>Phase {i + 2}: <b>{p.name}</b></div>
            ))}
            {boss && <div className="muted">Lose and you fall: Passant drags you back to your last shrine.</div>}
          </details>
        )}
      </div>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 14 }}>
        <button className="btn ghost" onClick={close}>Not yet</button>
        <button className="btn gold big" onClick={() => { sfx('sting'); confirmFight(b); }}>⚔ Challenge</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- shrine

function Shrine({ adv, shrineId, close }: { adv: AdventureState; shrineId: string; close: () => void }) {
  const [tab, setTab] = useState<'travel' | 'techniques'>('travel');
  const ents = getWorld().entities;
  const here = ents.find((e) => e.id === shrineId)!;
  const shrines = ents.filter((e) => e.kind === 'shrine' && adv.shrines.includes(e.id) && e.id !== shrineId);
  return (
    <div className="modal panel shrine" style={{ width: 640 }}>
      <button className="btn small close" onClick={() => { getWorldStage()?.setRest(false); close(); }}>✕</button>
      <div className="shrine-kanji">祠</div>
      <h2>Shrine of Passant</h2>
      <div className="muted" style={{ marginBottom: 10 }}>{REGION_BY_ID[here.region].name} · Rested: health restored, foes return.</div>
      <div className="rest-row">
        <span className="muted">Rest until</span>
        {([['Morning', 0.3, '☀'], ['Noon', 0.5, '☼'], ['Dusk', 0.73, '◐'], ['Night', 0.9, '☾']] as const).map(([label, t, ic]) => (
          <button
            key={label}
            className="btn small"
            onClick={() => {
              const w = getWorldStage();
              if (w) w.dayT = t;
              sfx('turn');
              useUI.getState().toast(`You rest by the shrine until ${label.toLowerCase()}.`, 'good');
            }}
          >
            {ic} {label}
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        {(['travel', 'techniques'] as const).map((t) => (
          <button key={t} className={`btn small ${tab === t ? 'gold' : ''}`} onClick={() => setTab(t)}>{t === 'travel' ? 'Fast Travel' : 'Techniques'}</button>
        ))}
      </div>
      {tab === 'travel' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {shrines.length === 0 && <div className="muted">Light more shrines to travel between them.</div>}
          {shrines.map((s) => (
            <button key={s.id} className="btn" style={{ textAlign: 'left' }} onClick={() => travelTo(s.id)}>
              ⛩ {REGION_BY_ID[s.region].name} <span className="muted" style={{ fontSize: 12 }}>· {s.data === 'inner' ? 'inner sanctum' : 'gate'}</span>
            </button>
          ))}
        </div>
      )}
      {tab === 'techniques' && <TechniquesBody adv={adv} />}
    </div>
  );
}

function TechniquesBody({ adv }: { adv: AdventureState }) {
  const toggle = (id: string) => {
    const s = useUI.getState().adv!;
    if (s.equipped.includes(id)) s.equipped = s.equipped.filter((x) => x !== id);
    else if (s.equipped.length < 3) s.equipped.push(id);
    else useUI.getState().toast('You can equip three techniques.', 'bad');
    useUI.getState().bump();
    sfx('click');
  };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
      {TECHNIQUES.map((t) => {
        const owned = adv.techniques.includes(t.id);
        const eq = adv.equipped.includes(t.id);
        const src = t.source === 'start' ? 'Innate' : `From ${LEGEND_BY_ID[t.source].name}`;
        return (
          <button key={t.id} className={`tech-card ${eq ? 'eq' : ''}`} disabled={!owned} onClick={() => owned && toggle(t.id)}>
            <div className="tech-kanji">{owned ? t.kanji : '？'}</div>
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: 800 }}>{owned ? t.name : '???'} {eq && <span className="tag">equipped</span>}</div>
              <div style={{ fontSize: 12, opacity: 0.85 }}>{owned ? t.desc : `Defeat ${LEGEND_BY_ID[t.source]?.name ?? 'a legend'} to learn.`}</div>
              <div style={{ fontSize: 11, color: '#7df9ff' }}>{owned ? `${techCost(adv, t.id)} Energy · ${src}` : ''}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- merchant

const RUY_LINES = [
  'Gold for goods, challenger. No refunds on blunders.',
  'My family has sold elixirs since the Spanish Game was young. Five hundred years. Same prices, almost.',
  'Bishop to b5, they used to call me. Pressure on the knight. Pressure on the wallet.',
  'Elixirs, fresh from the cauldron. Fewer side effects than a Fried Liver.',
  'You fought the Shogun? Buy two elixirs. Trust me.',
  'Rumour says a fish in the marsh sells engine lines. Never trust a fish. Except that one.',
];

function Merchant({ adv, close }: { adv: AdventureState; close: () => void }) {
  const items: { id: 'elixir' | 'tonic' | 'revive'; name: string; desc: string; price: number; icon: string; disabled?: boolean }[] = [
    { id: 'elixir', name: 'Healing Gourd', desc: 'Restores 50 HP (press R).', price: 40, icon: '⚗' },
  ];
  return (
    <div className="modal parchment" style={{ width: 560 }}>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <Portrait spec={npcSpec(777)} expr="smile" size={90} />
        <div>
          <h2 style={{ color: '#1b1224', margin: 0 }}>Old Ruy, Merchant of Lopez</h2>
          <div style={{ fontStyle: 'italic' }}>"{RUY_LINES[(adv.stats.fights + adv.gold) % RUY_LINES.length]}"</div>
          <div style={{ marginTop: 4 }}>Your gold: <b>{adv.gold}</b></div>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
        {items.map((it) => (
          <button key={it.id} className="btn" style={{ textAlign: 'left', display: 'flex', gap: 12, alignItems: 'center' }} disabled={adv.gold < it.price || it.disabled} onClick={() => buy(it.id)}>
            <span style={{ fontSize: 26 }}>{it.icon}</span>
            <span style={{ flex: 1 }}>
              <b>{it.name}</b>
              <div style={{ fontSize: 12, fontWeight: 400 }}>{it.desc}</div>
            </span>
            <b style={{ color: '#ffd166' }}>{it.price}g</b>
          </button>
        ))}
      </div>
      <div style={{ textAlign: 'right', marginTop: 12 }}>
        <button className="btn" onClick={close}>Farewell</button>
      </div>
    </div>
  );
}

function PeddlerShop({ adv, id, close }: { adv: AdventureState; id: string; close: () => void }) {
  const p = PEDDLER_BY_ID[id];
  const [line] = useState(() => p.greet[Math.floor(Math.random() * p.greet.length)]);
  return (
    <div className="modal panel peddler" style={{ width: 620, borderColor: p.color }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <div className="pd-face" style={{ borderColor: p.color }}>
          <Portrait spec={p.spec} expr="smile" size={110} />
        </div>
        <div style={{ flex: 1 }}>
          <div className="pd-title" style={{ color: p.color }}>{p.title.toUpperCase()} · WANDERING MERCHANT</div>
          <h2 style={{ margin: '2px 0 6px' }}>{p.name}</h2>
          <div className="pd-line">"{line}"</div>
          <div style={{ marginTop: 6, fontSize: 13 }}>
            Your gold: <b className="gold-text">{adv.gold}</b>
          </div>
        </div>
      </div>
      <div className="pd-goods">
        {p.goods.map((g) => {
          const owned = g.unlock ? adv.rewards.includes(g.unlock) : false;
          const have = g.item ? adv.items?.[g.item] ?? 0 : 0;
          return (
            <button key={g.id} className="pd-good" style={{ borderColor: p.color }} disabled={owned || adv.gold < g.price} onClick={() => buyGood(p.id, g.id)}>
              <span className="pd-icon" style={{ color: p.color }}>{g.icon}</span>
              <span style={{ flex: 1, textAlign: 'left' }}>
                <b>{g.name}</b>
                <span className="pd-desc">{g.desc}</span>
                {g.item && <span className="pd-have">You have: {have}</span>}
              </span>
              <b className="pd-price">{owned ? 'OWNED' : `${g.price}g`}</b>
            </button>
          );
        })}
      </div>
      <div className="pd-lore">{p.lore}</div>
      <div style={{ textAlign: 'right', marginTop: 10 }}>
        <button className="btn" onClick={() => { useUI.getState().toast(p.bye, 'info'); close(); }}>Farewell</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- choice

function Choice({ bossId }: { bossId: string }) {
  const L = LEGEND_BY_ID[bossId];
  const tech = TECHNIQUES.find((t) => t.source === bossId);
  return (
    <div className="modal panel choice" style={{ width: 760, borderColor: L.color }}>
      <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
        <Portrait spec={L.portrait} expr="sad" size={150} />
        <div>
          <div className="title-font" style={{ color: L.color, letterSpacing: '0.2em', fontSize: 13 }}>DETHRONED</div>
          <h2>{L.name} kneels before you.</h2>
          <p style={{ lineHeight: 1.6 }}>"{L.lines.lose[L.lines.lose.length - 1]}" The shard of the Crown is yours. What becomes of the fallen legend?</p>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginTop: 10 }}>
        <button className="choice-card spare" onClick={() => bossChoice(bossId, 'spared')}>
          <div className="choice-kanji">赦</div>
          <b>Spare them</b>
          <div style={{ fontSize: 12.5 }}>They teach you <b>{tech?.name}</b> as an ally. +150 gold.</div>
        </button>
        <button className="choice-card absorb" onClick={() => bossChoice(bossId, 'absorbed')}>
          <div className="choice-kanji">吸</div>
          <b>Absorb their power</b>
          <div style={{ fontSize: 12.5 }}>Take <b>{tech?.name}</b> by force: it costs 30% less Energy. +15 max HP.</div>
        </button>
      </div>
      <div className="muted" style={{ fontSize: 11.5, marginTop: 10, textAlign: 'center' }}>Your choices shape the ending.</div>
    </div>
  );
}

// ---------------------------------------------------------------- pause menu

function Menu({ adv, tab: initial, close }: { adv: AdventureState; tab: string; close: () => void }) {
  const [tab, setTab] = useState(initial);
  const tabs = ['quests', 'map', 'powers', 'collection', 'settings'];
  return (
    <div className="modal panel menu" style={{ width: 980, maxWidth: '96vw' }}>
      <button className="btn small close" onClick={close}>✕</button>
      <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap', paddingRight: 40 }}>
        {tabs.map((t) => (
          <button key={t} className={`btn small ${tab === t ? 'gold' : ''}`} onClick={() => { sfx('click'); setTab(t); }} style={{ textTransform: 'capitalize' }}>{t}</button>
        ))}
        <div style={{ flex: 1 }} />
        <button className="btn small" onClick={() => useUI.getState().openModal({ kind: 'saves' })}>Save / Quit</button>
      </div>
      {tab === 'map' && <MapView adv={adv} />}
      {tab === 'powers' && (
        <div className="scroll-col">
          <h3 className="sec">Techniques</h3>
          <TechniquesBody adv={adv} />
          <h3 className="sec">Relics</h3>
          <Relics adv={adv} />
          <h3 className="sec">Satchel</h3>
          <Satchel adv={adv} />
          <h3 className="sec">The Gotham Guard</h3>
          <Retinue adv={adv} />
        </div>
      )}
      {tab === 'collection' && <Collection adv={adv} />}
      {tab === 'quests' && <QuestsView adv={adv} />}
      {tab === 'settings' && <SettingsBody />}
    </div>
  );
}

let mapImage: string | null = null;
function buildMapImage() {
  if (mapImage) return mapImage;
  const w = getWorld();
  const N = 256;
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(N, N);
  const COL: Record<string, [number, number, number]> = { meadow: [143, 209, 106], sakura: [247, 178, 204], forest: [62, 100, 60], snow: [238, 244, 251], volcano: [74, 58, 58], marsh: [108, 138, 92], desert: [240, 207, 134], citadel: [157, 151, 176] };
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const gi = Math.floor((i / N) * GRID);
      const gj = Math.floor((j / N) * GRID);
      const h = w.heights[gj * GRID + gi];
      const o = (j * N + i) * 4;
      if (h < 0) {
        const d = Math.max(0, Math.min(1, -h / 10));
        img.data[o] = 40 - d * 20;
        img.data[o + 1] = 130 - d * 50;
        img.data[o + 2] = 190 - d * 40;
      } else {
        const col = COL[biomeOf(w.biome[gj * GRID + gi])];
        const shade = 0.75 + Math.min(0.35, h / 160);
        const road = w.road[gj * GRID + gi];
        img.data[o] = road ? 210 : col[0] * shade;
        img.data[o + 1] = road ? 180 : col[1] * shade;
        img.data[o + 2] = road ? 130 : col[2] * shade;
      }
      img.data[o + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  mapImage = c.toDataURL();
  return mapImage;
}

const GUIDE: [string, string, string][] = [
  ['WASD', 'Move', 'Shift to sprint. The green wheel beside Levy is your stamina.'],
  ['Space', 'Jump · Glide', 'Press Space again in mid-air to open the paraglider. Gliding drains stamina.'],
  ['Q', 'Dodge roll', 'Roll during an enemy\'s red wind-up for a perfect dodge: time slows and it is stunned.'],
  ['Click', 'Strike', 'Hit a warrior before it reaches you for an ambush start. Strikes also break clay pots for gold.'],
  ['F', 'Lock on', 'Targets the nearest enemy; the camera keeps you both in frame.'],
  ['E', 'Interact', 'Shrines, merchants, chests, lore stones, thrones.'],
  ['C', 'Camera', 'Snaps the camera back behind Levy.'],
  ['🎮', 'Controller', 'Left stick move (RT to sprint), right stick camera, A jump/glide, B dodge, X strike, Y interact, LB lock on, R3 camera, D-pad up gourd.'],
  ['📱', 'Touch', 'On phones and tablets: drag the left side to move, drag anywhere else to look, and use the round buttons.'],
  ['P', 'Photo mode', 'Pause, orbit freely and pick a filter (1-5).'],
  ['R', 'Healing gourd', 'Drink to heal. Refilled at shrines and sold by merchants.'],
  ['♥', 'Hearts', 'Your HP. Return 8 Lost Pawns for another heart.'],
  ['♙', 'Lost Pawns', 'Forty glowing pawns hide five to a realm. A pawn shimmers on your compass when one is near.'],
  ['⚡', 'Energy', 'Earned by capturing, checking and sacrificing. Spend it on techniques in battle.'],
  ['♜', 'Rook Rage', "Gotham's own relic: the first time you lose a rook in a battle, +50 Energy and you move twice."],
  ['◆', 'Relics', '32 in all: Gotham\'s own, a Crown relic from each fallen legend, and the rest from relic chests, trials, wandering legends, the Colosseum and Lost Pawns.'],
  ['★', 'Profile', 'Your Crown Points (CP): everyone starts at 1000, and every rated game, journey and special event moves them. Back them up with a code from the Profile page.'],
  ['🏆', 'Special Events', 'Step into real chess history from the title screen, starting with the 2026 World Championship.'],
  ['●', 'Gold', 'From victories, chests, clay pots, Lost Pawns and the Colosseum. Spend it with merchants.'],
  ['⛩', 'Shrines', 'Light them to heal, save and fast travel from the map.'],
  ['霧', 'Fog gates', 'Red: the throne is sealed, beat both guards. White: the legend awaits.'],
  ['☀', 'Day and night', 'A day lasts sixteen minutes; rest at a shrine to skip to morning or night. Fireflies come out after dark.'],
  ['詰', 'Finishers', 'Deliver checkmate for a slow-motion finishing blow.'],
  ['再', 'Second Wind', 'Mate a boss before its last phase and it refuses to fall: your mating pieces are blasted away and the next phase begins.'],
];

function FieldGuide() {
  return (
    <div className="field-guide">
      {GUIDE.map(([k, name, text]) => (
        <div key={name} className="fg-card">
          <span className="fg-key">{k}</span>
          <div>
            <b>{name}</b>
            <div className="muted">{text}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function MapView({ adv }: { adv: AdventureState }) {
  const src = buildMapImage();
  const toPct = (x: number, z: number) => ({ left: `${((x + HALF) / WORLD_SIZE) * 100}%`, top: `${((z + HALF) / WORLD_SIZE) * 100}%` });
  const ents = getWorld().entities;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 260px', gap: 16 }}>
      <div className="worldmap parchment">
        <img src={src} alt="map" />
        {REGIONS.filter((r) => !adv.visited.includes(r.id)).map((r) => (
          <div key={`fog-${r.id}`} className="map-fog" style={{ ...toPct(r.center[0], r.center[1]), width: `${((r.radius * 2.3) / WORLD_SIZE) * 100}%`, height: `${((r.radius * 2.3) / WORLD_SIZE) * 100}%` }} />
        ))}
        {lostPawnSpots()
          .filter((sp) => (adv.lostPawns ?? []).includes(sp.id))
          .map((sp) => (
            <div key={sp.id} className="map-mark pawn" style={toPct(sp.x, sp.z)} title="Lost Pawn (found)">♙</div>
          ))}
        <svg className="map-rose" viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="30" fill="none" stroke="#5a3a1a" strokeWidth="1.5" />
          <path d="M50 8 L56 50 L50 92 L44 50 Z" fill="#5a3a1a" />
          <path d="M8 50 L50 44 L92 50 L50 56 Z" fill="#8a6a3a" />
          <path d="M50 8 L56 50 L50 50 Z" fill="#c42e4c" />
          <text x="50" y="6" textAnchor="middle" fontSize="11" fontFamily="Cinzel" fill="#3a2410" fontWeight="900">N</text>
        </svg>
        {REGIONS.map((r) => (
          <div key={r.id} className="map-label" style={toPct(r.center[0], r.center[1] - 40)}>
            {adv.visited.includes(r.id) ? r.name : '???'}
          </div>
        ))}
        {ents.map((e) => {
          let glyph = '';
          let color = '#fff';
          if (e.kind === 'boss') {
            glyph = adv.bosses[e.data] ? '✕' : '♛';
            color = LEGEND_BY_ID[e.data].color;
          } else if (e.kind === 'shrine') {
            glyph = '⛩';
            color = adv.shrines.includes(e.id) ? '#ffd166' : '#8a8fb0';
          } else if (e.kind === 'dungeon' && adv.visited.includes(e.region)) {
            glyph = adv.cleared.includes(e.id) ? '◇' : '◈';
            color = '#c77dff';
          } else if (e.kind === 'wanderer' && adv.visited.includes(e.region)) {
            glyph = '☖';
            color = LEGEND_BY_ID[e.data].color;
          } else if (e.kind === 'merchant' && adv.visited.includes(e.region)) {
            glyph = '⚖';
            color = '#ffb703';
          } else return null;
          return (
            <div key={e.id} className="map-mark" style={{ ...toPct(e.x, e.z), color }} title={e.kind}>
              {glyph}
            </div>
          );
        })}
        <div className="map-hero" style={{ ...toPct(adv.hero.x, adv.hero.z), transform: `translate(-50%,-50%) rotate(${-adv.hero.yaw + Math.PI}rad)` }}>▲</div>
      </div>
      <div>
        <h3 style={{ marginTop: 0 }}>The Seven Thrones</h3>
        {REGIONS.filter((r) => r.boss).map((r) => {
          const L = LEGEND_BY_ID[r.boss!];
          const st = adv.bosses[L.id];
          return (
            <div key={r.id} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, opacity: st ? 0.6 : 1 }}>
              <Portrait spec={L.portrait} size={36} expr={st ? 'sad' : 'smirk'} />
              <div style={{ fontSize: 12.5 }}>
                <b style={{ color: L.color }}>{L.name}</b>
                <div className="muted">{r.name}</div>
                {st && <span className="tag">{st}</span>}
              </div>
            </div>
          );
        })}
        <div className="muted" style={{ fontSize: 11.5, marginTop: 10 }}>⛩ shrine · ♛ throne · ◈ trial · ☖ wandering legend · ⚖ merchant · ♙ Lost Pawn</div>
        <div style={{ fontSize: 12, marginTop: 10 }}>
          Lost Pawns: <b className="gold-text">{(adv.lostPawns ?? []).length}/{LOST_PAWN_COUNT}</b>
          <div className="muted" style={{ fontSize: 11 }}>Five hide in every realm. Every eight you return grow a new heart.</div>
        </div>
        <div style={{ fontSize: 12, marginTop: 10 }}>Shards: <b className="gold-text">{adv.shards.length}/6</b>{adv.shards.length < 6 ? ' — the Citadel stays sealed.' : ' — the Citadel is open!'}</div>
      </div>
    </div>
  );
}

function Retinue({ adv }: { adv: AdventureState }) {
  const order = ['a1', 'b1', 'c1', 'd1', 'e1', 'f1', 'g1', 'h1', 'a2', 'b2', 'c2', 'd2', 'e2', 'f2', 'g2', 'h2'];
  return (
    <div>
      <h3 style={{ marginTop: 0 }}>{adv.retinue.name}</h3>
      <div className="troop-sum">
        <span className="ts-ok">♟ {adv.retinue.troops.length} soldiers</span>
        <span className="ts-hurt">★ {adv.retinue.troops.filter((t) => t.rank > 0).length} promoted</span>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>Your sixteen soldiers fight beside you in every full battle. Every battle earns them experience; promoted pieces unlock perks like hanging-piece warnings and free Oracle's Eyes.</p>
      <div className="retinue-grid">
        {order.map((sl) => {
          const t = adv.retinue.troops.find((x) => x.slot === sl)!;
          const next = RANK_XP[t.rank + 1];
          return (
            <div key={sl} className="retinue-card">
              <div style={{ fontSize: 30 }}>{pieceUnicode(t.type, 'w')}</div>
              <div style={{ fontWeight: 700, fontSize: 12 }}>{t.name}</div>
              <div className="gold-text" style={{ fontSize: 11 }}>{'★'.repeat(t.rank)} {RANK_LABEL[t.rank]}</div>
              {next && <div className="xpbar"><div style={{ width: `${Math.min(100, (t.xp / next) * 100)}%` }} /></div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const RELIC_GLYPH: Record<string, string> = { glass: '⌛', knight: '♞', heart: '♥', crown: '♛', book: '📖', clock: '⏱', rook: '♜', pawn: '♟', bishop: '♝', queen: '♛', gem: '◆', scroll: '📜', board: '▦', king: '♚', eye: '👁', cup: '🏆' };

/** Everything your relics add up to, in plain words. */
function relicSummary(ids: string[]): string[] {
  const f = relicEffects(ids);
  const out: string[] = [];
  if (f.hints) out.push(`${f.hints} free Oracle's Eye per battle`);
  if (f.seeThreat) out.push(`${f.seeThreat} free Threat Sight`);
  if (f.rally) out.push(`${f.rally} free Rally`);
  if (f.energyStart) out.push(`+${f.energyStart} Energy at the start`);
  if (f.energyOnSac) out.push(`+${f.energyOnSac} Energy per sacrifice`);
  if (f.energyBoost) out.push(`+${Math.round(f.energyBoost * 100)}% Energy gained`);
  if (f.retry) out.push(`+${f.retry} puzzle retries`);
  if (f.evalBar) out.push('Evaluation bar in battle');
  if (f.enemyHandicap) out.push(`Enemies play ${f.enemyHandicap} rating weaker`);
  if (f.timeBonus) out.push(`+${f.timeBonus}s on timed games`);
  if (f.incBonus) out.push(`+${f.incBonus}s per move`);
  if (f.goldBonus) out.push(`+${Math.round(f.goldBonus * 100)}% gold`);
  if (f.maxHp) out.push(`+${f.maxHp} max HP`);
  if (f.endgameHint) out.push(`+${f.endgameHint} Oracle in endgames`);
  if (f.xp) out.push(`+${Math.round(f.xp * 100)}% troop XP`);
  return out;
}

const ITEM_INFO: Record<string, { name: string; icon: string; desc: string }> = {
  clockwork_time: { name: 'Clockwork Time', icon: '⏱', desc: '+30s in your next timed battle' },
  engine_line: { name: 'Engine Line', icon: '👁', desc: "A free Oracle's Eye next battle" },
  eval_rental: { name: 'Eval Bar Rental', icon: '📊', desc: 'Eval bar for the next battles' },
  fortress_tea: { name: 'Fortress Tea', icon: '🍵', desc: '+15 Energy at the start of a battle' },
  royal_escort: { name: 'Royal Escort', icon: '♚', desc: '+30 Energy next battle' },
  illegal_move: { name: 'Illegal Move', icon: '↺', desc: 'A free Rally next battle' },
};

function Satchel({ adv }: { adv: AdventureState }) {
  const items = Object.entries(adv.items ?? {}).filter(([, n]) => n > 0);
  return (
    <div className="satchel">
      <div className="sat-item"><span className="sat-icon">⚗</span><b>{adv.elixirs}</b> Elixirs <span className="muted">(press R in the world to heal 50 HP)</span></div>
      {items.map(([id, n]) => (
        <div key={id} className="sat-item"><span className="sat-icon">{ITEM_INFO[id]?.icon ?? '•'}</span><b>{n}×</b> {ITEM_INFO[id]?.name ?? id} <span className="muted">({ITEM_INFO[id]?.desc ?? ''})</span></div>
      ))}
      {!items.length && <div className="muted" style={{ fontSize: 12 }}>The wandering lore merchants sell rare goods. Used automatically in your next battle.</div>}
    </div>
  );
}

function Relics({ adv }: { adv: AdventureState }) {
  const list = RELICS.filter((r) => !r.crown || adv.relics.includes(r.id));
  const owned = list.filter((r) => adv.relics.includes(r.id));
  const sum = relicSummary(adv.relics);
  return (
    <div>
      <div className="relic-sum">
        <b>Your relics, all together:</b> {sum.length ? sum.join(' · ') : 'nothing yet. Open chests, clear Trials and win duels.'}
        <span className="muted"> ({owned.length}/{RELICS.filter((r) => !r.crown).length} found)</span>
      </div>
      <div className="relic-grid">
        {[...owned, ...list.filter((r) => !adv.relics.includes(r.id))].map((r) => {
          const have = adv.relics.includes(r.id);
          return (
            <div key={r.id} className={`relic-big ${have ? 'have' : ''}`} style={{ borderColor: have ? r.color : undefined }}>
              <div className="rb-gem" style={{ color: have ? r.color : '#4a4258', textShadow: have ? `0 0 14px ${r.color}` : undefined }}>{have ? RELIC_GLYPH[r.icon] ?? '◆' : '?'}</div>
              <div className="rb-body">
                <div className="rb-name" style={{ color: have ? r.color : '#8a8399' }}>{have ? r.name : '???'}</div>
                {have ? <div className="rb-fx">IN BATTLE · {r.effectText}</div> : <div className="rb-fx dim">Found in chests, Trials and duels.</div>}
                {have && <div className="rb-lore">{r.lore}</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Moments({ adv }: { adv: AdventureState }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
      {Object.entries(MOMENT_TEXT).map(([id, m]) => {
        const done = adv.cutscenesSeen.includes(`${id}-player`);
        return (
          <div key={id} className="relic-card" style={{ display: 'flex', gap: 12, alignItems: 'center', borderColor: done ? m.accent : 'transparent', opacity: done ? 1 : 0.55 }}>
            <div style={{ fontFamily: 'Noto Serif JP, serif', fontWeight: 900, fontSize: 26, color: m.accent, minWidth: 90, textAlign: 'center' }}>{m.kanji}</div>
            <div>
              <div style={{ fontWeight: 800 }}>{done ? '✓ ' : ''}{m.title}</div>
              <div className="muted" style={{ fontSize: 12 }}>{m.sub[0]}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Legends() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
      {LEGENDS.map((l) => (
        <div key={l.id} style={{ display: 'flex', gap: 10, padding: 10, background: 'rgba(255,255,255,0.04)', borderRadius: 8 }}>
          <Portrait spec={l.portrait} size={70} />
          <div>
            <div className="title-font" style={{ color: l.color, fontWeight: 700 }}>{l.name}</div>
            <div className="muted" style={{ fontSize: 11 }}>{l.title} · {REGIONS.find((r) => r.boss === l.id)?.name ?? 'Wandering legend'}</div>
            <div style={{ fontSize: 11.5, marginTop: 4 }}>{l.bio}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** A short guided tour of the Settings page: one row at a time, with what it does and when to change it. */
const SETTINGS_TOUR: [string, string][] = [
  ['Graphics quality', 'Lower this first if the game stutters. High looks best; Low runs on almost anything.'],
  ['Ink outlines', 'The hand-drawn outline around everything. Turn it off for a cleaner look or a few extra frames.'],
  ['Stream chat reactions', 'Gotham\'s chat reacts to your moves. Turn it off if you want a quieter screen.'],
  ['Story cutscenes', 'How much story you see. Shorter cutscenes get you back to the chess faster.'],
  ['Capture clashes', 'The dramatic close-up when a piece is captured. Turn it down to play faster.'],
  ['Camera sensitivity', 'How fast the camera turns when you drag in the open world.'],
  ['Invert camera Y', 'Flip up and down for the camera, if that is how your hands work.'],
  ['Premoves', 'Click a piece and a square while your opponent is thinking, and the move plays the instant it is your turn. Great for blitz and boss fights. Click the piece again to cancel.'],
  ['Move grades', 'Brilliant, Best, Inaccuracy, Blunder: a grade pops up after each of your moves.'],
  ['Reduce motion', 'No screen shake, flashes or slow motion. Recommended if motion bothers you.'],
  ['Music', 'Music volume. The soundtrack credits are at the bottom of this page.'],
  ['Sound effects', 'Volume for moves, captures and menus.'],
];
const TOUR_KEY = 'gamb1t-settings-tour';

export function SettingsBody() {
  const settings = useUI((s) => s.settings);
  const update = useUI((s) => s.updateSettings);
  const set = (p: Partial<typeof settings>) => {
    update(p);
    const s = { ...settings, ...p };
    setVolumes(s.sfx, s.music);
    runtime.pipeline?.setQuality(s.quality);
    if (runtime.pipeline) runtime.pipeline.inkEnabled = s.ink;
  };
  const box = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<number>(() => {
    try {
      return localStorage.getItem(TOUR_KEY) ? -1 : 0;
    } catch {
      return -1;
    }
  });
  const endTour = () => {
    setStep(-1);
    try {
      localStorage.setItem(TOUR_KEY, '1');
    } catch {
      /* private mode */
    }
  };
  useEffect(() => {
    const rows = [...(box.current?.querySelectorAll<HTMLElement>('.stat-row') ?? [])];
    rows.forEach((r) => r.classList.remove('tour-on'));
    if (step < 0) return;
    const label = SETTINGS_TOUR[step]?.[0];
    const row = rows.find((r) => r.textContent?.trim().startsWith(label));
    row?.classList.add('tour-on');
    row?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [step]);
  return (
    <div ref={box}>
      {step < 0 ? (
        <button className="btn small" style={{ marginBottom: 8 }} onClick={() => setStep(0)}>? Take the settings tour</button>
      ) : (
        <div className="tour-card">
          <div className="tour-head">
            <b>{SETTINGS_TOUR[step][0]}</b>
            <span className="muted">{step + 1} / {SETTINGS_TOUR.length}</span>
          </div>
          <div>{SETTINGS_TOUR[step][1]}</div>
          <div className="tour-btns">
            <button className="btn small" onClick={endTour}>Skip</button>
            {step > 0 && <button className="btn small" onClick={() => setStep(step - 1)}>Back</button>}
            <button className="btn small gold" onClick={() => (step + 1 < SETTINGS_TOUR.length ? setStep(step + 1) : endTour())}>{step + 1 < SETTINGS_TOUR.length ? 'Next' : 'Done'}</button>
          </div>
        </div>
      )}
      <div className="stat-row"><span>Graphics quality</span>
        <span>{(['low', 'medium', 'high'] as const).map((q) => <button key={q} className={`btn small ${settings.quality === q ? 'gold' : ''}`} onClick={() => set({ quality: q })}>{q}</button>)}</span>
      </div>
      <div className="stat-row"><span>Ink outlines</span><input type="checkbox" checked={settings.ink} onChange={(e) => set({ ink: e.target.checked })} /></div>
      <div className="stat-row"><span>Stream chat reactions</span><input type="checkbox" checked={settings.chat !== false} onChange={(e) => set({ chat: e.target.checked })} /></div>
      <div className="stat-row"><span>Story cutscenes</span>
        <span>{(['all', 'short', 'off'] as const).map((q) => <button key={q} className={`btn small ${settings.cutscenes === q ? 'gold' : ''}`} onClick={() => set({ cutscenes: q })}>{q}</button>)}</span>
      </div>
      <div className="stat-row"><span>Capture clashes</span>
        <span>{(['all', 'big', 'off'] as const).map((q) => <button key={q} className={`btn small ${settings.clashes === q ? 'gold' : ''}`} onClick={() => set({ clashes: q })}>{q}</button>)}</span>
      </div>
      <div className="stat-row"><span>Camera sensitivity</span><input type="range" min={0.3} max={2.5} step={0.1} value={settings.sensitivity} onChange={(e) => set({ sensitivity: +e.target.value })} /></div>
      <div className="stat-row"><span>Invert camera Y</span><input type="checkbox" checked={settings.invertY} onChange={(e) => set({ invertY: e.target.checked })} /></div>
      <div className="stat-row" data-tour="premoves"><span>Premoves <span className="muted" style={{ fontSize: 11 }}>(queue a move while the opponent thinks)</span></span><input type="checkbox" checked={settings.premoves !== false} onChange={(e) => set({ premoves: e.target.checked })} /></div>
      <div className="stat-row"><span>Move grades <span className="muted" style={{ fontSize: 11 }}>(Brilliant to Blunder, during battles)</span></span><input type="checkbox" checked={settings.moveGrades !== false} onChange={(e) => set({ moveGrades: e.target.checked })} /></div>
      <div className="stat-row"><span>Reduce motion <span className="muted" style={{ fontSize: 11 }}>(no shake, flashes or slow-motion)</span></span><input type="checkbox" checked={settings.reduceMotion} onChange={(e) => set({ reduceMotion: e.target.checked })} /></div>
      <div className="stat-row"><span>Music</span><input type="range" min={0} max={1} step={0.05} value={settings.music} onChange={(e) => set({ music: +e.target.value })} /></div>
      <div className="stat-row"><span>Sound effects</span><input type="range" min={0} max={1} step={0.05} value={settings.sfx} onChange={(e) => set({ sfx: +e.target.value })} /></div>
      <details className="music-credits">
        <summary>Music & credits</summary>
        <div className="muted" style={{ fontSize: 12, margin: '6px 0' }}>All music by {MUSIC_ARTIST}. {MUSIC_LICENSE}. 3D characters: Quaternius (CC0).</div>
        <div className="mc-list">
          {Object.values(TRACKS).map((t) => (
            <span key={t.file}>♪ "{t.title}"</span>
          ))}
        </div>
      </details>
      {useUI.getState().adv && useUI.getState().screen === 'world' && (
        <div className="stat-row"><span>Training ground (Passant's lessons)</span>
          <button className="btn small" onClick={() => { useUI.getState().set({ modal: null, modalStack: [] }); void startTraining(); }}>Replay training</button>
        </div>
      )}
    </div>
  );
}

function SavesModal({ adv, close }: { adv: AdventureState | null; close: () => void }) {
  const [saves, setSaves] = useState(listSaves());
  return (
    <div className="modal panel" style={{ width: 560 }}>
      <button className="btn small close" onClick={close}>✕</button>
      <h2>{adv ? 'Save & Quit' : 'Load Game'}</h2>
      {adv && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {['slot1', 'slot2', 'slot3'].map((s) => (
            <button key={s} className="btn" onClick={() => { saveGame(adv, s); setSaves(listSaves()); useUI.getState().toast('Game saved.', 'good'); }}>Save to {s}</button>
          ))}
          <button className="btn red" onClick={() => { saveGame(adv, 'auto'); quitToTitle(); }}>Save & quit to title</button>
        </div>
      )}
      {saves.length === 0 && <p className="muted">No saved games.</p>}
      {saves.map((m) => (
        <div key={m.slot} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 8, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <Portrait spec={HERO.portrait} size={40} />
          <div style={{ flex: 1, fontSize: 13 }}>
            <b>{m.slot}</b> — {m.region || 'The Realm'} · {m.shards}/6 shards · rated {m.rating}
            <div className="muted" style={{ fontSize: 11 }}>{new Date(m.date).toLocaleString()}</div>
          </div>
          <button className="btn small gold" onClick={() => { useUI.getState().set({ modal: null, modalStack: [] }); if (!continueGame(m.slot)) useUI.getState().toast('That save is from an older version.', 'bad'); }}>Load</button>
          <button className="btn small" onClick={() => { deleteSave(m.slot); setSaves(listSaves()); }}>✕</button>
        </div>
      ))}
    </div>
  );
}

export function useInterval(fn: () => void, ms: number) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const id = setInterval(() => ref.current(), ms);
    return () => clearInterval(id);
  }, [ms]);
}

// ---------------------------------------------------------------- collection (cosmetics)

/** How to earn a locked cosmetic, in one line. */
export function howToGet(c: Cosmetic) {
  if (c.event) return c.event;
  if (c.shop) return `Sold by ${c.shop}, a wandering lore merchant.`;
  if (c.arena) return c.id === 'board-alien' ? 'Beat the Witty Alien on his mothership.' : 'Win it in the Colosseum.';
  return `Reach ${c.rating} rating (any journey, Rated Match or event counts).`;
}

const SLOT_LABEL: Record<CosmeticSlot, string> = { board: 'Boards', pieces: 'Pieces', view: 'Board View', font: 'Fonts', outfit: 'Outfits' };

function Collection({ adv }: { adv: AdventureState }) {
  const equip = (slot: CosmeticSlot, id: string) => {
    const s = useUI.getState().adv!;
    s.cosmetics = { ...s.cosmetics, [slot]: id };
    equipCosmetic(slot, id);
    sfx('good');
    unlockTrophy('equip');
    refreshLook();
    useUI.getState().bump();
  };
  const peak = adv.peakRating ?? adv.rating;
  const wardrobe = loadWardrobe();
  return (
    <div className="scroll-col">
      <p className="muted" style={{ marginTop: 0 }}>
        Peak rating <b className="gold-text">{peak}</b>. Climb the ladder and win in the Colosseum to unlock more. Colosseum rank: <b>{adv.arenaRank ?? 0}/8</b>.
      </p>
      {(Object.keys(SLOT_LABEL) as CosmeticSlot[]).map((slot) => (
        <div key={slot}>
          <h3 className="sec">{SLOT_LABEL[slot]}</h3>
          <div className="cos-grid">
            {COSMETICS.filter((c) => c.slot === slot).map((c) => {
              const open = isUnlocked(c, peak, adv.rewards ?? []) || owns(wardrobe, c);
              const on = adv.cosmetics?.[slot] === c.id;
              return (
                <button key={c.id} className={`cos-card ${on ? 'on' : ''}`} disabled={!open} onClick={() => open && !on && equip(slot, c.id)}>
                  <div className="cos-swatch" style={{ background: `linear-gradient(135deg, ${c.swatch[0]} 50%, ${c.swatch[1]} 50%)` }}>{!open && <span>🔒</span>}</div>
                  <div className="cos-name">{c.name} {on && <span className="tag">equipped</span>}</div>
                  <div className="cos-desc">{open ? c.desc : howToGet(c)}</div>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- quests

const GROUP_LABEL: Record<Quest['group'], string> = { Main: 'Dethrone the Seven', Passant: "Passant's Story", Side: 'Side Quests' };

function QuestsView({ adv }: { adv: AdventureState }) {
  const quests = computeQuests(adv);
  const [open, setOpen] = useState<string | null>(adv.tracked ?? quests.find((q) => !q.done)?.id ?? null);
  const track = (id: string) => {
    const s = useUI.getState().adv!;
    s.tracked = s.tracked === id ? undefined : id;
    sfx('click');
    useUI.getState().bump();
  };
  const done = quests.filter((q) => q.done).length;
  return (
    <div className="quests">
      <div className="q-list scroll-col">
        <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>{done}/{quests.length} quests complete</div>
        {(['Main', 'Passant', 'Side'] as const).map((g) => (
          <div key={g}>
            <h3 className="sec">{GROUP_LABEL[g]}</h3>
            {quests.filter((q) => q.group === g).map((q) => (
              <button key={q.id} className={`q-row ${open === q.id ? 'open' : ''} ${q.done ? 'done' : ''}`} onClick={() => setOpen(q.id)}>
                <span className="q-icon" style={{ color: q.color }}>{q.icon}</span>
                <span className="q-title">{q.title}</span>
                {adv.tracked === q.id && <span className="tag">tracked</span>}
                <span className="q-prog">{q.done ? '✓' : `${q.progress[0]}/${q.progress[1]}`}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="q-detail">
        {(() => {
          const q = quests.find((x) => x.id === open);
          if (!q) return <div className="muted">Choose a quest.</div>;
          return (
            <>
              <div className="q-dicon" style={{ color: q.color }}>{q.icon}</div>
              <h2 style={{ color: q.color, marginTop: 0 }}>{q.title}</h2>
              <p style={{ marginTop: 0 }}>{q.hook}</p>
              <div className="bar" style={{ height: 8, marginBottom: 12 }}>
                <div className="bar-fill" style={{ width: `${Math.min(1, q.progress[0] / Math.max(1, q.progress[1])) * 100}%`, background: q.color }} />
              </div>
              {q.steps && (
                <ul className={`q-steps ${['secrets', 'echoes', 'peddlers', 'trials', 'colosseum', 'wanderers', 'alien'].includes(q.id) ? 'collect' : ''}`}>
                  {q.steps.map((st, i) => (
                    <li key={i} className={st.done ? 'done' : ''}>{st.done ? '✓' : '○'} {st.text}</li>
                  ))}
                </ul>
              )}
              {q.bio && <p className="muted" style={{ fontStyle: 'italic', fontSize: 13 }}>{q.bio}</p>}
              {!q.done && q.target && (
                <button className={`btn ${adv.tracked === q.id ? '' : 'gold'}`} onClick={() => track(q.id)}>
                  {adv.tracked === q.id ? 'Stop tracking' : `Track: ${q.target.label}`}
                </button>
              )}
            </>
          );
        })()}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- trophies

function TrophyRoom({ close }: { close: () => void }) {
  const have = new Set(earnedTrophies());
  const groups = [...new Set(TROPHIES.map((t) => t.group))];
  const all = have.size >= TROPHIES.length;
  return (
    <div className="modal panel trophy-room" style={{ width: 980, maxWidth: '96vw' }}>
      <button className="btn small close" onClick={close}>✕</button>
      <div className="tr-head">
        <div className="tr-cup">🏆</div>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0 }}>Trophy Room</h2>
          <div className="muted" style={{ fontSize: 13 }}>Earned across every journey on this device. Some hide on the title screen itself.</div>
          <div className="tr-bar">
            <div style={{ width: `${have.size}%` }} />
            <span>
              {have.size} / {TROPHIES.length}
            </span>
          </div>
        </div>
      </div>
      {all ? (
        <button className="btn gold big tr-claim" onClick={() => void playGrandFinale()}>
          👑 Claim the Crown of a Hundred
        </button>
      ) : (
        <div className="tr-goal">Earn all 100 to unlock the grand finale of Chapter 1.</div>
      )}
      <div className="scroll-col" style={{ maxHeight: '58vh' }}>
        {groups.map((g) => {
          const list = TROPHIES.filter((t) => t.group === g);
          return (
            <div key={g}>
              <h3 className="sec">
                {g} <span className="muted">{list.filter((t) => have.has(t.id)).length}/{list.length}</span>
              </h3>
              <div className="tr-grid">
                {list.map((t) => {
                  const got = have.has(t.id);
                  return (
                    <div key={t.id} className={`tr-card ${got ? 'got' : ''}`} title={got || !t.secret ? t.desc : 'A secret trophy'}>
                      <div className="tr-icon">{got ? t.icon : t.secret ? '?' : t.icon}</div>
                      <div>
                        <div className="tr-name">{got || !t.secret ? t.name : '???'}</div>
                        <div className="tr-desc">{got || !t.secret ? t.desc : 'Secret. Keep exploring.'}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SpecialEvents({ close }: { close: () => void }) {
  const [evId] = useState(SPECIAL_EVENTS[0].id);
  const ev = EVENT_BY_ID[evId];
  const [side, setSide] = useState(ev.sides[0].id);
  const [level, setLevel] = useState('club');
  const past = loadProfile().events.filter((e) => e.id === ev.id);
  const [ongoing, setOngoing] = useState(() => loadMatch());
  const fmtScore = (n: number) => (n % 1 ? `${Math.floor(n) || ''}½` : `${n}`);
  return (
    <div className="modal panel events" style={{ width: 760 }}>
      <button className="btn small close" onClick={close}>✕</button>
      <h2 style={{ marginTop: 0 }}>Special Events</h2>
      <div className="muted" style={{ marginBottom: 12 }}>Go back in time and play the moments the chess world talked about. Results move your Crown Points.</div>
      <div className="ev-card">
        <div className="ev-head">
          <div>
            <div className="ev-tag">SPECIAL EVENT · 1</div>
            <div className="ev-title">{ev.title}</div>
            <div className="ev-sub">{ev.subtitle}</div>
          </div>
          <div className="ev-when">
            <div>{ev.when}</div>
            <div className="muted">{ev.where}</div>
          </div>
        </div>
        <p style={{ fontSize: 13, lineHeight: 1.5 }}>{ev.blurb}</p>
        <div className="ev-facts">{ev.facts.map((f) => <span key={f}>{f}</span>)}</div>
        <div className="ev-label">Choose your side</div>
        <div className="ev-sides">
          {ev.sides.map((x) => (
            <button key={x.id} className={`ev-side ${side === x.id ? 'on' : ''}`} style={{ borderColor: side === x.id ? x.color : undefined }} onClick={() => setSide(x.id)}>
              <Portrait spec={x.spec} size={64} expr="determined" />
              <div style={{ textAlign: 'left' }}>
                <b>{x.name}</b>
                <div className="muted" style={{ fontSize: 12 }}>{x.role}</div>
              </div>
            </button>
          ))}
        </div>
        <div className="ev-label">Opponent strength</div>
        <div className="ev-levels">
          {EVENT_LEVELS.map((l) => (
            <button key={l.id} className={`btn small ${level === l.id ? 'gold' : ''}`} onClick={() => setLevel(l.id)}>
              {l.name} · {l.rating}
            </button>
          ))}
        </div>
        {ongoing && ongoing.event === ev.id && (
          <div className="ev-ongoing" style={{ margin: '6px 0 12px', padding: '10px 12px', border: '1px solid #ffd16666', borderRadius: 10, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>
              <b>Match in progress</b> as {ev.sides.find((x) => x.id === ongoing.side)?.name} · {fmtScore(ongoing.me)}–{fmtScore(ongoing.opp)} · next: {GENEVA_ROUNDS[ongoing.round]?.game}
            </span>
            <button className="btn gold small" onClick={() => { unlockAudio(); startSpecialEvent(ev.id, ongoing.side, ongoing.level, true); }}>▶ Continue</button>
            <button className="btn small" onClick={() => { saveMatch(null); setOngoing(null); }}>Abandon</button>
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 14 }}>
          <button className="btn gold big" onClick={() => { unlockAudio(); startSpecialEvent(ev.id, side, level); }}>
            ▶ {ongoing && ongoing.event === ev.id ? 'New match' : 'Start the match'}
          </button>
          <span className="muted" style={{ fontSize: 12 }}>Three games (Rapid 10+5), Armageddon if tied · no techniques or relics</span>
        </div>
        <div className="ev-stakes" style={{ marginTop: 10, fontSize: 12.5 }}>
          <b style={{ letterSpacing: 1 }}>STAKES</b>{' '}
          {['board-geneva', side === 'gukesh' ? 'outfit-defender' : 'outfit-challenger', 'pieces-geneva'].map((id) => {
            const c = COSMETICS.find((x) => x.id === id)!;
            const got = owns(loadWardrobe(), c);
            return (
              <span key={id} className="chip" style={{ marginRight: 6, opacity: got ? 1 : 0.85 }} title={c.event}>
                {got ? '✓ ' : '🔒 '}{c.name} <span className="muted">· {c.event?.replace(' in Special Events', '')}</span>
              </span>
            );
          })}
        </div>
        {past.length > 0 && (
          <div className="ev-past">
            Your results:{' '}
            {past.slice(-8).map((p, i) => (
              <span key={i} className={`ev-res ${p.result}`}>{p.result === 'win' ? 'W' : p.result === 'draw' ? '½' : 'L'}</span>
            ))}
          </div>
        )}
      </div>
      <div className="sl-chapter locked" style={{ marginTop: 10 }}>
        <div className="muted" style={{ fontSize: 12.5 }}>More special events are on the way.</div>
      </div>
    </div>
  );
}

const SLOT_ORDER: CosmeticSlot[] = ['outfit', 'board', 'pieces', 'view', 'font'];
const SLOT_TITLE: Record<CosmeticSlot, string> = { outfit: "Gotham's outfits", board: 'Boards', pieces: 'Piece sets', view: 'Board view', font: 'Fonts' };

/** The title screen's Items page: every skin and relic, what you own, and how to get the rest. */
function ItemsPage({ close }: { close: () => void }) {
  const [tab, setTab] = useState<'skins' | 'relics'>('skins');
  const [w, setW] = useState(() => loadWardrobe());
  const [newIds] = useState(() => loadWardrobe().fresh);
  useEffect(() => () => markSeen(newIds), [newIds]);
  const look = { ...DEFAULT_LOOK, ...w.equipped };
  const owned = COSMETICS.filter((c) => owns(w, c)).length;
  const journey = loadGame('auto');
  const found = new Set(journey?.relics ?? []);
  const equip = (c: Cosmetic) => {
    equipCosmetic(c.slot, c.id);
    sfx('good');
    unlockTrophy('equip');
    setW(loadWardrobe());
  };
  return (
    <div className="modal panel items-page" style={{ width: 900 }}>
      <button className="btn small close" onClick={close}>✕</button>
      <h2 style={{ marginTop: 0 }}>Items</h2>
      <div className="muted" style={{ marginBottom: 10 }}>
        Skins are yours across every journey, Rated Match and special event. You own <b className="gold-text">{owned}</b> of {COSMETICS.length}. Your best rating so far: <b>{w.peak || loadProfile().peak}</b>.
      </div>
      <div className="tabs" style={{ marginBottom: 12 }}>
        <button className={`btn small ${tab === 'skins' ? 'gold' : ''}`} onClick={() => setTab('skins')}>🎨 Skins</button>
        <button className={`btn small ${tab === 'relics' ? 'gold' : ''}`} onClick={() => setTab('relics')}>💎 Relics ({RELICS.length})</button>
      </div>
      {tab === 'skins' &&
        SLOT_ORDER.map((slot) => (
          <div key={slot}>
            <h3 className="sec">{SLOT_TITLE[slot]}</h3>
            <div className="cos-grid">
              {COSMETICS.filter((c) => c.slot === slot).map((c) => {
                const mine = owns(w, c);
                const on = look[slot] === c.id;
                return (
                  <button key={c.id} className={`cos-card ${on ? 'on' : ''} ${mine ? '' : 'locked'}`} disabled={!mine} onClick={() => mine && !on && equip(c)}>
                    <div className="cos-swatch" style={{ background: `linear-gradient(135deg, ${c.swatch[0]} 50%, ${c.swatch[1]} 50%)` }}>{!mine && <span>🔒</span>}</div>
                    <div className="cos-name">
                      {c.name} {on && <span className="tag">equipped</span>} {newIds.includes(c.id) && <span className="tag new">NEW</span>}
                    </div>
                    <div className="cos-desc">{mine ? c.desc : howToGet(c)}</div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      {tab === 'relics' && (
        <>
          <div className="muted" style={{ fontSize: 12.5, marginBottom: 8 }}>
            Relics belong to a journey: each new journey finds them again. {journey ? <>Your current journey holds <b className="gold-text">{found.size}</b>.</> : 'Start a journey to begin collecting.'}
          </div>
          <div className="relic-cat">
            {RELICS.map((r) => (
              <div key={r.id} className={`rc ${found.has(r.id) ? 'have' : ''}`} style={{ borderColor: found.has(r.id) ? r.color : undefined }}>
                <b style={{ color: r.color }}>{r.name}</b> {found.has(r.id) && <span className="tag">in your journey</span>}
                <div style={{ fontSize: 12 }}>{r.effectText}</div>
                <div className="muted" style={{ fontSize: 11.5 }}>{r.id === 'gotham_rook' ? "Gotham's own: every journey starts with it." : r.crown ? "Taken from a fallen legend's crown." : 'Found in chests, Trials of the Knight, from wandering legends, in the Colosseum or for returning Lost Pawns.'}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function RatedMatch({ close }: { close: () => void }) {
  const p = loadProfile();
  const [seed, setSeed] = useState(() => Date.now() % 1000003);
  const [control, setControl] = useState<FormatId>('blitz');
  const [color, setColor] = useState<'w' | 'b' | 'r'>('r');
  const opp = matchOpponent(p.rating, seed);
  const recentMatches = (p.recent ?? []).filter((g) => g.category === 'match').slice(-10);
  const rec = p.byCategory.match;
  const exp = Math.round(eloExpected(p.rating, opp.rating) * 100);
  const play = () => {
    unlockAudio();
    void startRatedMatch(control, color === 'r' ? (seed % 2 ? 'w' : 'b') : color, opp);
  };
  return (
    <div className="modal panel events" style={{ width: 700 }}>
      <button className="btn small close" onClick={close}>✕</button>
      <h2 style={{ marginTop: 0 }}>Rated Match</h2>
      <div className="muted" style={{ marginBottom: 12 }}>A quick game of pure chess against someone near your Crown Points. Win to climb.</div>
      <div className="ev-card">
        <div className="rm-vs">
          <div className="rm-side">
            <Portrait spec={HERO.portrait} size={72} expr="determined" />
            <b>GothamChess</b>
            <span className="gold-text">{p.rating}</span>
          </div>
          <div className="rm-mid">
            <div className="rm-v">VS</div>
            <div className="muted" style={{ fontSize: 11.5 }}>your winning chance ≈ {exp}%</div>
          </div>
          <div className="rm-side">
            <Portrait spec={npcSpec(hashString(opp.name))} size={72} expr="smirk" />
            <b>{opp.name}</b>
            <span>{opp.rating} · <span className="muted">{opp.styleName}</span></span>
          </div>
        </div>
        <div style={{ textAlign: 'center', marginTop: 6 }}>
          <button className="btn small ghost" onClick={() => setSeed((x) => (x * 7919 + 13) % 1000003)}>⟳ Find another opponent</button>
        </div>
        <div className="ev-label">Time control</div>
        <div className="ev-levels">
          {MATCH_CONTROLS.map((c) => (
            <button key={c.id} className={`btn small ${control === c.id ? 'gold' : ''}`} title={c.note} onClick={() => setControl(c.id)}>{c.name}</button>
          ))}
        </div>
        <div className="ev-label">Your colour</div>
        <div className="ev-levels">
          {([['w', '♔ White'], ['b', '♚ Black'], ['r', '🎲 Random']] as const).map(([id, name]) => (
            <button key={id} className={`btn small ${color === id ? 'gold' : ''}`} onClick={() => setColor(id)}>{name}</button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 14 }}>
          <button className="btn gold big" onClick={play}>▶ Play rated</button>
          <span className="muted" style={{ fontSize: 12 }}>No techniques or relics · your journey is not touched</span>
        </div>
        {rec && (
          <div className="ev-past">
            Rated matches {rec.w}W · {rec.l}L · {rec.d}D{' '}
            {recentMatches.map((g, i) => (
              <span key={i} className={`ev-res ${g.result}`} title={`${g.opponent} · ${g.delta >= 0 ? '+' : ''}${g.delta}`}>{g.result === 'win' ? 'W' : g.result === 'draw' ? '½' : 'L'}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ProfilePage({ close }: { close: () => void }) {
  const p = loadProfile();
  const adv = loadGame('auto');
  const story = storyProgress(adv);
  const hardest = hardestCampaign(p);
  const games = p.record.w + p.record.l + p.record.d;
  const pct = games ? Math.round(((p.record.w + p.record.d / 2) / games) * 100) : 0;
  const hist = p.history.slice(-60);
  const lo = Math.min(...hist.map((h) => h.r)) - 20;
  const hi = Math.max(...hist.map((h) => h.r)) + 20;
  const pts = hist.map((h, i) => `${(i / Math.max(1, hist.length - 1)) * 300},${70 - ((h.r - lo) / Math.max(1, hi - lo)) * 64}`).join(' ');
  const cats: [GameCategory, string][] = [['guard', 'Throne guards'], ['boss', 'Bosses'], ['witty', 'Witty Alien'], ['elite', 'Warriors'], ['duel', 'Rival duels'], ['event', 'Special events'], ['match', 'Rated matches']];
  return (
    <div className="modal panel profile" style={{ width: 760 }}>
      <button className="btn small close" onClick={close}>✕</button>
      <div className="pf-head">
        <Portrait spec={HERO.portrait} size={84} expr="smirk" />
        <div style={{ flex: 1 }}>
          <div className="pf-name">GothamChess</div>
          <div className="pf-title">{ratingTitle(p.rating)}</div>
          <div className="muted" style={{ fontSize: 12 }}>The goal of GAMB1T: climb your Crown Points. Everyone starts at 1000; every rated game, journey and event counts.</div>
        </div>
        <div className="pf-rating">
          <b>{p.rating}</b>
          <span>Crown Points · peak {p.peak}</span>
        </div>
      </div>
      {hist.length > 1 && (
        <div className="pf-graph-wrap">
          <svg className="pf-graph" viewBox="0 0 300 74" preserveAspectRatio="none">
            <polyline points={pts} fill="none" stroke="#ffd166" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          <span className="pf-gl hi">{hi - 20}</span>
          <span className="pf-gl lo">{lo + 20}</span>
          <span className="pf-gl n">last {hist.length - 1} games</span>
        </div>
      )}
      <div className="pf-grid">
        <div className="pf-box">
          <div className="pf-k">Record</div>
          <div className="pf-v">{p.record.w}W · {p.record.l}L · {p.record.d}D</div>
          <div className="muted">{games} rated games · {pct}% score</div>
          {p.bestWin && <div className="muted" style={{ fontSize: 12 }}>Best win: <b className="gold-text">{p.bestWin.opponent}</b> · Longest win streak: <b>{p.streak?.best ?? 0}</b></div>}
          {p.moves && p.moves.total > 0 && (
            <div className="muted" style={{ fontSize: 12 }}>
              Accuracy <b className="gold-text">{accuracy(p) ?? '–'}{accuracy(p) !== null ? '%' : ''}</b> · <span className="mq-brilliant">!! {p.moves.brilliant}</span> · <span className="mq-blunder">?? {p.moves.blunder}</span>
            </div>
          )}
          <div className="pf-cats">
            {cats.map(([id, name]) => {
              const c = p.byCategory[id];
              return c ? <div key={id}><span>{name}</span><b>{c.w}-{c.l}-{c.d}</b></div> : null;
            })}
          </div>
        </div>
        <div className="pf-box">
          <div className="pf-k">Story</div>
          <div className="pf-v">Chapter 1 · {story.pct}%</div>
          <div className="muted">Chapters completed: {story.chaptersDone} / 1 · Chapter 2 coming soon</div>
          <div className="muted">Endings seen: {seenEndings().length} / 6</div>
        </div>
        <div className="pf-box">
          <div className="pf-k">Campaigns</div>
          <div className="pf-v">{p.campaigns.length} finished</div>
          <div className="muted">Hardest difficulty beaten: <b className="gold-text">{hardest ? hardest.name : 'none yet'}</b></div>
          {p.campaigns.slice(-3).map((c, i) => <div key={i} className="muted" style={{ fontSize: 11.5 }}>{c.difficulty} · {c.ending}</div>)}
        </div>
        <div className="pf-box">
          <div className="pf-k">Recent games</div>
          {(p.recent ?? []).length === 0 && <div className="muted">No rated games yet.</div>}
          <div className="pf-recent">
            {(p.recent ?? []).slice(-8).reverse().map((g, i) => (
              <div key={i}>
                <span className={`ev-res ${g.result}`}>{g.result === 'win' ? 'W' : g.result === 'draw' ? '½' : 'L'}</span>
                <span>{CATEGORY_LABEL[g.category] ?? g.category}</span>
                <span className="muted">vs {g.opponent}</span>
                <b style={{ color: g.delta >= 0 ? '#52d18a' : '#ff5d73' }}>{g.delta >= 0 ? '+' : ''}{g.delta}</b>
              </div>
            ))}
          </div>
        </div>
        <div className="pf-box">
          <div className="pf-k">Backup</div>
          <div className="muted" style={{ fontSize: 12 }}>There is no server yet: your profile, trophies and endings live in this browser. Copy a backup code to move them to another device or browser.</div>
          <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            <button className="btn small" onClick={() => { const c = exportBackup(); navigator.clipboard?.writeText(c).then(() => useUI.getState().toast('Backup code copied.', 'good'), () => prompt('Your backup code:', c)); }}>Copy backup code</button>
            <button className="btn small" onClick={() => { const blob = new Blob([exportBackup()], { type: 'text/plain' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'gamb1t-backup.txt'; a.click(); }}>Download</button>
            <button className="btn small" onClick={() => { const c = prompt('Paste a GAMB1T backup code:'); if (!c) return; if (importBackup(c)) { useUI.getState().toast('Backup restored.', 'good'); close(); } else useUI.getState().toast('That is not a valid backup code.', 'bad'); }}>Restore…</button>
          </div>
        </div>
        <div className="pf-box">
          <div className="pf-k">Achievements</div>
          <div className="pf-v">{earnedTrophies().length} / 100 trophies</div>
          <div className="muted">Special events played: {p.events.length} ({p.events.filter((e) => e.result === 'win').length} won)</div>
          {adv && <div className="muted">This journey: rated {adv.rating} · {adv.secrets?.length ?? 0} secrets · {adv.lostPawns?.length ?? 0}/40 Lost Pawns · {adv.relics.length} relics</div>}
        </div>
      </div>
    </div>
  );
}

/** Chapter 1 milestones, read from the autosave (or nothing yet). */
export function storyProgress(adv: AdventureState | null) {
  const thrones: [string, string][] = [
    ['nakamora', 'The Blitz Shogun'], ['tahl', 'The Magician of Riga'], ['fyscher', 'The Prodigy'], ['kasparoth', 'The Beast of Baku'],
    ['karpoff', 'The Boa'], ['anandar', 'The Tiger of Madras'], ['mugnus', 'The Last Throne'],
  ];
  const ended = seenEndings().length > 0 || !!adv?.wittyFate;
  const steps: { name: string; sub: string; done: boolean }[] = [
    { name: 'Prologue', sub: 'Ashes of the Academy', done: !!adv && (adv.training ?? -1) < 0 },
    ...thrones.map(([id, sub]) => ({ name: LEGEND_BY_ID[id].name, sub, done: !!adv?.bosses[id] })),
    { name: 'Close Encounters', sub: 'Three sightings of the Witty Alien', done: (adv?.alien ?? 0) >= 3 || !!adv?.twist },
    { name: 'The Voice from the Sky', sub: 'Who really shattered the Crown', done: !!adv?.twist },
    { name: 'Finale', sub: 'One of six endings', done: ended },
  ];
  const done = steps.filter((x) => x.done).length;
  return { steps, done, pct: Math.round((done / steps.length) * 100), chaptersDone: ended ? 1 : 0 };
}

function StoryLog({ close }: { close: () => void }) {
  const adv = loadGame('auto');
  const p = storyProgress(adv);
  return (
    <div className="modal panel story-log" style={{ width: 640 }}>
      <button className="btn small close" onClick={close}>✕</button>
      <h2 style={{ marginTop: 0 }}>Story Log</h2>
      <div className="muted" style={{ marginBottom: 12 }}>
        Chapters completed: <b className="gold-text">{p.chaptersDone} / 1</b> · Chapter 2 is coming soon.
      </div>
      <div className="sl-chapter">
        <div className="sl-head">
          <span className="sl-num">1</span>
          <div style={{ flex: 1 }}>
            <div className="sl-title">Chapter 1 · {CHAPTERS[0].title}</div>
            <div className="sl-bar"><div style={{ width: `${p.pct}%` }} /></div>
          </div>
          <b className="sl-pct">{p.pct}%</b>
        </div>
        <div className="sl-steps">
          {p.steps.map((st) => (
            <div key={st.name} className={`sl-step ${st.done ? 'done' : ''}`}>
              <span className="sl-dot">{st.done ? '✓' : '·'}</span>
              <b>{st.name}</b> <span className="muted">{st.sub}</span>
            </div>
          ))}
        </div>
        <p className="sl-summary">{CHAPTERS[0].summary}</p>
        {!adv && <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Start a New Journey to begin Chapter 1.</div>}
      </div>
      <div className="sl-chapter locked">
        <div className="sl-head">
          <span className="sl-num">2</span>
          <div style={{ flex: 1 }}>
            <div className="sl-title">Chapter 2 · {CHAPTERS[1].title}</div>
            <div className="muted" style={{ fontSize: 12 }}>Coming soon.</div>
          </div>
          <span className="sl-lock">🔒</span>
        </div>
        <p className="sl-summary">{CHAPTERS[1].summary}</p>
        <button
          className="btn gold"
          onClick={() => {
            close();
            unlockAudio();
            playCutscene(chapter2TeaserCutscene({ name: HERO.short, portrait: HERO.portrait, color: HERO.color }));
          }}
        >
          ▶ Watch the Chapter 2 sneak peek
        </button>
      </div>
    </div>
  );
}

function PartOneComplete({ close }: { close: () => void }) {
  return (
    <div className="modal panel part1" style={{ width: 600, textAlign: 'center' }}>
      <div className="p1-k">CHAPTER 1</div>
      <h1 className="p1-title">COMPLETE</h1>
      <p style={{ lineHeight: 1.6 }}>
        One hundred trophies. Seven thrones, one alien, a planet of checkers, and every secret of the Sixty-Four. You did all of it.
      </p>
      <div className="p1-soon">Chapter 2 is coming soon.</div>
      <p className="muted" style={{ fontSize: 13 }}>
        Want to help build it? GAMB1T is open source:{' '}
        <a href="https://github.com/yohaann196/gamb1t" target="_blank" rel="noreferrer">
          github.com/yohaann196/gamb1t
        </a>
      </p>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
        <button className="btn big" onClick={close}>
          Back
        </button>
        <button className="btn gold big" onClick={() => restartJourney()}>
          ↺ Restart
        </button>
      </div>
    </div>
  );
}
