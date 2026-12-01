import type { Faction, GameState } from '../core/types';
import { armiesOf, atWar, clamp, effects, faction, hasPerk, log, player, regionsOf, relation, setTreaty, withRng } from '../core/game';
import { LEGEND_BY_ID } from '../data/legends';
import { RELICS } from '../data/relics';
import { hexDistance } from '../world/hex';
import { SLOTS } from '../army/troops';

/**
 * Data-driven, condition-based story events. Each turn the engine collects every
 * eligible event, weights them, and queues at most a couple. Nothing is scripted
 * in order, so every campaign tells a different story.
 */

export type EventData = Record<string, string | number>;

export interface EventOutcome {
  text?: string;
  /** start an honour duel against this faction */
  duelWith?: string;
  /** start a puzzle; on success apply reward */
  puzzle?: { offset: number; reward: 'xp' | 'gold' | 'insight' | 'morale'; amount: number };
}

export interface EventChoice {
  label: string;
  hint?: string;
  disabled?: boolean;
  run: (s: GameState) => EventOutcome;
}

export interface StoryEvent {
  id: string;
  once?: boolean;
  cooldown: number;
  /** return event data if eligible this turn, else null */
  find: (s: GameState) => EventData | null;
  weight: number;
  title: (s: GameState, d: EventData) => string;
  speaker: (s: GameState, d: EventData) => { legendId?: string; npcSeed?: number; young?: boolean; name: string; expr?: 'smile' | 'angry' | 'smirk' | 'neutral' | 'sad' };
  text: (s: GameState, d: EventData) => string;
  choices: (s: GameState, d: EventData) => EventChoice[];
  /** shown as a dramatic rival intro cutscene first */
  introCutscene?: boolean;
}

const L = (s: GameState, fid: string | number) => LEGEND_BY_ID[faction(s, String(fid))!.legendId];
const relBump = (s: GameState, fid: string, k: 'respect' | 'grudge' | 'fear', v: number) => {
  const r = relation(s, fid, s.playerId);
  const mult = k === 'respect' && v > 0 && hasPerk(s, s.playerId, 'jade') ? 2 : 1;
  r[k] = clamp(r[k] + v * mult, k === 'respect' ? -100 : 0, 100);
};

function rivals(s: GameState): Faction[] {
  return s.factions.filter((f) => !f.isPlayer && f.alive);
}

function bordering(s: GameState, a: string, b: string): boolean {
  const ra = regionsOf(s, a);
  const rb = regionsOf(s, b);
  for (const x of ra) {
    const cx = s.map.tiles[x.center];
    for (const y of rb) {
      const cy = s.map.tiles[y.center];
      if (hexDistance(cx.col, cx.row, cy.col, cy.row) <= 7) return true;
    }
  }
  return false;
}

export const EVENTS: StoryEvent[] = [
  {
    id: 'first_contact',
    cooldown: 0,
    weight: 1000,
    introCutscene: true,
    find: (s) => {
      for (const f of rivals(s)) {
        if (f.met) continue;
        const seen = regionsOf(s, f.id).some((r) => s.explored[r.center]) || armiesOf(s, f.id).some((a) => s.explored[a.tile]);
        if (seen) return { fid: f.id };
      }
      return null;
    },
    title: (s, d) => `${L(s, d.fid).name}, ${L(s, d.fid).title}`,
    speaker: (s, d) => ({ legendId: L(s, d.fid).id, name: L(s, d.fid).name, expr: 'smirk' }),
    text: (s, d) => `${L(s, d.fid).bio}\n\n"${L(s, d.fid).lines.greet[1] ?? L(s, d.fid).lines.greet[0]}"`,
    choices: (s, d) => {
      const fid = String(d.fid);
      return [
        { label: 'Offer a respectful greeting', hint: '+Respect', run: (st) => (relBump(st, fid, 'respect', 12), { text: `${L(st, fid).name} nods slowly. "Courteous. We shall see if you play as well as you speak."` }) },
        { label: 'Declare your rivalry', hint: '+Morale, +Grudge', run: (st) => (relBump(st, fid, 'grudge', 15), (player(st).morale = clamp(player(st).morale + 8, 0, 100)), { text: `Your court roars. ${L(st, fid).name} smiles thinly. "Good. I prefer enemies who say so."` }) },
        { label: 'Challenge them to an honour duel', hint: 'Play a duel: no land at stake, but respect and rating', run: (st) => ({ duelWith: fid, text: `${L(st, fid).name} accepts. "A friendly game. Of course."` }) },
      ];
    },
  },
  {
    id: 'peace_offer',
    cooldown: 8,
    weight: 30,
    find: (s) => {
      const p = player(s);
      for (const f of rivals(s)) {
        if (!f.met) continue;
        const r = relation(s, f.id, p.id);
        if (r.treaty !== 'war' || r.treatyTurns < 6) continue;
        if (r.respect - r.grudge * 0.5 + r.fear * 0.4 > 8 || (r.fear > 30 && f.aggression < 0.7)) return { fid: f.id };
      }
      return null;
    },
    title: () => 'An Envoy Arrives',
    speaker: (s, d) => ({ legendId: L(s, d.fid).id, name: L(s, d.fid).name, expr: 'neutral' }),
    text: (s, d) => `A rider in ${L(s, d.fid).realm}'s colours kneels before your throne. "${L(s, d.fid).name} proposes peace between our realms. Our borders would be closed to each other's armies."`,
    choices: (s, d) => {
      const fid = String(d.fid);
      return [
        { label: 'Accept peace', hint: 'No attacks either way', run: (st) => (setTreaty(st, st.playerId, fid, 'peace'), relBump(st, fid, 'respect', 10), log(st, `Peace signed with ${L(st, fid).name}.`, 'diplo'), { text: 'The treaty is sealed with wax and a handshake.' }) },
        { label: 'Demand tribute for peace (60 gold)', hint: 'They may refuse', run: (st) => {
          const f = faction(st, fid)!;
          if (f.gold >= 60 && relation(st, fid, st.playerId).fear > 20) {
            f.gold -= 60;
            player(st).gold += 60;
            setTreaty(st, st.playerId, fid, 'peace');
            return { text: `${L(st, fid).name} pays, jaw clenched. Peace, at a price.` };
          }
          relBump(st, fid, 'grudge', 12);
          return { text: `"Tribute? From ME?" The envoy rides away. The war continues.` };
        } },
        { label: 'Refuse', hint: '+Grudge', run: (st) => (relBump(st, fid, 'grudge', 8), { text: 'The envoy leaves without a word.' }) },
      ];
    },
  },
  {
    id: 'alliance_offer',
    cooldown: 10,
    weight: 22,
    find: (s) => {
      const p = player(s);
      for (const f of rivals(s)) {
        const r = relation(s, f.id, p.id);
        if (r.treaty !== 'peace' || r.treatyTurns < 6 || r.respect < 25) continue;
        // common enemy
        const common = rivals(s).find((o) => o.id !== f.id && atWar(s, f.id, o.id) && atWar(s, p.id, o.id));
        if (common) return { fid: f.id, enemy: common.id };
      }
      return null;
    },
    title: () => 'A Proposal of Alliance',
    speaker: (s, d) => ({ legendId: L(s, d.fid).id, name: L(s, d.fid).name, expr: 'smile' }),
    text: (s, d) => `"${L(s, d.fid).lines.ally[0]}" ${L(s, d.fid).name} proposes a full alliance against ${L(s, d.enemy).name}. Allies may cross each other's lands.`,
    choices: (s, d) => {
      const fid = String(d.fid);
      return [
        { label: 'Swear the alliance', run: (st) => (setTreaty(st, st.playerId, fid, 'alliance'), relBump(st, fid, 'respect', 10), log(st, `Alliance sworn with ${L(st, fid).name}!`, 'diplo'), { text: 'Two banners now fly as one.' }) },
        { label: 'Decline politely', run: () => ({ text: '"A pity. Perhaps another time."' }) },
      ];
    },
  },
  {
    id: 'betrayal',
    cooldown: 15,
    weight: 12,
    find: (s) => {
      const p = player(s);
      const pStrength = armiesOf(s, p.id).reduce((n, a) => n + a.troops.filter((t) => t.injured === 0).length, 0);
      for (const f of rivals(s)) {
        const r = relation(s, f.id, p.id);
        if (r.treaty === 'war' || r.treatyTurns < 10) continue;
        if (f.aggression > 0.7 && r.respect < 35 && pStrength < 20 && regionsOf(s, f.id).length > regionsOf(s, p.id).length) return { fid: f.id };
      }
      return null;
    },
    title: () => 'BETRAYAL',
    speaker: (s, d) => ({ legendId: L(s, d.fid).id, name: L(s, d.fid).name, expr: 'smirk' }),
    text: (s, d) => `Messengers arrive breathless: ${L(s, d.fid).name} has torn up your treaty. "${L(s, d.fid).lines.taunt[0]}" Their armies are already marching.`,
    choices: (s, d) => [
      { label: 'Swear vengeance', hint: '+Morale', run: (st) => {
        const fid = String(d.fid);
        setTreaty(st, st.playerId, fid, 'war');
        relBump(st, fid, 'grudge', 40);
        player(st).morale = clamp(player(st).morale + 10, 0, 100);
        log(st, `${L(st, fid).name} betrays you!`, 'warn');
        return { text: 'Your knights draw their swords. This will be remembered.' };
      } },
    ],
  },
  {
    id: 'duel_challenge',
    cooldown: 9,
    weight: 16,
    find: (s) => {
      const cands = rivals(s).filter((f) => f.met && !player(s).duelsWon.includes(f.id));
      if (!cands.length || s.turn < 6) return null;
      return { fid: withRng(s, (r) => r.pick(cands)).id };
    },
    title: () => 'A Challenge of Honour',
    speaker: (s, d) => ({ legendId: L(s, d.fid).id, name: L(s, d.fid).name, expr: 'smirk' }),
    text: (s, d) => `${L(s, d.fid).name} sends a gilded board and a single black pawn. A challenge: one game, legend against legend, no armies, no land. Only pride, and the whispers of history.`,
    choices: (s, d) => [
      { label: 'Accept the duel', hint: 'Win: rating, respect, and a step toward the Legend victory', run: () => ({ duelWith: String(d.fid) }) },
      { label: 'Decline', hint: '-5 morale', run: (st) => ((player(st).morale = clamp(player(st).morale - 5, 0, 100)), relBump(st, String(d.fid), 'respect', -5), { text: 'The court murmurs. Some call it prudence. Others call it fear.' }) },
    ],
  },
  {
    id: 'tribute_demand',
    cooldown: 12,
    weight: 14,
    find: (s) => {
      const p = player(s);
      for (const f of rivals(s)) {
        if (!f.met || relation(s, f.id, p.id).treaty === 'alliance') continue;
        if (regionsOf(s, f.id).length >= regionsOf(s, p.id).length + 3 && f.aggression > 0.5) return { fid: f.id, amount: 40 + s.turn * 2 };
      }
      return null;
    },
    title: () => 'A Demand for Tribute',
    speaker: (s, d) => ({ legendId: L(s, d.fid).id, name: L(s, d.fid).name, expr: 'smirk' }),
    text: (s, d) => `"Your realm is small, and mine is hungry. ${d.amount} gold, and my armies will look elsewhere for a while."`,
    choices: (s, d) => {
      const fid = String(d.fid);
      const amt = +d.amount;
      return [
        { label: `Pay ${amt} gold`, disabled: player(s).gold < amt, run: (st) => {
          player(st).gold -= amt;
          setTreaty(st, st.playerId, fid, 'peace');
          relBump(st, fid, 'respect', -5);
          return { text: 'The gold is counted twice. A fragile peace follows.' };
        } },
        { label: 'Refuse', hint: 'War, and they remember', run: (st) => (setTreaty(st, st.playerId, fid, 'war'), relBump(st, fid, 'grudge', 15), { text: '"Then we will take it from your castles."' }) },
      ];
    },
  },
  {
    id: 'prodigy',
    cooldown: 14,
    weight: 18,
    find: (s) => (armiesOf(s, s.playerId).length ? { seed: s.turn * 31 + 7 } : null),
    title: () => 'The Wandering Prodigy',
    speaker: (s, d) => ({ npcSeed: +d.seed, young: true, name: 'A Young Prodigy', expr: 'smile' }),
    text: () => 'A child no taller than a rook asks to join your army. "I solved every puzzle in my village. Test me, or let me test you!"',
    choices: () => [
      { label: 'Solve their puzzle together', hint: 'Puzzle: success trains your army', run: () => ({ puzzle: { offset: 100, reward: 'xp', amount: 60 } }) },
      { label: 'Send them to the Academy (+6 insight)', run: (st) => ((player(st).insight += 6), { text: 'The prodigy bows and runs off, already muttering variations.' }) },
    ],
  },
  {
    id: 'tournament',
    cooldown: 16,
    weight: 12,
    find: (s) => (s.turn > 10 && rivals(s).some((f) => f.met) ? { prize: 80 + s.turn * 2 } : null),
    title: () => 'The Grand Tournament',
    speaker: () => ({ npcSeed: 4242, name: 'Herald of Caissa', expr: 'smile' }),
    text: (s, d) => `Heralds announce a grand tournament in the neutral city of Zugzwang. The champion takes ${d.prize} gold and the adoration of the realm. A single puzzle duel decides the finalists.`,
    choices: (s, d) => [
      { label: 'Enter the tournament', hint: 'Hard puzzle: win gold and morale', run: () => ({ puzzle: { offset: 250, reward: 'gold', amount: +d.prize } }) },
      { label: 'Stay home', run: () => ({ text: 'Your rivals bask in the glory instead.' }) },
    ],
  },
  {
    id: 'plague',
    cooldown: 18,
    weight: 8,
    find: (s) => {
      const a = armiesOf(s, s.playerId).find((x) => x.troops.filter((t) => t.injured === 0).length > 10);
      return a ? { army: a.id } : null;
    },
    title: () => 'Fever in the Camp',
    speaker: () => ({ npcSeed: 911, name: 'Camp Physician', expr: 'sad' }),
    text: () => 'A fever spreads among the pawns. "With medicine I can stop it. Without, several will be bedridden for days."',
    choices: (s, d) => [
      { label: 'Buy medicine (35 gold)', disabled: player(s).gold < 35, run: (st) => ((player(st).gold -= 35), { text: 'The fever breaks by morning.' }) },
      { label: 'Let it run its course', hint: 'Several pawns wounded', run: (st) => {
        const a = st.armies.find((x) => x.id === d.army);
        if (a) withRng(st, (r) => a.troops.filter((t) => t.type === 'p' && t.injured === 0).slice(0, 4).forEach((t) => (t.injured = r.int(1, 3))));
        return { text: 'Coughing echoes through the tents.' };
      } },
    ],
  },
  {
    id: 'festival',
    cooldown: 12,
    weight: 14,
    find: (s) => (player(s).morale < 70 ? {} : null),
    title: () => 'Festival of Caissa',
    speaker: () => ({ npcSeed: 77, name: 'Court Jester', expr: 'smile' }),
    text: () => 'The people wish to celebrate the goddess of chess with a night of living-chess pageants, bonfires and blitz.',
    choices: (s) => [
      { label: 'Fund the festival (30 gold)', hint: '+15 morale', disabled: player(s).gold < 30, run: (st) => ((player(st).gold -= 30), (player(st).morale = clamp(player(st).morale + 15, 0, 100)), { text: 'Pawns dance with queens until dawn.' }) },
      { label: 'Hold a blitz night instead', hint: 'Puzzle for morale', run: () => ({ puzzle: { offset: -100, reward: 'morale', amount: 12 } }) },
      { label: 'No time for festivities', run: () => ({ text: 'The jester sulks.' }) },
    ],
  },
  {
    id: 'rebellion',
    cooldown: 15,
    weight: 10,
    find: (s) => {
      const p = player(s);
      if (p.morale > 30) return null;
      const r = regionsOf(s, p.id).find((x) => !x.isCapital && !s.armies.some((a) => a.tile === x.center));
      return r ? { region: r.id } : null;
    },
    title: () => 'Rebellion!',
    speaker: (s, d) => ({ npcSeed: +d.region * 13, name: s.regions[+d.region].wardenName, expr: 'angry' }),
    text: (s, d) => `Low morale has bred unrest. ${s.regions[+d.region].wardenName} raises the old banner over ${s.regions[+d.region].name} and declares it free.`,
    choices: (s, d) => [
      { label: 'Pay off the rebels (50 gold)', disabled: player(s).gold < 50, run: (st) => ((player(st).gold -= 50), { text: 'Gold quiets most grievances.' }) },
      { label: 'Let it go', hint: 'Lose the region', run: (st) => {
        const r = st.regions[+d.region];
        r.owner = null;
        r.wardenRating = Math.max(400, player(st).rating - 200);
        r.garrisonMissing = SLOTS.filter((x) => x.type === 'p').slice(0, 4).map((x) => x.slot);
        log(st, `${r.name} rebels and breaks away!`, 'warn');
        return { text: `${r.name} is lost, for now.` };
      } },
    ],
  },
  {
    id: 'cartographer',
    cooldown: 20,
    weight: 9,
    find: (s) => {
      const v = s.pois.find((p) => p.kind === 'vault' && !p.solved && !s.explored[p.tile]);
      return v ? { poi: v.id } : null;
    },
    title: () => 'The Cartographer',
    speaker: () => ({ npcSeed: 1337, name: 'Old Cartographer', expr: 'smirk' }),
    text: () => 'A hunched cartographer unrolls a map stained with wine. "I know where one of the Crown shards sleeps. Thirty gold, and it is yours."',
    choices: (s, d) => [
      { label: 'Buy the map (30 gold)', disabled: player(s).gold < 30, run: (st) => {
        player(st).gold -= 30;
        const poi = st.pois.find((p) => p.id === d.poi)!;
        const t = st.map.tiles[poi.tile];
        st.map.tiles.forEach((tt, i) => {
          if (hexDistance(tt.col, tt.row, t.col, t.row) <= 2) st.explored[i] = 1;
        });
        return { text: 'A crown-shaped mark glows on your map.' };
      } },
      { label: 'Send them away', run: () => ({ text: '"Your loss, majesty."' }) },
    ],
  },
  {
    id: 'kingmaker',
    cooldown: 14,
    weight: 10,
    find: (s) => {
      const rs = rivals(s).filter((f) => f.met);
      for (const a of rs)
        for (const b of rs) {
          if (a === b || !atWar(s, a.id, b.id) || !bordering(s, a.id, b.id)) continue;
          if (relation(s, a.id, s.playerId).treaty === 'war' && relation(s, a.id, s.playerId).grudge > 20) continue;
          return { a: a.id, b: b.id };
        }
      return null;
    },
    title: () => 'A Call for Aid',
    speaker: (s, d) => ({ legendId: L(s, d.a).id, name: L(s, d.a).name, expr: 'neutral' }),
    text: (s, d) => `${L(s, d.a).name} is locked in war with ${L(s, d.b).name}. "Join me. When ${L(s, d.b).realm} falls, I will remember who stood with me."`,
    choices: (s, d) => [
      { label: `Join ${L(s, d.a).name}`, hint: 'Peace with them, war with the other, +50 gold', run: (st) => {
        setTreaty(st, st.playerId, String(d.a), 'peace');
        setTreaty(st, st.playerId, String(d.b), 'war');
        relBump(st, String(d.a), 'respect', 20);
        relBump(st, String(d.b), 'grudge', 25);
        player(st).gold += 50;
        return { text: 'A pact of convenience is made.' };
      } },
      { label: `Warn ${L(s, d.b).name} instead`, hint: '+Respect with the other', run: (st) => (relBump(st, String(d.b), 'respect', 20), relBump(st, String(d.a), 'grudge', 15), { text: 'Your rider reaches the other court by night.' }) },
      { label: 'Stay out of it', run: () => ({ text: 'Let them bleed each other.' }) },
    ],
  },
  {
    id: 'coalition',
    cooldown: 25,
    weight: 40,
    find: (s) => {
      const total = s.regions.length;
      const leader = rivals(s).sort((a, b) => regionsOf(s, b.id).length - regionsOf(s, a.id).length)[0];
      if (!leader || regionsOf(s, leader.id).length / total < 0.3) return null;
      const ally = rivals(s).find((f) => f.id !== leader.id && f.met && relation(s, f.id, s.playerId).grudge < 40);
      return ally ? { leader: leader.id, ally: ally.id } : null;
    },
    title: () => 'The Coalition',
    speaker: (s, d) => ({ legendId: L(s, d.ally).id, name: L(s, d.ally).name, expr: 'neutral' }),
    text: (s, d) => `"${L(s, d.leader).name} swallows the realm one castle at a time. Alone, we are prey. Together, we are a wall." ${L(s, d.ally).name} proposes a coalition: peace between us, and war on ${L(s, d.leader).realm}.`,
    choices: (s, d) => [
      { label: 'Join the coalition', hint: 'Alliance with them, war with the leader', run: (st) => {
        setTreaty(st, st.playerId, String(d.ally), 'alliance');
        setTreaty(st, st.playerId, String(d.leader), 'war');
        relBump(st, String(d.ally), 'respect', 15);
        log(st, `You join the coalition against ${L(st, d.leader).name}!`, 'diplo');
        return { text: 'Banners of many colours march as one.' };
      } },
      { label: 'Stand apart', run: () => ({ text: '"Then may the board have mercy on you."' }) },
    ],
  },
  {
    id: 'crown_rumour',
    cooldown: 30,
    weight: 8,
    once: true,
    find: (s) => (player(s).relics.some((r) => RELICS.find((x) => x.id === r)?.crown) ? {} : null),
    title: () => 'Whispers of the Crown',
    speaker: () => ({ npcSeed: 9999, name: 'The Oracle of Caissa', expr: 'neutral' }),
    text: (s) => `"You carry a shard of the Grandmaster's Crown. ${7 - player(s).relics.filter((r) => RELICS.find((x) => x.id === r)?.crown).length} remain, sealed in vaults across the realm. Each guards a famous study of old. Gather all seven, and every legend must kneel."`,
    choices: () => [{ label: 'I will find them all.', run: (st) => ((player(st).morale = clamp(player(st).morale + 6, 0, 100)), { text: 'The Oracle fades like smoke.' }) }],
  },
];

export const EVENT_BY_ID: Record<string, StoryEvent> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

/** Choose events for the start of the player's turn and queue them. */
export function rollEvents(s: GameState) {
  const queued: string[] = [];
  const eligible: { e: StoryEvent; d: EventData }[] = [];
  for (const e of EVENTS) {
    const cd = s.eventCooldowns[e.id] ?? -999;
    if (e.once && cd !== -999) continue;
    if (s.turn - cd < e.cooldown) continue;
    const d = e.find(s);
    if (d) eligible.push({ e, d });
  }
  // first contacts always fire (one per turn)
  const fc = eligible.find((x) => x.e.id === 'first_contact');
  if (fc) {
    faction(s, String(fc.d.fid))!.met = true;
    s.pending.push({ kind: 'event', eventId: fc.e.id, data: fc.d });
    s.eventCooldowns[fc.e.id] = s.turn;
    queued.push(fc.e.id);
  }
  const rest = eligible.filter((x) => x.e.id !== 'first_contact');
  // about one story event every ~2.5 turns
  const chance = withRng(s, (r) => r.next());
  if (rest.length && chance < 0.42 && s.turn > 2) {
    const pick = withRng(s, (r) => r.weighted(rest, (x) => x.e.weight));
    if (pick) {
      s.pending.push({ kind: 'event', eventId: pick.e.id, data: pick.d });
      s.eventCooldowns[pick.e.id] = s.turn;
      queued.push(pick.e.id);
    }
  }
  void effects;
  return queued;
}
