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

export function relicCutscene(hero: Actor, relic: Relic): CutsceneScript {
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

export function prologueCutscene(hero: Legend): CutsceneScript {
  return {
    id: 'prologue',
    accent: hero.color,
    shots: [
      { type: 'title', text: 'THE REALM OF SIXTY-FOUR', sub: 'Where kingdoms are won on the board', color: '#ffd166', bg: 'dark', duration: 2.6 },
      { type: 'panels', layout: 'single', duration: 3.2, panels: [{ piece: 'k', pieceColor: 'w', bg: 'gold', caption: 'The Grandmaster\'s Crown has shattered into seven shards. Without it, the legends of the board have turned on one another.' }] },
      { type: 'panels', layout: 'split', duration: 3, panels: [{ portrait: hero.portrait, expr: 'determined', crop: 'bust', bg: 'radial', bgColor: hero.color, caption: `${hero.name}, ${hero.title}` }, { portrait: hero.portrait, expr: 'determined', crop: 'eyes', bg: 'speed', sfx: '始' }] },
      { type: 'dialogue', speaker: hero.name, portrait: hero.portrait, expr: 'determined', text: 'Every square of this world will be mine. Train the troops. Find the shards. Checkmate every crown.', side: 'left', bg: 'tone' },
    ],
  };
}

export function endingCutscene(hero: Legend, kind: string): CutsceneScript {
  const TEXT: Record<string, [string, string, string]> = {
    domination: ['WORLD CHAMPION', 'Every crown bows to yours. The board is united.', '王者'],
    crown: ['THE CROWN RESTORED', 'Seven shards, one crown. The age of legends begins anew.', '王冠'],
    alliance: ['THE GREAT ALLIANCE', 'Peace across the sixty-four. They will call it the Golden Era.', '同盟'],
    legend: ['IMMORTAL', 'Every legend has fallen to you in single combat. No one alive can match you.', '伝説'],
    defeat: ['CHECKMATE', 'Your last castle falls. The legends will remember your games.', '終局'],
  };
  const [title, sub, kanji] = TEXT[kind] ?? TEXT.domination;
  const win = kind !== 'defeat';
  return {
    id: `ending-${kind}`,
    accent: win ? '#ffd166' : '#c1121f',
    shots: [
      { type: 'impact', text: kanji, sub: title, duration: 1.6 },
      { type: 'panels', layout: 'triple', duration: 3.4, panels: [{ portrait: hero.portrait, expr: win ? 'smile' : 'sad', crop: 'bust', bg: win ? 'gold' : 'storm' }, { portrait: hero.portrait, expr: win ? 'smug' : 'grit', crop: 'eyes', bg: 'speed' }, { piece: 'k', pieceColor: win ? 'w' : 'b', bg: win ? 'sparkle' : 'dark' }] },
      { type: 'title', text: title, sub, color: win ? '#ffd166' : '#ff5d73', bg: win ? 'gold' : 'blood', duration: 3.5 },
    ],
  };
}

export function eventCutscene(speaker: Actor, text: string, expr: 'smile' | 'angry' | 'smirk' | 'neutral' | 'sad' = 'neutral'): CutsceneScript {
  return { id: 'event', accent: speaker.color, shots: [{ type: 'dialogue', speaker: speaker.name, portrait: speaker.portrait, expr, text, side: 'right', bg: 'tone' }] };
}
