import type { BattleInfo, BattleTerrain, PieceType } from '../core/types';
import { ui, useUI } from '../ui/store';
import { runtime } from './runtime';
import { LOST_PAWN_COUNT, OpenWorldStage } from '../render/openWorld';
import { preloadCharacters } from '../render/character';
import { ALIEN, ALIEN_QUIPS, ORBIT_PHASE_ONE, ORBIT_PHASES, GLADIATORS, GUARD_BY_ID, GUARDS, MOTHERSHIP_PHASE_ONE, MOTHERSHIP_PHASES, RIVALRIES } from '../adventure/story';
import { FORMATS, type FormatId } from '../chess/formats';
import type { Persona } from '../chess/ai';
import { wittyScript, isCaroKann } from '../chess/alien';
import { SECRET_BY_ID, SECRETS, type SecretId } from '../chess/secrets';
import { CheckersSession } from '../checkers/session';
import { PEDDLER_BY_ID } from '../adventure/peddlers';
import { TRAINING, trainingTarget } from '../adventure/training';
import { FAMOUS_BY_ID } from '../adventure/famous';
import { checkTrophies, onTrophy, unlockTrophy } from '../data/trophies';

onTrophy((t, n) => {
  ui().toast(`🏆 Trophy ${n}/100: ${t.name}`, 'relic');
  sfx('relic');
});
import { COSMETIC_BY_ID, FONT_SKINS } from '../data/cosmetics';
import { grantProgress, wardrobeLook } from '../data/wardrobe';
import { chatBurst, type ChatEvent } from '../data/chat';
import { DungeonStage } from '../render/dungeonStage';
import { REALM_TWIST, TRIAL_TWISTS, type TrialTwist } from '../adventure/trials';
import { BattleStage } from '../render/battleStage';
import { BattleSession, type MomentEvent, type SessionResult } from '../chess/battleSession';
import { LEGEND_BY_ID, RANK_NAMES, type Legend } from '../data/legends';
import { RELICS, RELIC_BY_ID, relicEffects } from '../data/relics';
import { loadProfile, placeProfile, recordEvent, recordGame, recordGrades, type GameCategory } from '../data/profile';
import { EVENT_BY_ID, EVENT_LEVELS, GENEVA_ROUNDS, loadMatch, newMatch, saveMatch, scoreGame, type GameResult } from '../adventure/events';
import { MATCH_CONTROLS, type MatchOpponent } from '../adventure/match';
import { deleteSave, loadGame, saveGame } from '../core/save';
import type { CutsceneScript } from '../cutscene/types';
import {
  bossFallCutscene, bossIntroCutscene, choiceAftermath, endingCutscene, heroDefeatCutscene, momentCutscene, phaseCutscene, prologueCutscene,
  relicCutscene, skirmishCutscene, techniqueCutscene, battleStartCutscene, battleEndCutscene, realmEntryCutscene, barrierBreakCutscene,
  lastStandCutscene, desperationCutscene, secondWindCutscene, eventIntroCutscene, eventOutroCutscene, eventRoundCutscene,
  rookRageCutscene, wandererIntroCutscene, wandererOutroCutscene, encounterCutscene, shrineCutscene, merchantCutscene,
  loreCutscene, dungeonCutscene, promotionCutscene, milestoneCutscene, RATING_MILESTONES, queenLostCutscene, queenTakenCutscene, 
  guardIntroCutscene, guardOutroCutscene, bossStagingCutscene, guardStagingCutscene, passantFirstDeathCutscene, passantReviveCutscene,
  passantBackstoryCutscene, passantThroneCutscene, passantRevealCutscene, passantFinaleCutscene, passantCameoCutscene,
  sightingIntroCutscene, sightingOutroCutscene, alienGambitCutscene, martianGambitCutscene, wittyTwistCutscene, ambushIntroCutscene, ambushOutroCutscene, orbitIntroCutscene, orbitOutroCutscene, wittyFateCutscene, checkersIntroCutscene, checkersOutroCutscene, peddlerIntroCutscene, trainingIntroCutscene, trainingStepCutscene, famousGameCutscene, grandFinaleCutscene, wittyCameoCutscene, wittyCameoOutroCutscene, thronesLessonCutscene, graduationCutscene, alienDropCutscene, secretCutscene, holyHellCutscene, ALIEN_GAMBIT, mothershipIntroCutscene, mothershipOutroCutscene, beatCutscene, colosseumWalkoutCutscene, chestCutscene, mourningCutscene, colosseumCutscene, gladiatorIntroCutscene, gladiatorOutroCutscene, unlockCutscene, BOSS_ORDER,
  type Actor,
} from '../cutscene/scripts';
import { npcSpec } from '../cutscene/portrait/portrait';
import { loadPuzzles, pickPuzzle, studyPuzzle, type Puzzle } from '../puzzles/puzzles';
import { PuzzleSession } from '../puzzles/puzzleSession';
import { PuzzleRace } from '../puzzles/puzzleRace';
import { addXp, PIECE_NAMES, trainType, typeRanks } from '../army/troops';
import { playMusic, sfx } from '../audio/audio';
import { hashString, Rng } from '../core/rng';
import { engine } from '../chess/engine';
import { getWorld, LORE, REGION_BY_ID, REGIONS, regionAt, type BiomeId, type WorldEntity } from '../adventure/world';
import {
  BOSS_PHASES, PHASE_ONE, bossRating, HERO, newAdventure, PIECE_ENEMY, techCost, TECH_BY_ID, updateRating, type AdventureState,
} from '../adventure/state';

// ---------------------------------------------------------------- module state

let world: OpenWorldStage | null = null;
let dungeon: { stage: DungeonStage; entity: WorldEntity } | null = null;
export let battle: { session: BattleSession; stage: BattleStage; info: BattleInfo; superPassant?: boolean; outcome?: { result: SessionResult; lines: string[] } } | null = null;
export let checkers: { session: CheckersSession; stage: BattleStage; done: (r: 'win' | 'loss' | 'draw') => void } | null = null;
export let puzzle: { session: PuzzleSession; stage: BattleStage; title: string; subtitle: string; enemy: { name: string; spec: ReturnType<typeof npcSpec> | null; piece?: PieceType } | null; onDone: (solved: boolean) => void } | null = null;
let cutsceneResolve: (() => void) | null = null;
let playClock = 0;

const A = () => ui().adv!;

// Freeze world / dungeon input whenever a modal or cutscene is up.
useUI.subscribe((st) => {
  const block = !!st.modal || !!st.cutscene;
  if (world) world.frozen = block || st.screen !== 'world';
  if (dungeon) dungeon.stage.frozen = block || st.screen !== 'dungeon';
});
const bump = () => ui().bump();

export function getWorldStage() {
  return world;
}
export function getDungeon() {
  return dungeon?.stage ?? null;
}

export const heroActor = (): Actor => ({ name: HERO.name, short: HERO.short, portrait: HERO.portrait, color: HERO.color, lines: HERO.lines as Legend['lines'] });
export const legendActor = (l: Legend): Actor => ({ name: l.name, portrait: l.portrait, color: l.color, lines: l.lines });

/** Give the hero a relic (applies permanent effects such as max health). */
/** A relic you do not own yet (not a Crown relic), chosen deterministically from a key. */
function randomRelic(key: string) {
  const s = A();
  const pool = RELICS.filter((r) => !r.crown && !s.relics.includes(r.id));
  return pool.length ? pool[hashString(key + s.seed) % pool.length] : null;
}

function grantRelic(id: string) {
  const s = A();
  if (s.relics.includes(id)) return;
  s.relics.push(id);
  const hp = RELIC_BY_ID[id]?.effect.maxHp ?? 0;
  if (hp) {
    s.hero.maxHp += hp;
    s.hero.hp += hp;
  }
}

/** Add gold, boosted by relics. Returns the amount actually gained. */
function addGold(n: number) {
  const s = A();
  const g = Math.round(n * (1 + fx().goldBonus));
  s.gold += g;
  return g;
}

/** Use up one consumable item from the inventory (merchant goods). Returns 1 if one was used. */
function consumeItem(id: string) {
  const s = A();
  const n = s.items?.[id] ?? 0;
  if (n <= 0) return 0;
  s.items![id] = n - 1;
  return 1;
}

function fx() {
  return relicEffects(A().relics);
}

// ---------------------------------------------------------------- cutscenes

let cutsceneChain: Promise<void> = Promise.resolve();

/** Play a cutscene. Requests made while one is playing wait their turn instead of replacing it. */
export function playCutscene(script: CutsceneScript): Promise<void> {
  if (ui().settings.cutscenes === 'off') return Promise.resolve();
  const run = cutsceneChain.then(() => startCutscene(script));
  cutsceneChain = run.catch(() => {});
  return run;
}

function startCutscene(script: CutsceneScript): Promise<void> {
  if (document.pointerLockElement) document.exitPointerLock();
  return new Promise((resolve) => {
    cutsceneResolve = resolve;
    if (world) world.frozen = true;
    ui().set({ cutscene: script });
    runtime.inputBlocked = true;
  });
}

export function endCutscene() {
  ui().set({ cutscene: null });
  runtime.inputBlocked = false;
  if (world && !ui().modal) world.frozen = false;
  const r = cutsceneResolve;
  cutsceneResolve = null;
  battle?.stage.stopCinematic();
  r?.();
}

export function cutsceneBoardShot(mode: 'orbit' | 'dolly' | 'low' | 'top', focus: string | undefined, dur: number) {
  battle?.stage.playCinematic(mode, focus, dur);
}

/** Live 3D shot in the open world: orbit / push in on an entity (by entity id or boss legend id). */
export function cutsceneWorldShot(focus: string, move: 'orbit' | 'push' | 'rise', dur: number) {
  if (!world || runtime.stage !== world) return;
  const ents = getWorld().entities;
  if (focus === '__shrine__') focus = ui().adv?.lastShrine ?? '';
  const e = ents.find((x) => x.id === focus) ?? ents.find((x) => x.kind === 'boss' && x.data === focus);
  if (!e) return;
  world.playCinematic(e, move, dur);
}

/** Pulse the impact-frame shader (manga inversion) for a few frames. */
export function impactFrame(strength = 1) {
  const g = runtime.pipeline?.grade;
  if (!g || ui().settings.reduceMotion) return;
  g.uniforms.impact.value = strength;
  setTimeout(() => (g.uniforms.impact.value = strength * 0.4), 60);
  setTimeout(() => (g.uniforms.impact.value = 0), 120);
}

/** God of War-style finisher: slow motion, a low push-in on the mating piece, a flash and a title. */
async function checkmateFinisher(stage: BattleStage, sq: string) {
  if (ui().settings.reduceMotion) return;
  runtime.timeScale = 0.3;
  stage.playCinematic('low', sq, 2.4);
  sfx('impact');
  impactFrame(1);
  const el = document.createElement('div');
  el.className = 'finisher';
  el.innerHTML = '<div class="fin-k">詰み</div><div class="fin-t">CHECKMATE</div>';
  document.body.appendChild(el);
  await new Promise((r) => setTimeout(r, 1700));
  runtime.timeScale = 1;
  el.classList.add('out');
  setTimeout(() => el.remove(), 500);
}

/** True the first time a cutscene key is seen (and records it). */
function firstTime(key: string) {
  const s = A();
  if (s.cutscenesSeen.includes(key)) return false;
  s.cutscenesSeen.push(key);
  return true;
}

/** Passant's scenes at a shrine: his backstory once, then one scene per fallen throne. */
async function passantAtShrine() {
  const s = A();
  if (firstTime('passant-backstory')) {
    await playCutscene(passantBackstoryCutscene(heroActor(), s.cutscenesSeen.includes('passant-first') || s.cutscenesSeen.includes('passant-tutorial')));
    return;
  }
  const fallen = Object.keys(s.bosses).filter((id) => id !== 'mugnus');
  const next = fallen.find((id) => !s.cutscenesSeen.includes(`passant-${id}`));
  if (next) {
    s.cutscenesSeen.push(`passant-${next}`);
    await playCutscene(passantThroneCutscene(heroActor(), next, Object.keys(s.bosses).length));
  }
}

/** Gotham's stream chat reacts to something funny. */
export function chatReact(ev: ChatEvent, n?: number) {
  if (ui().settings.chat === false) return;
  ui().pushChat(chatBurst(ev, n ?? 5));
}

/** Celebrate crossing a rating milestone, and hand out any cosmetics it unlocks. */
async function checkMilestone(before: number, peakBefore = before) {
  const s = A();
  void peakBefore;
  // the wardrobe is career-wide: only announce what is new to it, not to this journey
  const fresh = grantProgress(Math.max(s.peakRating ?? s.rating, loadProfile().peak), s.rewards);
  if (fresh.length) {
    await playCutscene(unlockCutscene(heroActor(), fresh));
    ui().toast(`Unlocked: ${fresh.map((c) => c.name).join(', ')} · equip it in your Collection`, 'relic');
  }
  for (const m of RATING_MILESTONES) {
    if (before < m && s.rating >= m && firstTime(`rating-${m}`)) {
      await playCutscene(milestoneCutscene(heroActor(), m));
      break;
    }
  }
}

const npcActor = (name: string): Actor => ({ name, portrait: npcSpec(hashString(name)), color: '#9ca3af' });
/** The opponent of a battle as a cutscene actor. */
const foeActor = (info: BattleInfo): Actor =>
  info.opponentLegend ? legendActor(LEGEND_BY_ID[info.opponentLegend]) : { name: info.opponentName, portrait: info.opponentPortrait ?? npcSpec(hashString(info.opponentName)), color: info.opponentColor ?? '#9ca3af' };

/** Apply equipped cosmetics that live outside battles (hero outfit, interface font). */
export function refreshLook() {
  const s = ui().adv;
  if (!s) return;
  chatReact('cosmetic', 3);
  world?.refresh(s);
  applyFont(s.cosmetics?.font);
}

function applyFont(id?: string) {
  const f = FONT_SKINS[id ?? 'font-default'] ?? FONT_SKINS['font-default'];
  document.documentElement.style.setProperty('--cosmetic-font', f);
  document.body.classList.toggle('cosmetic-font', !!id && id !== 'font-default');
}

// ---------------------------------------------------------------- lifecycle

export async function startNewGame(opt: { rating: number; difficulty: string; skipTraining?: boolean }) {
  placeProfile(opt.rating);
  ui().set({ busy: 'Forging the realm...' });
  await new Promise((r) => setTimeout(r, 40));
  await preloadCharacters();
  getWorld();
  const s = newAdventure(opt);
  s.cosmetics = wardrobeLook(s.cosmetics);
  ui().set({ adv: s, busy: null });
  loadPuzzles();
  enterWorld(true);
  saveGame(s, 'auto', regionAt(s.hero.x, s.hero.z).name);
  await playCutscene(prologueCutscene(heroActor()));
  A().tracked = 'throne-nakamora';
  if (opt.skipTraining) {
    ui().toast('WASD move · Shift sprint · Space jump · Q dodge · Tab opens your Quests', 'info');
    return;
  }
  await startTraining();
}

// ---------------------------------------------------------------- training ground (Ashes of the Academy)

let trainingTimer: number | null = null;
let trainingBusy = false;
let questsOpened = false;

export async function startTraining() {
  const s = A();
  s.training = 0;
  s.cutscenesSeen.push('passant-tutorial');
  await playCutscene(trainingIntroCutscene(heroActor()));
  await beginLesson();
  if (trainingTimer === null) trainingTimer = window.setInterval(trainingTick, 400);
}

export function skipTraining() {
  const s = A();
  s.training = -1;
  ui().toast('Training skipped. Replay it any time from Settings.', 'info');
  save();
  bump();
}

async function beginLesson() {
  const s = A();
  const n = s.training ?? -1;
  const step = TRAINING[n];
  if (!step) return graduate();
  bump();
  if (step.id === 'bullet') {
    await playCutscene(trainingStepCutscene(heroActor(), n, step.title, step.passant));
    await playCutscene(wittyCameoCutscene(heroActor()));
    const info = baseInfo('duel', 'plains', 'training-witty', Math.max(300, s.rating - 250), ALIEN.name, null);
    info.playerColor = 'b';
    info.whiteMissing = [];
    info.opponentPortrait = ALIEN.spec;
    info.opponentColor = ALIEN.color;
    setFormat(info, 'bullet');
    info.notes.push('!Training game: unrated, and nobody gets hurt. Capture and check to fill your Energy, then press 1 to use a technique.');
    fight(info, {
      alien: true,
      practice: true,
      onWin: async () => {
        await playCutscene(wittyCameoOutroCutscene(heroActor(), true));
        await nextLesson();
      },
      onLoss: async () => {
        await playCutscene(wittyCameoOutroCutscene(heroActor(), false));
        await nextLesson();
      },
    });
    return;
  }
  if (step.id === 'thrones') {
    await playCutscene(thronesLessonCutscene(heroActor()));
    return nextLesson();
  }
  questsOpened = false;
  await playCutscene(trainingStepCutscene(heroActor(), n, step.title, step.passant));
  freezeWorld(false);
}

async function nextLesson() {
  const s = A();
  sfx('good');
  s.training = (s.training ?? 0) + 1;
  save();
  await beginLesson();
}

async function graduate() {
  const s = A();
  s.training = -1;
  if (trainingTimer !== null) clearInterval(trainingTimer);
  trainingTimer = null;
  addGold(60);
  chatReact('win', 4);
  unlockTrophy('graduate');
  await playCutscene(graduationCutscene(heroActor()));
  if (world) playMusic(regionAt(world.pos.x, world.pos.z).id);
  ui().toast('Training complete! Your Quest log (Tab) shows everything the realm has to offer.', 'relic');
  save();
  bump();
  freezeWorld(false);
}

/** Watches the current lesson's objective. */
async function trainingTick() {
  const s = ui().adv;
  if (!s || (s.training ?? -1) < 0) {
    if (trainingTimer !== null) clearInterval(trainingTimer);
    trainingTimer = null;
    return;
  }
  const st = ui();
  const step = TRAINING[s.training!];
  if (!step || trainingBusy) return;
  if (step.id === 'quests') {
    if (st.modal?.kind === 'menu') questsOpened = true;
    else if (questsOpened && !st.modal && !st.cutscene) {
      trainingBusy = true;
      await nextLesson();
      trainingBusy = false;
    }
    return;
  }
  if (st.screen !== 'world' || st.modal || st.cutscene) return;
  const t = trainingTarget(s);
  const near = t && world ? Math.hypot(world.pos.x - t.x, world.pos.z - t.z) < 4.5 : false;
  trainingBusy = true;
  try {
    if (step.id === 'move' && near) await nextLesson();
    else if (step.id === 'puzzle' && near) {
      freezeWorld(true);
      openPuzzle({
        target: Math.max(400, s.rating - 300),
        title: 'Lesson 3: The Puzzle Stone',
        subtitle: 'Find the winning move. One try is enough here.',
        retries: 2,
        onDone: () => void nextLesson(),
      });
    } else if (step.id === 'shrine' && s.shrines.length > 0) await nextLesson();
  } finally {
    trainingBusy = false;
  }
}

export function continueGame(slot = 'auto'): boolean {
  const s = loadGame(slot);
  if (!s) return false;
  grantProgress(s.peakRating ?? s.rating, s.rewards);
  s.cosmetics = wardrobeLook(s.cosmetics);
  ui().set({ adv: s });
  loadPuzzles();
  enterWorld(true);
  applyFont(s.cosmetics?.font);
  if ((s.training ?? -1) >= 0) {
    if (TRAINING[s.training!]?.id === 'bullet') s.training = s.training! + 1;
    if (trainingTimer === null) trainingTimer = window.setInterval(trainingTick, 400);
    setTimeout(() => void beginLesson(), 1200);
  }
  return true;
}

export function enterWorld(fresh = false) {
  const s = A();
  if (battle && runtime.stage === battle.stage) {
    battle.session.dispose();
    battle.stage.dispose();
  }
  if (puzzle && runtime.stage === puzzle.stage) puzzle.stage.dispose();
  if (runtime.stage && runtime.stage !== world && !(runtime.stage instanceof BattleStage) && !(runtime.stage instanceof DungeonStage)) runtime.stage.dispose?.();
  if (runtime.stage instanceof BattleStage && runtime.stage !== battle?.stage && runtime.stage !== puzzle?.stage) runtime.stage.dispose();
  const cbs = {
    onPrompt: (_e: WorldEntity | null, label: string | null) => ui().set({ prompt: label }),
    onInteract: (e: WorldEntity) => interact(e),
    onEnemyContact: (e: WorldEntity, ambush: boolean) => enemyContact(e, ambush),
    onRegion: (r: { id: BiomeId }) => enterRegion(r.id),
    onBlocked: (msg: string) => {
      ui().toast(msg, 'bad');
      if (++barrierBonks % 3 === 0) chatReact('barrier', 4);
    },
    onPickup: (kind: 'pawn' | 'pot', id: string) => pickup(kind, id),
    onPerfectDodge: () => ui().pickup('✦', 'Perfect dodge! Strike now for an ambush', '#7df9ff'),
    onHint: (id: string) => {
      const text = HINTS[id];
      if (text && firstTime(`hint-${id}`)) ui().toast(text, 'info');
    },
  };
  if (!world || fresh) {
    if (titleWorld) {
      world = titleWorld;
      titleWorld = null;
      world.beginPlay(s, cbs);
    } else {
      ui().set({ busy: 'Entering the realm...' });
      world = new OpenWorldStage(s, cbs);
      ui().set({ busy: null });
    }
  } else world.refresh(s);
  world.frozen = false;
  runtime.setStage(world);
  ui().set({ screen: 'world', modal: null, modalStack: [] });
  const reg = regionAt(s.hero.x, s.hero.z);
  playMusic((s.training ?? -1) >= 0 ? 'training' : reg.id);
  if (!playClock) playClock = window.setInterval(() => ui().adv && ui().screen !== 'title' && (ui().adv!.stats.playMinutes += 1), 60000);
  if (!idleQuips) idleQuips = window.setInterval(() => ui().screen === 'world' && !ui().cutscene && !ui().modal && alienQuip('idle'), 100000);
}

let titleWorld: OpenWorldStage | null = null;
let barrierBonks = 0;
let idleQuips = 0;

/** The title screen's cinematic flyover of the realm (also pre-warms the world). */
export function getTitleWorld(): OpenWorldStage {
  if (!titleWorld) {
    const dummy = newAdventure({ rating: 1000, difficulty: 'knight', seed: 1 });
    titleWorld = new OpenWorldStage(dummy, { onPrompt() {}, onInteract() {}, onEnemyContact() {}, onRegion() {}, onBlocked() {} }, { attract: true });
  }
  return titleWorld;
}

export function quitToTitle() {
  if (document.pointerLockElement) document.exitPointerLock();
  world = null;
  battle = null;
  puzzle = null;
  dungeon = null;
  ui().set({ screen: 'title', adv: null, modal: null, modalStack: [], prompt: null, titleCard: null });
  runtime.setStage(null);
}

/** Start over from the beginning (trophies and endings seen are kept). */
export function restartJourney() {
  deleteSave('auto');
  quitToTitle();
  ui().set({ screen: 'newgame' });
}

/** All one hundred trophies: the ten-minute grand finale of Chapter 1. */
export async function playGrandFinale() {
  ui().set({ modal: null, modalStack: [] });
  playMusic('ending');
  await playCutscene(grandFinaleCutscene(heroActor()));
  playMusic('title');
  ui().openModal({ kind: 'part1' });
}

/** Play a special event (from the title screen) on a throwaway journey that is never saved. */
export async function startSpecialEvent(eventId: string, sideId: string, levelId: string, resume = false) {
  const ev = EVENT_BY_ID[eventId];
  const saved = loadMatch();
  const p = resume && saved && saved.event === eventId ? saved : newMatch(eventId, sideId, levelId);
  saveMatch(p);
  const level = EVENT_LEVELS.find((l) => l.id === p.level) ?? EVENT_LEVELS[0];
  const me = ev.sides.find((x) => x.id === p.side) ?? ev.sides[0];
  const opp = ev.sides.find((x) => x !== me)!;
  const round = GENEVA_ROUNDS[p.round];
  const myColor: 'w' | 'b' = round.white === me.id ? 'w' : 'b';
  eventMode = true;
  const temp = newAdventure({ rating: loadProfile().rating, difficulty: 'knight', seed: 2026 + p.round });
  temp.relics = [];
  temp.training = -1;
  temp.cosmetics = wardrobeLook(temp.cosmetics);
  ui().set({ adv: temp, modal: null, modalStack: [] });
  const info = baseInfo('duel', 'plains', `event-${ev.id}`, level.rating, opp.name, null);
  info.playerColor = myColor;
  info.startFen = round.startFen;
  info.playerName = me.name;
  info.playerPortrait = me.spec;
  info.playerColorHex = me.color;
  info.opponentPortrait = opp.spec;
  info.opponentColor = opp.color;
  setFormat(info, round.armageddon ? 'blitz' : 'championship');
  const meA = { ...me, portrait: me.spec };
  const oppA = { ...opp, portrait: opp.spec };
  const roundCut = eventRoundCutscene(heroActor(), meA, oppA, round, { me: p.me, opp: p.opp, played: p.results.length }, myColor);
  const intro = p.round === 0 && p.results.length === 0 ? eventIntroCutscene(heroActor(), ev, meA, oppA, `${level.name} (${level.rating})`) : null;
  const done = (result: GameResult) => async () => {
    recordEvent({ id: ev.id, side: me.id, level: level.id, result, rating: loadProfile().rating });
    const first = p.results.length === 0;
    const winner = scoreGame(p, result);
    const prizes = first ? ['board-geneva'] : [];
    if (winner === 'me') prizes.push(me.reward);
    if (winner === 'me' && level.rating >= 2200) prizes.push('pieces-geneva');
    if (winner) {
      saveMatch(null);
      await playCutscene(eventOutroCutscene(heroActor(), meA, oppA, winner === 'me' ? 'win' : 'loss'));
    }
    const fresh = grantProgress(loadProfile().peak, prizes);
    if (fresh.length) await playCutscene(unlockCutscene(heroActor(), fresh));
    if (winner) {
      ui().toast(winner === 'me' ? `${me.name} is World Champion! Match recorded on your profile.` : `${opp.name} takes the title. Try the match again from Special Events.`, winner === 'me' ? 'good' : 'info');
      return;
    }
    saveMatch(p);
    await startSpecialEvent(eventId, me.id, level.id, true);
  };
  fight(info, {
    event: true,
    noTechniques: true,
    matchStyle: opp.style,
    intro: intro ? { ...intro, shots: [...intro.shots, ...roundCut.shots] } : roundCut,
    onWin: done('win'),
    onLoss: done('loss'),
    onDraw: done('draw'),
  });
}

/** Rated Match: a quick game near your career rating on a throwaway journey (nothing is saved but the profile). */
export async function startRatedMatch(control: FormatId, color: 'w' | 'b', opp: MatchOpponent) {
  eventMode = true;
  const temp = newAdventure({ rating: loadProfile().rating, difficulty: 'knight', seed: Date.now() % 100000 });
  temp.relics = [];
  temp.training = -1;
  temp.cosmetics = wardrobeLook(temp.cosmetics);
  ui().set({ adv: temp, modal: null, modalStack: [] });
  const info = baseInfo('duel', 'plains', 'match', opp.rating, opp.name, null);
  info.playerColor = color;
  info.playerName = 'GothamChess';
  setFormat(info, MATCH_CONTROLS.some((c) => c.id === control) ? control : 'blitz');
  info.notes.push(`!Rated Match: pure chess against a ${opp.styleName}. The result moves your career rating.`);
  const done = (result: 'win' | 'loss' | 'draw') => () => {
    const p = loadProfile();
    ui().toast(`Rated Match ${result === 'win' ? 'won' : result === 'loss' ? 'lost' : 'drawn'} · career rating ${p.rating}`, result === 'win' ? 'good' : 'info');
    ui().openModal({ kind: 'match' });
  };
  fight(info, { event: true, match: true, matchStyle: opp.style, matchBook: color === 'w' ? opp.book.b : opp.book.w, noTechniques: true, onWin: done('win'), onLoss: done('loss'), onDraw: done('draw') });
}

/** True while a special event is running on a throwaway journey: nothing is saved. */
let eventMode = false;

export function save() {
  if (eventMode) return;
  const s = A();
  // everything this journey has earned joins the career wardrobe
  const fresh = grantProgress(s.peakRating ?? s.rating, s.rewards);
  if (fresh.length) ui().toast(`New in your wardrobe: ${fresh.map((c) => c.name).join(', ')}`, 'relic');
  saveGame(s, 'auto', regionAt(s.hero.x, s.hero.z).name);
  checkTrophies(s);
}

let lastAmbush = 0;
function enterRegion(id: BiomeId) {
  const s = A();
  const r = REGION_BY_ID[id];
  // the "annoying secondary boss": after the mothership, Witty sometimes drops in
  if ((s.alien ?? 0) >= 4 && !s.twist && s.visited.includes(id) && Date.now() - lastAmbush > 240000 && Math.random() < 0.3) {
    lastAmbush = Date.now();
    setTimeout(() => {
      if (ui().screen === 'world' && !ui().cutscene && !ui().modal) void wittyAmbush();
    }, 1500);
  }
  ui().set({ regionName: r.name });
  if (ui().screen === 'world') playMusic((s.training ?? -1) >= 0 ? 'training' : r.id);
  // never mark a realm as visited while another scene covers it, so its intro is not lost
  if (!s.visited.includes(id) && !ui().cutscene && !ui().modal) {
    s.visited.push(id);
    ui().set({ titleCard: { kanji: r.kanji, chapter: r.chapter, name: r.name, blurb: r.blurb, color: r.boss ? LEGEND_BY_ID[r.boss].color : '#ffd166' } });
    sfx('sting');
    alienQuip('realm', true);
    if (r.boss && ui().screen === 'world' && firstTime(`realm-${id}`)) playCutscene(realmEntryCutscene(heroActor(), id, r.boss, r.chapter, r.blurb));
  }
}

// ---------------------------------------------------------------- world interaction

function freezeWorld(on: boolean) {
  if (world) world.frozen = on;
}

export function closeModalAndResume() {
  ui().set({ modal: null, modalStack: [] });
  freezeWorld(false);
}

function interact(e: WorldEntity) {
  const s = A();
  freezeWorld(true);
  switch (e.kind) {
    case 'shrine': {
      const first = !s.shrines.includes(e.id);
      const open = async () => {
        rest(e.id);
        await passantAtShrine();
        ui().openModal({ kind: 'shrine', shrineId: e.id });
      };
      if (first) {
        const firstEver = s.shrines.length === 0;
        s.shrines.push(e.id);
        sfx('relic');
        world?.lightPillar(e.x, e.z, '#8ff3ff', true);
        ui().set({ titleCard: { kanji: '灯', chapter: 'Shrine of Passant', name: 'Travel point unlocked', blurb: `${REGION_BY_ID[e.region].name}: rest here to heal and save, or travel between lit shrines from the map.`, color: '#8ff3ff' } });
        playCutscene(shrineCutscene(heroActor(), firstEver, REGION_BY_ID[e.region].name)).then(open);
      } else open();
      return;
    }
    case 'peddler': {
      const pd = PEDDLER_BY_ID[e.data];
      const open = () => ui().openModal({ kind: 'peddler', id: pd.id });
      alienQuip('chest');
      if (firstTime(`peddler-${pd.id}`)) playCutscene(peddlerIntroCutscene(heroActor(), pd, e.id)).then(open);
      else open();
      return;
    }
    case 'merchant':
      if (firstTime('merchant')) playCutscene(merchantCutscene(heroActor(), npcSpec(hashString(e.id)))).then(() => ui().openModal({ kind: 'merchant' }));
      else ui().openModal({ kind: 'merchant' });
      return;
    case 'lore': {
      s.cleared.push(e.id);
      world?.refresh(s);
      if (e.data.startsWith('famous-')) {
        const fg = FAMOUS_BY_ID[e.data.slice(7)];
        playCutscene(famousGameCutscene(heroActor(), fg)).then(() => ui().openModal({ kind: 'lore', title: `${fg.title} · ${fg.where}`, text: `${fg.beats.join(' ')} The move: ${fg.move}. ${fg.moral}` }));
        return;
      }
      const text = LORE[e.data] ?? 'The words have worn away.';
      playCutscene(loreCutscene(text)).then(() => ui().openModal({ kind: 'lore', title: 'An Old Inscription', text }));
      return;
    }
    case 'chest':
      openChest(e);
      return;
    case 'dungeon':
      enterDungeon(e);
      return;
    case 'wanderer':
      prepareWanderer(e);
      return;
    case 'boss':
      prepareBoss(e);
      return;
    case 'guard':
      startGuard(e);
      return;
    case 'colosseum':
      enterColosseum(e);
      return;
    case 'ufo':
      startSighting(e);
      return;
  }
  freezeWorld(false);
}

/** Rest: heal, respawn enemies, save. */
export function rest(shrineId: string) {
  const s = A();
  s.lastShrine = shrineId;
  s.hero.hp = s.hero.maxHp;
  s.defeated = [];
  world?.refresh(s);
  world?.setRest(true);
  save();
  bump();
}

export function travelTo(shrineId: string) {
  const s = A();
  const e = getWorld().entities.find((x) => x.id === shrineId);
  if (!e || !world) return;
  world.teleport(e.x + 3, e.z + 3);
  world.lightPillar(e.x + 3, e.z + 3, '#8ff3ff', false);
  s.lastShrine = shrineId;
  closeModalAndResume();
  sfx('flash');
  impactFrame(0.6);
  save();
}

/** One-time contextual hints, Zelda style: shown the first time each situation comes up. */
const HINTS: Record<string, string> = {
  glide: 'Falling? Press Space in mid-air to open your paraglider.',
  lockon: 'A warrior spotted you! F locks on. Dodge (Q) during its red flash for a perfect dodge, or strike first for an ambush.',
  pot: 'Clay pots hide a little gold. Strike them!',
  pawn: 'A Lost Pawn is nearby: follow the shimmering ♙ on your compass. Every eight make a new heart.',
};

/** Lost Pawns (every 8 found is a new heart) and gold from broken pots. */
function pickup(kind: 'pawn' | 'pot', id: string) {
  const s = A();
  if (kind === 'pot') {
    const g = addGold(1 + Math.floor(Math.random() * 5));
    ui().pickup('●', `+${g} gold`, '#ffd166');
    ui().set({ rev: ui().rev + 1 });
    return;
  }
  s.lostPawns ??= [];
  if (s.lostPawns.includes(id)) return;
  s.lostPawns.push(id);
  const n = s.lostPawns.length;
  addGold(10);
  ui().pickup('♙', `Lost Pawn ${n}/${LOST_PAWN_COUNT}`, '#ffe3a3');
  if (n % 8 === 0) {
    s.hero.maxHp += 20;
    s.hero.hp = s.hero.maxHp;
    sfx('promote');
    ui().set({ titleCard: { kanji: '心', chapter: `${n} Lost Pawns returned`, name: 'Heart Container', blurb: 'The pawns you gathered make you stronger: +1 heart, fully healed.', color: '#ff3b5c' } });
  }
  if (n === 20 || n === LOST_PAWN_COUNT) {
    const relic = randomRelic(`pawns-${n}`);
    if (relic) {
      grantRelic(relic.id);
      ui().pickup('◆', `Relic: ${relic.name}`, relic.color);
      ui().toast(`${n} Lost Pawns returned. They brought you a relic: ${relic.name} · ${relic.effectText}`, 'relic');
    }
  }
  if (n === LOST_PAWN_COUNT) ui().toast('Every Lost Pawn is home. The whole board smiles.', 'good');
  save();
  ui().set({ rev: ui().rev + 1 });
}

async function openChest(e: WorldEntity) {
  const s = A();
  alienQuip('chest');
  if (firstTime('chest-first')) await playCutscene(chestCutscene(heroActor()));
  s.cleared.push(e.id);
  const lines: string[] = [];
  const rng = new Rng(hashString(e.id));
  if (e.data === 'relic') {
    const pool = RELICS.filter((r) => !r.crown && !s.relics.includes(r.id));
    if (pool.length) {
      const r = rng.pick(pool);
      grantRelic(r.id);
      lines.push(`Relic: ${r.name}`, r.effectText);
      world?.refresh(s);
      sfx('relic');
      playCutscene(relicCutscene(heroActor(), r)).then(() => ui().openModal({ kind: 'reward', title: r.name, lines: [r.effectText, r.lore], color: r.color }));
      return;
    }
  }
  if (e.data === 'elixir') {
    s.elixirs += 1;
    lines.push('+1 Healing Gourd');
  }
  const g = addGold(25 + rng.int(0, 40));
  lines.push(`+${g} gold`);
  sfx('good');
  world?.refresh(s);
  ui().openModal({ kind: 'reward', title: 'Treasure!', lines });
}

export function useElixir() {
  const s = A();
  if (s.elixirs <= 0 || s.hero.hp >= s.hero.maxHp) return;
  s.elixirs--;
  s.hero.hp = Math.min(s.hero.maxHp, s.hero.hp + 50);
  sfx('good');
  ui().toast('+50 HP', 'good');
  bump();
}

// ---------------------------------------------------------------- damage / death

function hurt(amount: number, why: string) {
  const s = A();
  s.hero.hp = Math.max(0, s.hero.hp - amount);
  ui().toast(`${why}  −${amount} HP`, 'bad');
  bump();
}

async function checkDeath(foe: Actor | null) {
  const s = A();
  if (s.hero.hp > 0) return false;
  await heroFalls(foe);
  return true;
}

/** The Souls/Wukong moment: colour drains, a slow red 'DEFEATED'. Click or any key skips it. */
async function defeatedScreen() {
  const g = runtime.pipeline?.grade;
  if (g) g.uniforms.desaturate.value = 0.85;
  sfx('lose');
  const el = document.createElement('div');
  el.className = 'you-fell';
  el.innerHTML = '<div class="yf-band"><div class="yf-k">敗北</div><div class="yf-t">DEFEATED</div></div>';
  document.body.appendChild(el);
  await new Promise<void>((res) => {
    const done = () => {
      window.removeEventListener('keydown', done);
      window.removeEventListener('pointerdown', done);
      res();
    };
    setTimeout(done, 2600);
    setTimeout(() => {
      window.addEventListener('keydown', done, { once: true });
      window.addEventListener('pointerdown', done, { once: true });
    }, 500);
  });
  el.classList.add('out');
  setTimeout(() => el.remove(), 600);
  if (g) g.uniforms.desaturate.value = 0;
}

async function heroFalls(foe: Actor | null) {
  const s = A();
  s.stats.deaths++;
  chatReact('death');
  await defeatedScreen();
  const firstFall = firstTime('passant-first') && !s.cutscenesSeen.includes('passant-tutorial');
  await playCutscene(firstFall ? passantFirstDeathCutscene(heroActor(), foe) : passantReviveCutscene(heroActor(), foe));
  const lostGold = Math.floor(s.gold * 0.3);
  s.gold -= lostGold;
  const shrine = getWorld().entities.find((e) => e.id === s.lastShrine) ?? getWorld().entities.find((e) => e.kind === 'shrine' && e.region === 'meadow')!;
  rest(shrine.id);
  enterWorld();
  world?.teleport(shrine.x + 3, shrine.z + 3);
  world?.setRest(false);
  ui().toast(lostGold ? `You dropped ${lostGold} gold.` : 'You awaken at the shrine.', 'bad');
}

// ---------------------------------------------------------------- skirmishes (enemy warriors)

async function enemyContact(e: WorldEntity, ambush: boolean) {
  const s = A();
  freezeWorld(true);
  const enemy = PIECE_ENEMY[e.data] ?? PIECE_ENEMY.p;
  if (e.kind === 'elite') return startElite(e, ambush);
  impactFrame(0.8);
  sfx('impact');
  if (ambush) {
    s.hero.ki = Math.min(100, s.hero.ki + 10);
    ui().toast('Ambush! +10 Energy', 'good');
  }
  await playCutscene(encounterCutscene(heroActor(), enemy, firstTime(`enemy-${enemy.piece}`), ambush));
  const reg = REGION_BY_ID[e.region];
  const target = s.rating + enemy.ratingOffset + (ambush ? -100 : 0) + (reg.boss ? 60 : 0);
  await openPuzzle({
    target,
    piece: enemy.piece === 'p' ? undefined : enemy.piece,
    title: enemy.name,
    subtitle: ambush ? 'Ambush! Finish them before they recover.' : 'Find the winning blow!',
    terrain: reg.terrain,
    enemy: { name: enemy.name, spec: null, piece: enemy.piece },
    onDone: async (ok) => {
      s.stats.fights++;
      if (ok) {
        s.stats.wins++;
        s.defeated.push(e.id);
        const g = addGold(enemy.gold + (ambush ? 5 : 0));
        s.hero.ki = Math.min(100, s.hero.ki + 15);
        ui().toast(`${enemy.name} shattered!  +${g} gold · +15 Energy`, 'good');
        setTimeout(() => world?.shatter(e.x, e.z), 300);
      } else {
        s.stats.losses++;
        s.defeated.push(e.id);
        hurt(enemy.piece === 'p' ? 15 : 25, `The ${enemy.name} strikes you!`);
        if (await checkDeath(null)) return;
      }
      world?.refresh(s);
      save();
    },
  });
}

// ---------------------------------------------------------------- full battles

function techList() {
  const s = A();
  return s.equipped.filter((id) => s.techniques.includes(id)).map((id) => ({ id, cost: techCost(s, id) }));
}

async function fight(info: BattleInfo, opts: { boss?: Legend; final?: boolean; intro?: CutsceneScript; theme?: 'sky' | 'space'; noTechniques?: boolean; alien?: boolean; practice?: boolean; event?: boolean; match?: boolean; matchStyle?: Persona['style']; matchBook?: string[]; onWin: () => Promise<void> | void; onLoss: () => Promise<void> | void; onDraw?: () => Promise<void> | void }) {
  const s = A();
  freezeWorld(true);
  ui().set({ modal: null, modalStack: [] });
  await loadPuzzles();
  const oppLegend = info.opponentLegend ? LEGEND_BY_ID[info.opponentLegend] : null;
  const stage = new BattleStage({
    terrain: info.terrain,
    whiteColor: info.playerColor === 'w' ? HERO.color : oppLegend?.color ?? '#9ca3af',
    blackColor: info.playerColor === 'b' ? HERO.color : oppLegend?.color ?? '#9ca3af',
    orientation: info.playerColor,
    seed: info.seed,
    night: info.kind === 'final' || opts.theme === 'sky' || opts.theme === 'space',
    theme: opts.theme ?? regionAt(s.hero.x, s.hero.z).id,
    boardSkin: s.cosmetics?.board,
    pieceSkin: s.cosmetics?.pieces,
  });
  if (info.skyPreset) stage.setSkyPreset(info.skyPreset);
  const ranks = typeRanks(s.retinue);
  const f = fx();
  const persona = {
    rating: Math.max(250, info.opponentRating - f.enemyHandicap),
    style: oppLegend?.style ?? opts.matchStyle ?? 'universal',
    book: oppLegend ? (info.playerColor === 'w' ? oppLegend.bookBlack : oppLegend.bookWhite) : opts.matchBook ?? [],
    handicap: 0,
    script: opts.alien ? wittyScript : undefined,
  };
  // Witty claims to be rated 9999 until his gambit protocol runs out; then he matches you
  if (opts.alien && !info.ratedAs) {
    info.ratedAs = persona.rating;
    info.opponentRating = 9999;
  }
  const session = new BattleSession(
    info,
    { ...persona },
    {
      warnTypes: (['p', 'n', 'b', 'r', 'q'] as PieceType[]).filter((t) => ranks[t] >= 1),
      evalBar: f.evalBar > 0 || consumeItem('eval_rental') > 0,
      freeHints: f.hints + (['p', 'n', 'b', 'r', 'q'] as PieceType[]).filter((t) => ranks[t] >= 2).length + consumeItem('engine_line'),
      kiOnSac: f.energyOnSac,
      freeThreat: f.seeThreat,
      freeRally: f.rally + consumeItem('illegal_move'),
      energyBoost: f.energyBoost,
      timeBonus: info.clock ? f.timeBonus + 30 * consumeItem('clockwork_time') : 0,
      incBonus: f.incBonus,
      endgameHint: f.endgameHint,
      rookRage: f.rookRage,
    },
    { ki: Math.min(100, s.hero.ki + f.energyStart + 30 * consumeItem('royal_escort') + 15 * consumeItem('fortress_tea')), techniques: opts.noTechniques ? [] : techList() },
  );
  session.isPaused = () => !!ui().cutscene || !!ui().modal || ui().holdClock;
  battle = { session, stage, info };
  stage.setPosition(session.fen);
  stage.showGhosts(session.setup.absent);
  const clashMode = ui().settings.clashes;
  session.onAnimate = (m) =>
    new Promise((res) => {
      const big = m.captured && (['q', 'r'].includes(m.captured) || ['q', 'r'].includes(m.piece) || session.chess.inCheck() || session.chess.isCheckmate());
      const doClash = m.captured && (clashMode === 'all' || (clashMode === 'big' && big));
      if (doClash) {
        sfx('whoosh');
        stage.clash(m as any, () => {
          sfx('impact');
          impactFrame(0.9);
        }, () => {
          stage.fadeGhosts(session.sanHistory.length);
          res();
        });
      } else {
        sfx(m.captured ? 'capture' : 'move');
        stage.animateMove(m as any, () => {
          if (session.chess.inCheck()) sfx('check');
          stage.fadeGhosts(session.sanHistory.length);
          res();
        });
      }
    });
  // queen captures in legend fights get a reaction shot (once each per battle)
  const queenSeen = { lost: false, taken: false };
  const animate = session.onAnimate;
  session.onAnimate = async (m) => {
    await animate(m);
    if (session.chess.isCheckmate() && m.color === session.player) {
      await checkmateFinisher(stage, m.to);
      return;
    }
    if (m.captured !== 'q' || !oppLegend || session.chess.isCheckmate()) return;
    const foeA = legendActor(oppLegend);
    if (m.color === session.player && !queenSeen.taken) {
      queenSeen.taken = true;
      stage.playCinematic('low', m.to, 1);
      await playCutscene(queenTakenCutscene(heroActor(), foeA));
    } else if (m.color !== session.player && !queenSeen.lost) {
      queenSeen.lost = true;
      stage.playCinematic('low', m.to, 1);
      await playCutscene(queenLostCutscene(heroActor(), foeA, oppLegend.id));
    }
  };
  session.onMoment = (m) => onMoment(m);
  session.onPhase = async (p, idx) => {
    const boss = oppLegend ? legendActor(oppLegend) : null;
    stage.shockwave(oppLegend?.color ?? '#ff3355');
    if (p.sky) stage.setSkyPreset(p.sky);
    // the last phase of a throne boss raises the stakes
    if (idx === info.phases.length - 1 && info.kind === 'boss') playMusic('final');
    if (boss) await playCutscene(phaseCutscene(boss, p.name, p.line, idx, oppLegend!.id, idx === info.phases.length - 1));
    else if (opts.alien) await playCutscene(phaseCutscene(foeActor(info), p.name, p.line, idx, undefined, idx === info.phases.length - 1));
    if (opts.alien && p.name === 'Planet of Checkers') await checkersPhase(session, stage);
    if (oppLegend?.id === 'mugnus' && p.name === 'En Passant Is Illegal') {
      await playCutscene(passantFinaleCutscene(heroActor()));
      session.ki = Math.min(100, session.ki + 50);
      // Passant breaks the law: the ban (and Mugnus's haste) never take hold
      session.breakEffects(['noEnPassant', 'fury', 'drain']);
      passantUnleashed = true;
      if (battle) battle.superPassant = passantUnleashed;
      chatReact('en_passant');
    }
  };
  let passantUnleashed = false;
  let gambitPly = 0;
  let dropped = false;
  session.onSecret = async (id, by) => {
    const fresh = !s.secrets.includes(id);
    if (fresh) s.secrets.push(id);
    stage.playCinematic('dolly', session.lastMove?.to ?? 'e4', 1.6);
    if (id === 'alien_gambit') {
      gambitPly = session.sanHistory.length;
      stage.shockwave(ALIEN.color);
      chatReact('alien_gambit', 6);
      await playCutscene(alienGambitCutscene(heroActor()));
      return;
    }
    if (id === 'martian_gambit') {
      gambitPly = session.sanHistory.length;
      chatReact('alien_gambit', 4);
      await playCutscene(martianGambitCutscene(heroActor()));
      return;
    }
    chatReact('secret', 5);
    if (!fresh && ui().settings.cutscenes === 'short') return ui().toast(`${SECRET_BY_ID[id].name}!`, 'relic');
    await playCutscene(secretCutscene(id as SecretId, by, heroActor(), foeActor(info), fresh));
    if (fresh) ui().toast(`Secret found: ${SECRET_BY_ID[id].name} (${s.secrets.length} found)`, 'relic');
  };
  session.onPly = async (ply) => {
    if (!opts.alien) return;
    if (ply === 2 && !isCaroKann(session.sanHistory) && firstTime('witty-no-caro')) ui().sayQuip('alien', ALIEN_GAMBIT.noCaro);
    if (gambitPly && !dropped && ply >= gambitPly + 30) {
      dropped = true;
      const matched = info.ratedAs ?? s.rating;
      session.persona.rating = matched;
      session.persona.script = undefined;
      info.opponentRating = matched;
      chatReact('alien_drop', 6);
      unlockTrophy('alien-drop');
      await playCutscene(alienDropCutscene(heroActor(), matched));
      ui().toast(`Witty Alien recalibrated: 9999 → ${matched}. He now plays at your level.`, 'relic');
      bump();
    }
  };
  session.onTechnique = async (id) => {
    const t = TECH_BY_ID[id];
    const key = `tech-${id}`;
    const seen = s.cutscenesSeen.includes(key);
    if (!seen) s.cutscenesSeen.push(key);
    stage.shockwave(HERO.color);
    await playCutscene(techniqueCutscene(heroActor(), t.name, t.kanji, id, seen));
    stage.setPosition(session.fen);
  };
  session.onSecondWind = async () => {
    const foe = oppLegend ? legendActor(oppLegend) : foeActor(info);
    stage.shockwave(oppLegend?.color ?? '#ff3355');
    impactFrame(1);
    await playCutscene(secondWindCutscene(foe, heroActor()));
    stage.setPosition(session.fen);
  };
  session.onRookRage = async () => {
    stage.shockwave('#ff4d6d');
    chatReact('blunder', 6);
    await playCutscene(rookRageCutscene(heroActor()));
  };
  session.onDesperation = async () => {
    stage.shockwave(HERO.color);
    await playCutscene(desperationCutscene(heroActor()));
  };
  if (opts.boss) {
    const bossL = opts.boss;
    session.onLastStand = async () => {
      stage.shockwave(bossL.color);
      await playCutscene(lastStandCutscene(legendActor(bossL), bossL.id));
    };
  }
  session.onBeat = async (kind) => {
    if (kind === 'blunder') chatReact('blunder');
    if (ui().settings.cutscenes === 'short' && kind !== 'blunder') return;
    await playCutscene(beatCutscene(kind, heroActor(), foeActor(info)));
  };
  session.onKi = (delta, why) => {
    window.dispatchEvent(new CustomEvent('gamb1t-energy', { detail: { delta, why } }));
    if (delta <= 0) ui().toast(why, 'info');
  };
  session.onEnd = async (r) => {
    s.hero.ki = Math.round(session.ki);
    sfx(r.result === 'win' ? 'win' : r.result === 'loss' ? 'lose' : 'turn');
    chatReact(/Flagged/.test(r.reason) ? (r.result === 'win' ? 'flag_win' : 'flag_loss') : opts.boss && r.result === 'win' ? 'boss_win' : r.result === 'win' ? 'win' : r.result === 'loss' ? 'loss' : 'win', 4);
    if (r.result === 'win') stage.celebrate(session.player);
    playMusic(r.result === 'win' ? 'victory' : 'none');
    await new Promise((res) => setTimeout(res, 900));
    const foe = foeActor(info);
    if (!opts.boss && !opts.event) await playCutscene(battleEndCutscene(heroActor(), foe, r.result, r.reason));
    // casualties
    const lostMine = session.lost[session.player];
    const lines: string[] = [];
    const ratingBefore = s.rating;
    const peakBefore = s.peakRating ?? s.rating;
    const delta = opts.practice ? 0 : updateRating(s, info.ratedAs ?? info.opponentRating, r.result === 'win' ? 1 : r.result === 'draw' ? 0.5 : 0, info.kind === 'boss' || info.kind === 'final' ? 32 : 20);
    lines.push(opts.practice ? 'Practice game: unrated' : `Rating ${delta >= 0 ? '+' : ''}${delta} → ${s.rating}`);
    // the career profile: every rated game, every journey and event
    if (!opts.practice) {
      const cat: GameCategory = opts.match ? 'match' : opts.event ? 'event' : opts.alien ? 'witty' : info.kind === 'boss' || info.kind === 'final' ? 'boss' : info.kind === 'duel' ? 'duel' : info.ref.startsWith('guard') || info.format === 'blitz' ? 'guard' : 'elite';
      const cd = recordGame(info.ratedAs ?? info.opponentRating, r.result, cat, info.kind === 'boss' || info.kind === 'final' || (opts.event && !opts.match) ? 32 : 20);
      recordGrades(Object.values(session.quality));
      const won = grantProgress(loadProfile().peak);
      if (won.length) lines.push(`Unlocked: ${won.map((c) => c.name).join(', ')} (equip it under Items)`);
      lines.push(`Career rating ${cd >= 0 ? '+' : ''}${cd} → ${loadProfile().rating}`);
      const gr = Object.values(session.quality);
      const br = gr.filter((g) => g === 'brilliant').length;
      const bl = gr.filter((g) => g === 'blunder').length;
      if (gr.length >= 6) {
        const acc = Math.round((gr.filter((g) => g === 'best' || g === 'brilliant' || g === 'good').length / gr.length) * 100);
        lines.push(`Accuracy ${acc}%${br ? ` · ${br} brilliant!!` : ''}${bl ? ` · ${bl} blunder${bl > 1 ? 's' : ''}` : ''}`);
      }
    }
    // survivors gain experience
    const promoted: typeof s.retinue.troops = [];
    if (!opts.event) for (const t of s.retinue.troops) if (addXp(t, Math.round((r.result === 'win' ? 35 : 15) * (1 + fx().xp)))) promoted.push(t);
    if (promoted.length) {
      lines.push(`Promoted: ${promoted.map((t) => t.name).join(', ')}`);
      sfx('promote');
      await playCutscene(promotionCutscene(heroActor(), promoted[0].name, promoted[0].type, RANK_NAMES[promoted[0].rank] ?? 'Veteran'));
    }
    s.stats.fights++;
    if (r.result === 'win') s.stats.wins++;
    else if (r.result === 'loss') s.stats.losses++;
    s.stats.sacrifices += session.moments.filter((m) => m.by === 'player' && m.id.endsWith('sac')).length;
    battle!.outcome = { result: r, lines };
    bump();
    if (!opts.event) await checkMilestone(ratingBefore, peakBefore);
  };
  runtime.setStage(stage);
  ui().set({ screen: 'battle' });
  playMusic(opts.alien ? (info.kind === 'final' ? 'orbit' : 'alien') : info.kind === 'final' ? 'final' : info.kind === 'boss' ? 'boss' : info.kind === 'elite' && info.format === 'blitz' ? 'guard' : 'battle');
  await new Promise((r) => setTimeout(r, 500));
  if (opts.intro) await playCutscene(opts.intro);
  else if (oppLegend) await playCutscene(battleStartCutscene(heroActor(), legendActor(oppLegend), REGION_BY_ID[regionAt(s.hero.x, s.hero.z).id].name, false, oppLegend.id));
  bump();
  pendingFight = opts;
  session.start();
}

/** The most recent finished battle (kept after the stage is torn down). */
let lastOutcome: { result: SessionResult; lines: string[] } | null = null;

let pendingFight: { boss?: Legend; final?: boolean; event?: boolean; onWin: () => Promise<void> | void; onLoss: () => Promise<void> | void; onDraw?: () => Promise<void> | void } | null = null;

/** Called by the result panel: return to the world and run win/loss consequences. */
export async function leaveBattle() {
  const b = battle;
  const opts = pendingFight;
  pendingFight = null;
  lastOutcome = b?.outcome ?? null;
  if (opts?.event) {
    // special events never touch your journey: back to the title screen
    b?.session.dispose();
    b?.stage.dispose();
    battle = null;
    eventMode = false;
    const res = b?.outcome?.result.result;
    quitToTitle();
    if (res === 'win') await opts.onWin();
    else if (res === 'draw') await opts.onDraw?.();
    else await opts.onLoss();
    return;
  }
  enterWorld();
  battle = null;
  if (!b?.outcome || !opts) return;
  if (b.outcome.result.result === 'win') await opts.onWin();
  else await opts.onLoss();
  save();
  bump();
}

async function onMoment(m: MomentEvent) {
  const s = A();
  if (!battle) return;
  const b = battle.info;
  const key = `${m.id}-${m.by}`;
  const seenBefore = s.cutscenesSeen.includes(key);
  if (!seenBefore) s.cutscenesSeen.push(key);
  const short = ui().settings.cutscenes === 'short' || seenBefore;
  battle.stage.playCinematic('dolly', m.square, 1.6);
  const foe = foeActor(b);
  if (m.id === 'en_passant' && m.by === 'player') {
    chatReact('en_passant');
    if (battle.superPassant) {
      unlockTrophy('holy-hell');
      await playCutscene(holyHellCutscene(heroActor()));
      battle.session.freezeEnemy(3, 2);
      battle.session.ki = Math.min(100, battle.session.ki + 30);
      window.dispatchEvent(new CustomEvent('gamb1t-energy', { detail: { delta: 30, why: 'HOLY HELL' } }));
      return;
    }
    await playCutscene(passantCameoCutscene(heroActor()));
    return;
  }
  if (m.by === 'player' && m.id.endsWith('sac')) chatReact('sacrifice');
  await playCutscene(momentCutscene(m.id, m.by, heroActor(), foe, m.san, short, b.opponentLegend ?? undefined));
}

/** Apply a standard format (clock and rules) to a battle. */
function setFormat(info: BattleInfo, id: FormatId) {
  info.format = id;
  info.clock = FORMATS[id].clock ? { ...FORMATS[id].clock! } : undefined;
}

function baseInfo(kind: BattleInfo['kind'], terrain: BattleTerrain, ref: string, rating: number, name: string, legend: string | null): BattleInfo {
  const s = A();
  return {
    id: `${kind}-${ref}-${Date.now()}`,
    kind,
    terrain,
    playerColor: 'w',
    opponentRating: Math.round(rating),
    opponentName: name,
    opponentLegend: legend,
    whiteMissing: [],
    blackMissing: [],
    seed: hashString(`${ref}-${s.stats.fights}-${s.seed}`),
    notes: [],
    phases: [],
    ref,
  };
}

function startElite(e: WorldEntity, ambush: boolean) {
  const s = A();
  const enemy = PIECE_ENEMY[e.data] ?? PIECE_ENEMY.r;
  const reg = REGION_BY_ID[e.region];
  const info = baseInfo('elite', reg.terrain, e.id, s.rating + enemy.ratingOffset + (reg.boss ? 40 : 0), enemy.name, null);
  // elites field thin squads: the warriors attack with only part of a set
  const rng = new Rng(hashString(e.id));
  const pool = ['a2', 'b2', 'c2', 'f2', 'g2', 'h2', 'b1', 'g1', 'c1', 'f1', 'a1', 'h1'];
  // full armies: the only board changes left in the game are the ones bosses make
  info.blackMissing = [];
  void rng;
  void pool;
  info.notes.push(ambush ? '!Ambush! You struck first: +20 Energy.' : 'An elite squad blocks your path.');
  if (ambush) s.hero.ki = Math.min(100, s.hero.ki + 20);
  setFormat(info, 'bullet');
  const foe: Actor = { ...npcActor(enemy.name), color: '#ff5d73' };
  fight(info, {
    intro: battleStartCutscene(heroActor(), foe, `${enemy.title} · ${reg.name}`, !firstTime(`elite-${enemy.piece}`), undefined, enemy.piece),
    onWin: () => {
      s.cleared.push(e.id);
      const g = addGold(enemy.gold);
      s.hero.ki = Math.min(100, s.hero.ki + 20);
      ui().openModal({ kind: 'reward', title: `${enemy.name} defeated`, lines: [`+${g} gold`, '+20 Energy', ...(lastOutcome?.lines ?? [])] });
      world?.refresh(s);
    },
    onLoss: async () => {
      s.defeated.push(e.id);
      hurt(35, `The ${enemy.name} overwhelms you!`);
      await checkDeath(null);
      world?.refresh(s);
    },
  });
}

function prepareWanderer(e: WorldEntity) {
  const s = A();
  const L = LEGEND_BY_ID[e.data];
  const info = baseInfo('duel', 'plains', e.id, s.rating + 80, L.name, L.id);
  info.whiteMissing = [];
  info.playerColor = new Rng(hashString(e.id)).chance(0.5) ? 'w' : 'b';
  info.notes.push(`${L.name} blocks your road and wants what you carry. Full sets, no tricks. Win, and their relic is yours.`);
  setFormat(info, 'duel');
  ui().openModal({ kind: 'prefight', battle: info });
}

function prepareBoss(e: WorldEntity) {
  const s = A();
  alienQuip('boss', true);
  const beatenGuards = (s.guards ?? []).filter((g) => g.startsWith(e.data + ':')).length;
  if (beatenGuards < 2) {
    ui().toast(`${LEGEND_BY_ID[e.data].name}'s throne is sealed. Defeat both throne guards first (${beatenGuards}/2).`, 'bad');
    sfx('error');
    freezeWorld(false);
    return;
  }
  const L = LEGEND_BY_ID[e.data];
  const reg = REGION_BY_ID[e.region];
  const final = e.region === 'citadel';
  const info = baseInfo(final ? 'final' : 'boss', reg.terrain, e.data, bossRating(s, L.id), L.name, L.id);
  info.phases = BOSS_PHASES[L.id] ?? [];
  setFormat(info, final ? 'final' : 'boss');
  info.phaseOne = PHASE_ONE[L.id];
  info.skyPreset = reg.sky;
  info.notes.push(`${info.phases.length + 1} phases. ${L.perk.name}.`);
  ui().openModal({ kind: 'prefight', battle: info });
}


/** A throne guard: a short full game against a thinned squad, on the clock. */
async function startGuard(e: WorldEntity) {
  const s = A();
  alienQuip('guard');
  const g = GUARD_BY_ID[e.data];
  if (!g || s.guards.includes(g.id)) return freezeWorld(false);
  const reg = REGION_BY_ID[e.region];
  const boss = LEGEND_BY_ID[g.boss];
  const thrones = Object.keys(s.bosses).length;
  const info = baseInfo('elite', reg.terrain, e.id, s.rating - 60 + thrones * 30 + (g.boss === 'mugnus' ? 120 : 0), g.name, null);
  info.opponentPortrait = g.spec;
  info.opponentColor = boss.color;
  setFormat(info, 'blitz');
  const rng = new Rng(hashString(g.id));
  info.blackMissing = [];
  void rng;
  info.notes.push(`${g.title}. Defeat both guards to unseal ${boss.name}'s throne.`);
  const first = firstTime(`guard-${g.id}`);
  if (first) await playCutscene(guardStagingCutscene(e.id, g));
  fight(info, {
    intro: guardIntroCutscene(heroActor(), g, first, first),
    onWin: async () => {
      s.guards.push(g.id);
      const remaining = GUARDS[g.boss].filter((x) => !s.guards.includes(x.id)).length;
      await playCutscene(guardOutroCutscene(heroActor(), g, true, remaining));
      addGold(40);
      s.hero.ki = Math.min(100, s.hero.ki + 20);
      world?.refresh(s);
      ui().toast(remaining ? `${g.name} falls. One guard remains.` : `${boss.name}'s throne is unsealed!`, 'relic');
    },
    onLoss: async () => {
      await playCutscene(guardOutroCutscene(heroActor(), g, false, 2));
      hurt(30, `${g.name} drives you back!`);
      await checkDeath(null);
      world?.refresh(s);
    },
  });
}

/** Witty Alien's questline: three sightings, then chess on the mothership. */
async function startSighting(e: WorldEntity) {
  const s = A();
  const i = +e.data;
  if (s.twist) return i === 3 && !s.wittyFate ? startOrbit(e) : freezeWorld(false);
  if (i !== (s.alien ?? 0)) return freezeWorld(false);
  const mothership = i === 3;
  if (firstTime(`ufo-stage-${i}`))
    await playCutscene({
      id: `ufo-stage-${i}`,
      accent: ALIEN.color,
      shots: [{ type: 'world', focus: e.id, move: 'rise', duration: 2.8, text: mothership ? 'A tractor beam hums over the hill. Something enormous is waiting in the clouds.' : 'Strange green lights hover over the clearing...', transition: 'iris' }],
    });
  chatReact('alien');
  const info = baseInfo('duel', 'plains', `ufo-${i}`, Math.max(300, s.rating + (mothership ? 160 : 20 + i * 50)), ALIEN.name, null);
  // Witty always plays White, always 1.e4, and dreams of the Caro-Kann
  info.playerColor = 'b';
  info.whiteMissing = [];
  info.opponentPortrait = ALIEN.spec;
  info.opponentColor = ALIEN.color;
  setFormat(info, mothership ? 'boss' : 'blitz');
  if (mothership) info.phaseOne = MOTHERSHIP_PHASE_ONE;
  if (mothership) info.phases = MOTHERSHIP_PHASES.map((p) => ({ ...p, effects: p.effects.map((x) => ({ ...x })) })) as any;
  info.notes.push('!Witty Alien plays White and opens 1.e4. Answer with the Caro-Kann (1...c6) if you dare: he has a gambit for that.');
  info.notes.push(mothership ? 'Chess above the clouds. Alien phases: Tractor Beam and Warp Drive.' : ['First contact: a normal game. Mostly.', 'Your techniques are jammed.', 'Your knights were abducted.'][i]);
  fight(info, {
    theme: mothership ? 'sky' : undefined,
    noTechniques: i === 1,
    alien: true,
    intro: mothership ? mothershipIntroCutscene(heroActor()) : sightingIntroCutscene(heroActor(), i),
    onWin: async () => {
      s.alien = i + 1;
      await playCutscene(mothership ? mothershipOutroCutscene(heroActor(), true) : sightingOutroCutscene(heroActor(), i, true));
      const lines = [`+${addGold(mothership ? 250 : 60)} gold`];
      if (mothership && !s.rewards.includes('board-alien')) {
        s.rewards.push('board-alien');
        lines.push('Unlocked: Alien Green board', 'Witty Alien now follows you');
      }
      world?.refresh(s);
      ui().openModal({ kind: 'reward', title: mothership ? 'Witty Alien joins you!' : 'The saucer retreats', lines: [...lines, ...(lastOutcome?.lines ?? [])], color: ALIEN.color });
      if (mothership) setTimeout(() => alienQuip('win', true), 1500);
    },
    onLoss: async () => {
      await playCutscene(mothership ? mothershipOutroCutscene(heroActor(), false) : sightingOutroCutscene(heroActor(), i, false));
    },
  });
}

/** The true final boss: Witty Alien in orbit. */
async function startOrbit(e: WorldEntity) {
  const s = A();
  if (firstTime('orbit-beam'))
    await playCutscene({
      id: 'orbit-beam',
      accent: ALIEN.color,
      shots: [{ type: 'world', focus: e.id, move: 'rise', duration: 3, text: 'The beam pulls you up, past the clouds, past the sky...', transition: 'iris' }],
    });
  const info = baseInfo('final', 'plains', 'orbit', Math.max(s.rating + 220, bossRating(s, 'mugnus') - 40), ALIEN.name, null);
  info.playerColor = 'b';
  info.opponentPortrait = ALIEN.spec;
  info.opponentColor = ALIEN.color;
  setFormat(info, 'final');
  info.phaseOne = ORBIT_PHASE_ONE;
  info.phases = ORBIT_PHASES.map((p) => ({ ...p, effects: p.effects.map((x) => ({ ...x })) })) as any;
  info.notes.push('!The true final battle. Phase III takes you to Planet Draughtonia for a game of checkers.');
  info.notes.push('Witty plays White. Phase I is the Alien Gambit itself.');
  fight(info, {
    final: true,
    theme: 'space',
    alien: true,
    intro: orbitIntroCutscene(heroActor()),
    onWin: async () => {
      await playCutscene(orbitOutroCutscene(heroActor(), true));
      const fate = (s.alien ?? 0) >= 4 ? 'redeemed' : 'caged';
      s.wittyFate = fate;
      await playCutscene(wittyFateCutscene(heroActor(), fate));
      world?.refresh(s);
      return finale();
    },
    onLoss: async () => {
      await playCutscene(orbitOutroCutscene(heroActor(), false));
    },
  });
}

/** Phase III of the orbit battle: a full game of checkers on Witty's home planet. */
async function checkersPhase(session: BattleSession, chessStage: BattleStage) {
  const s = A();
  await playCutscene(checkersIntroCutscene(heroActor()));
  ui().set({ holdClock: true });
  const depth = { squire: 2, knight: 3, lord: 4, grandmaster: 5, legend: 6 }[s.difficulty as string] ?? 4;
  const cs = new CheckersSession(depth);
  const stage = new BattleStage({ terrain: 'plains', whiteColor: HERO.color, blackColor: ALIEN.color, orientation: 'w', seed: 64, theme: 'planet', boardSkin: 'board-draughtonia' });
  stage.setCheckers(cs.board);
  cs.onAnimate = (m) =>
    new Promise((res) => {
      sfx(m.caps.length ? 'capture' : 'move');
      stage.animateCheckers(m, () => res());
    });
  const taunts = {
    a: ['Jump! Jump! I love this game.', 'On Draughtonia, that is called a snack.', 'You are thinking like a chess player. Think FLATTER.'],
    p: ['Hey! That disc had a family!', 'A double jump?! Who taught you that?', 'Okay. Okay. That was a good one.'],
  };
  let tauntN = 0;
  cs.onEvent = (kind, side) => {
    if ((kind === 'capture' || kind === 'multi') && (side === 'a' || kind === 'multi') && tauntN++ % 2 === 0) {
      const pool = taunts[side];
      ui().sayQuip('alien', pool[Math.floor(Math.random() * pool.length)]);
    }
    if (kind === 'crown') {
      sfx('promote');
      ui().toast(side === 'p' ? 'KINGED! Your disc can now move backwards.' : 'Witty crowned a king!', side === 'p' ? 'relic' : 'bad');
      chatReact('checkers', 3);
    } else if (kind === 'multi') {
      impactFrame(0.7);
      chatReact('checkers', 3);
    }
  };
  const result = await new Promise<'win' | 'loss' | 'draw'>((resolve) => {
    checkers = { session: cs, stage, done: resolve };
    runtime.setStage(stage);
    ui().set({ screen: 'checkers' });
    playMusic('checkers');
    setTimeout(() => cs.start(), 600);
  });
  checkers = null;
  runtime.setStage(chessStage);
  stage.dispose();
  ui().set({ screen: 'battle' });
  await playCutscene(checkersOutroCutscene(heroActor(), result));
  if (result === 'win') {
    unlockTrophy('checkers-win');
    session.removeEnemyPieces(2);
    session.ki = Math.min(100, session.ki + 40);
    window.dispatchEvent(new CustomEvent('gamb1t-energy', { detail: { delta: 40, why: 'Checkers champion' } }));
  } else if (result === 'loss') session.applyNow({ kind: 'restore', count: 2 });
  chessStage.setPosition(session.fen);
  ui().set({ holdClock: false });
  playMusic('orbit');
}

/** Called by the checkers result panel. */
export function leaveCheckers() {
  const c = checkers;
  if (c?.session.result) c.done(c.session.result);
}

/** After the mothership (and before the twist), Witty pops up now and then for a quick game. */
async function wittyAmbush() {
  const s = A();
  const i = s.ambushes ?? 0;
  freezeWorld(true);
  const info = baseInfo('duel', 'plains', `ambush-${i}`, Math.max(300, s.rating + 40), ALIEN.name, null);
  info.playerColor = 'b';
  info.opponentPortrait = ALIEN.spec;
  info.opponentColor = ALIEN.color;
  setFormat(info, 'blitz');
  info.notes.push('!Witty Alien ambush! He plays White, 1.e4, and he is still hoping for a Caro-Kann.');
  fight(info, {
    alien: true,
    intro: ambushIntroCutscene(heroActor(), i),
    onWin: async () => {
      s.ambushes = i + 1;
      unlockTrophy('ambush');
      await playCutscene(ambushOutroCutscene(heroActor(), i, true));
      ui().openModal({ kind: 'reward', title: 'Ambush repelled', lines: [`+${addGold(45)} gold`, ...(lastOutcome?.lines ?? [])], color: ALIEN.color });
    },
    onLoss: async () => {
      s.ambushes = i + 1;
      await playCutscene(ambushOutroCutscene(heroActor(), i, false));
    },
  });
}

/** Witty Alien (once he's joined) comments on what you're doing. */
export function alienQuip(kind: keyof typeof ALIEN_QUIPS, always = false) {
  const s = ui().adv;
  if (!s || (s.alien ?? 0) < 4) return;
  if (!always && Math.random() > 0.45) return;
  const pool = ALIEN_QUIPS[kind];
  ui().sayQuip('alien', pool[Math.floor(Math.random() * pool.length)]);
}

/** The Colosseum: a ladder of honourable-mention gladiators. One game each, real clocks, good rewards. */
async function enterColosseum(_e: WorldEntity) {
  const s = A();
  if (firstTime('colosseum')) await playCutscene(colosseumCutscene(heroActor()));
  const rank = s.arenaRank ?? 0;
  const g = GLADIATORS[rank];
  if (!g) {
    ui().toast('You are the Champion of the Colosseum. The crowd chants your name.', 'relic');
    return freezeWorld(false);
  }
  await playCutscene(colosseumWalkoutCutscene(_e.id, g));
  await playCutscene(gladiatorIntroCutscene(heroActor(), g, rank, GLADIATORS.length));
  startRace(g, rank, async (won) => {
    if (won) {
      s.arenaRank = rank + 1;
      const champion = s.arenaRank >= GLADIATORS.length;
      chatReact('arena_win', 5);
      await playCutscene(gladiatorOutroCutscene(heroActor(), g, true, champion));
      const lines = [`+${addGold(g.reward.gold)} gold`];
      const item = g.reward.unlock ? COSMETIC_BY_ID[g.reward.unlock] : null;
      if (item && !s.rewards.includes(item.id)) {
        s.rewards.push(item.id);
        await playCutscene(unlockCutscene(heroActor(), [item]));
        lines.push(`Unlocked: ${item.name}`);
      }
      // every second gladiator leaves a relic in the sand
      if (s.arenaRank % 2 === 0) {
        const relic = randomRelic(`arena-${s.arenaRank}`);
        if (relic) {
          grantRelic(relic.id);
          await playCutscene(relicCutscene(heroActor(), relic));
          lines.push(`Relic: ${relic.name} · ${relic.effectText}`);
        }
      }
      world?.refresh(s);
      ui().openModal({ kind: 'reward', title: champion ? 'Champion of the Colosseum!' : `${g.name} defeated`, lines, color: '#ffd166' });
    } else {
      await playCutscene(gladiatorOutroCutscene(heroActor(), g, false, false));
      ui().toast('The crowd jeers. Come back when you are ready.', 'bad');
    }
  });
}

/** The live puzzle race (Colosseum). */
export let race: { race: PuzzleRace; stage: BattleStage; gladiator: (typeof GLADIATORS)[number]; onDone: (won: boolean) => void } | null = null;

async function startRace(g: (typeof GLADIATORS)[number], rank: number, onDone: (won: boolean) => Promise<void>) {
  const s = A();
  freezeWorld(true);
  await loadPuzzles();
  const r = new PuzzleRace({ name: g.name, rank }, s.rating, s.seenPuzzles, hashString(`${g.id}-${Date.now()}`), FORMATS.race.clock!.base);
  const stage = new BattleStage({ terrain: 'plains', whiteColor: HERO.color, blackColor: g.spec.trim, orientation: 'w', seed: hashString(g.id), theme: 'desert', boardSkin: s.cosmetics?.board, pieceSkin: s.cosmetics?.pieces });
  r.isPaused = () => !!ui().cutscene || !!ui().modal || ui().holdClock;
  r.onPuzzle = (ps) => {
    stage.setPosition(ps.fen);
    ps.onAnimate = (m) =>
      new Promise((res) => {
        sfx(m.captured ? 'capture' : 'move');
        stage.animateMove(m as any, () => res());
      });
  };
  r.onPoint = (who, why) => {
    sfx(who === 'me' ? 'good' : 'bad');
    impactFrame(who === 'me' ? 0.6 : 0.4);
    if (who === 'me' && r.me % 3 === 0) chatReact('arena_win', 3);
    if (who === 'them' && why.startsWith('Strike')) chatReact('blunder', 3);
    window.dispatchEvent(new CustomEvent('gamb1t-race-point', { detail: { who, why } }));
  };
  race = { race: r, stage, gladiator: g, onDone: (won) => void onDone(won) };
  r.onEnd = (won) => {
    sfx(won ? 'win' : 'lose');
    playMusic(won ? 'victory' : 'none');
    s.stats.fights++;
    if (won) s.stats.wins++;
    else s.stats.losses++;
    s.seenPuzzles = [...s.seenPuzzles.slice(-500)];
    bump();
  };
  runtime.setStage(stage);
  ui().set({ modal: null, modalStack: [], screen: 'race' });
  playMusic('race');
  await new Promise((res) => setTimeout(res, 600));
  r.start();
}

/** Leave the race result screen. */
export async function leaveRace() {
  const rc = race;
  race = null;
  if (!rc) return;
  const won = rc.race.status === 'won';
  rc.race.dispose();
  enterWorld();
  rc.onDone(won);
  save();
  bump();
}

/** Start a fight that was confirmed on the pre-fight screen. */
export function confirmFight(info: BattleInfo) {
  const s = A();
  if (info.kind === 'duel') {
    const L = LEGEND_BY_ID[info.opponentLegend!];
    const ent = getWorld().entities.find((x) => x.id === info.ref)!;
    fight(info, {
      noTechniques: true,
      intro: wandererIntroCutscene(heroActor(), L),
      onWin: async () => {
        await playCutscene(wandererOutroCutscene(heroActor(), L, true));
        s.cleared.push(ent.id);
        const pool = RELICS.filter((r) => !r.crown && !s.relics.includes(r.id));
        const relic = pool.find((r) => r.id.includes(L.id.slice(0, 4))) ?? pool[0];
        const lines = [...(lastOutcome?.lines ?? [])];
        if (relic) {
          grantRelic(relic.id);
          await playCutscene(relicCutscene(heroActor(), relic));
          lines.unshift(`Relic: ${relic.name} — ${relic.effectText}`);
        }
        addGold(60);
        ui().openModal({ kind: 'reward', title: `${L.name} bows`, lines: [`"${L.lines.lose[0]}"`, ...lines, '+60 gold'], color: L.color });
        world?.refresh(s);
      },
      onLoss: async () => {
        await playCutscene(wandererOutroCutscene(heroActor(), L, false));
        ui().toast(`"${L.lines.win[0]}"`, 'bad');
      },
    });
    return;
  }
  if (info.kind === 'boss' || info.kind === 'final') {
    const L = LEGEND_BY_ID[info.opponentLegend!];
    const reg = REGIONS.find((r) => r.boss === L.id)!;
    ui().set({ modal: null, modalStack: [] });
    const thrones = Object.keys(s.bosses).length;
    const staged = firstTime(`stage-${L.id}`) ? playCutscene(bossStagingCutscene(L, thrones)) : Promise.resolve();
    staged.then(() =>
    fight(info, {
      boss: L,
      final: info.kind === 'final',
      intro: bossIntroCutscene(heroActor(), L, reg.name, info.kind === 'final', !firstTime(`boss-${L.id}`), Object.keys(s.bosses).length),
      onWin: async () => {
        await playCutscene(bossFallCutscene(heroActor(), L, /checkmate/i.test(lastOutcome?.result.reason ?? 'checkmate')));
        // every fallen legend leaves its Crown relic behind
        const crown = RELIC_BY_ID[CROWN_RELIC[L.id]];
        if (crown && !s.relics.includes(crown.id)) {
          grantRelic(crown.id);
          await playCutscene(relicCutscene(heroActor(), crown));
          ui().toast(`Crown relic: ${crown.name} · ${crown.effectText}`, 'relic');
        }
        if (info.kind === 'final') {
          s.bosses[L.id] = 'spared';
          return finale();
        }
        if (!s.shards.includes(L.id)) s.shards.push(L.id);
        ui().openModal({ kind: 'choice', bossId: L.id });
      },
      onLoss: async () => {
        hurt(s.hero.maxHp, `${L.name} wins.`);
        await heroFalls(legendActor(L));
      },
    }),
    );
  }
}

/** The Crown relic each legend guards (its vault study matches the realm). */
const CROWN_RELIC: Record<string, string> = {
  nakamora: 'crown_opera', tahl: 'crown_philidor', fyscher: 'crown_reti', kasparoth: 'crown_legal',
  karpoff: 'crown_lucena', anandar: 'crown_saavedra', mugnus: 'crown_riddle',
};

/** The spare / absorb choice after a boss. */
export async function bossChoice(bossId: string, choice: 'spared' | 'absorbed') {
  const s = A();
  const L = LEGEND_BY_ID[bossId];
  s.bosses[bossId] = choice;
  const tech = Object.values(TECH_BY_ID).find((t) => t.source === bossId);
  if (tech && !s.techniques.includes(tech.id)) {
    s.techniques.push(tech.id);
    if (s.equipped.length < 3) s.equipped.push(tech.id);
  }
  if (choice === 'absorbed') {
    s.hero.maxHp += 15;
    s.hero.hp = s.hero.maxHp;
  } else {
    addGold(150);
  }
  ui().set({ modal: null, modalStack: [] });
  chatReact(choice === 'absorbed' ? 'absorb' : 'spare', 5);
  await playCutscene(choiceAftermath(heroActor(), L, choice, tech?.name ?? 'their technique'));
  // elsewhere, a surviving legend hears the news
  const survivors = BOSS_ORDER.filter((id) => id !== bossId && !s.bosses[id]);
  if (survivors.length) {
    const rival = survivors.find((id) => RIVALRIES[`${id}<${bossId}`]);
    const ring = survivors.filter((id) => id !== 'mugnus');
    const who = rival ?? (ring.length ? ring[Math.floor(Math.random() * ring.length)] : 'mugnus');
    await playCutscene(mourningCutscene(who, bossId, choice));
  }
  world?.refresh(s);
  const left = 6 - s.shards.length;
  ui().toast(left > 0 ? `Crown shard claimed! ${left} throne${left === 1 ? '' : 's'} remain before the Citadel opens.` : 'All six shards gathered! The Citadel barrier falls.', 'relic');
  if (left === 0) {
    impactFrame(1);
    if (firstTime('barrier')) {
      await playCutscene(barrierBreakCutscene(heroActor()));
      if (firstTime('passant-reveal')) await playCutscene(passantRevealCutscene(heroActor()));
    }
  }
  save();
  freezeWorld(false);
}

async function finale() {
  const s = A();
  if (!s.twist) {
    // Mugnus falls... and the real villain shows up
    s.twist = true;
    chatReact('twist', 8);
    await playCutscene(wittyTwistCutscene(heroActor()));
    s.tracked = 'orbit';
    world?.refresh(s);
    save();
    ui().toast('Witty Alien has stolen the Crown. Follow the green beam at the edge of the Citadel.', 'relic');
    freezeWorld(false);
    return;
  }
  const choices = Object.entries(s.bosses).filter(([id]) => id !== 'mugnus').map(([, c]) => c);
  const kind = choices.every((c) => c === 'spared') ? 'peacemaker' : choices.every((c) => c === 'absorbed') ? 'devourer' : 'champion';
  s.ending = kind;
  save();
  const cast = {
    spared: Object.entries(s.bosses).filter(([id, c]) => id !== 'mugnus' && c === 'spared').map(([id]) => id),
    absorbed: Object.entries(s.bosses).filter(([id, c]) => id !== 'mugnus' && c === 'absorbed').map(([id]) => id),
    alien: (s.alien ?? 0) >= 4,
    witty: s.wittyFate,
    champion: (s.arenaRank ?? 0) >= GLADIATORS.length,
    secrets: [(s.secrets ?? []).length, SECRETS.length] as [number, number],
  };
  await playCutscene(endingCutscene(heroActor(), kind, cast));
  ui().set({ screen: 'ending' });
  playMusic('ending');
}

// ---------------------------------------------------------------- puzzles

export async function openPuzzle(opts: { puzzle?: Puzzle; target?: number; piece?: PieceType; title: string; subtitle: string; retries?: number; minMoves?: number; terrain?: BattleTerrain; enemy?: { name: string; spec: ReturnType<typeof npcSpec> | null; piece?: PieceType } | null; onDone: (solved: boolean) => void }) {
  const s = A();
  freezeWorld(true);
  await loadPuzzles();
  const p =
    opts.puzzle ??
    pickPuzzle(opts.target ?? s.rating, { piece: opts.piece, seen: s.seenPuzzles, rng: new Rng(hashString(`${s.stats.puzzles}-${Date.now()}`)), minMoves: opts.minMoves });
  s.seenPuzzles = [...s.seenPuzzles.slice(-500), p.id];
  const session = new PuzzleSession(p, (opts.retries ?? 0) + fx().retry);
  const stage = new BattleStage({ terrain: opts.terrain ?? 'plains', whiteColor: session.solver === 'w' ? HERO.color : '#6d6875', blackColor: session.solver === 'b' ? HERO.color : '#6d6875', orientation: session.solver, seed: hashString(p.id), theme: dungeon ? undefined : regionAt(s.hero.x, s.hero.z).id, boardSkin: s.cosmetics?.board, pieceSkin: s.cosmetics?.pieces });
  stage.setPosition(p.fen);
  const clashMode = ui().settings.clashes;
  session.onAnimate = (m) =>
    new Promise((res) => {
      if (m.captured && clashMode === 'all' && m.color === session.solver) {
        sfx('whoosh');
        stage.clash(m as any, () => {
          sfx('impact');
          impactFrame(0.8);
        }, () => res());
      } else {
        sfx(m.captured ? 'capture' : 'move');
        stage.animateMove(m as any, () => res());
      }
    });
  puzzle = { session, stage, title: opts.title, subtitle: opts.subtitle, enemy: opts.enemy ?? null, onDone: opts.onDone };
  ui().set({ modal: null, modalStack: [], screen: 'puzzle' });
  runtime.setStage(stage);
  playMusic(dungeon ? 'training' : 'battle');
  bump();
  setTimeout(() => session.start(), 900);
}

export async function finishPuzzle(solved: boolean) {
  const s = A();
  if (!puzzle) return;
  const pz = puzzle;
  puzzle = null;
  s.stats.puzzles++;
  const ratingBefore = s.rating;
  const peakBefore = s.peakRating ?? s.rating;
  const delta = updateRating(s, pz.session.puzzle.rating, solved ? 1 : 0, 12);
  if (pz.enemy) await playCutscene(skirmishCutscene(heroActor(), pz.enemy.name, solved));
  await checkMilestone(ratingBefore, peakBefore);
  ui().toast(`${solved ? 'Victory' : 'Defeat'} · Rating ${delta >= 0 ? '+' : ''}${delta}`, solved ? 'good' : 'bad');
  if (dungeon) {
    runtime.setStage(dungeon.stage);
    ui().set({ screen: 'dungeon' });
    pz.stage.dispose();
  } else enterWorld();
  await pz.onDone(solved);
  save();
  bump();
}

// ---------------------------------------------------------------- dungeons

function enterDungeon(e: WorldEntity) {
  const s = A();
  const reg = REGION_BY_ID[e.region];
  const color = reg.boss ? LEGEND_BY_ID[reg.boss].color : '#ffd166';
  const twistId: TrialTwist = REALM_TWIST[e.region] ?? 'classic';
  const twist = TRIAL_TWISTS[twistId];
  const stage = new DungeonStage(
    {
      onPrompt: (label) => ui().set({ prompt: label }),
      onPedestal: () => dungeonPedestal(),
      onChest: () => dungeonChest(),
      onExit: () => leaveDungeon(),
      onFall: () => {
        hurt(10, 'You fall into the clouds!');
        if (A().hero.hp <= 0) {
          leaveDungeon();
          heroFalls(null);
        }
      },
      onToast: (t) => ui().toast(t, 'good'),
    },
    color,
    hashString(e.id),
    reg.sky === 'night' || reg.sky === 'storm' ? 'dusk' : reg.sky,
    twistId,
  );
  dungeon = { stage, entity: e };
  runtime.setStage(stage);
  ui().set({ screen: 'dungeon', prompt: null, titleCard: { kanji: '試', chapter: `The Trial · ${twist.name}`, name: reg.name, blurb: twist.rule, color } });
  playMusic('training');
  sfx('flash');
  if (firstTime(`dungeon-${e.id}`)) {
    stage.frozen = true;
    playCutscene(dungeonCutscene(heroActor(), reg.name, color, { id: twistId, ...twist })).then(() => {
      if (dungeon?.stage === stage) stage.frozen = false;
    });
  }
  void s;
}

const DUNGEON_STUDY: Partial<Record<BiomeId, string>> = { sakura: 'opera', forest: 'philidor', snow: 'reti', volcano: 'legal', marsh: 'lucena', desert: 'saavedra' };

function dungeonPedestal() {
  if (!dungeon) return;
  const st = studyPuzzle(DUNGEON_STUDY[dungeon.entity.region] ?? 'opera');
  dungeon.stage.frozen = true;
  openPuzzle({
    puzzle: st ?? undefined,
    title: st?.name ?? 'The Master Position',
    subtitle: st?.goal ?? 'Find the master move',
    retries: 2,
    onDone: (ok) => {
      if (!dungeon) return;
      dungeon.stage.frozen = false;
      if (ok) dungeon.stage.pedestalSolved();
      else ui().toast('The position resets. Study it again.', 'bad');
    },
  });
}

async function dungeonChest() {
  const s = A();
  if (!dungeon) return;
  dungeon.stage.chestOpened();
  const e = dungeon.entity;
  if (!s.cleared.includes(e.id)) s.cleared.push(e.id);
  s.hero.maxHp += 10;
  s.hero.hp = s.hero.maxHp;
  addGold(50);
  const pool = RELICS.filter((r) => !r.crown && !s.relics.includes(r.id));
  const relic = pool[hashString(e.id) % Math.max(1, pool.length)];
  const lines = ['+10 max HP', '+50 gold'];
  if (relic) {
    grantRelic(relic.id);
    dungeon.stage.frozen = true;
    await playCutscene(relicCutscene(heroActor(), relic));
    dungeon.stage.frozen = false;
    lines.unshift(`${relic.name}: ${relic.effectText}`);
  }
  ui().openModal({ kind: 'reward', title: 'Trial Complete!', lines, color: '#ffd166' });
  save();
}

export function leaveDungeon() {
  if (!dungeon) return;
  const d = dungeon;
  dungeon = null;
  if (document.pointerLockElement) document.exitPointerLock();
  enterWorld();
  world?.teleport(d.entity.x, d.entity.z + 6);
  d.stage.dispose?.();
  ui().set({ prompt: null });
}

// ---------------------------------------------------------------- shop

export function buy(item: 'elixir' | 'tonic' | 'revive') {
  const s = A();
  const price = item === 'elixir' ? 40 : item === 'tonic' ? 50 : 30;
  if (s.gold < price) {
    ui().toast('Not enough gold.', 'bad');
    sfx('error');
    return;
  }
  if (item === 'elixir') s.elixirs++;
  else s.hero.ki = Math.min(100, s.hero.ki + 40);
  s.gold -= price;
  sfx('good');
  bump();
}

/** Buy one of a lore merchant's goods. */
export function buyGood(peddlerId: string, goodId: string) {
  const s = A();
  const pd = PEDDLER_BY_ID[peddlerId];
  const g = pd?.goods.find((x) => x.id === goodId);
  if (!g) return;
  if (s.gold < g.price) {
    ui().toast('Not enough gold.', 'bad');
    sfx('error');
    return;
  }
  if (g.unlock) {
    if (s.rewards.includes(g.unlock)) return ui().toast('You already own that.', 'info');
    s.rewards.push(g.unlock);
    ui().toast(`Unlocked: ${COSMETIC_BY_ID[g.unlock]?.name ?? g.name}. Equip it in the Collection.`, 'relic');
  } else if (g.item) {
    const have = s.items[g.item] ?? 0;
    if (g.max && have >= g.max) return ui().toast(`You can only carry ${g.max}.`, 'info');
    s.items[g.item] = have + (g.item === 'eval_rental' || g.item === 'fortress_tea' ? 3 : 1);
    ui().toast(`Bought: ${g.name}.`, 'good');
  } else if (g.instant === 'heal_hero') {
    if (s.hero.hp >= s.hero.maxHp) return ui().toast('You are already at full health.', 'info');
    s.hero.hp = s.hero.maxHp;
    ui().toast('Fully healed. The hippo looks pleased. Probably.', 'good');
  }
  s.gold -= g.price;
  sfx('good');
  unlockTrophy('buy-good');
  chatReact('cosmetic', 2);
  save();
  bump();
}

export function warmEngine() {
  engine.init();
}

export { useUI, RELIC_BY_ID };

/** test hook: run the end-of-story sequence */
export const __finale = () => finale();
export { trainingTarget as __trainingTarget } from '../adventure/training';
