import type { Army, BuildingId, Faction, GameState } from '../core/types';
import {
  applyBattle, armiesOf, armyAt, atWar, autoResolve, build, BUILDINGS, commandMove, faction, isHostileCastle, log, pathTo,
  player, raiseArmy, reachable, recruit, recruitCost, regionsOf, withRng,
} from '../core/game';
import { hexDistance } from '../world/hex';
import { troopsSummary } from '../core/game';
import { trainType } from '../army/troops';
import { LEGEND_BY_ID } from '../data/legends';

/** Run every AI faction's turn. Battles against the player are queued into s.pending. */
export function runAiTurns(s: GameState) {
  for (const f of s.factions) {
    if (f.isPlayer || !f.alive) continue;
    aiEconomy(s, f);
    for (const a of armiesOf(s, f.id)) aiArmy(s, f, a);
  }
}

function aiEconomy(s: GameState, f: Faction) {
  const regs = regionsOf(s, f.id);
  // training: AI converts insight into xp
  for (const a of armiesOf(s, f.id)) {
    if (f.insight >= 6) {
      f.insight -= 6;
      const type = withRng(s, (r) => r.pick(['p', 'n', 'b', 'r', 'q'] as const));
      trainType(a, type, 30 + Math.round(f.rating / 60));
    }
    if (recruitCost(a) > 0 && f.gold >= recruitCost(a) + 20) recruit(s, a.id);
  }
  // build something useful
  const prefs: BuildingId[] = f.aggression > 0.6 ? ['infirmary', 'market', 'forge', 'academy', 'walls'] : ['market', 'walls', 'infirmary', 'academy', 'watchtower'];
  for (const r of regs) {
    if (f.gold < 120) break;
    const b = prefs.find((p) => !r.buildings.includes(p));
    if (b && f.gold - BUILDINGS[b].cost > 60) build(s, r.id, b);
  }
  // surplus gold hires masters to train the troops
  while (f.gold > 320) {
    const armies = armiesOf(s, f.id);
    if (!armies.length) break;
    f.gold -= 60;
    const a = withRng(s, (r) => r.pick(armies));
    const type = withRng(s, (r) => r.pick(['p', 'n', 'b', 'r', 'q'] as const));
    trainType(a, type, 40);
  }
  // raise armies
  if (f.gold >= 230 && regs.length >= 3) {
    const r = regs.find((x) => !armyAt(s, x.center));
    if (r) raiseArmy(s, r.id);
  }
}

function aiArmy(s: GameState, f: Faction, a: Army) {
  const sum = troopsSummary(a);
  const at = s.map.tiles[a.tile];
  // retreat & heal when battered
  if (sum.healthy < 9) {
    const home = regionsOf(s, f.id)
      .map((r) => ({ r, d: hexDistance(at.col, at.row, s.map.tiles[r.center].col, s.map.tiles[r.center].row) }))
      .filter((x) => !armyAt(s, x.r.center) || armyAt(s, x.r.center) === a)
      .sort((x, y) => x.d - y.d)[0];
    if (home && home.r.center !== a.tile) stepToward(s, a, home.r.center);
    return;
  }

  // choose a target
  const p = player(s);
  // the realm gangs up on a runaway leader
  const total = s.regions.length;
  const leader = s.factions.filter((x) => x.alive).sort((x, y) => regionsOf(s, y.id).length - regionsOf(s, x.id).length)[0];
  const leaderShare = leader ? regionsOf(s, leader.id).length / total : 0;
  const targets: { tile: number; score: number }[] = [];
  for (const r of s.regions) {
    if (r.owner === f.id || !atWar(s, f.id, r.owner)) continue;
    if (r.truce > 0) continue;
    const c = s.map.tiles[r.center];
    const d = hexDistance(at.col, at.row, c.col, c.row);
    if (d > 14) continue;
    let score = 30 - d * 2.2 + r.wealth * 1.5 + r.garrisonMissing.length * 1.2;
    if (!r.owner) score += 6; // free holds are easy pickings
    else {
      const rel = f.rel[r.owner];
      score += (rel?.grudge ?? 0) * 0.15 + f.aggression * 8;
      if (r.owner === p.id) score += f.aggression * 6 + (s.turn < 8 ? -12 : 0); // early grace for the player
      if (r.isCapital) score += 4;
      if (leader && r.owner === leader.id && leader.id !== f.id && leaderShare > 0.28) score += 10;
    }
    const defender = armyAt(s, r.center);
    if (defender && defender.faction !== f.id) score -= troopsSummary(defender).strength * 0.4;
    targets.push({ tile: r.center, score });
  }
  // hostile armies nearby
  for (const o of s.armies) {
    if (o.faction === f.id || !atWar(s, f.id, o.faction)) continue;
    const t = s.map.tiles[o.tile];
    const d = hexDistance(at.col, at.row, t.col, t.row);
    if (d > 5) continue;
    const edge = sum.strength - troopsSummary(o).strength;
    if (edge < 4) continue;
    targets.push({ tile: o.tile, score: 18 - d * 2 + edge * 0.8 + f.aggression * 8 + (o.faction === p.id && s.turn < 8 ? -20 : 0) });
  }
  targets.sort((x, y) => y.score - x.score);
  const tgt = targets[0];
  if (!tgt || tgt.score < 4) return;

  const res = commandMove(s, a.id, tgt.tile);
  if (res.kind === 'battle') {
    const b = res.battle;
    if (b.playerColor) {
      s.pending.push({ kind: 'battle', battle: b });
      const L = LEGEND_BY_ID[f.legendId];
      log(s, `${L.name} attacks ${b.region !== null ? s.regions[b.region].name : 'your army'}!`, 'warn');
    } else {
      const o = autoResolve(s, b);
      applyBattle(s, b, o);
    }
  } else if (res.kind === 'blocked') {
    stepToward(s, a, tgt.tile);
  }
}

function stepToward(s: GameState, a: Army, goal: number) {
  const path = pathTo(s, a, goal);
  if (!path || !path.length) return;
  const reach = reachable(s, a);
  let dest = -1;
  for (const t of path) {
    if (isHostileCastle(s, a.faction, t)) break;
    if (reach.has(t) && !armyAt(s, t)) dest = t;
    else if (!reach.has(t)) break;
  }
  if (dest !== -1) commandMove(s, a.id, dest);
}

export function aiOpinionOfPlayer(s: GameState, fid: string) {
  const f = faction(s, fid)!;
  const rel = f.rel[s.playerId];
  return rel ? rel.respect - rel.grudge * 0.6 + rel.fear * 0.3 : 0;
}
