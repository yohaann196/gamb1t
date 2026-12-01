import type { CutsceneScript, Shot } from './types';
import type { Legend, PortraitSpec } from '../data/legends';
import type { Relic } from '../data/relics';
import type { MomentId } from '../chess/detectors';
import type { PieceType } from '../core/types';
import { Rng } from '../core/rng';

/** Anime cutscene scripts: built per situation, with randomised lines for replayability. */

export interface Actor {
  name: string;
  portrait: PortraitSpec;
  color: string;
  lines?: Legend['lines'];
}

const rngOf = () => new Rng((Date.now() ^ (Math.random() * 1e9)) >>> 0);

export const MOMENT_TEXT: Record<string, { title: string; kanji: string; sub: string[]; accent: string; piece: PieceType; bg: 'flame' | 'gold' | 'storm' | 'blood' | 'radial' | 'sparkle' | 'ice' }> = {
  queen_sac: { title: 'QUEEN SACRIFICE', kanji: '王妃犠牲', sub: ['The queen walks into the fire.', 'The crown jewel, thrown away... on purpose.', 'Everything for the attack.'], accent: '#ff2e63', piece: 'q', bg: 'flame' },
  rook_sac: { title: 'ROOK SACRIFICE', kanji: '城塞崩壊', sub: ['A tower falls so the king may fall after it.', 'The rook leaps from the walls!', 'Material is just a number.'], accent: '#ff7b00', piece: 'r', bg: 'flame' },
  minor_sac: { title: 'SACRIFICE!', kanji: '犠牲', sub: ['A knight rides alone into the enemy camp.', 'Blood on the board.'], accent: '#e63946', piece: 'n', bg: 'blood' },
  greek_gift: { title: 'THE GREEK GIFT', kanji: '希臘之贈', sub: ['Beware of bishops bearing gifts. Bxh7+!', 'The oldest trap in the book, sprung.'], accent: '#ffd166', piece: 'b', bg: 'gold' },
  smothered_mate: { title: 'SMOTHERED MATE', kanji: '窒息', sub: ['Buried alive by their own soldiers.', 'Not a single square to breathe.'], accent: '#7b2cbf', piece: 'n', bg: 'storm' },
  back_rank_mate: { title: 'BACK RANK MATE', kanji: '背水', sub: ['The walls they built became their tomb.', 'Luft. They forgot the luft.'], accent: '#00b4d8', piece: 'r', bg: 'ice' },
  underpromotion: { title: 'UNDERPROMOTION', kanji: '昇格', sub: ['A queen? No. Something more cunning.', 'Humility is the sharpest weapon.'], accent: '#52b788', piece: 'n', bg: 'sparkle' },
  en_passant: { title: 'EN PASSANT', kanji: '通過捕獲', sub: ['Holy hell.', 'Google it.', 'The ancient rite is observed.'], accent: '#ff006e', piece: 'p', bg: 'sparkle' },
  royal_fork: { title: 'ROYAL FORK', kanji: '王手双取', sub: ['King AND queen. Pick one.', 'The family fork! Someone is not going home.'], accent: '#ffb703', piece: 'n', bg: 'radial' },
  comeback: { title: 'THE COMEBACK', kanji: '逆転', sub: ['From the ashes, the tide turns!', 'They counted you out too early.'], accent: '#06d6a0', piece: 'k', bg: 'gold' },
};

export function momentCutscene(id: MomentId, by: 'player' | 'enemy', hero: Actor, foe: Actor, san: string, short: boolean): CutsceneScript {
  const T = MOMENT_TEXT[id] ?? MOMENT_TEXT.rook_sac;
  const rng = rngOf();
  const actor = by === 'player' ? hero : foe;
  const victim = by === 'player' ? foe : hero;
  const pieceColor = by === 'player' ? 'w' : 'b';
  const sacLine = actor.lines?.sacrifice?.length ? rng.pick(actor.lines.sacrifice) : rng.pick(['Take it, if you dare!', 'This is my answer!', 'Watch closely.']);
  const shockLine = rng.pick(['W-what?!', 'Impossible...', 'You would give THAT up?', 'No... no no no!', 'That piece... is poisoned.']);
  const shots: Shot[] = [];
  shots.push({ type: 'board', mode: 'dolly', focus: undefined, duration: short ? 0.9 : 1.4, caption: san });
  shots.push({ type: 'impact', text: T.kanji, sub: T.title, duration: short ? 0.8 : 1.1 });
  if (!short) {
    shots.push({
      type: 'panels',
      layout: 'triple',
      duration: 2.6,
      shake: 8,
      panels: [
        { portrait: actor.portrait, expr: id === 'en_passant' ? 'smug' : 'shout', crop: 'face', bg: T.bg, text: sacLine, speaker: actor.name, sfx: rng.pick(['ドン!', 'ゴゴゴ', 'BAM!', 'ズドン']) },
        { portrait: actor.portrait, expr: 'determined', crop: 'eyes', bg: 'speed' },
        { piece: T.piece, pieceColor, bg: 'radial', bgColor: T.accent },
      ],
    });
    shots.push({
      type: 'panels',
      layout: 'diagonal',
      duration: 2.2,
      panels: [
        { portrait: victim.portrait, expr: 'shock', crop: 'face', bg: 'tone', text: shockLine, speaker: victim.name, flip: true },
        { portrait: victim.portrait, expr: 'shock', crop: 'eyes', bg: 'dark', sfx: '!!' },
      ],
    });
  }
  shots.push({ type: 'title', text: T.title, sub: rng.pick(T.sub), color: T.accent, bg: T.bg === 'ice' ? 'ice' : 'dark', duration: short ? 1.3 : 2 });
  return { id: `moment-${id}`, shots, accent: T.accent };
}

/** Each legend's visual signature in cutscenes. */
export const SIGNATURE: Record<string, { bg: 'flame' | 'gold' | 'storm' | 'blood' | 'radial' | 'sparkle' | 'ice' | 'dark' | 'tone' | 'speed' | 'sky'; kanji: string; caption: string }> = {
  mugnus: { bg: 'ice', kanji: '極夜', caption: 'The long northern night begins. He will outlast you.' },
  kasparoth: { bg: 'flame', kanji: '猛獣', caption: 'The Beast of Baku awakens. The initiative is already his.' },
  tahl: { bg: 'storm', kanji: '暗い森', caption: 'You step into the dark forest. Two plus two equals five here.' },
  fyscher: { bg: 'ice', kanji: '孤高', caption: 'One against the world. He prepared for this alone, for years.' },
  capablanqua: { bg: 'sky', kanji: '機械', caption: 'Effortless. Flawless. He has not blundered since childhood.' },
  morphey: { bg: 'gold', kanji: '歌劇', caption: 'The curtain rises at the opera. Develop, castle, attack.' },
  polgara: { bg: 'blood', kanji: '包囲', caption: 'The siege engines roll forward. Kings fall like any other piece.' },
  nakamora: { bg: 'speed', kanji: '弾丸', caption: 'BULLET SPEED. He has already premoved your next three moves.' },
  anandar: { bg: 'gold', kanji: '雷虎', caption: 'The Tiger of Madras strikes like lightning.' },
  karpoff: { bg: 'tone', kanji: '大蛇', caption: 'The Boa uncoils. Each move, a little less air.' },
  alekhin: { bg: 'dark', kanji: '黒帝', caption: 'The Dark Tsar raises his cup. A combination stirs.' },
  yifang: { bg: 'sparkle', kanji: '翡翠', caption: 'Calm water runs deep. The Jade Strategist has already seen it.' },
};

export function rivalIntroCutscene(hero: Actor, rival: Legend, realm: string): CutsceneScript {
  const rng = rngOf();
  return {
    id: `intro-${rival.id}`,
    accent: rival.color,
    shots: [
      { type: 'impact', text: SIGNATURE[rival.id]?.kanji ?? '宿敵', sub: rival.title.toUpperCase(), duration: 1.2 },
      { type: 'title', text: rival.name.toUpperCase(), sub: rival.title, color: rival.color, bg: SIGNATURE[rival.id]?.bg ?? 'dark', duration: 2.2 },
      {
        type: 'panels',
        layout: 'split',
        duration: 3,
        panels: [
          { portrait: rival.portrait, expr: 'smirk', crop: 'bust', bg: 'radial', bgColor: rival.color, caption: `Ruler of ${realm}` },
          { portrait: rival.portrait, expr: 'smug', crop: 'eyes', bg: SIGNATURE[rival.id]?.bg ?? 'speed', sfx: 'ゴゴゴ', caption: SIGNATURE[rival.id]?.caption },
        ],
      },
      { type: 'dialogue', speaker: rival.name, portrait: rival.portrait, expr: 'smirk', text: rng.pick(rival.lines.greet), side: 'right', bg: 'tone' },
      { type: 'dialogue', speaker: hero.name, portrait: hero.portrait, expr: 'determined', text: rng.pick(['Then let the board decide.', 'Your realm will be mine.', 'I have studied your games. All of them.', 'Bring your best opening.']), side: 'left', bg: 'tone' },
    ],
  };
}

export function battleStartCutscene(hero: Actor, foe: Actor, terrainName: string, short: boolean, foeId?: string): CutsceneScript {
  const rng = rngOf();
  const sig = foeId ? SIGNATURE[foeId] : undefined;
  const taunt = foe.lines?.taunt?.length ? rng.pick(foe.lines.taunt) : rng.pick(['You will not pass.', 'This land is defended!', 'Turn back, while you still have a king.']);
  if (short) return { id: 'battle-start', accent: foe.color, shots: [{ type: 'impact', text: '対局', sub: `${hero.name}  VS  ${foe.name}`, duration: 1.2 }] };
  return {
    id: 'battle-start',
    accent: foe.color,
    shots: [
      {
        type: 'panels',
        layout: 'split',
        duration: 2.4,
        shake: 4,
        panels: [
          { portrait: hero.portrait, expr: 'determined', crop: 'face', bg: 'speed', speaker: hero.name },
          { portrait: foe.portrait, expr: 'smirk', crop: 'face', bg: sig?.bg ?? 'speed', flip: true, text: taunt, speaker: foe.name },
        ],
      },
      ...(sig ? [{ type: 'panels' as const, layout: 'single' as const, duration: 2.2, panels: [{ portrait: foe.portrait, expr: 'smug' as const, crop: 'eyes' as const, bg: sig.bg, sfx: sig.kanji, caption: sig.caption }] }] : []),
      { type: 'impact', text: 'VS', sub: terrainName, duration: 1.1 },
    ],
  };
}

export function battleEndCutscene(hero: Actor, foe: Actor, result: 'win' | 'loss' | 'draw', reason: string): CutsceneScript {
  const rng = rngOf();
  if (result === 'win') {
    const loseLine = foe.lines?.lose?.length ? rng.pick(foe.lines.lose) : rng.pick(['...I yield.', 'How could I lose?', 'The land is yours.']);
    return {
      id: 'battle-win',
      accent: '#ffd166',
      shots: [
        { type: 'impact', text: '勝利', sub: reason.toUpperCase(), duration: 1.1 },
        {
          type: 'panels',
          layout: 'split',
          duration: 2.6,
          panels: [
            { portrait: hero.portrait, expr: 'smile', crop: 'bust', bg: 'gold', sfx: 'VICTORY' },
            { portrait: foe.portrait, expr: 'sad', crop: 'face', bg: 'tone', flip: true, text: loseLine, speaker: foe.name },
          ],
        },
      ],
    };
  }
  if (result === 'loss') {
    const winLine = foe.lines?.win?.length ? rng.pick(foe.lines.win) : rng.pick(['Leave my lands.', 'Better luck next time, invader.']);
    return {
      id: 'battle-loss',
      accent: '#c1121f',
      shots: [
        { type: 'impact', text: '敗北', sub: reason.toUpperCase(), duration: 1.1 },
        {
          type: 'panels',
          layout: 'diagonal',
          duration: 2.6,
          panels: [
            { portrait: foe.portrait, expr: 'smug', crop: 'face', bg: 'blood', text: winLine, speaker: foe.name, flip: true },
            { portrait: hero.portrait, expr: 'grit', crop: 'eyes', bg: 'storm', caption: 'Your wounded are carried from the field...' },
          ],
        },
      ],
    };
  }
  return {
    id: 'battle-draw',
    accent: '#adb5bd',
    shots: [
      { type: 'impact', text: '引分', sub: reason.toUpperCase(), duration: 1.1 },
      { type: 'panels', layout: 'split', duration: 2, panels: [{ portrait: hero.portrait, expr: 'determined', crop: 'eyes', bg: 'tone' }, { portrait: foe.portrait, expr: 'determined', crop: 'eyes', bg: 'tone', flip: true }] },
    ],
  };
}

export function relicCutscene(hero: Actor, relic: Pick<Relic, 'id' | 'name' | 'color' | 'effectText' | 'crown'>): CutsceneScript {
  return {
    id: `relic-${relic.id}`,
    accent: relic.color,
    shots: [
      { type: 'flash', color: '#ffffff', duration: 0.35 },
      {
        type: 'panels',
        layout: 'triple',
        duration: 3,
        panels: [
          { relicColor: relic.color, bg: relic.crown ? 'gold' : 'sparkle', caption: relic.crown ? 'A shard of the Grandmaster\'s Crown!' : 'A legendary relic!' },
          { portrait: hero.portrait, expr: 'shock', crop: 'eyes', bg: 'sparkle' },
          { portrait: hero.portrait, expr: 'smile', crop: 'face', bg: 'radial', bgColor: relic.color, text: 'This is...!', speaker: hero.name },
        ],
      },
      { type: 'title', text: relic.name, sub: relic.effectText, color: relic.color, bg: relic.crown ? 'gold' : 'sparkle', duration: 2.6 },
    ],
  };
}

export function conquestCutscene(hero: Actor, regionName: string, capital: boolean, foe?: Actor): CutsceneScript {
  const shots: Shot[] = [
    { type: 'title', text: regionName.toUpperCase(), sub: capital ? 'The capital has fallen!' : 'The banners change colour.', color: hero.color, bg: capital ? 'blood' : 'sky', duration: 2 },
  ];
  if (capital && foe) {
    shots.push({
      type: 'panels',
      layout: 'diagonal',
      duration: 2.6,
      panels: [
        { portrait: hero.portrait, expr: 'determined', crop: 'face', bg: 'flame', text: 'Your throne is mine.', speaker: hero.name },
        { portrait: foe.portrait, expr: 'grit', crop: 'face', bg: 'storm', text: 'This is not over...', speaker: foe.name, flip: true },
      ],
    });
  }
  return { id: 'conquest', accent: hero.color, shots };
}

export function rivalDefeatedCutscene(hero: Actor, rival: Legend): CutsceneScript {
  return {
    id: `defeated-${rival.id}`,
    accent: rival.color,
    shots: [
      { type: 'impact', text: '終', sub: `${rival.name} has fallen`, duration: 1.3 },
      {
        type: 'panels',
        layout: 'split',
        duration: 3,
        panels: [
          { portrait: rival.portrait, expr: 'sad', crop: 'bust', bg: 'dark', text: rival.lines.lose[0], speaker: rival.name },
          { portrait: hero.portrait, expr: 'determined', crop: 'face', bg: 'gold', caption: `${rival.realm} kneels.` },
        ],
      },
      { type: 'dialogue', speaker: rival.name, portrait: rival.portrait, expr: 'smile', text: 'Remember this game. I will be studying it for a long, long time.', side: 'right', bg: 'dark' },
    ],
  };
}

export function prologueCutscene(hero: Actor): CutsceneScript {
  return {
    id: 'prologue',
    accent: hero.color,
    shots: [
      { type: 'title', text: 'THE REALM OF SIXTY-FOUR', sub: 'Seven thrones. Seven crowned legends.', color: '#ffd166', bg: 'dark', duration: 2.8 },
      { type: 'panels', layout: 'single', duration: 3.4, panels: [{ piece: 'k', pieceColor: 'w', bg: 'gold', caption: 'When the Crown of Sixty-Four shattered, seven legends each seized a shard of its power and raised a throne. For an age, no one has dared challenge them.' }] },
      { type: 'panels', layout: 'triple', duration: 3.2, shake: 4, panels: [
        { portrait: hero.portrait, expr: 'determined', crop: 'bust', bg: 'radial', bgColor: hero.color, caption: 'Until now.' },
        { portrait: hero.portrait, expr: 'smirk', crop: 'eyes', bg: 'speed' },
        { piece: 'r', pieceColor: 'w', bg: 'flame', sfx: '挑戦' },
      ] },
      { type: 'impact', text: '下克上', sub: 'GOTHAMCHESS · SLAYER OF GRANDMASTERS', duration: 1.6 },
      { type: 'dialogue', speaker: hero.name, portrait: hero.portrait, expr: 'smirk', text: 'Ladies and gentlemen. Seven grandmasters. Seven thrones. One challenger. Let\'s go dethrone some legends.', side: 'left', bg: 'tone' },
    ],
  };
}

/** A crowned legend rises from their throne to face you. */
export function bossIntroCutscene(hero: Actor, boss: Legend, realmName: string, final: boolean): CutsceneScript {
  const sig = SIGNATURE[boss.id];
  const rng = rngOf();
  return {
    id: `boss-${boss.id}`,
    accent: boss.color,
    shots: [
      { type: 'impact', text: sig?.kanji ?? '王', sub: final ? 'THE KING OF SIXTY-FOUR' : `THE THRONE OF ${realmName.toUpperCase()}`, duration: 1.4 },
      { type: 'title', text: boss.name.toUpperCase(), sub: boss.title, color: boss.color, bg: sig?.bg ?? 'dark', duration: 2.4 },
      { type: 'panels', layout: 'triple', duration: 3.2, shake: 6, panels: [
        { portrait: boss.portrait, expr: 'smirk', crop: 'bust', bg: 'radial', bgColor: boss.color, caption: sig?.caption },
        { portrait: boss.portrait, expr: 'smug', crop: 'eyes', bg: sig?.bg ?? 'speed', sfx: 'ゴゴゴ' },
        { portrait: hero.portrait, expr: 'determined', crop: 'face', bg: 'speed', text: rng.pick(hero.lines?.greet ?? ['Let\'s play.']), speaker: hero.name },
      ] },
      { type: 'dialogue', speaker: boss.name, portrait: boss.portrait, expr: 'smirk', text: rng.pick(boss.lines.greet), side: 'right', bg: sig?.bg === 'flame' ? 'blood' : 'tone' },
      { type: 'impact', text: 'VS', sub: `${hero.name.split('"')[1] ?? hero.name}  ×  ${boss.name}`, duration: 1.2 },
    ],
  };
}

/** The boss transforms: a new phase that bends the rules. */
export function phaseCutscene(boss: Actor, phaseName: string, line: string, idx: number): CutsceneScript {
  const kanji = ['覚醒', '本気', '最終'][Math.min(2, idx)];
  return {
    id: `phase-${phaseName}`,
    accent: boss.color,
    shots: [
      { type: 'flash', color: '#ffffff', duration: 0.25 },
      { type: 'impact', text: kanji, sub: `PHASE ${idx + 2} · ${phaseName.toUpperCase()}`, duration: 1.3 },
      { type: 'panels', layout: 'diagonal', duration: 2.6, shake: 10, panels: [
        { portrait: boss.portrait, expr: 'shout', crop: 'face', bg: 'flame', text: line, speaker: boss.name, sfx: 'ドドド' },
        { portrait: boss.portrait, expr: 'angry', crop: 'eyes', bg: 'blood' },
      ] },
    ],
  };
}

const TECH_STYLE: Record<string, { bg: 'gold' | 'ice' | 'storm' | 'flame' | 'sparkle' | 'speed' | 'radial'; piece: PieceType }> = {
  oracle: { bg: 'gold', piece: 'b' },
  threat: { bg: 'speed', piece: 'n' },
  phantom: { bg: 'storm', piece: 'n' },
  rally: { bg: 'ice', piece: 'r' },
  timestop: { bg: 'flame', piece: 'q' },
  freeze: { bg: 'ice', piece: 'b' },
  summon: { bg: 'sparkle', piece: 'p' },
};

/** A short technique activation: shout the name, flash the kanji. */
export function techniqueCutscene(hero: Actor, techName: string, kanji: string, id: string, short: boolean): CutsceneScript {
  const st = TECH_STYLE[id] ?? { bg: 'radial', piece: 'k' };
  const shots: Shot[] = [
    { type: 'panels', layout: 'split', duration: short ? 1.1 : 1.6, shake: 5, panels: [
      { portrait: hero.portrait, expr: 'shout', crop: 'face', bg: st.bg, text: `${techName}!`, speaker: hero.name },
      { piece: st.piece, pieceColor: 'w', bg: 'radial', bgColor: hero.color, sfx: kanji },
    ] },
  ];
  if (!short) shots.unshift({ type: 'flash', color: '#ffffff', duration: 0.2 });
  return { id: `tech-${id}`, accent: hero.color, shots };
}

/** After the boss falls: they kneel; you choose to spare or absorb. */
export function bossFallCutscene(hero: Actor, boss: Legend): CutsceneScript {
  return {
    id: `fall-${boss.id}`,
    accent: boss.color,
    shots: [
      { type: 'impact', text: '下剋上', sub: `${boss.name.toUpperCase()} IS DETHRONED`, duration: 1.5 },
      { type: 'panels', layout: 'split', duration: 3, panels: [
        { portrait: boss.portrait, expr: 'sad', crop: 'bust', bg: 'dark', text: boss.lines.lose[0], speaker: boss.name },
        { portrait: hero.portrait, expr: 'smirk', crop: 'face', bg: 'gold', text: hero.lines?.win?.[0] ?? 'Checkmate.', speaker: hero.name },
      ] },
      { type: 'panels', layout: 'single', duration: 2.6, panels: [{ relicColor: '#ffd166', bg: 'gold', caption: 'A shard of the Crown of Sixty-Four rises from the shattered throne.' }] },
    ],
  };
}

export function choiceAftermath(hero: Actor, boss: Legend, choice: 'spared' | 'absorbed', techName: string): CutsceneScript {
  return choice === 'spared'
    ? {
        id: 'spared',
        accent: '#9ad1ff',
        shots: [
          { type: 'dialogue', speaker: boss.name, portrait: boss.portrait, expr: 'smile', text: `${boss.lines.ally[0]} Take my technique, ${techName}. Use it well, challenger.`, side: 'right', bg: 'sky' },
          { type: 'title', text: techName.toUpperCase(), sub: 'Technique learned', color: '#9ad1ff', bg: 'sky', duration: 2 },
        ],
      }
    : {
        id: 'absorbed',
        accent: '#c1121f',
        shots: [
          { type: 'flash', color: '#ff2244', duration: 0.3 },
          { type: 'panels', layout: 'split', duration: 2.4, shake: 8, panels: [
            { portrait: boss.portrait, expr: 'shock', crop: 'face', bg: 'blood', text: 'W-what are you doing?!', speaker: boss.name },
            { portrait: hero.portrait, expr: 'smug', crop: 'eyes', bg: 'flame', sfx: '吸収' },
          ] },
          { type: 'title', text: techName.toUpperCase(), sub: 'Technique absorbed · costs 30% less Ki · +15 max HP', color: '#ff5d73', bg: 'blood', duration: 2.2 },
        ],
      };
}

export function heroDefeatCutscene(hero: Actor, foe: Actor | null): CutsceneScript {
  return {
    id: 'defeat',
    accent: '#c1121f',
    shots: [
      { type: 'impact', text: '敗北', sub: 'YOU HAVE FALLEN', duration: 1.4 },
      { type: 'panels', layout: 'diagonal', duration: 2.6, panels: [
        { portrait: foe?.portrait ?? hero.portrait, expr: 'smug', crop: 'face', bg: 'blood', text: foe ? 'Is that all?' : undefined, speaker: foe?.name },
        { portrait: hero.portrait, expr: 'grit', crop: 'eyes', bg: 'storm', caption: 'You awaken at the last shrine you rested at...' },
      ] },
    ],
  };
}

export function endingCutscene(hero: Actor, kind: 'peacemaker' | 'devourer' | 'champion'): CutsceneScript {
  const T = {
    peacemaker: ['THE PEACEMAKER KING', 'You spared every legend. Seven former kings now sit at your round table, and the Sixty-Four knows peace.', '和'],
    devourer: ['THE DEVOURER', 'You absorbed every crown. All the power of the board now burns inside one challenger. Who will dethrone you?', '覇'],
    champion: ['THE NEW CHAMPION', 'Some legends you spared, some you consumed. The Crown is whole, and its new king is a streamer from Gotham.', '王'],
  }[kind];
  return {
    id: `ending-${kind}`,
    accent: '#ffd166',
    shots: [
      { type: 'impact', text: T[2], sub: T[0], duration: 1.8 },
      { type: 'panels', layout: 'triple', duration: 3.6, panels: [
        { portrait: hero.portrait, expr: kind === 'devourer' ? 'smug' : 'smile', crop: 'bust', bg: kind === 'devourer' ? 'blood' : 'gold' },
        { portrait: hero.portrait, expr: 'smirk', crop: 'eyes', bg: 'speed' },
        { piece: 'k', pieceColor: 'w', bg: 'sparkle', caption: 'The Crown of Sixty-Four is whole again.' },
      ] },
      { type: 'dialogue', speaker: hero.name, portrait: hero.portrait, expr: 'smile', text: 'Ladies and gentlemen... thank you for watching. Seven legends. Seven thrones. And one very, very long stream.', side: 'left', bg: 'gold' },
      { type: 'title', text: T[0], sub: T[1], color: '#ffd166', bg: kind === 'devourer' ? 'blood' : 'gold', duration: 4 },
    ],
  };
}

export function skirmishCutscene(hero: Actor, enemyName: string, won: boolean): CutsceneScript {
  return won
    ? { id: 'skirmish-win', accent: '#ffd166', shots: [{ type: 'impact', text: '撃破', sub: `${enemyName.toUpperCase()} SHATTERED`, duration: 1.0 }] }
    : { id: 'skirmish-loss', accent: '#c1121f', shots: [{ type: 'panels', layout: 'single', duration: 1.6, shake: 6, panels: [{ portrait: hero.portrait, expr: 'grit', crop: 'eyes', bg: 'blood', sfx: 'ぐっ', caption: `The ${enemyName} strikes you!` }] }] };
}

export function eventCutscene(speaker: Actor, text: string, expr: 'smile' | 'angry' | 'smirk' | 'neutral' | 'sad' = 'neutral'): CutsceneScript {
  return { id: 'event', accent: speaker.color, shots: [{ type: 'dialogue', speaker: speaker.name, portrait: speaker.portrait, expr, text, side: 'right', bg: 'tone' }] };
}
