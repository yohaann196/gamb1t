import type { Army, BattleInfo, BuildingId, Faction, GameState, LogEntry, PieceType, Poi, PoiKind, Region, Relation, Troop } from './types';
import { Rng, hashString } from './rng';
import { generateMap, isWater, MAP_SIZES, moveCost, regionNeighbors } from '../world/mapgen';
import { hexDistance, neighbors } from '../world/hex';
import { LEGENDS, LEGEND_BY_ID } from '../data/legends';
import { RELICS, relicEffects } from '../data/relics';
import { healArmy, makeTroops, missingSlots, PIECE_VALUE, RECRUIT_COST, armyStrength, SLOTS } from '../army/troops';
import { regionName } from '../world/names';

export const SAVE_VERSION = 3;

export const DIFFICULTIES = [
  { id: 'squire', name: 'Squire', rating: 600, hints: 3, desc: 'New to the board. Gentle wardens, generous hints.' },
  { id: 'knight', name: 'Knight', rating: 1000, hints: 2, desc: 'You know the rules and a few tricks.' },
  { id: 'lord', name: 'Lord', rating: 1400, hints: 1, desc: 'Club player. The realm will test you.' },
  { id: 'grandmaster', name: 'Grandmaster', rating: 1900, hints: 1, desc: 'Serious opposition. Rivals do not forgive.' },
  { id: 'legend', name: 'Legend', rating: 2400, hints: 0, desc: 'For the immortals. No mercy, no hints.' },
] as const;

export const BUILDINGS: Record<BuildingId, { name: string; cost: number; desc: string }> = {
  infirmary: { name: 'Infirmary', cost: 40, desc: 'Armies in this region heal an extra turn of wounds each turn.' },
  academy: { name: 'Academy', cost: 50, desc: '+2 insight per turn. Drills held here give +50% experience.' },
  watchtower: { name: 'Watchtower', cost: 30, desc: 'Reveals the land for 5 hexes around.' },
  forge: { name: 'Forge', cost: 60, desc: 'Troops recruited here start as Veterans.' },
  market: { name: 'Market', cost: 45, desc: '+3 gold per turn.' },
  walls: { name: 'Walls', cost: 55, desc: 'Attackers storming this region start without their f-pawn.' },
};

export interface NewGameOptions {
  legendId: string;
  rating: number;
  difficulty: string;
  seed: number;
  size: keyof typeof MAP_SIZES;
  rivals: number;
}

export function newId(s: GameState, prefix: string) {
  return `${prefix}${s.nextId++}`;
}

export function rngFor(s: GameState): Rng {
  const r = new Rng(s.rngState);
  return r;
}

/** Use the game's persistent RNG for a block of logic. */
export function withRng<T>(s: GameState, fn: (r: Rng) => T): T {
  const r = new Rng(s.rngState);
  const out = fn(r);
  s.rngState = r.state;
  return out;
}

export function log(s: GameState, text: string, kind: LogEntry['kind'] = 'info') {
  s.log.push({ turn: s.turn, text, kind });
  if (s.log.length > 200) s.log.splice(0, s.log.length - 200);
}

export function faction(s: GameState, id: string | null | undefined): Faction | undefined {
  return id ? s.factions.find((f) => f.id === id) : undefined;
}

export function player(s: GameState): Faction {
  return s.factions.find((f) => f.id === s.playerId)!;
}

export function factionName(s: GameState, id: string | null): string {
  if (!id) return 'Free Holds';
  const f = faction(s, id);
  return f ? LEGEND_BY_ID[f.legendId].name : '???';
}

export function armiesOf(s: GameState, fid: string) {
  return s.armies.filter((a) => a.faction === fid);
}

export function armyAt(s: GameState, tile: number): Army | undefined {
  return s.armies.find((a) => a.tile === tile);
}

export function regionsOf(s: GameState, fid: string) {
  return s.regions.filter((r) => r.owner === fid);
}

export function relation(s: GameState, a: string, b: string): Relation {
  const fa = faction(s, a)!;
  if (!fa.rel[b]) fa.rel[b] = { respect: 0, grudge: 0, fear: 0, treaty: 'war', treatyTurns: 0 };
  return fa.rel[b];
}

export function atWar(s: GameState, a: string | null, b: string | null): boolean {
  if (a === b) return false;
  if (!a || !b) return true; // free holds are always hostile
  return relation(s, a, b).treaty === 'war';
}

export function setTreaty(s: GameState, a: string, b: string, t: Relation['treaty']) {
  relation(s, a, b).treaty = t;
  relation(s, b, a).treaty = t;
  relation(s, a, b).treatyTurns = 0;
  relation(s, b, a).treatyTurns = 0;
}

export function effects(s: GameState, fid: string) {
  const f = faction(s, fid)!;
  return relicEffects(f.relics);
}

export function hasPerk(s: GameState, fid: string | null, perk: string) {
  if (!fid) return false;
  const f = faction(s, fid);
  return !!f && LEGEND_BY_ID[f.legendId].perk.id === perk;
}

// ---------------------------------------------------------------- creation

export function createGame(opt: NewGameOptions): GameState {
  const rng = new Rng(opt.seed);
  const { map, regions } = generateMap(opt.seed, MAP_SIZES[opt.size]);
  const diff = DIFFICULTIES.find((d) => d.id === opt.difficulty) ?? DIFFICULTIES[2];

  const s: GameState = {
    version: SAVE_VERSION,
    seed: opt.seed,
    turn: 1,
    playerId: 'f0',
    difficulty: diff.id,
    map,
    regions,
    factions: [],
    armies: [],
    pois: [],
    explored: new Array(map.tiles.length).fill(0),
    flags: {},
    eventCooldowns: {},
    log: [],
    nextId: 1,
    hero: { tile: 0, stamina: 14, maxStamina: 14 },
    stats: { battlesWon: 0, battlesLost: 0, battlesDrawn: 0, puzzlesSolved: 0, puzzlesFailed: 0, sacrifices: 0, cutscenesSeen: [], regionsTaken: 0 },
    rngState: rng.state,
    pending: [],
    dialogueSeen: [],
  };

  // pick capitals by farthest-point sampling over decent-sized regions
  const bigRegions = regions.filter((r) => r.tiles.length >= 10);
  const pool = bigRegions.length >= opt.rivals + 1 ? bigRegions : regions;
  const capitals: Region[] = [rng.pick(pool)];
  const rc = (r: Region) => map.tiles[r.center];
  while (capitals.length < opt.rivals + 1 && capitals.length < pool.length) {
    let best: Region | null = null;
    let bd = -1;
    for (const r of pool) {
      if (capitals.includes(r)) continue;
      const d = Math.min(...capitals.map((c) => hexDistance(rc(r).col, rc(r).row, rc(c).col, rc(c).row)));
      if (d > bd) {
        bd = d;
        best = r;
      }
    }
    capitals.push(best!);
  }

  const rivalPool = rng.shuffle(LEGENDS.filter((l) => l.id !== opt.legendId).map((l) => l.id));
  const legendIds = [opt.legendId, ...rivalPool.slice(0, capitals.length - 1)];
  const usedColors = new Set<string>();
  legendIds.forEach((lid, i) => {
    const L = LEGEND_BY_ID[lid];
    const id = `f${i}`;
    const isPlayer = i === 0;
    let color = L.color;
    if (usedColors.has(color)) color = '#' + ((hashString(lid) & 0xffffff) | 0x404040).toString(16).padStart(6, '0');
    usedColors.add(color);
    const rivalRating = Math.round(opt.rating + rng.range(-120, 260) + (['kasparoth', 'mugnus', 'fyscher'].includes(lid) ? 80 : 0));
    const f: Faction = {
      id,
      legendId: lid,
      color,
      isPlayer,
      gold: isPlayer ? 120 : 140,
      insight: isPlayer ? 20 : 10,
      morale: 60,
      rating: isPlayer ? opt.rating : Math.max(400, rivalRating),
      ratingDev: 200,
      relics: [],
      alive: true,
      capital: capitals[i].id,
      rel: {},
      met: isPlayer,
      duelsWon: [],
      aggression: L.aggression,
    };
    s.factions.push(f);
    const cap = capitals[i];
    cap.owner = id;
    cap.isCapital = true;
    cap.capitalOf = id;
    cap.name = L.realm;
    cap.buildings = ['walls', 'infirmary'];
    cap.wealth += 2;
    const startRank = isPlayer ? 0 : opt.rating >= 1900 ? 1 : 0;
    s.armies.push({
      id: `a${s.nextId++}`,
      faction: id,
      tile: cap.center,
      troops: makeTroops(rng, `${id}t${s.nextId++}`, startRank),
      moves: 4,
      maxMoves: 4,
      name: isPlayer ? 'Royal Host' : `${L.name.split(' ').pop()}'s Host`,
      drills: 0,
    });
  });
  for (const a of s.factions) for (const b of s.factions) if (a !== b) relation(s, a.id, b.id);

  // Free holds: wardens scale with distance from the player capital
  const pc = rc(capitals[0]);
  for (const r of regions) {
    if (r.owner) continue;
    const c = rc(r);
    const d = hexDistance(c.col, c.row, pc.col, pc.row);
    const base = opt.rating - 380 + Math.min(500, d * 22);
    r.wardenRating = Math.max(300, Math.round(base + rng.range(-80, 80)));
    // free holds are weaker in material at first
    const nMissing = Math.max(0, 5 - Math.floor(d / 6)) + rng.int(0, 2);
    const candidates = SLOTS.filter((x) => x.type !== 'k').map((x) => x.slot);
    rng.shuffle(candidates);
    r.garrisonMissing = candidates.slice(0, nMissing);
  }

  // Points of interest
  placePois(s, rng);

  // Hero at player capital
  s.hero.tile = capitals[0].center;
  s.rngState = rng.state;
  s.flags.startRating = opt.rating;
  updateFog(s);
  log(s, `${LEGEND_BY_ID[opt.legendId].name} takes the throne of ${capitals[0].name}.`, 'event');
  return s;
}

function placePois(s: GameState, rng: Rng) {
  const { map } = s;
  const used = new Set<number>(s.regions.map((r) => r.center));
  const land = map.tiles.map((_, i) => i).filter((i) => !isWater(map.tiles[i].biome) && map.tiles[i].region !== -1 && !used.has(i));
  rng.shuffle(land);
  const crown = RELICS.filter((r) => r.crown).map((r) => r.id);
  const normal = rng.shuffle(RELICS.filter((r) => !r.crown).map((r) => r.id));
  const kinds: { kind: PoiKind; count: number }[] = [
    { kind: 'vault', count: crown.length },
    { kind: 'ruin', count: Math.min(normal.length, Math.round(s.regions.length * 0.45)) },
    { kind: 'shrine', count: Math.round(s.regions.length * 0.3) },
    { kind: 'master', count: Math.round(s.regions.length * 0.18) },
    { kind: 'cache', count: Math.round(s.regions.length * 0.25) },
    { kind: 'obelisk', count: 4 },
  ];
  const playerCap = map.tiles[s.regions[s.factions[0].capital].center];
  const placed: number[] = [];
  const NAMES: Record<PoiKind, string[]> = {
    vault: ['Sealed Vault', 'Crown Vault', 'Vault of the Sixty-Four'],
    ruin: ['Ruined Chapel', 'Forgotten Keep', 'Broken Tower', 'Sunken Hall', 'Old Battlefield'],
    shrine: ['Shrine of Caissa', 'Pawn Shrine', 'Wayside Altar'],
    master: ['Wandering Master', 'Hermit\'s Hut', 'Exiled Grandmaster'],
    cache: ['Abandoned Wagon', 'Smuggler\'s Cache', 'Hidden Treasury'],
    obelisk: ['Obelisk of Sight', 'Star Obelisk'],
  };
  let ci = 0;
  let ni = 0;
  for (const { kind, count } of kinds) {
    let n = 0;
    for (const t of land) {
      if (n >= count) break;
      if (placed.includes(t)) continue;
      const tt = map.tiles[t];
      if (placed.some((p) => hexDistance(map.tiles[p].col, map.tiles[p].row, tt.col, tt.row) < 3)) continue;
      const dist = hexDistance(tt.col, tt.row, playerCap.col, playerCap.row);
      // vaults are far from home, ruins mid-range
      if (kind === 'vault' && dist < 7) continue;
      if (kind === 'ruin' && dist < 3) continue;
      const poi: Poi = {
        id: `p${s.nextId++}`,
        tile: t,
        kind,
        name: rng.pick(NAMES[kind]),
        solved: false,
        difficulty: kind === 'vault' ? 450 : kind === 'ruin' ? 300 + Math.min(250, dist * 10) : kind === 'master' ? 150 : kind === 'shrine' ? -150 : 0,
      };
      if (kind === 'vault') poi.relic = crown[ci++];
      if (kind === 'ruin') poi.relic = normal[ni++];
      s.pois.push(poi);
      tt.poi = poi.id;
      placed.push(t);
      n++;
    }
  }
}

// ---------------------------------------------------------------- fog / vision

export function updateFog(s: GameState) {
  const { map } = s;
  const p = player(s);
  const reveal = (center: number, radius: number) => {
    const c = map.tiles[center];
    for (let i = 0; i < map.tiles.length; i++) {
      if (s.explored[i]) continue;
      const t = map.tiles[i];
      if (Math.abs(t.row - c.row) > radius) continue;
      if (hexDistance(t.col, t.row, c.col, c.row) <= radius) s.explored[i] = 1;
    }
  };
  if (effects(s, p.id).vision) {
    s.explored.fill(1);
    return;
  }
  for (const r of regionsOf(s, p.id)) {
    reveal(r.center, r.buildings.includes('watchtower') ? 6 : 4);
    for (const t of r.tiles) s.explored[t] = 1;
  }
  for (const a of armiesOf(s, p.id)) reveal(a.tile, 3);
  reveal(s.hero.tile, 3);
  // allies share vision
  for (const f of s.factions) {
    if (f.id === p.id || !f.alive) continue;
    if (relation(s, p.id, f.id).treaty === 'alliance' && hasPerk(s, p.id, 'jade')) {
      for (const r of regionsOf(s, f.id)) for (const t of r.tiles) s.explored[t] = 1;
    }
  }
}

// ---------------------------------------------------------------- movement

export function canEnter(s: GameState, fid: string, tile: number): boolean {
  const t = s.map.tiles[tile];
  if (isWater(t.biome)) return false;
  if (t.region === -1) return true;
  const owner = s.regions[t.region].owner;
  if (!owner || owner === fid) return true;
  const tr = relation(s, fid, owner).treaty;
  return tr === 'war' || tr === 'alliance';
}

export function maxMovesFor(s: GameState, a: Army): number {
  let m = 4 + effects(s, a.faction).move;
  if (hasPerk(s, a.faction, 'lone') || hasPerk(s, a.faction, 'development')) m += 1;
  const f = faction(s, a.faction)!;
  if (f.morale < 25) m -= 1;
  return Math.max(2, m);
}

/** All tiles the army can reach this turn with their path cost. Blocks on other armies and enemy castles (which are attack targets). */
export function reachable(s: GameState, a: Army): Map<number, number> {
  const { map } = s;
  const dist = new Map<number, number>([[a.tile, 0]]);
  const queue = [a.tile];
  while (queue.length) {
    queue.sort((x, y) => dist.get(x)! - dist.get(y)!);
    const cur = queue.shift()!;
    const ct = map.tiles[cur];
    // can't move through a tile occupied by another army (except start)
    if (cur !== a.tile && armyAt(s, cur)) continue;
    // stop at hostile castles
    if (cur !== a.tile && isHostileCastle(s, a.faction, cur)) continue;
    for (const n of neighbors(ct.col, ct.row, map.w, map.h)) {
      if (!canEnter(s, a.faction, n)) continue;
      const other = armyAt(s, n);
      if (other && other.faction === a.faction) continue;
      const c = dist.get(cur)! + moveCost(map.tiles[n].biome) * (map.tiles[n].river && !map.tiles[cur].river ? 1.5 : 1);
      if (c > a.moves + 0.01) continue;
      if (c < (dist.get(n) ?? Infinity)) {
        dist.set(n, c);
        queue.push(n);
      }
    }
  }
  dist.delete(a.tile);
  return dist;
}

export function isHostileCastle(s: GameState, fid: string, tile: number) {
  const t = s.map.tiles[tile];
  if (t.region === -1) return false;
  const r = s.regions[t.region];
  return r.center === tile && r.owner !== fid && atWar(s, fid, r.owner);
}

export function pathTo(s: GameState, a: Army, goal: number, maxCost = Infinity): number[] | null {
  const { map } = s;
  const dist = new Map<number, number>([[a.tile, 0]]);
  const prev = new Map<number, number>();
  const queue = [a.tile];
  while (queue.length) {
    queue.sort((x, y) => dist.get(x)! - dist.get(y)!);
    const cur = queue.shift()!;
    if (cur === goal) break;
    if (cur !== a.tile && (armyAt(s, cur) || isHostileCastle(s, a.faction, cur))) continue;
    const ct = map.tiles[cur];
    for (const n of neighbors(ct.col, ct.row, map.w, map.h)) {
      if (!canEnter(s, a.faction, n)) continue;
      const other = armyAt(s, n);
      if (other && other.faction === a.faction && n !== goal) continue;
      const c = dist.get(cur)! + moveCost(map.tiles[n].biome);
      if (c > maxCost) continue;
      if (c < (dist.get(n) ?? Infinity)) {
        dist.set(n, c);
        prev.set(n, cur);
        queue.push(n);
      }
    }
  }
  if (!prev.has(goal)) return null;
  const out: number[] = [];
  let c = goal;
  while (c !== a.tile) {
    out.push(c);
    c = prev.get(c)!;
  }
  return out.reverse();
}

export type MoveOutcome = { kind: 'moved' } | { kind: 'battle'; battle: BattleInfo } | { kind: 'blocked'; reason: string };

/**
 * Move an army to a target tile. If the target is a hostile castle or a hostile army,
 * the army stops adjacent and a battle is prepared.
 */
export function commandMove(s: GameState, armyId: string, target: number): MoveOutcome {
  const a = s.armies.find((x) => x.id === armyId);
  if (!a) return { kind: 'blocked', reason: 'No army' };
  const reach = reachable(s, a);
  const enemyArmy = armyAt(s, target);
  const hostileCastle = isHostileCastle(s, a.faction, target);
  const hostileArmy = enemyArmy && enemyArmy.faction !== a.faction && atWar(s, a.faction, enemyArmy.faction);
  if (enemyArmy && !hostileArmy && enemyArmy.faction !== a.faction) return { kind: 'blocked', reason: 'That army is not at war with you.' };
  if (hostileCastle && !hostileArmy) {
    const reg = s.regions[s.map.tiles[target].region];
    if (reg.truce > 0) return { kind: 'blocked', reason: `${reg.name} is under truce for ${reg.truce} more turn(s).` };
  }
  if (hostileCastle || hostileArmy) {
    // need to be adjacent (or reach a neighbour)
    const tt = s.map.tiles[target];
    const at = s.map.tiles[a.tile];
    const adj = neighbors(tt.col, tt.row, s.map.w, s.map.h);
    let stand = -1;
    if (adj.includes(a.tile)) stand = a.tile;
    else {
      let best = Infinity;
      for (const n of adj) {
        const c = reach.get(n);
        if (c !== undefined && c < best && !armyAt(s, n)) {
          best = c;
          stand = n;
        }
      }
    }
    if (stand === -1) return { kind: 'blocked', reason: 'Too far to attack this turn.' };
    if (a.moves < 1 && stand === a.tile) return { kind: 'blocked', reason: 'This army has no moves left.' };
    if (stand !== a.tile) {
      a.moves -= reach.get(stand)!;
      a.tile = stand;
    }
    a.moves = 0;
    void at;
    const battle = prepareBattle(s, a, target);
    updateFog(s);
    return { kind: 'battle', battle };
  }
  const cost = reach.get(target);
  if (cost === undefined) return { kind: 'blocked', reason: 'Out of reach.' };
  a.moves -= cost;
  a.tile = target;
  updateFog(s);
  // claim undefended free territory? no: only castles change ownership.
  return { kind: 'moved' };
}

// ---------------------------------------------------------------- battles

export function opponentRatingFor(s: GameState, defender: string | null, region: Region | null): number {
  if (!defender) return region?.wardenRating ?? 800;
  return faction(s, defender)!.rating;
}

export function prepareBattle(s: GameState, attackerArmy: Army, targetTile: number): BattleInfo {
  const t = s.map.tiles[targetTile];
  const region = t.region >= 0 ? s.regions[t.region] : null;
  const defArmy = armyAt(s, targetTile) ?? null;
  const isCastle = !!region && region.center === targetTile;
  const defenderFaction = defArmy ? defArmy.faction : region ? region.owner : null;
  const attackerFaction = attackerArmy.faction;
  const notes: string[] = [];

  let blackMissing: string[];
  if (defArmy) blackMissing = missingSlots(defArmy);
  else blackMissing = region ? [...region.garrisonMissing] : [];
  const whiteMissing = missingSlots(attackerArmy);

  // attacker relic: garrison weaken
  const weaken = effects(s, attackerFaction).garrisonWeaken;
  if (weaken > 0) {
    withRng(s, (rng) => {
      const avail = SLOTS.filter((x) => x.type !== 'k' && !blackMissing.includes(x.slot) && x.type !== 'q').map((x) => x.slot);
      for (let i = 0; i < weaken && avail.length; i++) {
        const sl = avail.splice(rng.int(0, avail.length - 1), 1)[0];
        blackMissing.push(sl);
        notes.push(`Your relics weaken the defence: the ${sl} piece never arrives.`);
      }
    });
  }
  if (isCastle && region!.buildings.includes('walls') && !whiteMissing.includes('f2')) {
    whiteMissing.push('f2');
    notes.push('The castle walls hold: you begin without your f-pawn.');
  }
  if (hasPerk(s, defenderFaction, 'dark') && !whiteMissing.includes('g1')) {
    whiteMissing.push('g1');
    notes.push('The Dark Tsar\'s storm: your g1 knight is lost in the night.');
  }

  const p = player(s);
  const playerIsAttacker = attackerFaction === p.id;
  const playerIsDefender = defenderFaction === p.id;
  const playerColor = playerIsAttacker ? 'w' : playerIsDefender ? 'b' : null;
  const oppFaction = playerIsAttacker ? defenderFaction : attackerFaction;
  const oppF = faction(s, oppFaction);
  let opponentRating = playerIsAttacker ? opponentRatingFor(s, defenderFaction, region) : faction(s, attackerFaction)!.rating;
  opponentRating = Math.max(250, opponentRating - effects(s, p.id).enemyHandicap);
  const kind: BattleInfo['kind'] = playerIsDefender ? 'defense' : isCastle ? 'conquest' : 'field';
  const terrain = region?.terrain ?? 'plains';
  // Rival legends personally defend only their capital; other castles are held by a marshal.
  let opponentName = oppF ? LEGEND_BY_ID[oppF.legendId].name : region ? `${region.wardenName}, Warden of ${region.name}` : 'Brigands';
  let opponentLegend = oppF ? oppF.legendId : null;
  if (playerIsAttacker && oppF && region && isCastle && !defArmy && !region.isCapital) {
    opponentName = `${region.wardenName}, Marshal of ${LEGEND_BY_ID[oppF.legendId].name.split(' ').pop()}`;
    opponentLegend = null;
    opponentRating = Math.max(250, opponentRating - 150);
    notes.push(`${LEGEND_BY_ID[oppF.legendId].name} is not here. A marshal holds the walls.`);
  }
  return {
    id: newId(s, 'b'),
    kind,
    attacker: attackerFaction,
    defender: defenderFaction,
    attackerArmy: attackerArmy.id,
    defenderArmy: defArmy?.id ?? null,
    region: region && isCastle ? region.id : null,
    tile: targetTile,
    terrain: isCastle ? terrain : terrainOfTile(s, targetTile),
    playerColor,
    opponentRating,
    opponentName,
    opponentLegend,
    whiteMissing,
    blackMissing,
    seed: hashString(`${s.seed}-${s.turn}-${s.nextId}`),
    notes,
  };
}

function terrainOfTile(s: GameState, tile: number) {
  const b = s.map.tiles[tile].biome;
  if (b === 'forest') return 'forest' as const;
  if (b === 'hills' || b === 'mountain') return 'mountain' as const;
  if (b === 'marsh') return 'marsh' as const;
  if (b === 'desert') return 'desert' as const;
  if (b === 'snow' || b === 'tundra') return 'snow' as const;
  return 'plains' as const;
}

export interface BattleOutcome {
  /** result from the attacker's perspective */
  result: 'win' | 'loss' | 'draw';
  /** slots captured from white (attacker) and black (defender) during the game */
  whiteLost: string[];
  blackLost: string[];
  /** number of plies played */
  plies: number;
  moments: string[];
}

export function eloExpected(a: number, b: number) {
  return 1 / (1 + Math.pow(10, (b - a) / 400));
}

export function updateRating(f: Faction, oppRating: number, score: number, k = 32) {
  const exp = eloExpected(f.rating, oppRating);
  const delta = Math.round(k * (score - exp));
  f.rating = Math.max(100, f.rating + delta);
  return delta;
}

/** Auto-resolve a battle (AI vs AI, or player choosing to auto-resolve). */
export function autoResolve(s: GameState, b: BattleInfo): BattleOutcome {
  return withRng(s, (rng) => {
    const att = faction(s, b.attacker);
    const def = faction(s, b.defender);
    const attRating = att?.rating ?? 800;
    const defRating = b.defender ? def!.rating : b.region !== null ? s.regions[b.region].wardenRating : 800;
    const matW = 39 - b.whiteMissing.reduce((sum, sl) => sum + PIECE_VALUE[slotType(sl)], 0);
    const matB = 39 - b.blackMissing.reduce((sum, sl) => sum + PIECE_VALUE[slotType(sl)], 0);
    const matEdge = (matW - matB) * 45;
    const p = eloExpected(attRating + matEdge + 20, defRating);
    const r = rng.next();
    const drawBand = 0.08;
    const result: BattleOutcome['result'] = r < p - drawBand / 2 ? 'win' : r < p + drawBand / 2 ? 'draw' : 'loss';
    const pickLost = (missing: string[], n: number) => {
      const avail = SLOTS.filter((x) => x.type !== 'k' && !missing.includes(x.slot)).map((x) => x.slot);
      rng.shuffle(avail);
      return avail.slice(0, n);
    };
    const wl = result === 'win' ? rng.int(2, 6) : rng.int(5, 11);
    const bl = result === 'loss' ? rng.int(2, 6) : rng.int(5, 11);
    return { result, whiteLost: pickLost(b.whiteMissing, wl), blackLost: pickLost(b.blackMissing, bl), plies: rng.int(40, 110), moments: [] };
  });
}

export function slotType(slot: string): PieceType {
  return SLOTS.find((x) => x.slot === slot)?.type ?? 'p';
}

export interface AppliedResult {
  regionCaptured: boolean;
  factionEliminated: string | null;
  ratingDelta: number;
  injuredAttacker: string[];
  injuredDefender: string[];
  goldGained: number;
}

/** Apply a finished battle to the world. */
export function applyBattle(s: GameState, b: BattleInfo, o: BattleOutcome): AppliedResult {
  const out: AppliedResult = { regionCaptured: false, factionEliminated: null, ratingDelta: 0, injuredAttacker: [], injuredDefender: [], goldGained: 0 };
  const attArmy = s.armies.find((a) => a.id === b.attackerArmy);
  const defArmy = b.defenderArmy ? s.armies.find((a) => a.id === b.defenderArmy) : undefined;
  const region = b.region !== null ? s.regions[b.region] : null;
  const attF = faction(s, b.attacker)!;
  const defF = faction(s, b.defender);
  const p = player(s);

  withRng(s, (rng) => {
    const injure = (army: Army | undefined, lost: string[], severity: 'light' | 'heavy', fid: string) => {
      if (!army) return [] as string[];
      const resist = effects(s, fid).injuryResist + (hasPerk(s, fid, 'boa') && severity === 'heavy' ? 0.25 : 0);
      const fast = hasPerk(s, fid, 'machine') && severity === 'light';
      const hurt: string[] = [];
      for (const sl of lost) {
        const t = army.troops.find((x) => x.slot === sl);
        if (!t || t.type === 'k') continue;
        if (severity === 'light' && rng.chance(fast ? 0.7 : 0.5)) continue;
        if (severity === 'heavy' && rng.chance(resist)) continue;
        const dead = severity === 'heavy' && rng.chance(0.18);
        t.injured = dead ? -1 : severity === 'heavy' ? rng.int(2, 4) : rng.int(1, 2);
        hurt.push(`${t.name}${dead ? ' (fallen)' : ''}`);
      }
      return hurt;
    };
    if (o.result === 'win') {
      out.injuredAttacker = injure(attArmy, o.whiteLost, 'light', attF.id);
      if (defArmy) out.injuredDefender = injure(defArmy, o.blackLost, 'heavy', defArmy.faction);
    } else if (o.result === 'loss') {
      out.injuredAttacker = injure(attArmy, o.whiteLost, 'heavy', attF.id);
      if (defArmy) out.injuredDefender = injure(defArmy, o.blackLost, 'light', defArmy.faction);
    } else {
      out.injuredAttacker = injure(attArmy, o.whiteLost, 'light', attF.id);
      if (defArmy) out.injuredDefender = injure(defArmy, o.blackLost, 'light', defArmy.faction);
    }

    // garrison losses for undefended castles
    if (region && !defArmy) {
      if (o.result !== 'win') {
        for (const sl of o.blackLost) if (!region.garrisonMissing.includes(sl) && rng.chance(0.6)) region.garrisonMissing.push(sl);
      }
    }

    if (o.result === 'win') {
      if (region) {
        const prevOwner = region.owner;
        region.owner = attF.id;
        region.siege = 0;
        region.truce = 0;
        // new garrison starts thin
        const avail = SLOTS.filter((x) => x.type !== 'k').map((x) => x.slot);
        rng.shuffle(avail);
        region.garrisonMissing = avail.slice(0, 6);
        out.regionCaptured = true;
        const gold = region.wealth * 8 + (region.isCapital ? 40 : 0);
        const bonus = hasPerk(s, attF.id, 'initiative') ? 1.25 : 1;
        out.goldGained = Math.round(gold * bonus);
        attF.gold += out.goldGained;
        if (prevOwner && defF) {
          const rel = relation(s, prevOwner, attF.id);
          rel.grudge = Math.min(100, rel.grudge + (region.isCapital ? 40 : 15));
          relation(s, attF.id, prevOwner).respect += 3;
        }
        if (attArmy) {
          // move into the castle if empty
          if (!armyAt(s, region.center) || defArmy) attArmy.tile = region.center;
          if (hasPerk(s, attF.id, 'tiger')) for (const t of attArmy.troops) if (t.injured > 0) t.injured = 0;
        }
        if (attF.isPlayer) s.stats.regionsTaken++;
        if (prevOwner) {
          const pf = faction(s, prevOwner)!;
          if (regionsOf(s, prevOwner).length === 0) {
            pf.alive = false;
            s.armies = s.armies.filter((a) => a.faction !== prevOwner);
            out.factionEliminated = prevOwner;
            log(s, `${LEGEND_BY_ID[pf.legendId].name} has been defeated and their realm absorbed!`, 'battle');
          } else if (region.isCapital && region.capitalOf === prevOwner) {
            // move capital
            const next = regionsOf(s, prevOwner)[0];
            pf.capital = next.id;
          }
        }
      }
      if (defArmy) {
        // retreat or destroy
        const home = defF ? nearestOwnedFreeTile(s, defArmy) : -1;
        if (home === -1 || defArmy.troops.filter((t) => t.injured === 0 && t.type !== 'k').length < 3) {
          s.armies = s.armies.filter((a) => a !== defArmy);
          log(s, `${defArmy.name} is routed and scattered.`, 'battle');
        } else defArmy.tile = home;
      }
    } else if (region) {
      region.truce = 1;
      if (o.result === 'draw') region.siege += 2;
    }

    // morale
    const moraleDelta = o.result === 'win' ? 8 : o.result === 'loss' ? -10 : 0;
    attF.morale = clamp(attF.morale + moraleDelta + (hasPerk(s, attF.id, 'siege') ? 5 : 0), 0, 100);
    if (defF) defF.morale = clamp(defF.morale - moraleDelta, 0, 100);
  });

  // ratings & stats when the player fought
  const playerScore = b.playerColor === 'w' ? score(o.result) : b.playerColor === 'b' ? 1 - score(o.result) : null;
  if (playerScore !== null) {
    out.ratingDelta = updateRating(p, b.opponentRating, playerScore, 28);
    if (playerScore === 1) s.stats.battlesWon++;
    else if (playerScore === 0) s.stats.battlesLost++;
    else s.stats.battlesDrawn++;
    const oppId = b.playerColor === 'w' ? b.defender : b.attacker;
    if (oppId) {
      const of = faction(s, oppId)!;
      updateRating(of, p.rating, 1 - playerScore, 16);
      const rel = relation(s, oppId, p.id);
      if (playerScore === 1) {
        rel.respect = clamp(rel.respect + 8, -100, 100);
        rel.fear = clamp(rel.fear + 6, 0, 100);
      } else if (playerScore === 0) rel.respect = clamp(rel.respect - 3, -100, 100);
    }
  } else if (attF && defF) {
    // AI vs AI rating drift
    updateRating(attF, defF.rating, score(o.result), 12);
    updateRating(defF, attF.rating, 1 - score(o.result), 12);
  }
  const who = factionName(s, b.attacker);
  const where = region ? region.name : 'the field';
  log(s, `${who} ${o.result === 'win' ? 'wins' : o.result === 'loss' ? 'is repelled' : 'draws'} at ${where}.`, 'battle');
  return out;
}

const score = (r: 'win' | 'loss' | 'draw') => (r === 'win' ? 1 : r === 'loss' ? 0 : 0.5);
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function nearestOwnedFreeTile(s: GameState, a: Army): number {
  const at = s.map.tiles[a.tile];
  let best = -1;
  let bd = Infinity;
  for (const r of regionsOf(s, a.faction)) {
    const t = s.map.tiles[r.center];
    if (armyAt(s, r.center)) continue;
    const d = hexDistance(at.col, at.row, t.col, t.row);
    if (d < bd) {
      bd = d;
      best = r.center;
    }
  }
  return best;
}

// ---------------------------------------------------------------- economy & actions

export function income(s: GameState, fid: string) {
  const regs = regionsOf(s, fid);
  const fx = effects(s, fid);
  let gold = 0;
  let insight = 2 + fx.insight;
  for (const r of regs) {
    gold += r.wealth + (hasPerk(s, fid, 'tiger') ? 1 : 0);
    if (r.buildings.includes('market')) gold += 3;
    if (r.buildings.includes('academy')) insight += 2;
  }
  gold += fx.gold;
  // armies and sprawling empires cost upkeep
  const upkeep = armiesOf(s, fid).length * 3 + Math.max(0, regs.length - 8);
  return { gold: gold - upkeep, insight, upkeep };
}

export function build(s: GameState, regionId: number, b: BuildingId): string | null {
  const r = s.regions[regionId];
  const f = faction(s, r.owner)!;
  if (!f) return 'Not your region.';
  if (r.buildings.includes(b)) return 'Already built.';
  const cost = BUILDINGS[b].cost;
  if (f.gold < cost) return 'Not enough gold.';
  f.gold -= cost;
  r.buildings.push(b);
  if (b === 'watchtower') updateFog(s);
  log(s, `${BUILDINGS[b].name} built in ${r.name}.`);
  return null;
}

export function recruitCost(a: Army) {
  return a.troops.filter((t) => t.injured === -1).reduce((sum, t) => sum + RECRUIT_COST[t.type], 0);
}

/** Replace fallen troops; army must stand in an owned region. */
export function recruit(s: GameState, armyId: string): string | null {
  const a = s.armies.find((x) => x.id === armyId)!;
  const t = s.map.tiles[a.tile];
  const r = t.region >= 0 ? s.regions[t.region] : null;
  if (!r || r.owner !== a.faction) return 'Armies can only recruit inside your own regions.';
  const f = faction(s, a.faction)!;
  const cost = recruitCost(a);
  if (cost === 0) return 'No fallen troops to replace.';
  if (f.gold < cost) return `Need ${cost} gold.`;
  f.gold -= cost;
  withRng(s, (rng) => {
    for (const tr of a.troops) {
      if (tr.injured !== -1) continue;
      tr.injured = 0;
      tr.rank = r.buildings.includes('forge') ? 1 : 0;
      tr.xp = r.buildings.includes('forge') ? 100 : 0;
      tr.name = `${['Alf', 'Bram', 'Cora', 'Dirk', 'Elin', 'Finn', 'Gwen', 'Hugo'][rng.int(0, 7)]} of ${tr.slot}`;
    }
  });
  log(s, `${a.name} recruits fresh troops.`);
  return null;
}

export const SABOTAGE_COST = 35;

/** Pay spies to thin a hostile garrison before an assault (once per region per turn). */
export function sabotage(s: GameState, regionId: number): string | null {
  const r = s.regions[regionId];
  const p = player(s);
  if (r.owner === p.id) return 'That is your own region.';
  if (!atWar(s, p.id, r.owner)) return 'You are not at war with them.';
  const near = armiesOf(s, p.id).some((a) => {
    const at = s.map.tiles[a.tile];
    const c = s.map.tiles[r.center];
    return hexDistance(at.col, at.row, c.col, c.row) <= 3;
  });
  if (!near) return 'An army must be within 3 hexes to support the spies.';
  if (s.flags[`sab-${regionId}`] === s.turn) return 'Your spies are already at work here this turn.';
  if (p.gold < SABOTAGE_COST) return `Need ${SABOTAGE_COST} gold.`;
  const avail = SLOTS.filter((x) => x.type !== 'k' && x.type !== 'q' && !r.garrisonMissing.includes(x.slot)).map((x) => x.slot);
  if (avail.length <= 4) return 'The garrison is already a skeleton crew.';
  p.gold -= SABOTAGE_COST;
  s.flags[`sab-${regionId}`] = s.turn;
  const sl = withRng(s, (rng) => rng.pick(avail));
  r.garrisonMissing.push(sl);
  log(s, `Spies poison the ${sl} soldier's wine at ${r.name}.`, 'battle');
  return null;
}

/** Raise a new army in a region (costs gold). */
export function raiseArmy(s: GameState, regionId: number): string | null {
  const r = s.regions[regionId];
  const f = faction(s, r.owner);
  if (!f) return 'Not your region.';
  const cost = 150;
  if (f.gold < cost) return `Need ${cost} gold.`;
  if (armyAt(s, r.center)) return 'An army already stands in the castle.';
  if (armiesOf(s, f.id).length >= 2 + Math.floor(regionsOf(s, f.id).length / 4)) return 'Your realm cannot support another army yet (grow your territory).';
  f.gold -= cost;
  withRng(s, (rng) => {
    const army: Army = {
      id: newId(s, 'a'),
      faction: f.id,
      tile: r.center,
      troops: makeTroops(rng, newId(s, 't'), r.buildings.includes('forge') ? 1 : 0),
      moves: 0,
      maxMoves: 4,
      name: `${r.name} Levy`,
      drills: 0,
    };
    s.armies.push(army);
  });
  log(s, `A new army is raised in ${r.name}.`);
  return null;
}

/** Siege pressure: armies standing inside hostile regions (adjacent to the castle) whittle down garrisons. */
function applySieges(s: GameState) {
  withRng(s, (rng) => {
    for (const a of s.armies) {
      const t = s.map.tiles[a.tile];
      if (t.region < 0) continue;
      const r = s.regions[t.region];
      if (r.owner === a.faction || !atWar(s, a.faction, r.owner)) continue;
      const c = s.map.tiles[r.center];
      if (hexDistance(t.col, t.row, c.col, c.row) > 2) continue;
      r.siege += hasPerk(s, a.faction, 'siege') ? 2 : 1;
      while (r.siege >= 2) {
        r.siege -= 2;
        const avail = SLOTS.filter((x) => x.type !== 'k' && !r.garrisonMissing.includes(x.slot)).map((x) => x.slot);
        if (avail.length <= 4) break;
        r.garrisonMissing.push(rng.pick(avail));
        if (a.faction === s.playerId) log(s, `The siege of ${r.name} starves its garrison.`, 'battle');
      }
    }
    // Karpoff's constriction
    for (const f of s.factions) {
      if (!f.alive || !hasPerk(s, f.id, 'boa') || s.turn % 3 !== 0) continue;
      for (const r of regionsOf(s, f.id)) {
        for (const nId of regionNeighbors(s.map, s.regions, r.id)) {
          const n = s.regions[nId];
          if (n.owner === f.id || !atWar(s, f.id, n.owner)) continue;
          const avail = SLOTS.filter((x) => x.type !== 'k' && !n.garrisonMissing.includes(x.slot)).map((x) => x.slot);
          if (avail.length > 6) n.garrisonMissing.push(rng.pick(avail));
        }
      }
    }
  });
}

/** Regions slowly refill their garrisons. */
function regenGarrisons(s: GameState) {
  withRng(s, (rng) => {
    for (const r of s.regions) {
      if (r.truce > 0) r.truce--;
      const besieged = s.armies.some((a) => {
        const t = s.map.tiles[a.tile];
        return t.region === r.id && a.faction !== r.owner && atWar(s, a.faction, r.owner);
      });
      if (besieged || !r.garrisonMissing.length) continue;
      if (rng.chance(r.owner ? 0.5 : 0.25)) r.garrisonMissing.splice(rng.int(0, r.garrisonMissing.length - 1), 1);
    }
  });
}

/** Start-of-turn upkeep for a faction. */
function upkeepFaction(s: GameState, f: Faction) {
  const inc = income(s, f.id);
  f.gold = Math.max(0, f.gold + inc.gold);
  f.insight += inc.insight;
  const fx = effects(s, f.id);
  f.morale = clamp(f.morale + fx.morale + Math.sign(55 - f.morale), 0, 100);
  for (const a of armiesOf(s, f.id)) {
    a.maxMoves = maxMovesFor(s, a);
    a.moves = a.maxMoves;
    a.drills = 0;
    const t = s.map.tiles[a.tile];
    const r = t.region >= 0 ? s.regions[t.region] : null;
    let heal = 1 + fx.heal;
    if (r && r.owner === f.id && r.buildings.includes('infirmary')) heal += 1;
    if (hasPerk(s, f.id, 'endgame')) heal += 1;
    healArmy(a, heal);
  }
}

export function endPlayerTurn(s: GameState, runAi: (s: GameState) => void) {
  // AI factions act
  runAi(s);
  applySieges(s);
  regenGarrisons(s);
  s.turn++;
  for (const f of s.factions) if (f.alive) upkeepFaction(s, f);
  for (const f of s.factions) for (const r of Object.values(f.rel)) r.treatyTurns++;
  s.hero.stamina = s.hero.maxStamina;
  updateFog(s);
  checkVictory(s);
}

/** Rating needed for the Legend victory: 700 above your starting rating, capped at 3000. */
export function legendTarget(s: GameState) {
  return Math.min(3000, (+(s.flags.startRating ?? 1400) || 1400) + 700);
}

export function checkVictory(s: GameState) {
  if (s.victory) return;
  const p = player(s);
  if (!p.alive || regionsOf(s, p.id).length === 0) {
    s.victory = { kind: 'defeat', winner: 'none' };
    return;
  }
  const rivals = s.factions.filter((f) => !f.isPlayer);
  const aliveRivals = rivals.filter((f) => f.alive);
  if (aliveRivals.length === 0) {
    s.victory = { kind: 'domination', winner: p.id };
    return;
  }
  const crowns = RELICS.filter((r) => r.crown).map((r) => r.id);
  if (crowns.every((c) => p.relics.includes(c))) {
    s.victory = { kind: 'crown', winner: p.id };
    return;
  }
  if (aliveRivals.every((f) => relation(s, p.id, f.id).treaty === 'alliance') && aliveRivals.length > 0) {
    s.victory = { kind: 'alliance', winner: p.id };
    return;
  }
  if (p.rating >= legendTarget(s) && rivals.every((f) => p.duelsWon.includes(f.id))) {
    s.victory = { kind: 'legend', winner: p.id };
  }
}

export function playerArmies(s: GameState) {
  return armiesOf(s, s.playerId);
}

export function troopsSummary(a: Army) {
  const healthy = a.troops.filter((t) => t.injured === 0).length;
  const wounded = a.troops.filter((t) => t.injured > 0).length;
  const fallen = a.troops.filter((t) => t.injured === -1).length;
  return { healthy, wounded, fallen, strength: armyStrength(a) };
}

export function regionAt(s: GameState, tile: number): Region | null {
  const t = s.map.tiles[tile];
  return t.region >= 0 ? s.regions[t.region] : null;
}

export function renameUnused(s: GameState) {
  return regionName(new Rng(s.rngState), new Set(s.regions.map((r) => r.name)));
}

export type { Troop };
