import type { BattleInfo, GameState, PieceType } from '../core/types';
import {
  applyBattle, armyAt, atWar, autoResolve, BattleOutcome, checkVictory, clamp, commandMove, createGame, DIFFICULTIES, effects, endPlayerTurn, faction,
  hasPerk, income, log, newId, NewGameOptions, pathTo, player, reachable, regionAt, relation, updateFog, updateRating, withRng,
} from '../core/game';
import { runAiTurns } from '../ai/strategic';
import { ui, useUI } from '../ui/store';
import { runtime } from './runtime';
import { WorldStage } from '../render/worldStage';
import { BattleStage } from '../render/battleStage';
import { BattleSession, type MomentEvent, type SessionAids, type SessionResult } from '../chess/battleSession';
import { LEGEND_BY_ID, type Legend } from '../data/legends';
import { RELIC_BY_ID } from '../data/relics';
import { loadGame, saveGame } from '../core/save';
import type { CutsceneScript } from '../cutscene/types';
import {
  battleEndCutscene, battleStartCutscene, conquestCutscene, endingCutscene, momentCutscene, prologueCutscene, relicCutscene, rivalDefeatedCutscene,
  rivalIntroCutscene, type Actor,
} from '../cutscene/scripts';
import { npcSpec } from '../cutscene/portrait/portrait';
import { TERRAIN_RULES } from '../chess/setup';
import { EVENT_BY_ID, rollEvents, type EventOutcome } from '../narrative/events';
import { loadPuzzles, pickPuzzle, studyPuzzle, type Puzzle } from '../puzzles/puzzles';
import { PuzzleSession } from '../puzzles/puzzleSession';
import { addXp, PIECE_NAMES, trainType, typeRanks } from '../army/troops';
import { playMusic, sfx } from '../audio/audio';
import { hexDistance } from '../world/hex';
import { hashString, Rng } from '../core/rng';
import { engine } from '../chess/engine';

// ---------------------------------------------------------------- module state

let world: WorldStage | null = null;
let labelRoot: HTMLElement | null = null;
export let battle: { session: BattleSession; stage: BattleStage; info: BattleInfo; outcome?: { result: SessionResult; applied?: ReturnType<typeof applyBattle> } } | null = null;
export let puzzle: { session: PuzzleSession; stage: BattleStage; title: string; subtitle: string; onDone: (solved: boolean) => void; reward?: string } | null = null;
let cutsceneResolve: (() => void) | null = null;

export function getWorld() {
  return world;
}

const G = () => ui().game!;
const bump = () => ui().bump();

export function setLabelRoot(el: HTMLElement) {
  labelRoot = el;
}

// ---------------------------------------------------------------- actors

export function legendActor(l: Legend): Actor {
  return { name: l.name, portrait: l.portrait, color: l.color, lines: l.lines };
}

export function playerActor(s: GameState): Actor {
  return legendActor(LEGEND_BY_ID[player(s).legendId]);
}

function foeActor(s: GameState, b: BattleInfo): Actor {
  if (b.opponentLegend) return legendActor(LEGEND_BY_ID[b.opponentLegend]);
  return { name: b.opponentName.split(',')[0], portrait: npcSpec(hashString(b.opponentName)), color: '#9ca3af' };
}

// ---------------------------------------------------------------- cutscenes

export function playCutscene(script: CutsceneScript): Promise<void> {
  const mode = ui().settings.cutscenes;
  if (mode === 'off') return Promise.resolve();
  return new Promise((resolve) => {
    cutsceneResolve = resolve;
    ui().set({ cutscene: script });
    runtime.inputBlocked = true;
  });
}

export function endCutscene() {
  ui().set({ cutscene: null });
  runtime.inputBlocked = false;
  const r = cutsceneResolve;
  cutsceneResolve = null;
  if (battle) battle.stage.stopCinematic();
  r?.();
}

export function cutsceneBoardShot(mode: 'orbit' | 'dolly' | 'low' | 'top', focus: string | undefined, dur: number) {
  if (battle) battle.stage.playCinematic(mode, focus, dur);
}

// ---------------------------------------------------------------- lifecycle

export async function startNewGame(opt: NewGameOptions) {
  ui().set({ busy: 'Forging the realm...' });
  await new Promise((r) => setTimeout(r, 30));
  const s = createGame(opt);
  ui().set({ game: s, busy: null });
  loadPuzzles();
  saveGame(s, 'auto');
  enterWorld();
  await playCutscene(prologueCutscene(LEGEND_BY_ID[opt.legendId]));
  rollEvents(s);
  bump();
  processPending();
}

export function continueGame(slot = 'auto'): boolean {
  const s = loadGame(slot);
  if (!s) return false;
  ui().set({ game: s });
  loadPuzzles();
  enterWorld();
  processPending();
  return true;
}

let worldGame: GameState | null = null;

export function enterWorld() {
  const s = G();
  if (!labelRoot) labelRoot = document.body;
  if (battle && runtime.stage === battle.stage) battle.stage.dispose();
  if (puzzle && runtime.stage === puzzle.stage) puzzle.stage.dispose();
  if (runtime.stage && runtime.stage !== world && runtime.stage !== battle?.stage && runtime.stage !== puzzle?.stage) runtime.stage.dispose?.();
  if (world && worldGame === s) {
    runtime.setStage(world);
    world.sync(s);
    ui().set({ screen: 'world', selectedArmy: null, selectedTile: null });
    playMusic('world');
    refreshOverlays();
    return;
  }
  if (world) world.dispose();
  worldGame = s;
  world = new WorldStage(
    s,
    {
      onTileClick: (t, b) => onTileClick(t, b),
      onTileHover: (t) => {
        if (ui().hoverTile !== t) ui().set({ hoverTile: t });
        const sel = ui().selectedArmy;
        if (!world) return;
        const a = sel ? s.armies.find((x) => x.id === sel && x.faction === s.playerId) : null;
        if (a && t !== null && t !== a.tile && a.moves > 0) {
          const at = s.map.tiles[a.tile];
          const tt = s.map.tiles[t];
          const path = hexDistance(at.col, at.row, tt.col, tt.row) <= a.moves + 1 ? pathTo(s, a, t, a.moves + 3) : null;
          world.setPath(path && path.length <= 12 ? [a.tile, ...path] : []);
        } else world.setPath([]);
      },
      onHeroNear: (poi) => ui().set({ walk: { ...ui().walk, nearPoi: poi } }),
      onHeroMoved: (tile) => {
        s.hero.tile = tile;
        s.hero.stamina = Math.max(0, s.hero.stamina - 1);
        updateFog(s);
        world!.sync(s);
        ui().set({ walk: { ...ui().walk, steps: s.hero.stamina } });
      },
    },
    labelRoot,
  );
  runtime.setStage(world);
  ui().set({ screen: 'world', selectedArmy: null, selectedTile: null });
  playMusic('world');
  refreshOverlays();
}

export function syncWorld() {
  if (world) world.sync(G());
  refreshOverlays();
  bump();
}

export function quitToTitle() {
  if (world) {
    world.dispose();
    world = null;
    worldGame = null;
  }
  battle = null;
  puzzle = null;
  ui().set({ screen: 'title', game: null, modal: null, modalStack: [], walk: { active: false, steps: 0, nearPoi: null } });
  runtime.setStage(null);
}

// ---------------------------------------------------------------- world interaction

export function refreshOverlays() {
  if (!world) return;
  const s = G();
  const sel = ui().selectedArmy;
  const a = sel ? s.armies.find((x) => x.id === sel) : null;
  if (a && a.faction === s.playerId) {
    const reach = reachable(s, a);
    const attack: number[] = [];
    // attackable: hostile castles / armies adjacent to reachable tiles or current tile
    const cand = new Set<number>([a.tile, ...reach.keys()]);
    for (const r of s.regions) {
      if (r.owner === s.playerId || !atWar(s, s.playerId, r.owner) || !s.explored[r.center]) continue;
      const c = s.map.tiles[r.center];
      for (const t of cand) {
        const tt = s.map.tiles[t];
        if (hexDistance(tt.col, tt.row, c.col, c.row) === 1 && (a.moves >= 1 || t === a.tile)) {
          attack.push(r.center);
          break;
        }
      }
    }
    for (const o of s.armies) {
      if (o.faction === s.playerId || !atWar(s, s.playerId, o.faction) || !s.explored[o.tile]) continue;
      const c = s.map.tiles[o.tile];
      for (const t of cand) {
        const tt = s.map.tiles[t];
        if (hexDistance(tt.col, tt.row, c.col, c.row) === 1) {
          attack.push(o.tile);
          break;
        }
      }
    }
    world.setReachable(a.moves > 0 ? [...reach.keys()] : [], a.moves > 0 || true ? attack : []);
    world.setSelection(a.tile);
  } else {
    world.setReachable([], []);
    world.setSelection(ui().selectedTile);
  }
}

function onTileClick(tile: number, button: number) {
  const s = G();
  if (ui().modal || ui().cutscene) return;
  sfx('click');
  const selId = ui().selectedArmy;
  const sel = selId ? s.armies.find((a) => a.id === selId) : null;
  const clickedArmy = armyAt(s, tile);

  // Right click or click on target with a selected army = command
  if (sel && sel.faction === s.playerId && (button === 2 || tile !== sel.tile)) {
    if (clickedArmy && clickedArmy.faction === s.playerId && button !== 2) {
      ui().set({ selectedArmy: clickedArmy.id, selectedTile: tile });
      refreshOverlays();
      return;
    }
    const isAttack = (clickedArmy && clickedArmy.faction !== s.playerId) || (regionAt(s, tile)?.center === tile && regionAt(s, tile)?.owner !== s.playerId);
    const reach = reachable(s, sel);
    if (reach.has(tile) || isAttack) {
      const res = commandMove(s, sel.id, tile);
      if (res.kind === 'blocked') {
        ui().toast(res.reason, 'bad');
        sfx('error');
      } else if (res.kind === 'battle') {
        sfx('march');
        syncWorld();
        ui().openModal({ kind: 'prebattle', battle: res.battle });
      } else {
        sfx('march');
        checkPoiArrival(sel.tile);
        syncWorld();
      }
      return;
    }
    if (button === 2) {
      ui().toast('Out of reach this turn.', 'bad');
      return;
    }
  }
  // selection
  if (clickedArmy) {
    ui().set({ selectedArmy: clickedArmy.id, selectedTile: tile });
  } else {
    ui().set({ selectedArmy: null, selectedTile: tile });
  }
  refreshOverlays();
}

function checkPoiArrival(tile: number) {
  const s = G();
  const t = s.map.tiles[tile];
  if (!t.poi) return;
  const poi = s.pois.find((p) => p.id === t.poi);
  if (poi && !poi.solved) ui().openModal({ kind: 'poi', poiId: poi.id });
}

export function selectArmy(id: string) {
  const s = G();
  const a = s.armies.find((x) => x.id === id);
  if (!a) return;
  ui().set({ selectedArmy: id, selectedTile: a.tile });
  world?.focusTile(a.tile);
  refreshOverlays();
}

export function focusTile(tile: number) {
  world?.focusTile(tile);
}

// ---------------------------------------------------------------- turns

export async function endTurn() {
  const s = G();
  if (s.pending.some((p) => p.kind === 'battle')) {
    processPending();
    return;
  }
  ui().set({ busy: 'Rival legends are moving...' });
  sfx('turn');
  await new Promise((r) => setTimeout(r, 40));
  const before = { gold: player(s).gold, regions: s.regions.filter((r) => r.owner === s.playerId).length };
  endPlayerTurn(s, runAiTurns);
  rollEvents(s);
  ui().set({ busy: null, selectedArmy: null });
  saveGame(s, 'auto');
  syncWorld();
  const after = player(s);
  const inc = income(s, s.playerId);
  ui().toast(`Turn ${s.turn}  ·  +${after.gold - before.gold >= 0 ? after.gold - before.gold : 0} gold  ·  +${inc.insight} insight`, 'info');
  if (s.victory) return showEnding();
  processPending();
}

/** Present the next queued item (incoming attack, story event, cutscene). */
export async function processPending() {
  const s = G();
  if (!s || ui().modal || ui().cutscene || ui().screen !== 'world') return;
  const item = s.pending.shift();
  if (!item) return;
  bump();
  if (item.kind === 'battle') {
    const b = item.battle;
    // the attacking army might have been destroyed meanwhile
    if (!s.armies.find((a) => a.id === b.attackerArmy)) return processPending();
    world?.focusTile(b.tile);
    sfx('check');
    ui().openModal({ kind: 'prebattle', battle: b });
  } else if (item.kind === 'event') {
    const ev = EVENT_BY_ID[item.eventId];
    if (!ev) return processPending();
    if (ev.introCutscene && item.data.fid) {
      const f = faction(s, String(item.data.fid))!;
      const L = LEGEND_BY_ID[f.legendId];
      await playCutscene(rivalIntroCutscene(playerActor(s), L, s.regions[f.capital]?.name ?? L.realm));
    }
    ui().openModal({ kind: 'event', eventId: item.eventId, data: item.data });
  } else if (item.kind === 'cutscene') {
    processPending();
  }
}

export function afterModalClosed() {
  setTimeout(() => processPending(), 50);
}

export function resolveEventChoice(outcome: EventOutcome) {
  const s = G();
  if (outcome.text) ui().toast(outcome.text, 'info');
  syncWorld();
  if (outcome.duelWith) {
    startDuel(outcome.duelWith);
    return;
  }
  if (outcome.puzzle) {
    const pz = outcome.puzzle;
    const p = player(s);
    openPuzzle({
      target: p.rating + pz.offset,
      title: 'A Test of Wits',
      subtitle: `Reward: ${pz.reward === 'xp' ? 'army training' : `${pz.amount} ${pz.reward}`}`,
      onDone: (ok) => {
        if (!ok) return;
        if (pz.reward === 'gold') p.gold += pz.amount;
        else if (pz.reward === 'insight') p.insight += pz.amount;
        else if (pz.reward === 'morale') p.morale = clamp(p.morale + pz.amount, 0, 100);
        else for (const a of s.armies.filter((x) => x.faction === s.playerId)) for (const t of a.troops) addXp(t, pz.amount);
        ui().toast('Reward received!', 'good');
      },
    });
    return;
  }
  afterModalClosed();
}

// ---------------------------------------------------------------- battles

function aidsFor(s: GameState, b: BattleInfo): SessionAids {
  const p = player(s);
  const fx = effects(s, p.id);
  const diff = DIFFICULTIES.find((d) => d.id === s.difficulty) ?? DIFFICULTIES[2];
  const army = s.armies.find((a) => a.id === (b.playerColor === 'w' ? b.attackerArmy : b.defenderArmy));
  const ranks = army ? typeRanks(army) : { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const elite = (['p', 'n', 'b', 'r', 'q'] as PieceType[]).filter((t) => ranks[t] >= 2).length;
  let hints = diff.hints + fx.hints + Math.min(2, elite) + (p.morale >= 75 ? 1 : 0);
  if (hasPerk(s, p.id, 'initiative') && b.playerColor === 'w') hints += 1;
  return {
    hints,
    rally: fx.rally + ((['p', 'n', 'b', 'r', 'q'] as PieceType[]).some((t) => ranks[t] >= 3) ? 1 : 0) + (hasPerk(s, p.id, 'magician') ? 1 : 0),
    seeThreat: fx.seeThreat + (hasPerk(s, p.id, 'development') ? 1 : 0),
    evalBar: fx.evalBar > 0,
    warnTypes: (['p', 'n', 'b', 'r', 'q'] as PieceType[]).filter((t) => ranks[t] >= 1),
    endgameHint: fx.endgameHint + (hasPerk(s, p.id, 'endgame') ? 1 : 0),
    noHints: b.terrain === 'desert',
  };
}

export async function fightBattle(b: BattleInfo) {
  const s = G();
  ui().set({ modal: null, modalStack: [] });
  await loadPuzzles();
  const oppLegend = b.opponentLegend ? LEGEND_BY_ID[b.opponentLegend] : null;
  const attF = faction(s, b.attacker);
  const defF = faction(s, b.defender);
  const stage = new BattleStage({
    terrain: b.terrain,
    whiteColor: attF?.color ?? '#9ca3af',
    blackColor: defF?.color ?? '#9ca3af',
    orientation: b.playerColor ?? 'w',
    seed: b.seed,
    night: b.terrain === 'marsh' ? false : new Rng(b.seed).chance(0.15),
  });
  const persona = {
    rating: b.opponentRating,
    style: oppLegend?.style ?? 'universal',
    book: oppLegend ? (b.playerColor === 'w' ? oppLegend.bookBlack : oppLegend.bookWhite) : [],
    handicap: b.terrain === 'desert' ? 80 : 0,
  } as const;
  const session = new BattleSession(b, { ...persona }, aidsFor(s, b));
  battle = { session, stage, info: b };
  stage.setPosition(session.fen);
  stage.showGhosts(session.setup.absent);
  session.onAnimate = (m) =>
    new Promise((res) => {
      sfx(m.captured ? 'capture' : 'move');
      stage.animateMove(m as any, () => {
        if (session.chess.inCheck()) sfx('check');
        stage.fadeGhosts(session.sanHistory.length);
        res();
      });
    });
  session.onMoment = (m) => onMoment(m);
  session.onEnd = (r) => onBattleEnd(r);
  runtime.setStage(stage);
  ui().set({ screen: 'battle' });
  playMusic(b.kind === 'defense' || (oppLegend && b.kind !== 'duel') ? 'tense' : 'battle');
  const short = ui().settings.cutscenes === 'short';
  await new Promise((r) => setTimeout(r, 600));
  const seenKey = `intro-${b.opponentLegend}`;
  const seenFoe = !!b.opponentLegend && s.stats.cutscenesSeen.includes(seenKey);
  if (b.opponentLegend && !seenFoe) s.stats.cutscenesSeen.push(seenKey);
  await playCutscene(battleStartCutscene(playerActor(s), foeActor(s, b), TERRAIN_RULES[b.terrain].name, short || !oppLegend, seenFoe ? undefined : b.opponentLegend ?? undefined));
  bump();
  session.start();
}

async function onMoment(m: MomentEvent) {
  const s = G();
  if (!battle) return;
  const b = battle.info;
  const p = player(s);
  if (m.by === 'player' && ['queen_sac', 'rook_sac', 'minor_sac', 'greek_gift'].includes(m.id)) {
    s.stats.sacrifices++;
    const bonus = effects(s, p.id).moraleOnSac + (hasPerk(s, p.id, 'magician') ? 12 : 0);
    if (bonus) {
      p.morale = clamp(p.morale + bonus, 0, 100);
      ui().toast(`+${bonus} morale from your daring sacrifice!`, 'good');
    }
  }
  const key = `${m.id}-${m.by}`;
  const seenBefore = s.stats.cutscenesSeen.includes(key);
  if (!seenBefore) s.stats.cutscenesSeen.push(key);
  const short = ui().settings.cutscenes === 'short' || seenBefore;
  battle.stage.playCinematic('dolly', m.square, 1.6);
  await playCutscene(momentCutscene(m.id, m.by, playerActor(s), foeActor(s, b), m.san, short));
}

async function onBattleEnd(r: SessionResult) {
  const s = G();
  if (!battle) return;
  const { session, info, stage } = battle;
  sfx(r.result === 'win' ? 'win' : r.result === 'loss' ? 'lose' : 'turn');
  if (r.result === 'win') stage.celebrate(session.player);
  playMusic(r.result === 'win' ? 'victory' : 'none');
  await new Promise((res) => setTimeout(res, 900));
  await playCutscene(battleEndCutscene(playerActor(s), foeActor(s, info), r.result, r.reason));
  if (info.kind === 'duel') {
    const p = player(s);
    const opp = faction(s, info.attacker === p.id ? info.defender : info.attacker)!;
    const score = r.result === 'win' ? 1 : r.result === 'draw' ? 0.5 : 0;
    const delta = updateRating(p, opp.rating, score, 32);
    updateRating(opp, p.rating, 1 - score, 16);
    const rel = relation(s, opp.id, p.id);
    if (score === 1) {
      if (!p.duelsWon.includes(opp.id)) p.duelsWon.push(opp.id);
      rel.respect = clamp(rel.respect + 20, -100, 100);
      p.morale = clamp(p.morale + 10, 0, 100);
    } else if (score === 0) rel.respect = clamp(rel.respect - 5, -100, 100);
    battle.outcome = { result: r, applied: { regionCaptured: false, factionEliminated: null, ratingDelta: delta, injuredAttacker: [], injuredDefender: [], goldGained: 0 } };
    bump();
    return;
  }
  // translate to attacker-perspective outcome
  const attackerWon = (r.result === 'win') === (info.playerColor === 'w');
  const outcome: BattleOutcome = {
    result: r.result === 'draw' ? 'draw' : attackerWon ? 'win' : 'loss',
    whiteLost: session.lost.w,
    blackLost: session.lost.b,
    plies: session.sanHistory.length,
    moments: session.moments.map((m) => m.id),
  };
  const applied = applyBattle(s, info, outcome);
  battle.outcome = { result: r, applied };
  bump();
}

/** Leave the battle result screen and return to the world, playing follow-up cutscenes. */
export async function leaveBattle() {
  const s = G();
  const b = battle;
  battle = null;
  enterWorld();
  if (!b?.outcome) return processPending();
  const ap = b.outcome.applied;
  if (ap?.regionCaptured && b.info.region !== null) {
    const r = s.regions[b.info.region];
    const prevOwnerLegend = b.info.opponentLegend ? LEGEND_BY_ID[b.info.opponentLegend] : null;
    if (b.info.playerColor === 'w') {
      await playCutscene(conquestCutscene(playerActor(s), r.name, r.isCapital, prevOwnerLegend ? legendActor(prevOwnerLegend) : undefined));
      world?.focusTile(r.center);
    } else ui().toast(`${r.name} has fallen to the enemy!`, 'bad');
  }
  if (ap?.factionEliminated && ap.factionEliminated !== s.playerId) {
    const f = faction(s, ap.factionEliminated)!;
    await playCutscene(rivalDefeatedCutscene(playerActor(s), LEGEND_BY_ID[f.legendId]));
  }
  if (ap?.goldGained) ui().toast(`Plundered ${ap.goldGained} gold`, 'good');
  saveGame(s, 'auto');
  checkVictory(s);
  if (s.victory) return showEnding();
  processPending();
}

export function autoResolveBattle(b: BattleInfo) {
  const s = G();
  const o = autoResolve(s, b);
  const ap = applyBattle(s, b, o);
  ui().set({ modal: null, modalStack: [] });
  const playerWon = (o.result === 'win') === (b.playerColor === 'w');
  ui().toast(o.result === 'draw' ? 'The battle ends in a stalemate.' : playerWon ? 'Victory! (auto-resolved)' : 'Defeat... (auto-resolved)', playerWon && o.result !== 'draw' ? 'good' : 'bad');
  void ap;
  syncWorld();
  saveGame(s, 'auto');
  afterModalClosed();
}

/** Player declines to attack: army stays put. Defensive battles can't be declined. */
export function withdraw() {
  ui().set({ modal: null, modalStack: [] });
  syncWorld();
  afterModalClosed();
}

export function startDuel(fid: string) {
  const s = G();
  const p = player(s);
  const f = faction(s, fid)!;
  const army = s.armies.find((a) => a.faction === p.id);
  const info: BattleInfo = {
    id: newId(s, 'd'),
    kind: 'duel',
    attacker: p.id,
    defender: fid,
    attackerArmy: army?.id ?? '',
    defenderArmy: null,
    region: null,
    tile: s.regions[p.capital].center,
    terrain: 'plains',
    playerColor: withRng(s, (r) => (r.chance(0.5) ? 'w' : 'b')),
    opponentRating: f.rating,
    opponentName: LEGEND_BY_ID[f.legendId].name,
    opponentLegend: f.legendId,
    whiteMissing: [],
    blackMissing: [],
    seed: hashString(`duel-${s.turn}-${fid}`),
    notes: ['An honour duel: full armies, no land at stake. Win to earn their respect.'],
  };
  // the attacker always plays White
  if (info.playerColor === 'b') {
    info.attacker = fid;
    info.defender = p.id;
  }
  ui().set({ modal: null, modalStack: [] });
  fightBattle(info);
}

// ---------------------------------------------------------------- puzzles

export async function openPuzzle(opts: { puzzle?: Puzzle; target?: number; piece?: PieceType; title: string; subtitle: string; retries?: number; minMoves?: number; onDone: (solved: boolean) => void }) {
  const s = G();
  await loadPuzzles();
  const seen = (s.flags.seenPuzzles as string | undefined)?.split(',') ?? [];
  const p =
    opts.puzzle ??
    pickPuzzle(opts.target ?? player(s).rating, { piece: opts.piece, seen, rng: new Rng(hashString(`${s.turn}-${s.nextId++}`)), minMoves: opts.minMoves });
  s.flags.seenPuzzles = [...seen.slice(-400), p.id].join(',');
  const pf = player(s);
  const session = new PuzzleSession(p, (opts.retries ?? 0) + effects(s, pf.id).retry);
  const stage = new BattleStage({ terrain: 'plains', whiteColor: pf.color, blackColor: '#6d6875', orientation: session.solver, seed: hashString(p.id) });
  stage.setPosition(p.fen);
  session.onAnimate = (m) =>
    new Promise((res) => {
      sfx(m.captured ? 'capture' : 'move');
      stage.animateMove(m as any, () => res());
    });
  puzzle = { session, stage, title: opts.title, subtitle: opts.subtitle, onDone: opts.onDone };
  ui().set({ modal: null, modalStack: [], screen: 'puzzle' });
  runtime.setStage(stage);
  playMusic('tense');
  bump();
  setTimeout(() => session.start(), 900);
}

export function finishPuzzle(solved: boolean) {
  const s = G();
  if (!puzzle) return;
  const pz = puzzle;
  puzzle = null;
  const p = player(s);
  const rating = pz.session.puzzle.rating;
  if (solved) s.stats.puzzlesSolved++;
  else s.stats.puzzlesFailed++;
  const delta = updateRating(p, rating, solved ? 1 : 0, 12);
  ui().toast(`${solved ? 'Solved!' : 'Failed.'} Rating ${delta >= 0 ? '+' : ''}${delta}`, solved ? 'good' : 'bad');
  if (solved && hasPerk(s, p.id, 'blitz')) p.insight += 3;
  enterWorld();
  pz.onDone(solved);
  syncWorld();
  saveGame(s, 'auto');
  afterModalClosed();
}

export const DRILL_COST = 5;

export function startDrill(armyId: string, piece: PieceType) {
  const s = G();
  const p = player(s);
  const army = s.armies.find((a) => a.id === armyId)!;
  const free = hasPerk(s, p.id, 'machine') && army.drills === 0;
  const cost = free ? 0 : DRILL_COST;
  if (p.insight < cost) {
    ui().toast(`Drills cost ${DRILL_COST} insight.`, 'bad');
    return;
  }
  if (army.drills >= 3) {
    ui().toast('This army has drilled enough this turn.', 'bad');
    return;
  }
  p.insight -= cost;
  army.drills++;
  const region = regionAt(s, army.tile);
  const academy = region?.owner === p.id && region.buildings.includes('academy');
  openPuzzle({
    target: p.rating,
    piece,
    title: `${PIECE_NAMES[piece]} Drill`,
    subtitle: `Solve to train your ${PIECE_NAMES[piece].toLowerCase()}s${academy ? ' (Academy +50%)' : ''}`,
    onDone: (ok) => {
      if (!ok) return;
      let xp = 45 + Math.max(0, Math.round((p.rating - 800) / 40));
      xp *= 1 + effects(s, p.id).xp + (hasPerk(s, p.id, 'lone') ? 0.25 : 0) + (academy ? 0.5 : 0);
      const promoted = trainType(army, piece, Math.round(xp));
      for (const n of promoted) ui().toast(`${n} promoted!`, 'relic');
      if (promoted.length) sfx('promote');
    },
  });
}

// ---------------------------------------------------------------- exploration

export function toggleWalk(on: boolean) {
  const s = G();
  if (!world) return;
  if (on && s.hero.stamina <= 0) {
    ui().toast('Your hero is exhausted. Rest until next turn.', 'bad');
    return;
  }
  world.setWalkMode(on, s.hero.stamina);
  ui().set({ walk: { active: on, steps: s.hero.stamina, nearPoi: null }, selectedArmy: null });
  refreshOverlays();
}

export function interactPoi(poiId: string) {
  ui().openModal({ kind: 'poi', poiId });
}

export function explorePoi(poiId: string) {
  const s = G();
  const poi = s.pois.find((p) => p.id === poiId)!;
  const p = player(s);
  const solved = () => {
    poi.solved = true;
    syncWorld();
  };
  ui().set({ modal: null, modalStack: [] });
  switch (poi.kind) {
    case 'cache': {
      const g = withRng(s, (r) => r.int(30, 70));
      p.gold += g;
      solved();
      ui().toast(`You found ${g} gold!`, 'good');
      sfx('good');
      log(s, `Found ${g} gold at the ${poi.name}.`, 'relic');
      return;
    }
    case 'obelisk': {
      const t = s.map.tiles[poi.tile];
      s.map.tiles.forEach((tt, i) => {
        if (hexDistance(tt.col, tt.row, t.col, t.row) <= 9) s.explored[i] = 1;
      });
      solved();
      ui().toast('The obelisk reveals the surrounding lands.', 'good');
      return;
    }
    case 'shrine':
      openPuzzle({
        target: p.rating + poi.difficulty,
        title: poi.name,
        subtitle: 'Solve the offering puzzle: +10 morale, +8 insight',
        onDone: (ok) => {
          if (!ok) return;
          p.morale = clamp(p.morale + 10, 0, 100);
          p.insight += 8;
          poi.solved = true;
        },
      });
      return;
    case 'master':
      openPuzzle({
        target: p.rating + poi.difficulty,
        minMoves: 2,
        title: poi.name,
        subtitle: 'Impress the master: your armies learn from them',
        onDone: (ok) => {
          if (!ok) return;
          poi.solved = true;
          for (const a of s.armies.filter((x) => x.faction === p.id)) for (const t of a.troops) addXp(t, 50);
          p.insight += 10;
          ui().toast('The master teaches your troops. All troops +50 XP.', 'relic');
        },
      });
      return;
    case 'ruin':
    case 'vault': {
      const relic = poi.relic ? RELIC_BY_ID[poi.relic] : null;
      const study = relic?.study ? studyPuzzle(relic.study) : null;
      const riddle = relic?.study === 'riddle';
      openPuzzle({
        puzzle: study ?? undefined,
        target: riddle ? Math.max(p.rating + 500, 2200) : p.rating + poi.difficulty,
        minMoves: riddle ? 3 : poi.kind === 'ruin' ? 2 : undefined,
        title: study?.name ?? poi.name,
        subtitle: study?.goal ?? (relic ? 'A relic lies sealed within. Only a master may claim it.' : 'Ancient secrets'),
        retries: poi.kind === 'vault' ? 1 : 0,
        onDone: async (ok) => {
          if (!ok || !relic) return;
          poi.solved = true;
          if (!p.relics.includes(relic.id)) p.relics.push(relic.id);
          log(s, `Relic found: ${relic.name}!`, 'relic');
          sfx('relic');
          updateFog(s);
          syncWorld();
          await playCutscene(relicCutscene(playerActor(s), relic));
                  checkVictory(s);
          if (s.victory) showEnding();
        },
      });
      return;
    }
  }
}

// ---------------------------------------------------------------- ending

export async function showEnding() {
  const s = G();
  if (!s.victory) return;
  const hero = LEGEND_BY_ID[player(s).legendId];
  await playCutscene(endingCutscene(hero, s.victory.kind));
  ui().set({ screen: 'ending' });
  playMusic(s.victory.kind === 'defeat' ? 'none' : 'victory');
}

export function warmEngine() {
  engine.init();
}

export { useUI };
