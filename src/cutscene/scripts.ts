import { PEDDLER_BY_ID } from '../adventure/peddlers';
import { MITTENS } from '../adventure/chapters';
import type { Actor2, CutsceneScript, PanelBg, Particles, Shot } from './types';
import type { Expression } from './portrait/portrait';
import { LEGEND_BY_ID, type Legend, type PortraitSpec } from '../data/legends';
import type { Relic } from '../data/relics';
import type { MomentId } from '../chess/detectors';
import type { PieceType } from '../core/types';
import { Rng } from '../core/rng';
import { ALIEN, AMBUSHES, GLADIATORS, GRUDGES, GUARDS, grudgeLine, MOTHERSHIP, MOTIVE, ORBIT, PASSANT, SIGHTINGS, TWIST, type Gladiator, type Guard } from '../adventure/story';
import { SECRETS } from '../chess/secrets';
import { PEDDLERS } from '../adventure/peddlers';
import { FAMOUS_GAMES } from '../adventure/famous';
import { ENDINGS } from '../adventure/endings';
import { chatBurst } from '../data/chat';
import type { Cosmetic } from '../data/cosmetics';
import { SECRET_BY_ID, type SecretId } from '../chess/secrets';
import type { Peddler } from '../adventure/peddlers';
import type { FamousGame } from '../adventure/famous';


/** Fill a grudge line's {n}, with the right plural ("1 throne", "3 thrones", "1 friend's"). */
export function arrivalLine(text: string, n: number) {
  return text
    .replace(/^\{n\} thrones/, n === 1 ? 'One throne' : `${n} thrones`)
    .replaceAll('{n} thrones', n === 1 ? 'one throne' : `${n} thrones`)
    .replaceAll("{n} friends'", n === 1 ? "one friend's" : `${n} friends'`)
    .replaceAll('{n}', String(n));
}

/**
 * Anime cutscene scripts. Every situation in the game has a directed sequence
 * of shots: establishing scenes, silhouettes, talking close-ups, clashes,
 * katana slashes, shouts and flashbacks, with per-character dialogue.
 */

export interface Actor {
  name: string;
  /** name shown on subtitles (e.g. "GothamChess") */
  short?: string;
  portrait: PortraitSpec;
  color: string;
  lines?: Legend['lines'];
}

type Closeup = Extract<Shot, { type: 'closeup' }>;
type CloseOpts = Partial<Omit<Closeup, 'type' | 'actor'>>;

const rngOf = () => new Rng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
const nm = (a: Actor) => a.short ?? a.name;
const a2 = (a: Actor, expr?: Expression): Actor2 => ({ portrait: a.portrait, name: nm(a), color: a.color, expr });
const L2 = (id: string, expr?: Expression): Actor2 => {
  const l = LEGEND_BY_ID[id];
  return { portrait: l.portrait, name: l.name, color: l.color, expr };
};
const legendAct = (id: string): Actor => {
  const l = LEGEND_BY_ID[id];
  return { name: l.name, portrait: l.portrait, color: l.color, lines: l.lines };
};

/** A talking close-up. */
function say(a: Actor, expr: Expression, text: string | undefined, o: CloseOpts = {}): Closeup {
  return { type: 'closeup', actor: a2(a, expr), crop: 'face', move: 'push', text, duration: 2.4, bg: 'aura', ...o };
}

/** Dialogue with the listener dimmed on the other side. */
function talk(speaker: Actor, expr: Expression, text: string, side: 'left' | 'right', other?: Actor, otherExpr: Expression = 'neutral', bg: PanelBg = 'tone'): Shot {
  return { type: 'dialogue', speaker: nm(speaker), portrait: speaker.portrait, expr, text, side, bg, other: other ? { portrait: other.portrait, expr: otherExpr } : undefined };
}

export const BOSS_ORDER = ['nakamora', 'tahl', 'fyscher', 'kasparoth', 'karpoff', 'anandar', 'mugnus'];

// ================================================================== story data

type Line = ['boss' | 'hero', Expression, string];

interface BossStory {
  bg: PanelBg;
  particles: Particles;
  tint?: string;
  power: string;
  entry: string;
  heroEntry: string;
  intro: Line[];
  memory: string;
  fall: string;
  lastStand: string;
  spare: string;
  absorb: string;
  epiSpared: string;
  epiAbsorbed: string;
  phaseKanji: string[];
}

export const BOSS_STORY: Record<string, BossStory> = {
  nakamora: {
    bg: 'sakura',
    particles: 'petals',
    power: '弾丸',
    phaseKanji: ['弾丸', '瞬速'],
    entry: "Chat, the guy whose club I shut down is here. On MY islands. Should I speedrun him? ...Yeah. Speedrun.",
    heroEntry: "Hikaro closed every blitz hall from here to the coast so nobody could ever get fast enough to beat him.",
    intro: [
      ["boss", "smug", "Levy! Chat, it's Levy! The guy who explains my games to people too slow to play them. I banned your little club myself. Took eleven seconds."],
      ["hero", "angry", "Those were kids learning to play, Hikaro. You locked them out so you'd never have to face anyone new."],
      ["boss", "smirk", "New players are just future opponents, bro. I'm doing them a favour. You get flagged, you go home, everybody's happy."],
      ["hero", "determined", "Then let's skip the intro. Your throne, Shogun. Right now."],
    ],
    memory: 'A thousand nights of bullet under a sky of falling petals. He never once stopped moving... until today.',
    fall: "Okay. Okay okay okay. Chat... I think I just got dethroned. On stream.",
    lastStand: "No no no, I'm NOT flagging to a STREAMER! PREMOVE EVERYTHING!",
    spare: "You're sparing ME? Respect. Chat, clip that. Take Threat Sight. You'll see every cheap trick coming.",
    absorb: "Wait, wait, the stream! Chat, he's taking my...!",
    epiSpared: 'Nakamora still streams from the Sakura Isles, mostly about the day he lost.',
    epiAbsorbed: 'The Sakura Isles fell silent. Somewhere, a chat still waits for him to go live.',
  },
  tahl: {
    bg: 'forest',
    particles: 'motes',
    tint: '#b39dff',
    power: '幻術',
    phaseKanji: ['幻術', '暗い森'],
    entry: "Come in, come in! Every challenger who enters my forest becomes a sacrifice. It's beautiful, really. You'll see.",
    heroEntry: "Tahl lures players into this forest and sacrifices them, piece by piece, just to see if the combination works.",
    intro: [
      ["boss", "smile", "Ah, the famous Gotham man. Tell me, do you prefer to lose quickly, or beautifully? I've already chosen for you. Beautifully."],
      ["hero", "angry", "You turned the most beautiful game in the world into a trap, Tahl. People walk in here to learn and never walk out."],
      ["boss", "smirk", "They walk out as art! Two plus two equals five here, my friend, and you are the extra one."],
      ["hero", "determined", "Then I'll find the one path out. And I'm taking your forest with me."],
    ],
    memory: 'A young magician threw his queen into a dark wood, and the whole world forgot to breathe. He has chased that feeling ever since.',
    fall: 'Ha... ha ha! Magnificent. You found the path. Nobody ever finds the path.',
    lastStand: "One more sacrifice! Just one! Even if it's MINE!",
    spare: 'You let the old magician live? Then take Phantom Step. Make your pieces dance where no one expects them.',
    absorb: 'Ah. So this is how the magic ends... with a trick of your own.',
    epiSpared: 'Tahl still walks the Dark Forest, leading lost travellers out by the strangest possible path.',
    epiAbsorbed: 'The Dark Forest grew quiet. Two plus two equals four there now, and it is a sadder place.',
  },
  fyscher: {
    bg: 'snowfield',
    particles: 'snow',
    power: '孤高',
    phaseKanji: ['孤高', '絶対'],
    entry: "...Turn back. I don't play for crowds. I don't play for cameras. I don't play for YOU.",
    heroEntry: "Bobby froze every road into the north. Nobody plays chess up here anymore. Nobody's allowed to.",
    intro: [
      ["boss", "grit", "You talk too much. On the stream, in the books, everywhere. You sell the game in little pieces. Talking isn't chess."],
      ["hero", "smirk", "Neither is hiding on a glacier while the whole north forgets how to play, Bobby."],
      ["boss", "angry", "They took everything from me once! I froze the roads so it never happens again. Not to me. Not to the game."],
      ["hero", "determined", "Then let's see if twenty years of preparation beats one guy who just shows up."],
    ],
    memory: 'He beat an entire empire alone across the board, then walked out into the snow. No one ever asked whether he wanted to come back.',
    fall: "...The light was wrong. ...No. No, it wasn't. You beat me.",
    lastStand: "I don't lose. I DON'T LOSE! Not to you! Not to ANYONE!",
    spare: "You... let me go? Nobody ever... Fine. Take Eternal Rally. Take back your mistakes. I never could.",
    absorb: 'Figures. Everybody always wanted a piece of me. You just took it.',
    epiSpared: 'Fyscher came down from the glacier. He plays in the village square now, and sometimes he even smiles.',
    epiAbsorbed: 'Frostfang Reach is empty. The snow covered his footprints by morning.',
  },
  kasparoth: {
    bg: 'lava',
    particles: 'embers',
    power: '猛獣',
    phaseKanji: ['猛獣', '主導'],
    entry: "Do you feel the heat, little challenger? That is the initiative. It burned every rival on this mountain. It is already burning you.",
    heroEntry: "Kasparoth burns the board of anyone who dares to challenge him. These whole mountains are ash because of him.",
    intro: [
      ["boss", "angry", "Challenger! You beat a few legends and you think you are one. You are a commentator. You narrate other people's greatness."],
      ["hero", "smirk", "With respect, Garri, you also lost to a computer once."],
      ["boss", "shout", "THAT MATCH WAS RIGGED! ...Sit down. I will burn your name off this board so completely that even your viewers forget it."],
      ["hero", "determined", "I'm counting on it. Every word of it."],
    ],
    memory: 'Fifteen years on the throne. He played every game as if the board owed him something, and for fifteen years, it paid.',
    fall: 'This... is not possible! I demand... no. No. Well played. Damn you. Well played.',
    lastStand: "The Beast does NOT go quietly! I will take your whole board with me! ATTACK!",
    spare: 'Mercy? From you? ...Then take Iron Initiative. Strike twice before they breathe. That is how a champion plays.',
    absorb: 'Take it, then! Take the fire! It will burn you as it burned me!',
    epiSpared: 'Kasparoth teaches in the Ember Peaks. His students are terrified of him, and they have never played better.',
    epiAbsorbed: 'The volcano still smoulders. It sounds, some nights, like someone demanding a rematch.',
  },
  karpoff: {
    bg: 'swamp',
    particles: 'rain',
    power: '大蛇',
    phaseKanji: ['大蛇', '締付'],
    entry: "Hm. Slowly. You will come to me. They always do. And then they stop breathing.",
    heroEntry: "Karpoff never killed anyone. He just squeezed every player in the marsh until they gave up the game forever.",
    intro: [
      ["boss", "neutral", "You play with much energy. Many sacrifices. Very exciting. I have watched energetic players like you drown in this marsh for forty years."],
      ["hero", "angry", "You strangled a whole generation of players, Anatoly. They didn't lose to you. They just stopped wanting to play."],
      ["boss", "smirk", "Exactly. That is the most complete victory there is. Now sit. Each move, a little less air."],
      ["hero", "determined", "Then I'll breathe faster than you can squeeze."],
    ],
    memory: 'He never needed a brilliant move. He only needed you to make one small mistake, and he waited. He was always very good at waiting.',
    fall: 'I made a small mistake. Only one. ...It was enough. Interesting.',
    lastStand: "Hm. Tighter, then. Much, much tighter.",
    spare: 'You do not squeeze? Unusual. Take Constriction. Patience is also a weapon.',
    absorb: 'Ah. So you were the boa, all along.',
    epiSpared: 'Karpoff tends the marsh and its patient creatures. He still wins every game he plays. Slowly.',
    epiAbsorbed: 'The coils of the marsh loosened at last. The air there is easier to breathe, and emptier.',
  },
  anandar: {
    bg: 'dunes',
    particles: 'sparkles',
    tint: '#ffe08a',
    power: '雷虎',
    phaseKanji: ['雷虎', '閃光'],
    entry: "A traveller in the dunes! Have some tea. It will be the last pleasant thing that happens to you here.",
    heroEntry: "Vishy smiles at everyone, then takes their crowns. Five crowns in his treasury, and not one of them was given back.",
    intro: [
      ["boss", "smile", "Namaste, challenger. You have come a long way to give me a sixth crown. That is very generous of you."],
      ["hero", "angry", "You hoard crowns like trophies, Vishy, while nobody outside your palace is even allowed to play."],
      ["boss", "smirk", "Crowns are not for everyone. That is what makes them crowns. The Tiger is gentle, my friend... until he is not."],
      ["hero", "determined", "Lightning against lightning, then. Let's see whose strikes first."],
    ],
    memory: 'Five crowns in his treasury, and still he walked the dunes each dawn to study something new. He never stopped being a student.',
    fall: 'Ah! Beautiful. Truly beautiful. I learn something every game. Today, I learned a lot.',
    lastStand: "Now the Tiger stops being gentle. Forgive me. Actually, no. Do not forgive me.",
    spare: 'You honour me. Take Lightning Levy. Call new soldiers to your side, as I always did.',
    absorb: 'I see. Then may my lightning serve you better than it served me.',
    epiSpared: 'Anandar still serves tea in the dunes, to anyone who will play him. He has never once been rude about winning.',
    epiAbsorbed: 'The dunes kept his tea set. Travellers say it is still warm.',
  },
  mugnus: {
    bg: 'throne',
    particles: 'motes',
    tint: '#ffd166',
    power: '極夜',
    phaseKanji: ['極夜', '王者', '終盤'],
    entry: "So. The commentator finally comes home. Good. I was getting bored of winning against people who could actually play.",
    heroEntry: "Mugnus. The King of Sixty-Four. The one who broke the Crown first, and taught the other six how to rule.",
    intro: [
      ["boss", "smirk", "Six thrones. I watched every game. You were lucky in four of them. In the other two, they were simply bad."],
      ["hero", "angry", "You broke the Crown, Mugnus. You closed the board. Every kid in Gotham who wanted to play got told no because of YOU."],
      ["boss", "neutral", "Most people are not good enough to play. I simply made it official. You should thank me. You built a career explaining my games to them."],
      ["hero", "angry", "I built a career teaching them. Something you made illegal."],
      ["boss", "smug", "Then take the last shard. I have all night. Do you?"],
    ],
    memory: 'Crowned before his twenty-third winter, he has held the Sixty-Four ever since. No one ever made him play the endgame he feared, because no one ever got that far.',
    fall: '...I need a walk. ...No. Sit. Tell me how you saw that. I want to know.',
    lastStand: "Fine. Let's grind. Eighty moves. A hundred. I don't get tired, and I don't lose to commentators.",
    spare: '',
    absorb: '',
    epiSpared: 'Mugnus took his long walk. He came back with a rematch request, and a cup of something warm for you.',
    epiAbsorbed: '',
  },
};

interface WandererStory {
  bg: PanelBg;
  intro: Line[];
  win: string;
  loss: string;
}

export const WANDERER_STORY: Record<string, WandererStory> = {
  capablanqua: {
    bg: 'sky',
    intro: [
      ['boss', 'angry', 'You carry six pieces of a crown you did not earn, and a relic you are not worthy of. One game. When you lose, I take both.'],
      ['hero', 'grit', 'And when I win?'],
      ['boss', 'smirk', 'You will not. I have not lost a simple position in thirty years. I will make this one very, very simple.'],
    ],
    win: 'Ah. An oversight. It happens once a decade. Congratulations, truly.',
    loss: 'Clean. As it should be. Come back when the game is simpler for you.',
  },
  morphey: {
    bg: 'sunset',
    intro: [
      ['boss', 'angry', 'You made a VIDEO of my opera game. Nine videos. With a thumbnail of your mouth open. You turned my masterpiece into content.'],
      ['hero', 'shock', 'They were... really good videos.'],
      ['boss', 'smug', 'Tonight you become my content. Develop, castle, and I will dismantle you in front of your precious chat.'],
    ],
    win: 'A fair defeat, and a beautiful one. I thank you. The opera may continue.',
    loss: 'Development wins. It always does.',
  },
  polgara: {
    bg: 'lava',
    intro: [
      ['boss', 'smirk', 'You brought an army? Cute. When I win, your sixteen soldiers march for ME. I have always wanted a Guard of my own.'],
      ['hero', 'determined', "Judit, I've studied your attacks. I'm not getting mated on f7."],
      ['boss', 'smug', 'Who said anything about f7? Your king is going to die somewhere much more embarrassing.'],
    ],
    win: 'Well played. I will remember every move. Every single one.',
    loss: 'The siege concludes. Another crown for the collection.',
  },
  alekhin: {
    bg: 'storm',
    intro: [
      ['boss', 'smug', 'Kneel, or play. I hold this road. Everyone who passes pays in kings, and I have a cellar full of them.'],
      ['hero', 'smirk', "I'll play. Kneeling is bad for my back."],
      ['boss', 'angry', 'Then sit, jester. I will take your king, and your voice with it. The realm could use the quiet.'],
    ],
    win: 'Impossible... the wine was bad. Yes. Definitely the wine.',
    loss: 'As it was written. Darkness takes the board.',
  },
  yifang: {
    bg: 'sakura',
    intro: [
      ['boss', 'neutral', 'That ghost pawn at your shoulder. The Seven buried it for a reason. Give it to me, and I will bury it properly.'],
      ['hero', 'grit', "Passant stays with me. Final answer."],
      ['boss', 'smirk', 'Then you lost three moves ago. You simply have not seen it yet.'],
    ],
    win: 'Oh! I did not see that. How wonderful. I will study this one for a long time.',
    loss: 'The water was calm. You were not.',
  },
};

// ================================================================== moments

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

const MOMENT_PARTICLES: Record<string, Particles> = { queen_sac: 'embers', rook_sac: 'embers', minor_sac: 'ash', greek_gift: 'sparkles', smothered_mate: 'motes', back_rank_mate: 'snow', underpromotion: 'sparkles', en_passant: 'sparkles', royal_fork: 'shards', comeback: 'sparkles' };

export function momentCutscene(id: MomentId, by: 'player' | 'enemy', hero: Actor, foe: Actor, san: string, short: boolean, foeId?: string): CutsceneScript {
  const T = MOMENT_TEXT[id] ?? MOMENT_TEXT.rook_sac;
  const rng = rngOf();
  const actor = by === 'player' ? hero : foe;
  const victim = by === 'player' ? foe : hero;
  const pieceColor = by === 'player' ? 'w' : 'b';
  const story = foeId ? BOSS_STORY[foeId] : undefined;
  const sacLine = actor.lines?.sacrifice?.length ? rng.pick(actor.lines.sacrifice) : rng.pick(['Take it, if you dare!', 'This is my answer!', 'Watch closely.']);
  const shockLine = rng.pick(['W-what?!', 'Impossible...', 'You would give THAT up?', 'No... no no no!', 'That piece... is poisoned.']);
  const pt = MOMENT_PARTICLES[id] ?? 'shards';
  if (short)
    return {
      id: `moment-${id}`,
      accent: T.accent,
      shots: [
        { type: 'board', mode: 'dolly', duration: 0.9, caption: san },
        { type: 'shout', text: T.kanji, sub: T.title, actor: a2(actor, 'shout'), bg: T.bg, duration: 1.5, particles: pt, tint: T.accent },
      ],
    };
  const shots: Shot[] = [
    { type: 'board', mode: 'dolly', duration: 1.3, caption: san },
    { type: 'impact', text: T.kanji, sub: T.title, duration: 0.9 },
    say(actor, id === 'en_passant' ? 'smug' : 'shout', sacLine, { aura: T.accent, bg: by === 'enemy' && story ? story.bg : 'aura', shake: 10, duration: 2.2, particles: pt, tint: T.accent, transition: 'flash' }),
    {
      type: 'panels',
      layout: 'triple',
      duration: 2.4,
      shake: 8,
      transition: 'wipe',
      panels: [
        { portrait: actor.portrait, expr: 'determined', crop: 'eyes', bg: 'speed', glow: T.accent },
        { piece: T.piece, pieceColor, bg: 'radial', bgColor: T.accent, sfx: rng.pick(['ドン!', 'ゴゴゴ', 'ズドン', 'バン!']) },
        { portrait: victim.portrait, expr: 'shock', crop: 'face', bg: 'tone', text: shockLine, speaker: nm(victim), flip: true },
      ],
    },
    { type: 'shout', text: T.title, sub: rng.pick(T.sub), bg: T.bg, duration: 2.1, particles: pt, tint: T.accent, transition: 'shatter' },
  ];
  return { id: `moment-${id}`, shots, accent: T.accent };
}

// ================================================================== prologue & realms

export function prologueCutscene(hero: Actor): CutsceneScript {
  const bosses = BOSS_ORDER.map((id) => L2(id, 'smirk'));
  const mug = legendAct('mugnus');
  return {
    id: 'prologue',
    accent: hero.color,
    shots: [
      { type: 'scene', bg: 'throne', title: 'THE REALM OF SIXTY-FOUR', caption: 'Long ago, one crown ruled every square of the board.', piece: 'k', pieceColor: 'w', duration: 3.6, particles: 'motes', tint: '#ffd166', transition: 'iris' },
      { type: 'flashback', text: 'The Crown of Sixty-Four. Whoever wore it could see every move that ever was, and every move that ever would be.', piece: 'k', duration: 4.2, transition: 'ink' },
      { type: 'impact', text: '砕', sub: 'THE CROWN SHATTERED', duration: 1.3, transition: 'shatter' },
      { type: 'lineup', actors: bosses, silhouette: true, title: 'THE SEVEN THRONES', caption: 'Seven legends each seized a shard, and raised a throne.', duration: 3.6, transition: 'wipe' },
      {
        type: 'panels',
        layout: 'quad',
        duration: 2.8,
        shake: 4,
        transition: 'slide',
        panels: [
          { portrait: LEGEND_BY_ID.kasparoth.portrait, expr: 'angry', crop: 'eyes', bg: 'flame', glow: LEGEND_BY_ID.kasparoth.color },
          { portrait: LEGEND_BY_ID.tahl.portrait, expr: 'smirk', crop: 'eyes', bg: 'storm', glow: LEGEND_BY_ID.tahl.color },
          { portrait: LEGEND_BY_ID.fyscher.portrait, expr: 'grit', crop: 'eyes', bg: 'ice', glow: LEGEND_BY_ID.fyscher.color },
          { portrait: LEGEND_BY_ID.nakamora.portrait, expr: 'smug', crop: 'eyes', bg: 'speed', glow: LEGEND_BY_ID.nakamora.color, sfx: 'ゴゴゴ' },
        ],
      },
      { type: 'flashback', text: MOTIVE.ban, piece: 'p', duration: 4, transition: 'ink', particles: 'ash' },
      { type: 'scene', bg: 'lava', title: 'GOTHAM BURNED', caption: MOTIVE.gotham, duration: 4.4, particles: 'embers', transition: 'shatter' },
      { type: 'scene', bg: 'sunset', title: 'For an age, no one dared.', caption: 'Then, from the ashes of that academy, came a challenger.', duration: 3.6, particles: 'leaves', transition: 'ink' },
      { type: 'silhouette', actor: a2(hero, 'smirk'), text: 'GOTHAMCHESS', sub: 'SLAYER OF GRANDMASTERS', duration: 2.6, transition: 'flash' },
      say(hero, 'smirk', 'Ladies and gentlemen. Seven grandmasters. Seven thrones. One challenger.', { bg: 'speed', move: 'pull', duration: 3, transition: 'wipe' }),
      say(hero, 'angry', MOTIVE.vow, { bg: 'lava', move: 'push', aura: hero.color, duration: 3.2, particles: 'embers', tint: hero.color, transition: 'cut' }),
      say(hero, 'determined', "Let's go dethrone some legends.", { crop: 'eyes', glow: hero.color, aura: hero.color, shake: 6, duration: 2.2, transition: 'cut' }),
      { type: 'shout', text: '下克上', sub: 'DETHRONE THE SEVEN', actor: a2(hero, 'shout'), duration: 2.1, particles: 'embers', tint: hero.color },
      { type: 'clash', left: a2(hero, 'shout'), right: L2('mugnus', 'smirk'), text: 'VS', duration: 1.8, transition: 'cut' },
      say(mug, 'smug', 'Another challenger. Come to the Citadel... if you can get that far.', { crop: 'face', glow: '#9ad1ff', bg: 'throne', move: 'drift', duration: 3, particles: 'motes', tint: '#9ad1ff', transition: 'ink' }),
      { type: 'title', text: 'GAMB1T', sub: 'Seven thrones. One challenger.', color: '#ffd166', bg: 'dark', duration: 3, particles: 'sparkles', transition: 'flash' },
    ],
  };
}

const REALM_TITLE: Record<string, string> = {
  sakura: 'THE SAKURA ISLES',
  forest: 'THE DARK FOREST OF RIGA',
  snow: 'FROSTFANG REACH',
  volcano: 'THE EMBER PEAKS',
  marsh: 'THE COILING MARSH',
  desert: 'THE SUNSCORCH DUNES',
  citadel: 'THE SHATTERED CITADEL',
};

/** First arrival in a boss's realm: establishing shot, a voice from the throne, a reaction. */
export function realmEntryCutscene(hero: Actor, regionId: string, bossId: string, chapter: string, blurb: string): CutsceneScript {
  const st = BOSS_STORY[bossId];
  const boss = legendAct(bossId);
  return {
    id: `realm-${regionId}`,
    accent: boss.color,
    shots: [
      { type: 'world', focus: bossId, move: 'orbit', duration: 2.8, text: undefined, transition: 'iris' },
      { type: 'scene', bg: st.bg, title: REALM_TITLE[regionId] ?? regionId.toUpperCase(), caption: `${chapter} · ${blurb}`, duration: 3.4, particles: st.particles, tint: st.tint, transition: 'ink' },
      { type: 'silhouette', actor: a2(boss, 'smirk'), text: boss.name.toUpperCase(), sub: LEGEND_BY_ID[bossId].title, duration: 2.4, transition: 'ink' },
      say(boss, 'smirk', st.entry, { crop: 'eyes', glow: boss.color, bg: st.bg, move: 'drift', duration: 2.8, particles: st.particles, tint: st.tint, transition: 'wipe' }),
      say(hero, 'determined', st.heroEntry, { bg: st.bg, move: 'push', duration: 2.6, particles: st.particles, tint: st.tint }),
    ],
  };
}

/** All six shards gathered: the Citadel barrier falls. */
export function barrierBreakCutscene(hero: Actor): CutsceneScript {
  const six = BOSS_ORDER.filter((b) => b !== 'mugnus').map((id) => L2(id, 'determined'));
  const mug = legendAct('mugnus');
  return {
    id: 'barrier',
    accent: '#ffd166',
    shots: [
      { type: 'world', focus: 'mugnus', move: 'rise', duration: 3, text: 'The barrier around the Citadel shudders...', transition: 'iris' },
      { type: 'lineup', actors: six, title: 'SIX THRONES HAVE FALLEN', caption: 'The six shards burn in your hands, calling to the seventh.', duration: 3.4, particles: 'sparkles', tint: '#ffd166', transition: 'iris' },
      say(hero, 'determined', 'Six down. One to go.', { aura: hero.color, glow: '#ffd166', shake: 8, duration: 2, particles: 'embers', tint: '#ffd166' }),
      { type: 'shout', text: '開門', sub: 'THE CITADEL BARRIER FALLS', bg: 'throne', duration: 2, particles: 'shards', tint: '#ffd166', transition: 'shatter' },
      say(mug, 'smirk', 'Finally. Come to the center of the board, challenger. The throne is waiting. So am I.', { crop: 'eyes', glow: '#9ad1ff', bg: 'throne', move: 'drift', duration: 3.2, particles: 'motes', tint: '#9ad1ff', transition: 'ink' }),
    ],
  };
}

// ================================================================== bosses

/** A crowned legend rises from their throne to face you. */
export function bossIntroCutscene(hero: Actor, boss: Legend, realmName: string, final: boolean, short = false, fallen = 0): CutsceneScript {
  const st = BOSS_STORY[boss.id] ?? BOSS_STORY.mugnus;
  const B: Actor = { name: boss.name, portrait: boss.portrait, color: boss.color, lines: boss.lines };
  if (short)
    return {
      id: `boss-${boss.id}`,
      accent: boss.color,
      shots: [
        say(B, 'smirk', boss.lines.greet[1] ?? boss.lines.greet[0], { bg: st.bg, glow: boss.color, crop: 'face', duration: 2.2, particles: st.particles, tint: st.tint }),
        { type: 'clash', left: a2(hero, 'shout'), right: a2(B, 'shout'), text: 'VS', duration: 1.6 },
        { type: 'board', mode: 'orbit', duration: 1.4, caption: `${boss.name} · Rematch` },
      ],
    };
  const shots: Shot[] = [
    { type: 'scene', bg: st.bg, title: final ? 'THE THRONE OF SIXTY-FOUR' : `THE THRONE OF ${realmName.toUpperCase()}`, caption: boss.title, duration: 2.6, particles: st.particles, tint: st.tint, transition: 'iris' },
    { type: 'silhouette', actor: a2(B, 'smirk'), text: boss.name.toUpperCase(), sub: boss.title, duration: 2.4, transition: 'flash' },
    say(B, 'smug', undefined, { crop: 'eyes', glow: boss.color, bg: 'void', move: 'push', duration: 1.4, shake: 6, transition: 'cut' }),
    { type: 'title', text: boss.name.toUpperCase(), sub: final ? 'THE KING OF SIXTY-FOUR' : boss.title, color: boss.color, bg: 'dark', duration: 2.4, particles: st.particles, tint: st.tint, transition: 'shatter', actor: a2(B, 'smirk') },
  ];
  if (fallen > 0 && GRUDGES[boss.id]) shots.push(say(B, 'angry', arrivalLine(GRUDGES[boss.id].arrival, fallen), { aura: boss.color, bg: st.bg, move: 'push', shake: 8, duration: 3, particles: st.particles, tint: st.tint, transition: 'flash' }));
  st.intro.forEach(([who, expr, text], i) => {
    const sp = who === 'boss' ? B : hero;
    const other = who === 'boss' ? hero : B;
    shots.push({ ...talk(sp, expr, text, who === 'boss' ? 'right' : 'left', other, who === 'boss' ? 'determined' : 'smirk', i % 2 ? 'tone' : st.bg), transition: i === 0 ? 'wipe' : 'slide' } as Shot);
  });
  shots.push(say(B, 'smirk', boss.lines.greet[0], { aura: boss.color, bg: 'aura', move: 'pull', shake: 6, duration: 2.4, particles: st.particles, tint: st.tint, transition: 'ink' }));
  shots.push({ type: 'shout', text: st.power, sub: final ? 'FINAL BATTLE' : 'BOSS BATTLE', actor: a2(B, 'shout'), bg: st.bg, duration: 1.8, particles: 'shards', tint: boss.color });
  shots.push({ type: 'clash', left: a2(hero, 'shout'), right: a2(B, 'shout'), text: '対局', duration: 1.9, transition: 'cut' });
  shots.push({ type: 'board', mode: 'orbit', duration: 1.8, caption: `${nm(hero)}  ×  ${boss.name}` });
  return { id: `boss-${boss.id}`, accent: boss.color, shots };
}

/** The boss transforms: a new phase that bends the rules. */
export function phaseCutscene(boss: Actor, phaseName: string, line: string, idx: number, bossId?: string, last = false): CutsceneScript {
  const st = bossId ? BOSS_STORY[bossId] : undefined;
  const kanji = st?.phaseKanji[idx] ?? ['覚醒', '本気', '最終'][Math.min(2, idx)];
  return {
    id: `phase-${phaseName}`,
    accent: boss.color,
    shots: [
      { type: 'flash', color: '#ffffff', duration: 0.25 },
      say(boss, 'grit', undefined, { crop: 'eyes', glow: boss.color, bg: 'void', move: 'push', duration: 1.2, shake: 10 }),
      say(boss, 'shout', line, { aura: boss.color, bg: st?.bg ?? 'aura', move: 'pull', shake: 14, duration: 2.6, particles: 'embers', tint: boss.color, transition: 'cut' }),
      ...(last
        ? ([
            {
              type: 'panels',
              layout: 'quad',
              duration: 2.4,
              shake: 10,
              transition: 'flash',
              panels: [
                { portrait: boss.portrait, expr: 'angry', crop: 'eyes', bg: 'blood', glow: boss.color },
                { portrait: boss.portrait, expr: 'shout', crop: 'mouth', bg: 'flame', sfx: 'オオオ' },
                { piece: 'q', pieceColor: 'b', bg: 'radial', bgColor: boss.color },
                { portrait: boss.portrait, expr: 'grit', crop: 'face', bg: st?.bg ?? 'storm', aura: boss.color },
              ],
            },
          ] as Shot[])
        : []),
      { type: 'shout', text: kanji, sub: `PHASE ${idx + 2} · ${phaseName.toUpperCase()}`, actor: { ...a2(boss, 'shout') }, bg: 'aura', duration: 2, particles: 'shards', tint: boss.color, transition: last ? 'shatter' : 'flash' },
    ],
  };
}

/** The enemy takes your queen. */
export function queenLostCutscene(hero: Actor, foe: Actor, bossId?: string): CutsceneScript {
  const rng = rngOf();
  const st = bossId ? BOSS_STORY[bossId] : undefined;
  return {
    id: 'queen-lost',
    accent: foe.color,
    shots: [
      { type: 'board', mode: 'low', duration: 1 },
      { type: 'impact', text: '王妃陥落', sub: 'YOUR QUEEN HAS FALLEN', duration: 1 },
      say(foe, 'smug', rng.pick(['Your queen is mine.', 'Did you need that piece? Too late.', 'And now... you are alone.']), { bg: st?.bg ?? 'blood', move: 'pull', duration: 2.2, particles: st?.particles, tint: st?.tint, transition: 'cut' }),
      say(hero, 'shock', rng.pick(['No no no no...', 'That... was my QUEEN.', 'Okay. Okay. We are still fine. We are NOT fine.']), { crop: 'face', bg: 'tone', move: 'push', shake: 6, duration: 2, transition: 'slide' }),
    ],
  };
}

/** You take the enemy's queen. */
export function queenTakenCutscene(hero: Actor, foe: Actor): CutsceneScript {
  const rng = rngOf();
  return {
    id: 'queen-taken',
    accent: hero.color,
    shots: [
      { type: 'board', mode: 'low', duration: 1 },
      say(hero, 'smirk', rng.pick(["I'll be taking that.", 'Ladies and gentlemen... the queen is GONE.', 'Was that your queen? It is now mine.']), { bg: 'speed', aura: hero.color, duration: 2, particles: 'sparkles', transition: 'flash' }),
      say(foe, 'shock', undefined, { crop: 'eyes', bg: 'void', shake: 8, duration: 1.2, transition: 'cut' }),
      { type: 'shout', text: '王妃撃破', sub: 'ENEMY QUEEN DOWN', bg: 'gold', duration: 1.6, particles: 'shards', tint: '#ffd166' },
    ],
  };
}

/** A soldier of your guard falls for good. */
export function fallenTroopCutscene(hero: Actor, troop: string, piece: PieceType): CutsceneScript {
  return {
    id: 'fallen',
    accent: '#8d99ae',
    shots: [
      { type: 'flashback', text: `${troop} followed you from the Opening Meadow. They will not follow you any further.`, piece, duration: 3.4, transition: 'ink', particles: 'ash' },
      say(hero, 'sad', `Rest, ${troop.split(' ').slice(-1)[0]}. I'll finish this. For you.`, { bg: 'storm', move: 'drift', duration: 2.6, particles: 'rain', transition: 'ink' }),
    ],
  };
}

/** The boss is nearly broken and refuses to fall. */
export function lastStandCutscene(boss: Actor, bossId?: string): CutsceneScript {
  const st = bossId ? BOSS_STORY[bossId] : undefined;
  return {
    id: 'last-stand',
    accent: boss.color,
    shots: [
      say(boss, 'grit', st?.lastStand ?? 'Not... yet...!', { aura: '#ff2244', bg: 'blood', move: 'push', shake: 12, duration: 2.4, particles: 'ash', transition: 'flash' }),
      { type: 'shout', text: '最後', sub: 'LAST STAND', actor: a2(boss, 'shout'), bg: 'blood', duration: 1.7, particles: 'embers', tint: '#ff2244' },
    ],
  };
}

/** The hero is far behind... and refuses to fall. */
/** A boss mated before its last phase refuses to fall: the mating pieces are blasted off the board. */
export function secondWindCutscene(boss: Actor, hero: Actor): CutsceneScript {
  return {
    id: 'second-wind',
    accent: boss.color,
    shots: [
      { type: 'board', mode: 'low', duration: 1.2, slowmo: 0.4, caption: 'Checkmate...?' },
      { type: 'flash', color: '#ffffff', duration: 0.2 },
      say(boss, 'angry', 'No. NOT YET. A king does not fall before the last act!', { aura: boss.color, glow: '#ffffff', bg: 'aura', move: 'push', shake: 14, duration: 2.8, particles: 'shards', tint: boss.color, transition: 'flash' }),
      { type: 'shout', text: '再起', sub: 'SECOND WIND · YOUR MATING PIECES ARE BLASTED OFF THE BOARD', actor: a2(boss, 'shout'), duration: 2, particles: 'shards', tint: boss.color },
      say(hero, 'shock', 'He just... wiped my attackers off the board. Is that even LEGAL?', { bg: 'tone', duration: 2.2 }),
    ],
  };
}

/** Gotham's signature: he loses a rook and gets STRONGER. */
export function rookRageCutscene(hero: Actor): CutsceneScript {
  return {
    id: 'rook-rage',
    accent: '#ff4d6d',
    shots: [
      { type: 'flash', color: '#ff4d6d', duration: 0.25 },
      { type: 'panels', layout: 'split', duration: 1.8, shake: 8, panels: [
        { piece: 'r', pieceColor: 'w', bg: 'blood', sfx: '失', caption: 'The rook is gone' },
        { portrait: hero.portrait, expr: 'shock', crop: 'eyes', bg: 'speed', sfx: '!!' },
      ] },
      say(hero, 'shout', 'THE ROOK IS GONE... AND IT IS BRILLIANT. Chat, this is my favourite part.', { aura: '#ff4d6d', glow: '#ffffff', bg: 'aura', move: 'push', shake: 12, duration: 2.6, particles: 'embers', tint: '#ff4d6d', transition: 'flash' }),
      { type: 'shout', text: '激怒', sub: 'ROOK RAGE · +50 ENERGY · MOVE TWICE', actor: a2(hero, 'shout'), duration: 1.9, particles: 'embers', tint: '#ff4d6d' },
    ],
  };
}

export function desperationCutscene(hero: Actor): CutsceneScript {
  const rng = rngOf();
  return {
    id: 'desperation',
    accent: hero.color,
    shots: [
      { type: 'flash', color: '#000000', duration: 0.3 },
      { type: 'flashback', text: rng.pick(['"Every grandmaster was once a beginner who refused to resign."', '"The hardest game to win is a won game. The easiest to lose... is one you gave up on."', '"Ladies and gentlemen, it is NOT over until the king falls."']), actor: a2(hero, 'smile'), duration: 3.2, transition: 'ink' },
      say(hero, 'grit', 'Not yet... I am NOT done!', { aura: hero.color, glow: '#ffffff', bg: 'aura', move: 'push', shake: 12, duration: 2.2, particles: 'embers', tint: hero.color, transition: 'flash' }),
      { type: 'shout', text: 'まだだ!', sub: 'DESPERATION · +40 ENERGY', actor: a2(hero, 'shout'), duration: 1.9, particles: 'sparkles', tint: hero.color },
    ],
  };
}

const TECH_STYLE: Record<string, { bg: PanelBg; piece: PieceType; tint: string; particles: Particles }> = {
  oracle: { bg: 'gold', piece: 'b', tint: '#ffd166', particles: 'sparkles' },
  threat: { bg: 'sakura', piece: 'n', tint: '#ff8fb8', particles: 'petals' },
  phantom: { bg: 'storm', piece: 'n', tint: '#b39dff', particles: 'motes' },
  rally: { bg: 'ice', piece: 'r', tint: '#9ad1ff', particles: 'snow' },
  timestop: { bg: 'flame', piece: 'q', tint: '#ff7b00', particles: 'embers' },
  freeze: { bg: 'swamp', piece: 'b', tint: '#7dd87d', particles: 'rain' },
  summon: { bg: 'dunes', piece: 'p', tint: '#ffe08a', particles: 'sparkles' },
};

/** A technique activation: glowing eyes, the name shouted, the kanji slammed. */
export function techniqueCutscene(hero: Actor, techName: string, kanji: string, id: string, short: boolean): CutsceneScript {
  const st = TECH_STYLE[id] ?? { bg: 'radial', piece: 'k', tint: '#ffd166', particles: 'sparkles' };
  if (short) return { id: `tech-${id}`, accent: st.tint, shots: [{ type: 'shout', text: kanji, sub: techName.toUpperCase(), actor: a2(hero, 'shout'), bg: 'aura', duration: 1.3, particles: st.particles, tint: st.tint }] };
  return {
    id: `tech-${id}`,
    accent: st.tint,
    shots: [
      { type: 'flash', color: '#ffffff', duration: 0.2 },
      say(hero, 'determined', undefined, { crop: 'eyes', glow: st.tint, bg: 'void', move: 'push', duration: 1.2, particles: st.particles, tint: st.tint }),
      say(hero, 'shout', `${techName}!`, { aura: st.tint, bg: st.bg, move: 'pull', shake: 10, duration: 1.9, particles: st.particles, tint: st.tint, transition: 'cut' }),
      { type: 'panels', layout: 'split', duration: 1.6, shake: 6, transition: 'wipe', panels: [
        { portrait: hero.portrait, expr: 'shout', crop: 'face', bg: 'speed', aura: st.tint },
        { piece: st.piece, pieceColor: 'w', bg: 'radial', bgColor: st.tint, sfx: kanji },
      ] },
      { type: 'shout', text: kanji, sub: techName.toUpperCase(), bg: 'aura', duration: 1.4, particles: 'shards', tint: st.tint },
    ],
  };
}

/** After the boss falls: the finishing slash, the memory, the shard. */
export function bossFallCutscene(hero: Actor, boss: Legend, checkmate = true): CutsceneScript {
  const st = BOSS_STORY[boss.id] ?? BOSS_STORY.mugnus;
  const B: Actor = { name: boss.name, portrait: boss.portrait, color: boss.color, lines: boss.lines };
  return {
    id: `fall-${boss.id}`,
    accent: boss.color,
    shots: [
      { type: 'board', mode: 'low', duration: 1.2, caption: checkmate ? 'Checkmate.' : `${boss.name} resigns.` },
      { type: 'slash', text: checkmate ? '詰み' : '投了', sub: checkmate ? 'CHECKMATE' : 'RESIGNATION', duration: 1.8 },
      say(B, 'shock', undefined, { crop: 'eyes', bg: 'void', move: 'pull', duration: 1.2, shake: 8, transition: 'cut' }),
      say(B, 'sad', st.fall, { crop: 'bust', bg: st.bg, move: 'pull', duration: 3, particles: st.particles, tint: st.tint, transition: 'ink' }),
      { type: 'flashback', text: st.memory, actor: a2(B, 'smile'), duration: 4, transition: 'ink' },
      say(hero, 'smirk', hero.lines?.win?.[0] ?? 'Checkmate.', { bg: 'gold', move: 'push', duration: 2.4, particles: 'sparkles', transition: 'wipe' }),
      { type: 'panels', layout: 'single', duration: 2.6, transition: 'iris', panels: [{ relicColor: '#ffd166', bg: 'gold', caption: 'A shard of the Crown of Sixty-Four rises from the shattered throne.' }], particles: 'sparkles', tint: '#ffd166' },
      { type: 'shout', text: '下剋上', sub: `${boss.name.toUpperCase()} IS DETHRONED`, bg: 'gold', duration: 2.2, particles: 'shards', tint: '#ffd166', transition: 'shatter' },
    ],
  };
}

export function choiceAftermath(hero: Actor, boss: Legend, choice: 'spared' | 'absorbed', techName: string): CutsceneScript {
  const st = BOSS_STORY[boss.id] ?? BOSS_STORY.mugnus;
  const B: Actor = { name: boss.name, portrait: boss.portrait, color: boss.color, lines: boss.lines };
  return choice === 'spared'
    ? {
        id: 'spared',
        accent: '#9ad1ff',
        shots: [
          say(hero, 'smile', 'Get up. The board needs you more than I need your power.', { bg: 'sky', move: 'drift', duration: 2.6, particles: 'sparkles', tint: '#9ad1ff', transition: 'iris' }),
          talk(B, 'smile', st.spare || `${boss.lines.ally[0]} Take ${techName}.`, 'right', hero, 'smile', 'sky'),
          say(hero, 'determined', undefined, { crop: 'eyes', glow: '#9ad1ff', bg: 'void', duration: 1.2, particles: 'motes', tint: '#9ad1ff' }),
          { type: 'shout', text: '継承', sub: `TECHNIQUE LEARNED · ${techName.toUpperCase()}`, bg: 'sky', duration: 2.2, particles: 'sparkles', tint: '#9ad1ff', transition: 'flash' },
        ],
      }
    : {
        id: 'absorbed',
        accent: '#c1121f',
        shots: [
          say(hero, 'smug', undefined, { crop: 'eyes', glow: '#ff2244', bg: 'void', move: 'push', duration: 1.4, shake: 4 }),
          say(B, 'shock', st.absorb || 'W-what are you doing?!', { bg: 'blood', move: 'pull', shake: 10, duration: 2.6, particles: 'ash', transition: 'cut' }),
          { type: 'slash', text: '吸収', sub: 'ABSORBED', duration: 1.6 },
          say(hero, 'smug', 'Your power is mine now.', { aura: '#ff2244', glow: '#ff2244', bg: 'blood', duration: 2.2, particles: 'embers', tint: '#ff2244', transition: 'flash' }),
          { type: 'title', text: techName.toUpperCase(), sub: 'Absorbed · costs 30% less Energy · +15 max HP', color: '#ff5d73', bg: 'blood', duration: 2.4, particles: 'embers', tint: '#ff2244', actor: a2(hero, 'smug') },
        ],
      };
}

export function heroDefeatCutscene(hero: Actor, foe: Actor | null): CutsceneScript {
  const shots: Shot[] = [{ type: 'impact', text: '敗北', sub: 'YOU HAVE FALLEN', duration: 1.3 }];
  if (foe) shots.push(say(foe, 'smug', foe.lines?.win?.[0] ?? 'Is that all?', { bg: 'blood', move: 'pull', duration: 2.4, particles: 'ash', transition: 'cut' }));
  shots.push(
    say(hero, 'grit', undefined, { crop: 'eyes', bg: 'storm', move: 'push', duration: 1.4, particles: 'rain', transition: 'ink' }),
    { type: 'flashback', text: '"Get up. Every legend on those thrones lost a thousand games before they won one."', actor: a2(hero, 'determined'), duration: 3.2, transition: 'ink' },
    { type: 'scene', bg: 'sunset', title: 'You awaken at the shrine.', caption: 'A ghost pawn hums beside you. The board is waiting.', duration: 2.8, particles: 'motes', tint: '#ffd166', transition: 'iris' },
  );
  return { id: 'defeat', accent: '#c1121f', shots };
}

export interface EndingCast {
  spared: string[];
  absorbed: string[];
  /** Witty Alien joined the party */
  alien?: boolean;
  /** how the true final battle ended */
  witty?: 'redeemed' | 'caged';
  /** Champion of the Colosseum */
  champion?: boolean;
  /** chess secrets found / total */
  secrets?: [number, number];
}

export function endingCutscene(hero: Actor, kind: 'peacemaker' | 'devourer' | 'champion', cast: EndingCast = { spared: [], absorbed: [] }): CutsceneScript {
  const T = {
    peacemaker: ['THE PEACEMAKER KING', 'You spared every legend. Seven former kings now sit at your round table, and the Sixty-Four knows peace.', '和'],
    devourer: ['THE DEVOURER', 'You absorbed every crown. All the power of the board now burns inside one challenger. Who will dethrone you?', '覇'],
    champion: ['THE NEW CHAMPION', 'Some legends you spared, some you consumed. The Crown is whole, and its new king is a streamer from Gotham.', '王'],
  }[kind];
  const mug = legendAct('mugnus');
  const shots: Shot[] = [
    { type: 'scene', bg: 'throne', title: 'THE CROWN REFORMS', caption: 'Seven shards rise from the board and fuse into one.', piece: 'k', pieceColor: 'w', duration: 3.4, particles: 'sparkles', tint: '#ffd166', transition: 'iris' },
    { type: 'impact', text: T[2], sub: T[0], duration: 1.6, transition: 'shatter' },
    talk(mug, 'smile', "It suits you. Don't get comfortable. Everyone who sits on that throne learns the same thing: someone is always coming.", 'right', hero, 'smile', 'throne'),
    say(hero, 'smirk', 'Then I hope they bring a good opening.', { bg: 'gold', duration: 2.4, particles: 'sparkles', transition: 'wipe' }),
  ];
  if (cast.spared.length) {
    shots.push({ type: 'lineup', actors: cast.spared.map((id) => L2(id, 'smile')), title: 'THOSE YOU SPARED', caption: cast.spared.length === 1 ? BOSS_STORY[cast.spared[0]]?.epiSpared : 'They sit at your round table, and argue about openings until dawn.', duration: 3.8, particles: 'petals', transition: 'iris' });
    for (const id of cast.spared.slice(0, 3)) if (BOSS_STORY[id]?.epiSpared) shots.push({ type: 'flashback', text: BOSS_STORY[id].epiSpared, actor: L2(id, 'smile'), duration: 3.2, transition: 'ink' });
  }
  if (cast.absorbed.length) {
    shots.push({ type: 'lineup', actors: cast.absorbed.map((id) => L2(id, 'neutral')), silhouette: true, title: 'THOSE YOU CONSUMED', caption: 'Their power is yours. Their thrones stand empty.', duration: 3.6, particles: 'ash', transition: 'ink' });
    for (const id of cast.absorbed.slice(0, 2)) if (BOSS_STORY[id]?.epiAbsorbed) shots.push({ type: 'flashback', text: BOSS_STORY[id].epiAbsorbed, actor: L2(id, 'sad'), duration: 3.2, transition: 'ink' });
  }
  shots.push({ type: 'flashback', text: PASSANT.epilogue, actor: { portrait: PASSANT.spec, name: PASSANT.name, color: PASSANT.color, expr: 'smile' }, duration: 4.2, transition: 'ink' });
  if (cast.witty === 'redeemed') shots.push({ type: 'flashback', text: 'Witty Alien returned four hundred kings to four hundred worlds. Then he came back, because the Sixty-Four had the best chat in the galaxy. He co-streams on Thursdays.', actor: { portrait: ALIEN.spec, name: ALIEN.name, color: ALIEN.color, expr: 'smile' }, duration: 4, transition: 'ink' });
  if (cast.witty === 'caged') shots.push({ type: 'flashback', text: 'Witty Alien orbits the far side of the moon in his own saucer, on autopilot. Some nights he sends a single message down to the board: "Caro-Kann?"', actor: { portrait: ALIEN.spec, name: ALIEN.name, color: ALIEN.color, expr: 'sad' }, duration: 4, transition: 'ink' });
  if (cast.champion) shots.push({ type: 'scene', bg: 'dunes', title: 'CHAMPION OF THE COLOSSEUM', caption: 'Eight gladiators fell. The crowd still chants your name on puzzle night.', duration: 3, particles: 'sparkles', tint: '#ffd166', transition: 'wipe' });
  if (cast.secrets && cast.secrets[0] > 0) shots.push({ type: 'scene', bg: 'throne', title: `SECRETS OF THE SIXTY-FOUR: ${cast.secrets[0]}/${cast.secrets[1]}`, caption: cast.secrets[0] >= cast.secrets[1] ? 'Every trap, every meme, every legend. You know all of chess history.' : 'Some secrets of the board remain undiscovered...', duration: 3, particles: 'motes', transition: 'wipe' });
  if (cast.alien && !cast.witty) shots.push(say({ name: ALIEN.name, portrait: ALIEN.spec, color: ALIEN.color }, 'smile', 'Documentary complete. Title: "The Human Who Dethroned Everyone." Rated five stars on my planet. Which is the only planet that matters.', { bg: 'sky', aura: ALIEN.color, duration: 4, particles: 'sparkles', tint: ALIEN.color }));
  shots.push({ type: 'lineup', actors: ['capablanqua', 'morphey', 'polgara', 'alekhin', 'yifang'].map((id) => L2(id, 'smile')), title: 'AND THE WANDERERS OF THE BOARD', caption: 'Who still challenge every traveller to one more game.', duration: 3.4, particles: 'sparkles', transition: 'wipe' });
  shots.push(
    say(hero, kind === 'devourer' ? 'smug' : 'smile', 'Ladies and gentlemen... thank you for watching. Seven legends. Seven thrones. And one very, very long stream.', { bg: kind === 'devourer' ? 'blood' : 'sunset', move: 'pull', duration: 4, particles: kind === 'devourer' ? 'embers' : 'petals', transition: 'wipe' }),
    { type: 'title', text: T[0], sub: T[1], color: '#ffd166', bg: kind === 'devourer' ? 'blood' : 'throne', duration: 4.2, particles: 'sparkles', tint: '#ffd166', transition: 'flash' },
    { type: 'scene', bg: 'sunset', title: 'GAMB1T', caption: 'Thank you for playing.', duration: 3.6, particles: 'petals', transition: 'iris' },
  );
  if (cast.witty) {
    // post-credits
    shots.push(
      { type: 'scene', bg: 'void', title: 'MEANWHILE...', caption: 'Somewhere far beyond the ninth dimension.', duration: 2.6, particles: 'motes', transition: 'iris' },
      { type: 'silhouette', actor: { portrait: ALIEN.spec, name: '???', color: '#9b5de5', expr: 'smirk' }, text: '???', sub: 'A larger saucer. A longer shelf.', duration: 2.6 },
      { type: 'title', text: 'TO BE CONTINUED?', sub: 'Witty had a big brother. He plays the Bongcloud.', color: '#9b5de5', bg: 'void', duration: 3.4, transition: 'flash' },
    );
  }
  return { id: `ending-${kind}`, accent: '#ffd166', shots };
}

// ================================================================== wanderers & ordinary battles

export function wandererIntroCutscene(hero: Actor, L: Legend): CutsceneScript {
  const st = WANDERER_STORY[L.id];
  const W: Actor = { name: L.name, portrait: L.portrait, color: L.color, lines: L.lines };
  const shots: Shot[] = [
    { type: 'silhouette', actor: a2(W, 'smirk'), text: L.name.toUpperCase(), sub: `${L.title} · Wandering Rival`, duration: 2.4, transition: 'iris' },
  ];
  (st?.intro ?? [['boss', 'smirk', L.lines.greet[0]]]).forEach(([who, expr, text], i) => {
    const sp = who === 'boss' ? W : hero;
    shots.push({ ...talk(sp, expr, text, who === 'boss' ? 'right' : 'left', who === 'boss' ? hero : W, 'neutral', i % 2 ? 'tone' : st?.bg ?? 'tone'), transition: i ? 'slide' : 'wipe' } as Shot);
  });
  shots.push({ type: 'clash', left: a2(hero, 'shout'), right: a2(W, 'shout'), text: '決闘', duration: 1.8 });
  shots.push({ type: 'board', mode: 'orbit', duration: 1.4, caption: 'A rival duel. Everything on the line.' });
  return { id: `wander-${L.id}`, accent: L.color, shots };
}

export function wandererOutroCutscene(hero: Actor, L: Legend, won: boolean): CutsceneScript {
  const st = WANDERER_STORY[L.id];
  const W: Actor = { name: L.name, portrait: L.portrait, color: L.color, lines: L.lines };
  return {
    id: `wander-out-${L.id}`,
    accent: L.color,
    shots: won
      ? [
          { type: 'slash', text: '勝利', sub: 'VICTORY', duration: 1.5 },
          say(W, 'smile', st?.win ?? L.lines.lose[0], { bg: st?.bg ?? 'tone', move: 'pull', duration: 2.8, particles: 'sparkles', transition: 'ink' }),
          say(hero, 'smirk', 'The relic, please. And maybe rethink the trash talk next time.', { bg: 'gold', duration: 2.2, particles: 'sparkles' }),
        ]
      : [
          { type: 'impact', text: '敗北', sub: 'DEFEAT', duration: 1.1 },
          say(W, 'smirk', st?.loss ?? L.lines.win[0], { bg: st?.bg ?? 'tone', move: 'pull', duration: 2.6, transition: 'cut' }),
          say(hero, 'grit', "Okay. Okay. I'll be back.", { crop: 'face', bg: 'storm', duration: 2, particles: 'rain' }),
        ],
  };
}

export function battleStartCutscene(hero: Actor, foe: Actor, terrainName: string, short: boolean, foeId?: string, piece?: PieceType): CutsceneScript {
  const rng = rngOf();
  const taunt = foe.lines?.taunt?.length ? rng.pick(foe.lines.taunt) : rng.pick(['You will not pass.', 'This road is defended!', 'Turn back, while you still have a king.', 'The legends sent us. You end here.']);
  if (short) return { id: 'battle-start', accent: foe.color, shots: [{ type: 'clash', left: a2(hero, 'shout'), right: a2(foe, 'angry'), text: 'VS', duration: 1.5 }] };
  const shots: Shot[] = [];
  if (piece) shots.push({ type: 'scene', bg: 'storm', title: foe.name.toUpperCase(), caption: terrainName, piece, pieceColor: 'b', duration: 2.2, particles: 'ash', transition: 'iris' });
  shots.push(say(foe, 'smirk', taunt, { bg: foeId ? BOSS_STORY[foeId]?.bg ?? 'speed' : 'speed', aura: foe.color, duration: 2.4, flip: true, transition: 'wipe' }));
  shots.push(say(hero, 'determined', rng.pick(['Then let the board decide.', "Let's play.", 'I have studied every one of your games.', 'Bring your best opening.']), { crop: 'eyes', glow: hero.color, bg: 'void', duration: 1.8, transition: 'cut' }));
  shots.push({ type: 'clash', left: a2(hero, 'shout'), right: a2(foe, 'shout'), text: '対局', duration: 1.8 });
  shots.push({ type: 'board', mode: 'orbit', duration: 1.3, caption: terrainName });
  return { id: 'battle-start', accent: foe.color, shots };
}

export function battleEndCutscene(hero: Actor, foe: Actor, result: 'win' | 'loss' | 'draw', reason: string): CutsceneScript {
  const rng = rngOf();
  const mate = /checkmate/i.test(reason);
  if (result === 'win') {
    const loseLine = foe.lines?.lose?.length ? rng.pick(foe.lines.lose) : rng.pick(['...I yield.', 'How could I lose?', 'Good game. I hate saying that.', 'I saw it one move too late.']);
    return {
      id: 'battle-win',
      accent: '#ffd166',
      shots: [
        mate ? { type: 'slash', text: '詰み', sub: 'CHECKMATE', duration: 1.6 } : { type: 'impact', text: '勝利', sub: reason.toUpperCase(), duration: 1.1 },
        say(foe, 'sad', loseLine, { bg: 'tone', move: 'pull', duration: 2.3, flip: true, transition: 'ink' }),
        say(hero, 'smile', rng.pick(hero.lines?.win ?? ['Good game.']), { bg: 'gold', duration: 2.2, particles: 'sparkles', transition: 'wipe' }),
      ],
    };
  }
  if (result === 'loss') {
    const winLine = foe.lines?.win?.length ? rng.pick(foe.lines.win) : rng.pick(['Better luck next time, challenger.', 'Come back when you can calculate.']);
    return {
      id: 'battle-loss',
      accent: '#c1121f',
      shots: [
        { type: 'impact', text: '敗北', sub: reason.toUpperCase(), duration: 1.1 },
        say(foe, 'smug', winLine, { bg: 'blood', move: 'pull', duration: 2.4, flip: true, transition: 'cut' }),
        say(hero, 'grit', rng.pick(hero.lines?.lose ?? ['...']), { crop: 'face', bg: 'storm', duration: 2.2, particles: 'rain', transition: 'ink' }),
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

// ================================================================== the world

const ENEMY_STYLE: Record<string, { kanji: string; bg: PanelBg; line: string }> = {
  p: { kanji: '歩兵', bg: 'tone', line: 'For the seven thrones! ...Wait, which one is ours?' },
  n: { kanji: '騎士', bg: 'speed', line: 'Hah! You cannot predict where I will land!' },
  b: { kanji: '僧兵', bg: 'gold', line: 'The long diagonal is mine. Repent, challenger.' },
  r: { kanji: '城塞', bg: 'storm', line: 'I... AM... THE WALL.' },
  q: { kanji: '魔女', bg: 'blood', line: 'Every line, every file, every diagonal. Where will you run?' },
};

/** Running into a warrior on the road. Full intro the first time per type, a sting after. */
export function encounterCutscene(hero: Actor, enemy: { name: string; title: string; piece: PieceType }, first: boolean, ambush: boolean): CutsceneScript {
  const st = ENEMY_STYLE[enemy.piece] ?? ENEMY_STYLE.p;
  if (!first)
    return { id: 'encounter', accent: '#ff3355', shots: [{ type: 'impact', text: ambush ? '奇襲' : '戦', sub: `${ambush ? 'AMBUSH · ' : ''}${enemy.name.toUpperCase()}`, duration: 0.8 }] };
  return {
    id: `encounter-${enemy.piece}`,
    accent: '#ff3355',
    shots: [
      { type: 'impact', text: '!', sub: ambush ? 'AMBUSH!' : 'ENEMY!', duration: 0.6 },
      { type: 'scene', bg: st.bg, title: enemy.name.toUpperCase(), caption: enemy.title, piece: enemy.piece, pieceColor: 'b', duration: 2.4, transition: 'wipe', particles: 'ash' },
      { type: 'panels', layout: 'split', duration: 2.4, shake: 6, panels: [
        { piece: enemy.piece, pieceColor: 'b', bg: 'radial', bgColor: '#ff3355', text: st.line, speaker: enemy.name, sfx: st.kanji },
        { portrait: hero.portrait, expr: ambush ? 'smirk' : 'determined', crop: 'face', bg: 'speed', flip: true, text: ambush ? 'Surprise.' : 'Out of my way.', speaker: nm(hero) },
      ] },
    ],
  };
}

export function skirmishCutscene(hero: Actor, enemyName: string, won: boolean): CutsceneScript {
  return won
    ? { id: 'skirmish-win', accent: '#ffd166', shots: [{ type: 'slash', text: '撃破', sub: `${enemyName.toUpperCase()} SHATTERED`, duration: 1.3 }] }
    : {
        id: 'skirmish-loss',
        accent: '#c1121f',
        shots: [
          say(hero, 'grit', undefined, { crop: 'eyes', bg: 'blood', shake: 14, duration: 1, transition: 'flash' }),
          { type: 'shout', text: 'ぐっ!', sub: `THE ${enemyName.toUpperCase()} STRIKES YOU`, bg: 'blood', duration: 1.3, particles: 'ash' },
        ],
      };
}

export function shrineCutscene(hero: Actor, first: boolean, realm: string): CutsceneScript {
  if (!first) return { id: 'shrine', accent: '#ffd166', shots: [{ type: 'scene', bg: 'sunset', title: 'SHRINE LIT', caption: realm, duration: 2, particles: 'motes', tint: '#ffd166', transition: 'iris' }] };
  return {
    id: 'shrine-first',
    accent: '#ffd166',
    shots: [
      { type: 'scene', bg: 'sunset', title: 'A SHRINE OF PASSANT', caption: 'Once lit for the old champions. Now haunted by a very smug ghost pawn.', piece: 'p', pieceColor: 'w', duration: 3.4, particles: 'motes', tint: '#ffd166', transition: 'iris' },
      { type: 'flashback', text: 'Rest here, and your wounds will mend. Pray here, and your troops will train. Return here, if you fall.', duration: 3.6, transition: 'ink' },
      say(hero, 'smile', 'A save point. Chat, we love a save point.', { bg: 'gold', move: 'drift', duration: 2.4, particles: 'sparkles', transition: 'wipe' }),
    ],
  };
}

export function merchantCutscene(hero: Actor, merchant: PortraitSpec): CutsceneScript {
  const M: Actor = { name: 'Wandering Merchant', portrait: merchant, color: '#e9c46a' };
  return {
    id: 'merchant',
    accent: '#e9c46a',
    shots: [
      talk(M, 'smile', 'A challenger! Elixirs, tonics, and I can even put a fallen soldier back on the board. For a price, naturally.', 'right', hero, 'neutral', 'gold'),
      talk(hero, 'smirk', 'Do you take sponsorship codes?', 'left', M, 'smile', 'tone'),
      talk(M, 'smug', 'I take gold, friend. Only gold.', 'right', hero, 'neutral', 'gold'),
    ],
  };
}

export function loreCutscene(text: string): CutsceneScript {
  return {
    id: 'lore',
    accent: '#e9c46a',
    shots: [{ type: 'flashback', text, duration: Math.min(9, 2.5 + text.length * 0.035), transition: 'ink' }],
  };
}

const TWIST_QUIP: Record<string, string> = {
  classic: 'L-shaped jumps over a bottomless void. Sure. Totally fine.',
  crumble: 'The tiles crumble under me? So it is bullet chess. With my legs.',
  vanish: 'No going back. Like a pawn. I can respect that.',
  dark: 'I can barely see the board. This is how my opponents feel when I play the London.',
  timed: 'Forty seconds? I have flagged with more time than that. Let us go.',
  ice: 'Thin ice. Each tile twice. Chat, do NOT backseat me.',
};

export function dungeonCutscene(hero: Actor, realm: string, color: string, twist?: { id: string; name: string; rule: string }): CutsceneScript {
  return {
    id: 'dungeon',
    accent: color,
    shots: [
      { type: 'scene', bg: 'sky', title: twist ? `THE TRIAL: ${twist.name.toUpperCase()}` : 'THE TRIAL', caption: `A floating sanctum above ${realm}.`, piece: 'n', pieceColor: 'w', duration: 2.8, particles: 'motes', tint: color, transition: 'iris' },
      { type: 'flashback', text: twist ? `Only those who move like the knight may cross. ${twist.rule}` : 'Only those who move like the knight may cross. Leap, and think like a master.', duration: 3.4, transition: 'ink' },
      say(hero, 'determined', TWIST_QUIP[twist?.id ?? 'classic'], { bg: 'sky', duration: 2.6, particles: 'motes', tint: color, transition: 'wipe' }),
    ],
  };
}

export function relicCutscene(hero: Actor, relic: Pick<Relic, 'id' | 'name' | 'color' | 'effectText' | 'crown'>): CutsceneScript {
  return {
    id: `relic-${relic.id}`,
    accent: relic.color,
    shots: [
      { type: 'flash', color: '#ffffff', duration: 0.3 },
      { type: 'panels', layout: 'single', duration: 2.4, transition: 'iris', particles: 'sparkles', tint: relic.color, panels: [{ relicColor: relic.color, bg: relic.crown ? 'gold' : 'sparkle', caption: relic.crown ? "A shard of the Grandmaster's Crown!" : 'A legendary relic!' }] },
      say(hero, 'shock', undefined, { crop: 'eyes', bg: 'sparkle', duration: 1.1, shake: 4, transition: 'cut' }),
      say(hero, 'smile', 'This is...! Oh, this is GOOD.', { bg: 'radial', aura: relic.color, duration: 2, particles: 'sparkles', tint: relic.color }),
      { type: 'title', text: relic.name, sub: relic.effectText, color: relic.color, bg: relic.crown ? 'gold' : 'sparkle', duration: 2.6, particles: 'sparkles', tint: relic.color, transition: 'flash' },
    ],
  };
}

export function promotionCutscene(hero: Actor, troop: string, piece: PieceType, rank: string): CutsceneScript {
  return {
    id: 'promotion',
    accent: '#ffd166',
    shots: [
      { type: 'panels', layout: 'split', duration: 2, shake: 4, panels: [
        { piece, pieceColor: 'w', bg: 'gold', sfx: '昇格', aura: '#ffd166' },
        { portrait: hero.portrait, expr: 'smile', crop: 'face', bg: 'speed', flip: true, text: `${troop}! Look at you!`, speaker: nm(hero) },
      ] },
      { type: 'shout', text: rank.toUpperCase(), sub: `${troop} has been promoted`, bg: 'gold', duration: 1.8, particles: 'sparkles', tint: '#ffd166' },
    ],
  };
}

export const RATING_MILESTONES = [1200, 1500, 1800, 2000, 2200, 2500, 2800];

export function milestoneCutscene(hero: Actor, rating: number): CutsceneScript {
  const title = rating >= 2500 ? 'GRANDMASTER STRENGTH' : rating >= 2200 ? 'MASTER STRENGTH' : rating >= 2000 ? 'EXPERT' : rating >= 1800 ? 'CLASS A' : rating >= 1500 ? 'CLUB PLAYER' : 'RISING';
  return {
    id: `rating-${rating}`,
    accent: '#06d6a0',
    shots: [
      { type: 'shout', text: String(rating), sub: `RATING MILESTONE · ${title}`, bg: 'gold', duration: 2, particles: 'sparkles', tint: '#06d6a0' },
      say(hero, 'smile', rating >= 2500 ? 'Chat... we are GRANDMASTER strength. I need to sit down.' : `${rating}! The grind is real, ladies and gentlemen.`, { bg: 'gold', duration: 2.4, particles: 'sparkles', transition: 'wipe' }),
    ],
  };
}

export function eventCutscene(speaker: Actor, text: string, expr: 'smile' | 'angry' | 'smirk' | 'neutral' | 'sad' = 'neutral'): CutsceneScript {
  return { id: 'event', accent: speaker.color, shots: [{ type: 'dialogue', speaker: nm(speaker), portrait: speaker.portrait, expr, text, side: 'right', bg: 'tone' }] };
}

// ================================================================== guards, mourning, Colosseum

const guardActor = (g: Guard, color: string): Actor => ({ name: g.name, portrait: g.spec, color });

/** In-engine staging: the camera finds the boss standing on their throne in the open world. */
export function bossStagingCutscene(boss: Legend, fallen: number): CutsceneScript {
  const st = BOSS_STORY[boss.id];
  const line = fallen > 0 && GRUDGES[boss.id] ? arrivalLine(GRUDGES[boss.id].arrival, fallen) : st?.entry ?? boss.lines.greet[0];
  return {
    id: `stage-${boss.id}`,
    accent: boss.color,
    shots: [
      { type: 'world', focus: boss.id, move: 'rise', duration: 3.2, text: line, speaker: boss.name, color: boss.color, transition: 'iris' },
      { type: 'world', focus: boss.id, move: 'push', duration: 2.2, particles: st?.particles, tint: st?.tint },
    ],
  };
}

/** In-engine staging for a throne guard. */
export function guardStagingCutscene(entityId: string, g: Guard): CutsceneScript {
  const boss = LEGEND_BY_ID[g.boss];
  return { id: `gstage-${g.id}`, accent: boss.color, shots: [{ type: 'world', focus: entityId, move: 'push', duration: 3, text: g.intro, speaker: g.name, color: boss.color, transition: 'iris' }] };
}

/** A throne guard blocks the way. */
export function guardIntroCutscene(hero: Actor, g: Guard, first: boolean, staged = false): CutsceneScript {
  const boss = LEGEND_BY_ID[g.boss];
  const st = BOSS_STORY[g.boss];
  const G = guardActor(g, boss.color);
  if (!first)
    return { id: `guard-${g.id}`, accent: boss.color, shots: [say(G, 'smirk', g.intro.split('.')[0] + '.', { bg: st?.bg, duration: 2 }), { type: 'clash', left: a2(hero, 'shout'), right: a2(G, 'shout'), text: 'VS', duration: 1.5 }] };
  return {
    id: `guard-${g.id}`,
    accent: boss.color,
    shots: [
      { type: 'silhouette', actor: a2(G, 'smirk'), text: g.name.toUpperCase(), sub: g.title, duration: 2.3, transition: 'iris' },
      ...(staged ? [] : [say(G, 'smug', g.intro, { bg: st?.bg ?? 'storm', move: 'pull', aura: boss.color, duration: 3, particles: st?.particles, tint: st?.tint, transition: 'wipe' })]),
      say(hero, 'determined', g.reply, { bg: 'speed', duration: 2.2, transition: 'slide' }),
      { type: 'clash', left: a2(hero, 'shout'), right: a2(G, 'shout'), text: '門番', duration: 1.8 },
      { type: 'board', mode: 'orbit', duration: 1.2, caption: `${g.title} · guard of ${boss.name}` },
    ],
  };
}

export function guardOutroCutscene(hero: Actor, g: Guard, won: boolean, remaining: number): CutsceneScript {
  const boss = LEGEND_BY_ID[g.boss];
  const G = guardActor(g, boss.color);
  const shots: Shot[] = won
    ? [
        { type: 'slash', text: '撃破', sub: `${g.name.toUpperCase()} FALLS`, duration: 1.5 },
        say(G, 'sad', g.defeat, { bg: 'tone', move: 'pull', duration: 2.4, transition: 'ink' }),
      ]
    : [{ type: 'impact', text: '敗北', sub: 'THE GUARD HOLDS', duration: 1 }, say(G, 'smug', g.win, { bg: 'blood', duration: 2.2, transition: 'cut' })];
  if (won && remaining === 0) {
    const B = legendAct(g.boss);
    shots.push(
      { type: 'scene', bg: BOSS_STORY[g.boss]?.bg ?? 'throne', title: 'THE THRONE IS OPEN', caption: `Both guards of ${boss.name} have fallen.`, duration: 2.6, particles: 'shards', tint: boss.color, transition: 'iris' },
      say(B, 'angry', 'So you got past my guards. Fine. Come up here and lose properly.', { crop: 'eyes', glow: boss.color, bg: 'void', duration: 2.6, transition: 'ink' }),
    );
  }
  return { id: 'guard-out', accent: boss.color, shots };
}

/** Elsewhere, a surviving legend hears that one of the Seven has fallen. */
export function mourningCutscene(survivorId: string, fallenId: string, choice: 'spared' | 'absorbed'): CutsceneScript {
  const S = legendAct(survivorId);
  const F = LEGEND_BY_ID[fallenId];
  const st = BOSS_STORY[survivorId];
  const line = grudgeLine(survivorId, fallenId, choice, F.name);
  const realm = REALM_FOR_BOSS[survivorId] ?? '';
  return {
    id: `mourn-${survivorId}`,
    accent: S.color,
    shots: [
      { type: 'scene', bg: st?.bg ?? 'throne', title: 'MEANWHILE...', caption: realm, duration: 2.4, particles: st?.particles, tint: st?.tint, transition: 'ink' },
      { type: 'flashback', text: choice === 'absorbed' ? `Word reaches the throne: ${F.name} has been consumed.` : `Word reaches the throne: ${F.name} was beaten, and left alive.`, actor: L2(fallenId, choice === 'absorbed' ? 'sad' : 'grit'), duration: 3.2, transition: 'ink' },
      say(S, choice === 'absorbed' ? 'grit' : 'smug', line, { bg: st?.bg ?? 'storm', move: 'push', aura: choice === 'absorbed' ? S.color : undefined, shake: choice === 'absorbed' ? 6 : 0, duration: 3.4, particles: choice === 'absorbed' ? 'ash' : st?.particles, tint: st?.tint, transition: 'wipe' }),
      say(S, 'angry', undefined, { crop: 'eyes', glow: S.color, bg: 'void', duration: 1.3, transition: 'cut' }),
    ],
  };
}

const REALM_FOR_BOSS: Record<string, string> = { nakamora: 'The Sakura Isles', tahl: 'The Dark Forest of Riga', fyscher: 'Frostfang Reach', kasparoth: 'The Ember Peaks', karpoff: 'The Coiling Marsh', anandar: 'The Sunscorch Dunes', mugnus: 'The Shattered Citadel' };

export function colosseumCutscene(hero: Actor): CutsceneScript {
  return {
    id: 'colosseum',
    accent: '#ffd166',
    shots: [
      { type: 'scene', bg: 'dunes', title: 'THE COLOSSEUM', caption: 'The only place in the realm where anyone may still play, if they can survive the gladiators.', duration: 3.6, particles: 'sparkles', tint: '#ffd166', transition: 'iris' },
      say(hero, 'smile', "An arena full of the best players the Seven never crowned? Chat, this is the best day of my life.", { bg: 'gold', duration: 2.8, particles: 'sparkles', transition: 'wipe' }),
    ],
  };
}

const gladActor = (g: Gladiator): Actor => ({ name: g.name, portrait: g.spec, color: g.spec.trim });

export function gladiatorIntroCutscene(hero: Actor, g: Gladiator, rank: number, total: number): CutsceneScript {
  const G = gladActor(g);
  return {
    id: `glad-${g.id}`,
    accent: g.spec.trim,
    shots: [
      { type: 'title', text: g.name.toUpperCase(), sub: `${g.title} · Bout ${rank + 1} of ${total}`, color: g.spec.trim, bg: 'gold', duration: 2.4, particles: 'sparkles', tint: '#ffd166', transition: 'iris', actor: a2(G, 'smirk') },
      say(G, 'smirk', g.intro, { bg: 'radial', move: 'pull', duration: 3, transition: 'wipe' }),
      { type: 'clash', left: a2(hero, 'shout'), right: a2(G, 'shout'), text: '闘技', duration: 1.8 },
    ],
  };
}

export function gladiatorOutroCutscene(hero: Actor, g: Gladiator, won: boolean, champion: boolean): CutsceneScript {
  const G = gladActor(g);
  const shots: Shot[] = won
    ? [{ type: 'slash', text: '勝利', sub: 'THE CROWD ROARS', duration: 1.5 }, say(G, 'sad', g.defeat, { bg: 'gold', move: 'pull', duration: 2.6, particles: 'sparkles', transition: 'ink' })]
    : [{ type: 'impact', text: '敗北', sub: 'THE CROWD JEERS', duration: 1 }, say(G, 'smug', g.win, { bg: 'tone', duration: 2.2, transition: 'cut' })];
  if (won && champion) shots.push({ type: 'shout', text: '覇者', sub: 'CHAMPION OF THE COLOSSEUM', actor: a2(hero, 'shout'), bg: 'gold', duration: 2.4, particles: 'shards', tint: '#ffd166', transition: 'flash' });
  return { id: 'glad-out', accent: '#ffd166', shots };
}

/** A cosmetic unlocked. */
export function unlockCutscene(hero: Actor, items: Cosmetic[]): CutsceneScript {
  const it = items[0];
  return {
    id: 'unlock',
    accent: it.swatch[0],
    shots: [
      { type: 'panels', layout: 'split', duration: 1.8, panels: [{ relicColor: it.swatch[0], bg: 'sparkle', caption: items.length > 1 ? `${items.length} new rewards` : 'New reward' }, { portrait: hero.portrait, expr: 'smile', crop: 'face', bg: 'gold', flip: true, text: 'Ooh. Shiny.', speaker: nm(hero) }] },
      { type: 'title', text: it.name.toUpperCase(), sub: items.length > 1 ? `${it.desc} (+${items.length - 1} more in your Collection)` : it.desc, color: it.swatch[0], bg: 'sparkle', duration: 2.2, particles: 'sparkles', tint: it.swatch[0] },
    ],
  };
}

// ================================================================== Passant, the spirit of en passant

const passantActor: Actor = { name: PASSANT.name, portrait: PASSANT.spec, color: PASSANT.color };
const alienActor: Actor = { name: ALIEN.name, portrait: ALIEN.spec, color: ALIEN.color };
const rnd = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** The very first time you fall: Passant drags you back and introduces himself. */
export function passantFirstDeathCutscene(hero: Actor, foe: Actor | null): CutsceneScript {
  const P = passantActor;
  const shots: Shot[] = [
    { type: 'impact', text: '敗北', sub: 'YOU HAVE FALLEN', duration: 1.2 },
  ];
  if (foe) shots.push(say(foe, 'smug', foe.lines?.win?.[0] ?? 'Is that all?', { bg: 'blood', move: 'pull', duration: 2.2, particles: 'ash', transition: 'cut' }));
  shots.push(
    { type: 'scene', bg: 'void', title: '...', caption: 'Darkness. Then, somewhere in it, a tiny voice.', duration: 2.6, particles: 'motes', tint: P.color, transition: 'ink' },
    say(P, 'shock', PASSANT.firstDeath[0], { bg: 'void', glow: undefined, move: 'push', duration: 1.8, particles: 'motes', tint: P.color, chat: chatBurst('death', 5) }),
    say(P, 'smug', PASSANT.firstDeath[1], { bg: 'void', move: 'drift', duration: 2.4, particles: 'motes', tint: P.color }),
    say(hero, 'shock', 'Is that... a pawn? A GHOST pawn?', { crop: 'face', bg: 'storm', duration: 2.2, transition: 'slide' }),
    talk(P, 'angry', 'Spirit. SPIRIT. Show some respect.', 'right', hero, 'shock', 'void'),
    talk(P, 'smile', PASSANT.intro, 'right', hero, 'neutral', 'void'),
    say(P, 'shout', PASSANT.firstDeath[2], { aura: P.color, bg: 'aura', move: 'pull', shake: 8, duration: 2.6, particles: 'sparkles', tint: P.color, chat: chatBurst('revive', 6) }),
    { type: 'shout', text: 'HOLY HELL', sub: 'PASSANT, SPIRIT OF EN PASSANT, BRINGS YOU BACK', actor: a2(P, 'shout'), bg: 'aura', duration: 2.2, particles: 'shards', tint: P.color, transition: 'flash' },
    { type: 'scene', bg: 'sunset', title: 'You awaken at the shrine.', caption: 'A ghost pawn hums smugly beside you.', duration: 2.6, particles: 'motes', tint: P.color, transition: 'iris' },
  );
  return { id: 'passant-first', accent: P.color, shots };
}

/** Every later death: a quick revive with a Passant quip and chat clowning. */
export function passantReviveCutscene(hero: Actor, foe: Actor | null): CutsceneScript {
  const P = passantActor;
  const shots: Shot[] = [{ type: 'impact', text: '敗北', sub: 'YOU HAVE FALLEN', duration: 1, chat: chatBurst('death', 6) }];
  if (foe) shots.push(say(foe, 'smug', foe.lines?.win?.[1] ?? foe.lines?.win?.[0] ?? 'Pathetic.', { bg: 'blood', move: 'pull', duration: 2, transition: 'cut' }));
  shots.push(
    say(P, rnd(['smug', 'smirk', 'shock'] as Expression[]), rnd(PASSANT.deaths), { bg: 'void', move: 'push', duration: 2.4, particles: 'motes', tint: P.color, transition: 'ink', chat: chatBurst('revive', 5) }),
    { type: 'scene', bg: 'sunset', title: 'Back at the shrine.', caption: 'Passant dusts you off. Spirits have fees: you dropped some gold.', duration: 2, particles: 'motes', tint: P.color, transition: 'iris' },
  );
  return { id: 'passant-revive', accent: P.color, shots };
}

/** First rest at a shrine after meeting him: how en passant was banned. */
export function passantBackstoryCutscene(hero: Actor, met = true): CutsceneScript {
  const P = passantActor;
  const meet: Shot[] = met
    ? []
    : [
        say(P, 'smug', 'Holy hell, a visitor! Do not be alarmed. I am a ghost. A pawn ghost. A ghost pawn.', { bg: 'aura', aura: P.color, move: 'push', duration: 3, particles: 'motes', tint: P.color }),
        talk(P, 'smile', PASSANT.intro, 'right', hero, 'shock', 'void'),
      ];
  return {
    id: 'passant-backstory',
    accent: P.color,
    shots: [
      { type: 'scene', bg: 'sunset', title: 'SHRINE OF PASSANT', caption: 'The ghost pawn settles on the stone like it owns the place. It does.', duration: 2.6, particles: 'motes', tint: P.color, transition: 'iris' },
      ...meet,
      { type: 'flashback', text: PASSANT.backstory, actor: a2(P, 'sad'), duration: 5.2, transition: 'ink' },
      { type: 'flashback', text: 'Every board in the realm was re-carved. My little diagonal step was scraped out of every rulebook. Children stopped believing in me.', piece: 'p', duration: 4, transition: 'ink' },
      talk(hero, 'smirk', PASSANT.heroReply, 'left', P, 'smug', 'tone'),
      talk(P, 'shout', PASSANT.comeback, 'right', hero, 'smile', 'aura'),
      { type: 'shout', text: 'e.p.', sub: 'PASSANT JOINS YOUR QUEST', actor: a2(P, 'smile'), bg: 'aura', duration: 1.8, particles: 'sparkles', tint: P.color },
    ],
  };
}

/** At the next shrine after a throne falls, Passant takes back a piece of himself. */
export function passantThroneCutscene(hero: Actor, bossId: string, count: number): CutsceneScript {
  const P = passantActor;
  const line = PASSANT.thrones[bossId] ?? 'Another throne down. I can feel the rule coming back.';
  return {
    id: `passant-${bossId}`,
    accent: P.color,
    shots: [
      { type: 'world', focus: '__shrine__', move: 'orbit', duration: 2.2, text: undefined, transition: 'iris' },
      say(P, 'smile', line, { bg: 'aura', aura: P.color, move: 'push', duration: 3, particles: 'sparkles', tint: P.color }),
      say(hero, 'smile', rnd(['One down at a time, buddy.', "You're glowing again. That's new.", 'Holy hell indeed.']), { bg: 'gold', duration: 2, transition: 'slide' }),
      { type: 'shout', text: `${count}/7`, sub: 'PASSANT GROWS STRONGER', actor: a2(P, 'shout'), bg: 'aura', duration: 1.6, particles: 'shards', tint: P.color },
    ],
  };
}

/** After the barrier breaks: the sixty-fifth move. */
export function passantRevealCutscene(hero: Actor): CutsceneScript {
  const P = passantActor;
  return {
    id: 'passant-reveal',
    accent: P.color,
    shots: [
      { type: 'flashback', text: 'The Crown of Sixty-Four, whole, long ago. Look closely at the pawns carved around its rim.', piece: 'k', duration: 3.4, transition: 'ink' },
      say(P, 'determined', PASSANT.reveal, { bg: 'throne', aura: P.color, glow: '#ffffff', move: 'push', duration: 4.4, particles: 'motes', tint: P.color }),
      say(hero, 'shock', "Wait. YOU'RE the key to the Citadel? The meme is the key?", { bg: 'tone', duration: 2.4, transition: 'slide' }),
      say(P, 'smug', 'The meme was always the key. Google en passant.', { bg: 'aura', duration: 2.2, chat: chatBurst('en_passant', 6) }),
      { type: 'shout', text: '第六十五手', sub: 'THE SIXTY-FIFTH MOVE', actor: a2(P, 'shout'), bg: 'throne', duration: 2.2, particles: 'shards', tint: P.color, transition: 'shatter' },
    ],
  };
}

/** Mugnus outlaws en passant one last time; Passant breaks the rule open. */
export function passantFinaleCutscene(hero: Actor): CutsceneScript {
  const P = passantActor;
  const M = legendAct('mugnus');
  return {
    id: 'passant-finale',
    accent: P.color,
    shots: [
      say(M, 'angry', PASSANT.finaleMugnus, { bg: 'throne', aura: M.color, move: 'pull', shake: 8, duration: 3, particles: 'motes', tint: '#9ad1ff' }),
      say(P, 'shout', PASSANT.finalePassant, { bg: 'aura', aura: P.color, glow: '#ffffff', move: 'push', shake: 14, duration: 2.4, particles: 'shards', tint: P.color, transition: 'flash', chat: chatBurst('en_passant', 8) }),
      { type: 'shout', text: 'HOLY HELL', sub: 'EN PASSANT IS LEGAL AGAIN · +50 ENERGY', actor: a2(P, 'shout'), bg: 'aura', duration: 2.2, particles: 'shards', tint: P.color },
      say(M, 'shock', '...What. What is that. Who let the PAWN in?', { crop: 'face', bg: 'void', duration: 2.2, transition: 'cut' }),
    ],
  };
}

/** Whenever you actually play en passant. */
export function passantCameoCutscene(hero: Actor): CutsceneScript {
  const P = passantActor;
  return {
    id: 'passant-cameo',
    accent: P.color,
    shots: [
      { type: 'shout', text: 'HOLY HELL', sub: 'EN PASSANT', actor: a2(P, 'shout'), bg: 'aura', duration: 1.8, particles: 'sparkles', tint: P.color, chat: chatBurst('en_passant', 7) },
      say(P, rnd(['smile', 'smug'] as Expression[]), rnd(['Google en passant.', 'New response just dropped.', 'You called? I came.', 'THAT is my move. My ONE move.']), { bg: 'aura', aura: P.color, duration: 2, particles: 'motes', tint: P.color }),
    ],
  };
}

// ================================================================== Witty Alien

export function sightingIntroCutscene(hero: Actor, i: number): CutsceneScript {
  const S = SIGHTINGS[i];
  const A = alienActor;
  const shots: Shot[] = [
    { type: 'scene', bg: 'storm', title: S.title.toUpperCase(), caption: S.twist, duration: 2.6, particles: 'sparkles', tint: A.color, transition: 'iris', chat: i === 0 ? chatBurst('alien', 6) : undefined },
  ];
  if (i === 0) shots.push({ type: 'silhouette', actor: a2(A, 'smirk'), text: 'WITTY ALIEN', sub: ALIEN.title, duration: 2.4 });
  shots.push(
    say(A, 'smirk', S.intro, { bg: 'void', aura: A.color, move: 'pull', duration: 3.4, particles: 'motes', tint: A.color, transition: 'wipe' }),
    say(hero, 'shock', S.reply, { bg: 'tone', duration: 2.2, transition: 'slide' }),
    { type: 'clash', left: a2(hero, 'shout'), right: a2(A, 'shout'), text: '遭遇', duration: 1.7 },
    { type: 'board', mode: 'orbit', duration: 1.2, caption: S.twist },
  );
  return { id: `ufo-${i}`, accent: A.color, shots };
}

export function sightingOutroCutscene(hero: Actor, i: number, won: boolean): CutsceneScript {
  const S = SIGHTINGS[i];
  const A = alienActor;
  return {
    id: 'ufo-out',
    accent: A.color,
    shots: won
      ? [
          { type: 'slash', text: '勝利', sub: 'THE ALIEN RETREATS', duration: 1.4 },
          say(A, 'smile', S.win, { bg: 'void', aura: A.color, move: 'pull', duration: 3, particles: 'sparkles', tint: A.color, transition: 'ink', chat: chatBurst('alien', 5) }),
          { type: 'scene', bg: 'storm', title: 'THE SAUCER VANISHES', caption: i === 2 ? 'A tractor beam lights the sky above the Citadel road. The mothership is waiting.' : 'Strange lights flicker somewhere far away...', duration: 2.6, particles: 'motes', tint: A.color, transition: 'iris' },
        ]
      : [{ type: 'impact', text: '敗北', sub: 'ABDUCTED... YOUR DIGNITY', duration: 1 }, say(A, 'smug', S.loss, { bg: 'void', duration: 2.4, transition: 'cut', chat: chatBurst('loss', 5) })],
  };
}

export function mothershipIntroCutscene(hero: Actor): CutsceneScript {
  const A = alienActor;
  return {
    id: 'mothership',
    accent: A.color,
    shots: [
      { type: 'scene', bg: 'storm', title: 'THE MOTHERSHIP', caption: 'A chessboard hangs in the clouds beneath an enormous saucer.', piece: 'k', pieceColor: 'b', duration: 3, particles: 'sparkles', tint: A.color, transition: 'iris' },
      say(A, 'smug', MOTHERSHIP.intro, { bg: 'void', aura: A.color, move: 'pull', duration: 3.6, particles: 'motes', tint: A.color }),
      talk(hero, 'shock', MOTHERSHIP.reply, 'left', A, 'smug', 'tone'),
      talk(A, 'smirk', MOTHERSHIP.alienAnswer, 'right', hero, 'shock', 'void'),
      { type: 'clash', left: a2(hero, 'shout'), right: a2(A, 'shout'), text: '宇宙戦', duration: 1.9 },
      { type: 'board', mode: 'orbit', duration: 1.6, caption: 'Chess above the clouds' },
    ],
  };
}

export function mothershipOutroCutscene(hero: Actor, won: boolean): CutsceneScript {
  const A = alienActor;
  if (!won) return { id: 'mothership-out', accent: A.color, shots: [{ type: 'impact', text: '敗北', sub: 'YOUR KING IS ON A SHELF NOW', duration: 1.1 }, say(A, 'smug', MOTHERSHIP.loss, { bg: 'void', duration: 2.6, chat: chatBurst('loss', 5) })] };
  return {
    id: 'mothership-out',
    accent: A.color,
    shots: [
      { type: 'slash', text: '撃墜', sub: 'MOTHERSHIP DOWN', duration: 1.6 },
      say(A, 'smile', MOTHERSHIP.win, { bg: 'void', aura: A.color, move: 'pull', duration: 4, particles: 'sparkles', tint: A.color, chat: chatBurst('alien', 7) }),
      { type: 'lineup', actors: [a2(hero, 'smile'), a2(A, 'smile'), a2(passantActor, 'smile')], title: 'THE PARTY GROWS', caption: 'A streamer, a ghost pawn and an alien walk into a chess war...', duration: 3.4, particles: 'sparkles', transition: 'iris' },
      { type: 'shout', text: '仲間', sub: 'WITTY ALIEN JOINS YOU', actor: a2(A, 'shout'), bg: 'gold', duration: 2, particles: 'shards', tint: A.color },
    ],
  };
}

// ================================================================== battle beats

/** Short in-battle beats: blunders, checks, first blood, promotion, time pressure, taunts. */
export function beatCutscene(kind: 'blunder' | 'first_capture' | 'check_given' | 'checked' | 'promotion' | 'time_pressure' | 'taunt', hero: Actor, foe: Actor): CutsceneScript {
  const taunt = foe.lines?.taunt?.length ? rnd(foe.lines.taunt) : rnd(['Is that your plan? Really?', 'You are running out of moves.', 'I have seen beginners defend better.']);
  const by: Record<typeof kind, Shot[]> = {
    blunder: [
      { type: 'impact', text: '??', sub: 'BLUNDER', duration: 0.9, chat: chatBurst('blunder', 6) },
      say(foe, 'smug', rnd(['Thank you. Truly. Thank you.', 'Did you mean to do that?', 'And there it is.', "I'll take that."]), { bg: 'blood', move: 'pull', duration: 1.9, transition: 'cut' }),
      say(hero, 'shock', undefined, { crop: 'eyes', bg: 'storm', duration: 0.9, shake: 6, transition: 'cut' }),
    ],
    first_capture: [{ type: 'shout', text: '初撃', sub: 'FIRST BLOOD', actor: a2(hero, 'shout'), bg: 'speed', duration: 1.3, particles: 'shards', tint: hero.color }],
    check_given: [{ type: 'impact', text: '王手', sub: 'CHECK!', duration: 0.9, chat: chatBurst('check', 3) }],
    checked: [say(hero, 'grit', undefined, { crop: 'eyes', bg: 'blood', duration: 0.8, shake: 8 }), { type: 'impact', text: '王手', sub: 'YOUR KING IS IN CHECK', duration: 0.8 }],
    promotion: [{ type: 'shout', text: '昇格', sub: 'PROMOTION! A PAWN BECOMES A QUEEN', actor: a2(hero, 'shout'), bg: 'gold', duration: 1.6, particles: 'sparkles', tint: '#ffd166', chat: chatBurst('promotion', 4) }],
    time_pressure: [
      say(hero, 'grit', 'Clock. Clock. CLOCK.', { crop: 'face', bg: 'blood', move: 'push', shake: 6, duration: 1.4 }),
      { type: 'shout', text: '秒読み', sub: 'TIME PRESSURE · UNDER 30 SECONDS', bg: 'blood', duration: 1.3, particles: 'ash', chat: chatBurst('flag_loss', 4) },
    ],
    taunt: [say(foe, 'smirk', taunt, { bg: 'speed', aura: foe.color, move: 'pull', duration: 2, transition: 'cut' })],
  };
  return { id: `beat-${kind}`, accent: foe.color, shots: by[kind] };
}

/** The Colosseum walkout before each bout. */
export function colosseumWalkoutCutscene(entityId: string, g: Gladiator): CutsceneScript {
  return {
    id: 'walkout',
    accent: '#ffd166',
    shots: [{ type: 'world', focus: entityId, move: 'orbit', duration: 2.6, text: `Ladies and gentlemen... in the far corner... ${g.name}, ${g.title}!`, speaker: 'The Announcer', color: '#ffd166', chat: chatBurst('arena_win', 5), transition: 'iris' }],
  };
}

/** The first chest you open. */
export function chestCutscene(hero: Actor): CutsceneScript {
  return {
    id: 'chest',
    accent: '#ffd166',
    shots: [
      { type: 'panels', layout: 'split', duration: 1.8, panels: [{ relicColor: '#ffd166', bg: 'gold', sfx: 'ガチャ' }, { portrait: hero.portrait, expr: 'smile', crop: 'face', bg: 'speed', flip: true, text: 'Loot! Chat, we are RICH.', speaker: nm(hero) }] },
    ],
  };
}

// ================================================================== the Alien Gambit

export const ALIEN_GAMBIT = {
  setup: 'The Caro-Kann. You played... the Caro-Kann. Gotham. Do you know what you have done?',
  sac: 'Knight. Takes. F-SEVEN. Behold: THE ALIEN GAMBIT. Engines call it unsound. Engines have never been to space.',
  hero: 'He just... gave me a knight. For a PAWN. Chat, is this real? Is the eval bar real?',
  passant: 'Careful. It is objectively losing for him. It also works one time in a hundred. Today might be the one.',
  martian: 'Bishop to f5? Ha. Ha ha. You fool. You have entered... THE MARTIAN GAMBIT. Same knight. Same square. More Mars.',
  noCaro: 'No Caro-Kann? ...Fine. FINE. I will play normal chess. Like a normal Earth person. How boring.',
  drop: 'Gambit protocol complete. Rating 9999 was... a rounding error. Recalibrating to your level, Earth streamer. Exactly your level.',
  dropHero: 'Nine thousand nine hundred and ninety-nine down to MY rating? He is copying me. Chat, that is somehow worse.',
};

const passantA = (): Actor => ({ name: PASSANT.name, portrait: PASSANT.spec, color: PASSANT.color });

/** The BIG one: Witty actually plays 6.Nxf7. */
export function alienGambitCutscene(hero: Actor): CutsceneScript {
  const A = alienActor;
  return {
    id: 'alien-gambit',
    accent: A.color,
    shots: [
      { type: 'flash', color: A.color, duration: 0.25 },
      { type: 'scene', bg: 'storm', title: 'A BEAM OF GREEN LIGHT', caption: 'Something lands on f7.', piece: 'n', pieceColor: 'w', duration: 2.4, particles: 'sparkles', tint: A.color, transition: 'iris' },
      say(A, 'smirk', ALIEN_GAMBIT.setup, { bg: 'void', aura: A.color, move: 'pull', duration: 3, particles: 'motes', tint: A.color }),
      { type: 'board', mode: 'low', focus: 'f7', duration: 1.6, slowmo: 0.4, caption: '6.Nxf7!?' },
      { type: 'shout', text: 'THE ALIEN GAMBIT', sub: '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nf6 5.Ng5 6.Nxf7!?', actor: a2(A, 'shout'), bg: 'aura', duration: 2.6, particles: 'shards', tint: A.color, chat: chatBurst('alien_gambit', 9) },
      say(A, 'shout', ALIEN_GAMBIT.sac, { bg: 'speed', aura: A.color, glow: '#eaffd9', move: 'push', shake: 12, duration: 3.6, particles: 'sparkles', tint: A.color, transition: 'flash' }),
      { type: 'panels', layout: 'triple', duration: 2.6, shake: 6, panels: [
        { piece: 'n', pieceColor: 'w', bg: 'aura', bgColor: A.color, sfx: '異', caption: 'A knight, given away' },
        { portrait: hero.portrait, expr: 'shock', crop: 'eyes', bg: 'speed', sfx: '!?' },
        { piece: 'k', pieceColor: 'b', bg: 'blood', sfx: '危', caption: 'Your king is exposed' },
      ] },
      say(hero, 'shock', ALIEN_GAMBIT.hero, { bg: 'tone', duration: 2.8, transition: 'slide', chat: chatBurst('alien_gambit', 6) }),
      say(passantA(), 'smug', ALIEN_GAMBIT.passant, { bg: 'aura', aura: PASSANT.color, duration: 3, particles: 'motes', tint: PASSANT.color }),
      { type: 'title', text: 'SURVIVE THE GAMBIT', sub: 'He is a knight down. Keep your king safe and you are winning.', color: A.color, bg: 'void', duration: 2.4 },
    ],
  };
}

export function martianGambitCutscene(hero: Actor): CutsceneScript {
  const A = alienActor;
  return {
    id: 'martian-gambit',
    accent: '#ff7b54',
    shots: [
      { type: 'scene', bg: 'lava', title: 'THE MARTIAN GAMBIT', caption: '4...Bf5 5.Ng5!? The red planet answers.', piece: 'n', pieceColor: 'w', duration: 2.4, particles: 'embers', tint: '#ff7b54', transition: 'iris' },
      say(A, 'smug', ALIEN_GAMBIT.martian, { bg: 'void', aura: '#ff7b54', move: 'pull', duration: 3.2, particles: 'embers', tint: '#ff7b54', chat: chatBurst('alien_gambit', 6) }),
      say(hero, 'smirk', 'The knight on g5 is hanging out with nothing to do. I like my position.', { bg: 'tone', duration: 2.2 }),
    ],
  };
}

/** Fifteen moves after the gambit, Witty drops the 9999 bluff and matches your rating. */
export function alienDropCutscene(hero: Actor, rating: number): CutsceneScript {
  const A = alienActor;
  return {
    id: 'alien-drop',
    accent: A.color,
    shots: [
      { type: 'impact', text: `9999 → ${rating}`, sub: 'GAMBIT PROTOCOL COMPLETE', duration: 1.4 },
      say(A, 'smug', ALIEN_GAMBIT.drop, { bg: 'void', aura: A.color, move: 'drift', duration: 3.4, particles: 'motes', tint: A.color, chat: chatBurst('alien_drop', 8) }),
      { type: 'panels', layout: 'split', duration: 2, panels: [
        { portrait: A.portrait, expr: 'smug', crop: 'face', bg: 'void', sfx: '≡', caption: `Rating: ${rating}` },
        { portrait: hero.portrait, expr: 'shock', crop: 'face', bg: 'speed', sfx: '!?', caption: `Rating: ${rating}` },
      ] },
      say(hero, 'shock', ALIEN_GAMBIT.dropHero, { bg: 'tone', duration: 2.6 }),
    ],
  };
}

// ================================================================== secrets / easter eggs

const SECRET_LINES: Record<SecretId, { mine: string; theirs: string; lore: string }> = {
  alien_gambit: { mine: '', theirs: '', lore: '' },
  martian_gambit: { mine: '', theirs: '', lore: '' },
  fools_mate: { mine: 'Two moves. TWO. That is the fastest checkmate in the history of chess.', theirs: 'I just got Fool\'s Mated. In front of chat. Delete the VOD.', lore: 'Two moves: weaken f and g, and the queen walks in on h4.' },
  scholars_mate: { mine: 'Queen and bishop on f7. The oldest trick in the book. Because it is IN the book.', theirs: 'Scholar\'s Mate. I have taught this trap to ten thousand kids. And I fell for it.', lore: 'Every beginner learns it by losing to it.' },
  bongcloud: { mine: 'King to e2. The Bongcloud. Disrespect is a valid strategy.', theirs: 'They just played the Bongcloud. On me. I have never been so insulted and so impressed.', lore: 'Once a meme. Then two world champions played it in an official tournament.' },
  botez_gambit: { mine: 'I... gave away my queen. That was the Botez Gambit. It was on purpose. Chat, it was on purpose.', theirs: 'They just hung their queen. The Botez Gambit! Respect the tradition.', lore: 'Named after two streaming sisters who hung their queens so often it became an opening.' },
  il_vaticano: { mine: 'Two bishops, two squares apart, two pieces trapped between. IL VATICANO.', theirs: 'Their bishops just did Il Vaticano. I need an exorcist.', lore: 'A legend of the forbidden forums. Few have seen it. Fewer understand it.' },
  fried_liver: { mine: 'Knight takes f7. The Fried Liver Attack. The king is coming out for dinner.', theirs: 'They hit me with the Fried Liver. My king is about to take a very long walk.', lore: 'Played in the Two Knights for over four hundred years.' },
  laskers_trap: { mine: 'Pawn takes g1, promotes to a KNIGHT, with check. Lasker\'s Trap.', theirs: 'Lasker\'s Trap. A knight promotion with check. I should have studied my Albin.', lore: 'A trap in the Albin Countergambit, and one of the few where knight promotion is the best move.' },
  legals_mate: { mine: 'They took my queen. Then I mated them with my little pieces. Légal\'s Mate.', theirs: 'They gave me their queen as bait. Légal\'s Mate. A trap from 1750.', lore: 'Sire de Légal played it in Paris cafés before the French Revolution.' },
  anastasias_mate: { mine: 'Knight and rook. King trapped on the edge. Anastasia\'s Mate.', theirs: 'Trapped on the edge by a knight and a rook. Anastasia\'s Mate.', lore: 'Named after an 1803 novel in which the pattern appears.' },
  holy_knight: { mine: 'I promoted to a KNIGHT. With CHECK. Holy knight!', theirs: 'They underpromoted to a knight with check. Who does that? Who ACTUALLY does that?', lore: 'The rarest promotion. Almost always a queen, except when it is very much not.' },
};

/** A famous trap or meme was played on the board. */
export function secretCutscene(id: SecretId, by: 'player' | 'enemy', hero: Actor, foe: Actor, first: boolean): CutsceneScript {
  const S = SECRET_BY_ID[id];
  const L = SECRET_LINES[id];
  const speaker = by === 'player' ? hero : foe;
  const other = by === 'player' ? foe : hero;
  const shots: Shot[] = [
    { type: 'flash', color: S.color, duration: 0.2 },
    { type: 'shout', text: S.name.toUpperCase(), sub: first ? 'SECRET FOUND' : 'AGAIN?!', actor: a2(speaker, 'shout'), bg: 'aura', duration: 2.2, particles: 'sparkles', tint: S.color, chat: chatBurst('secret', 7) },
    say(speaker, by === 'player' ? 'smug' : 'smirk', by === 'player' ? L.mine : L.theirs, { bg: 'speed', aura: S.color, move: 'push', duration: 2.8, tint: S.color }),
  ];
  if (first) {
    shots.push({ type: 'flashback', text: `${S.what} ${L.lore}`, duration: 3.2 });
    shots.push(say(other, by === 'player' ? 'shock' : 'grit', by === 'player' ? 'Was... was that a REFERENCE?' : 'Okay. Okay. Noted. Never again.', { bg: 'tone', duration: 1.8, transition: 'cut' }));
  }
  return { id: `secret-${id}`, accent: S.color, shots };
}

/** Passant breaks Mugnus's law; en passant in the final phase becomes a super move. */
export function holyHellCutscene(hero: Actor): CutsceneScript {
  const P = passantA();
  return {
    id: 'holy-hell',
    accent: PASSANT.color,
    shots: [
      { type: 'flash', color: '#ffffff', duration: 0.25 },
      { type: 'slash', text: '通過捕獲', sub: 'THE FORBIDDEN CAPTURE', duration: 1.4 },
      { type: 'shout', text: 'HOLY HELL', sub: 'THEIR ARMY IS FROZEN · +30 ENERGY', actor: a2(P, 'shout'), bg: 'aura', duration: 2.2, particles: 'shards', tint: PASSANT.color, chat: chatBurst('en_passant', 9) },
      say(legendAct('mugnus'), 'shock', 'That move is ILLEGAL. I outlawed it. I OUTLAWED it!', { bg: 'throne', crop: 'face', shake: 10, duration: 2.2, transition: 'cut' }),
      say(hero, 'smirk', 'Google it.', { bg: 'gold', duration: 1.6 }),
    ],
  };
}

// ================================================================== Witty: the twist, ambushes, orbit, checkers

export function wittyTwistCutscene(hero: Actor): CutsceneScript {
  const A = alienActor;
  const M = legendAct('mugnus');
  const P = passantA();
  return {
    id: 'witty-twist',
    accent: A.color,
    shots: [
      say(M, 'sad', TWIST.mugnusDying, { bg: 'throne', aura: '#9ad1ff', move: 'pull', duration: 4, particles: 'ash' }),
      say(hero, 'shock', TWIST.hero, { bg: 'tone', crop: 'eyes', duration: 2.6, transition: 'cut' }),
      { type: 'flash', color: A.color, duration: 0.3 },
      { type: 'scene', bg: 'storm', title: 'A GREEN LIGHT OVER THE CITADEL', caption: 'The reforged Crown rises into a tractor beam.', piece: 'k', pieceColor: 'w', duration: 3, particles: 'sparkles', tint: A.color, transition: 'iris' },
      { type: 'silhouette', actor: a2(A, 'smirk'), text: 'WITTY ALIEN', sub: 'The voice from the sky', duration: 2.6 },
      say(A, 'smug', TWIST.alienArrive, { bg: 'void', aura: A.color, move: 'push', duration: 4, particles: 'motes', tint: A.color, chat: chatBurst('twist', 8) }),
      say(A, 'smirk', TWIST.alienReveal, { bg: 'void', aura: A.color, glow: '#eaffd9', move: 'pull', duration: 4.4, particles: 'motes', tint: A.color }),
      { type: 'lineup', actors: BOSS_ORDER.map((id) => L2(id, 'sad')), silhouette: true, title: 'THE SHELF OF KINGS', caption: TWIST.shelf, duration: 4, particles: 'ash', transition: 'ink' },
      say(hero, 'angry', TWIST.heroBetrayed, { bg: 'blood', shake: 10, duration: 3, transition: 'flash' }),
      say(A, 'smile', TWIST.alienFriend, { bg: 'void', duration: 2.8 }),
      say(P, 'grit', TWIST.passant, { bg: 'aura', aura: PASSANT.color, duration: 3.6, particles: 'shards', tint: PASSANT.color }),
      say(hero, 'determined', TWIST.vow, { bg: 'sunset', crop: 'face', glow: hero.color, move: 'push', duration: 3, particles: 'embers' }),
      { type: 'title', text: 'THE TRUE FINAL BOSS', sub: 'Follow the beam at the edge of the Citadel. Witty Alien waits in orbit.', color: A.color, bg: 'void', duration: 3.4, particles: 'sparkles', tint: A.color, transition: 'flash' },
    ],
  };
}

export function ambushIntroCutscene(hero: Actor, i: number): CutsceneScript {
  const A = alienActor;
  const X = AMBUSHES[i % AMBUSHES.length];
  return {
    id: 'witty-ambush',
    accent: A.color,
    shots: [
      { type: 'impact', text: '奇襲', sub: 'ALIEN AMBUSH', duration: 1 },
      say(A, 'smug', X.intro, { bg: 'speed', aura: A.color, move: 'push', duration: 3, particles: 'sparkles', tint: A.color, chat: chatBurst('alien', 5) }),
      say(hero, i % 2 ? 'grit' : 'shock', ['Witty, I am in the MIDDLE of something!', 'Again?! Okay, fine. One game.', 'Do you ever sleep?'][i % 3], { bg: 'tone', duration: 1.8, transition: 'cut' }),
      { type: 'clash', left: a2(hero, 'shout'), right: a2(A, 'shout'), text: '襲撃', duration: 1.4 },
    ],
  };
}

export function ambushOutroCutscene(hero: Actor, i: number, won: boolean): CutsceneScript {
  const A = alienActor;
  const X = AMBUSHES[i % AMBUSHES.length];
  return {
    id: 'witty-ambush-out',
    accent: A.color,
    shots: won
      ? [{ type: 'slash', text: '撃退', sub: 'AMBUSH REPELLED', duration: 1.2 }, say(A, 'sad', X.win, { bg: 'void', aura: A.color, duration: 2.6, chat: chatBurst('win', 4) })]
      : [{ type: 'impact', text: '敗北', sub: 'BEAMED', duration: 1 }, say(A, 'smug', X.loss, { bg: 'void', duration: 2.4, chat: chatBurst('loss', 4) })],
  };
}

export function orbitIntroCutscene(hero: Actor): CutsceneScript {
  const A = alienActor;
  return {
    id: 'orbit',
    accent: A.color,
    shots: [
      { type: 'scene', bg: 'void', title: 'ORBIT', caption: 'Above the Sixty-Four, a chessboard floats among the stars.', piece: 'k', pieceColor: 'w', duration: 3, particles: 'motes', tint: A.color, transition: 'iris' },
      say(A, 'smug', ORBIT.intro, { bg: 'void', aura: A.color, move: 'pull', duration: 3.8, particles: 'motes', tint: A.color }),
      talk(hero, 'angry', ORBIT.reply, 'left', A, 'smug', 'blood'),
      talk(A, 'smirk', ORBIT.alienAnswer, 'right', hero, 'determined', 'void'),
      { type: 'panels', layout: 'quad', duration: 2.6, shake: 5, panels: [
        { portrait: hero.portrait, expr: 'determined', crop: 'eyes', bg: 'speed', glow: hero.color },
        { portrait: A.portrait, expr: 'smirk', crop: 'eyes', bg: 'aura', bgColor: A.color },
        { piece: 'k', pieceColor: 'w', bg: 'gold', sfx: '王' },
        { portrait: PASSANT.spec, expr: 'shout', crop: 'face', bg: 'aura', bgColor: PASSANT.color, sfx: '!' },
      ] },
      { type: 'clash', left: a2(hero, 'shout'), right: a2(A, 'shout'), text: '最終決戦', duration: 2 },
      { type: 'board', mode: 'orbit', duration: 1.6, caption: 'The true final battle' },
    ],
  };
}

export function orbitOutroCutscene(hero: Actor, won: boolean): CutsceneScript {
  const A = alienActor;
  if (!won) return { id: 'orbit-out', accent: A.color, shots: [{ type: 'impact', text: '敗北', sub: 'ONE MORE KING FOR THE SHELF', duration: 1.2 }, say(A, 'smug', ORBIT.loss, { bg: 'void', duration: 3, chat: chatBurst('loss', 5) })] };
  return {
    id: 'orbit-out',
    accent: A.color,
    shots: [
      { type: 'slash', text: '決着', sub: 'THE ALIEN FALLS', duration: 1.6 },
      say(A, 'sad', ORBIT.win, { bg: 'void', aura: A.color, move: 'pull', duration: 4, particles: 'ash', tint: A.color, chat: chatBurst('boss_win', 8) }),
      { type: 'lineup', actors: BOSS_ORDER.map((id) => L2(id, 'smile')), title: 'THE KINGS RETURN', caption: 'The shelf is empty. Every king goes home.', duration: 3.6, particles: 'sparkles', transition: 'iris' },
    ],
  };
}

export function wittyFateCutscene(hero: Actor, fate: 'redeemed' | 'caged'): CutsceneScript {
  const A = alienActor;
  return {
    id: `witty-${fate}`,
    accent: A.color,
    shots:
      fate === 'redeemed'
        ? [
            say(hero, 'smile', 'You were the best co-host I ever had. Even if you were also the villain.', { bg: 'sunset', duration: 2.8 }),
            say(A, 'smile', ORBIT.redeemed, { bg: 'sky', aura: A.color, duration: 3.6, particles: 'sparkles', tint: A.color, chat: chatBurst('alien', 6) }),
            { type: 'shout', text: '和解', sub: 'WITTY ALIEN IS REDEEMED', actor: a2(A, 'smile'), bg: 'gold', duration: 2, particles: 'sparkles', tint: A.color },
          ]
        : [
            say(hero, 'grit', 'You lied to everyone. The Seven, Passant, chat. Me. Into the saucer, Witty. Autopilot. Far side of the moon.', { bg: 'storm', duration: 3.2 }),
            say(A, 'sad', ORBIT.caged, { bg: 'void', aura: A.color, duration: 3.4, particles: 'motes', tint: A.color, chat: chatBurst('absorb', 5) }),
            { type: 'shout', text: '封印', sub: 'WITTY ALIEN IS SEALED AWAY', actor: a2(A, 'sad'), bg: 'void', duration: 2, particles: 'ash', tint: A.color },
          ],
  };
}

export function checkersIntroCutscene(hero: Actor): CutsceneScript {
  const A = alienActor;
  return {
    id: 'checkers-in',
    accent: '#c77dff',
    shots: [
      say(A, 'shout', ORBIT.checkersIntro, { bg: 'aura', aura: A.color, move: 'push', shake: 8, duration: 4, particles: 'sparkles', tint: A.color }),
      { type: 'flash', color: A.color, duration: 0.35 },
      { type: 'scene', bg: 'sunset', title: 'PLANET DRAUGHTONIA', caption: 'Violet dunes. Crystal spires. Two moons. Twelve discs a side.', duration: 3, particles: 'sparkles', tint: '#c77dff', transition: 'iris' },
      say(hero, 'shock', ORBIT.checkersHero, { bg: 'tone', crop: 'face', duration: 2.6, chat: chatBurst('checkers', 7) }),
      { type: 'title', text: 'CHECKERS', sub: 'Jumps are compulsory. Reach the far side to crown a king. Take or block every disc to win.', color: '#c77dff', bg: 'void', duration: 3.2 },
    ],
  };
}

export function checkersOutroCutscene(hero: Actor, result: 'win' | 'loss' | 'draw'): CutsceneScript {
  const A = alienActor;
  const win = result === 'win';
  return {
    id: 'checkers-out',
    accent: '#c77dff',
    shots: [
      { type: win ? 'slash' : 'impact', text: win ? '王手' : '敗北', sub: win ? 'CHECKERS CHAMPION · HIS ARMY LOSES TWO PIECES · +40 ENERGY' : result === 'draw' ? 'A DRAW ON DRAUGHTONIA · BACK TO CHESS' : 'HIS ARMY IS REINFORCED', duration: 1.6 },
      say(A, win ? 'shock' : 'smug', win ? ORBIT.checkersWin : result === 'draw' ? 'A draw? On my planet that means we both get a snack. No snack for you. Back to chess!' : ORBIT.checkersLoss, { bg: 'void', aura: A.color, duration: 3, chat: chatBurst('checkers', 5) }),
      { type: 'flash', color: A.color, duration: 0.3 },
      { type: 'board', mode: 'orbit', duration: 1.4, caption: 'Back to chess' },
    ],
  };
}

// ================================================================== wandering lore merchants

export function peddlerIntroCutscene(hero: Actor, p: Peddler, entityId?: string): CutsceneScript {
  const P: Actor = { name: p.name, portrait: p.spec, color: p.color };
  return {
    id: `peddler-${p.id}`,
    accent: p.color,
    shots: [
      ...(entityId ? [{ type: 'world', focus: entityId, move: 'orbit', duration: 2.8, text: `${p.name}, ${p.title}`, speaker: 'A WANDERING MERCHANT', color: p.color, transition: 'iris' } as Shot] : []),
      { type: 'silhouette', actor: a2(P, 'smirk'), text: p.name.toUpperCase(), sub: `${p.title} · Wandering Merchant`, duration: 2.4, transition: 'iris' },
      say(P, 'smile', p.intro, { bg: 'sparkle', aura: p.color, move: 'pull', duration: 3.6, particles: 'motes', tint: p.color }),
      talk(hero, 'shock', p.reply, 'left', P, 'smirk', 'tone'),
      say(P, 'smug', p.pitch, { bg: 'aura', aura: p.color, duration: 2.8, tint: p.color }),
      { type: 'flashback', text: p.lore, actor: a2(P, 'neutral'), duration: 4 },
    ],
  };
}

// ================================================================== the training ground: Ashes of the Academy

export function trainingIntroCutscene(hero: Actor): CutsceneScript {
  const P = passantA();
  return {
    id: 'training-intro',
    accent: PASSANT.color,
    shots: [
      { type: 'scene', bg: 'sunset', title: 'ASHES OF THE ACADEMY', caption: 'Once, every child of the Sixty-Four learned chess here. The Seven burned it down.', piece: 'p', pieceColor: 'w', duration: 3.4, particles: 'ash', tint: '#ffb347', transition: 'iris' },
      { type: 'flash', color: PASSANT.color, duration: 0.3 },
      say(P, 'smug', 'Holy hell, a student! Do not be alarmed. I am a ghost. A pawn ghost. The ghost of en passant, to be precise.', { bg: 'aura', aura: PASSANT.color, move: 'push', duration: 3.4, particles: 'motes', tint: PASSANT.color }),
      talk(hero, 'shock', 'A ghost pawn. Okay. Sure. Day one and I already need a therapist.', 'left', P, 'smug', 'tone'),
      talk(P, 'smile', 'I taught here, before the Seven outlawed me. If you want their thrones, you need lessons first. Short ones. I promise. Pawns are not known for long speeches.', 'right', hero, 'neutral', 'aura'),
      { type: 'title', text: 'TRAINING GROUND', sub: 'Six short lessons. Skip any time from the training panel.', color: PASSANT.color, bg: 'void', duration: 2.6 },
    ],
  };
}

/** Passant introduces a lesson. */
export function trainingStepCutscene(hero: Actor, n: number, title: string, line: string): CutsceneScript {
  const P = passantA();
  return {
    id: `training-${n}`,
    accent: PASSANT.color,
    shots: [
      { type: 'title', text: `LESSON ${n + 1}`, sub: title.toUpperCase(), color: PASSANT.color, bg: 'void', duration: 1.6, transition: 'wipe' },
      say(P, 'smile', line, { bg: 'aura', aura: PASSANT.color, duration: 3.2, tint: PASSANT.color }),
    ],
  };
}

export function wittyCameoCutscene(hero: Actor): CutsceneScript {
  const A = alienActor;
  const P = passantA();
  return {
    id: 'witty-cameo',
    accent: A.color,
    shots: [
      say(P, 'smile', 'For your bullet test, I have arranged a perfectly normal, perfectly human training part—', { bg: 'aura', aura: PASSANT.color, duration: 2.4 }),
      { type: 'flash', color: A.color, duration: 0.3 },
      { type: 'impact', text: '???', sub: 'A GREEN LIGHT FALLS FROM THE SKY', duration: 1.1 },
      { type: 'silhouette', actor: a2(A, 'smirk'), text: '???', sub: 'Visitor from the Ninth Dimension', duration: 2.2 },
      say(A, 'smug', 'Greetings! I am just a regular Earth chess coach. Very normal. Two eyes. Bullet game? One minute. Loser explains en passant to the winner.', { bg: 'void', aura: A.color, move: 'pull', duration: 3.6, particles: 'sparkles', tint: A.color, chat: chatBurst('alien', 6) }),
      talk(hero, 'shock', 'Is that... are you green?', 'left', A, 'smirk', 'tone'),
      talk(P, 'grit', 'That is NOT the training partner I booked.', 'right', A, 'smug', 'aura'),
      { type: 'clash', left: a2(hero, 'shout'), right: a2(A, 'shout'), text: '1+0', duration: 1.5 },
    ],
  };
}

export function wittyCameoOutroCutscene(hero: Actor, won: boolean): CutsceneScript {
  const A = alienActor;
  return {
    id: 'witty-cameo-out',
    accent: A.color,
    shots: [
      say(A, won ? 'shock' : 'smug', won ? 'You flagged... no, you BEAT me? Interesting. Very interesting. I will be watching you, streamer.' : 'Too slow, Earthling! But your potential is... noted. I will be watching you, streamer.', { bg: 'void', aura: A.color, duration: 3, chat: chatBurst(won ? 'win' : 'loss', 4) }),
      { type: 'scene', bg: 'storm', title: 'THE LIGHT VANISHES', caption: 'Somewhere above the clouds, something writes your name on a very long list.', duration: 2.6, particles: 'sparkles', tint: A.color, transition: 'iris' },
    ],
  };
}

export function thronesLessonCutscene(hero: Actor): CutsceneScript {
  const P = passantA();
  return {
    id: 'training-thrones',
    accent: PASSANT.color,
    shots: [
      { type: 'lineup', actors: BOSS_ORDER.map((id) => L2(id, 'smirk')), title: 'THE SEVEN', caption: 'Six legends hold six realms. The seventh, King Mugnus, rules from the Citadel.', duration: 3.6, particles: 'embers', transition: 'iris' },
      say(P, 'neutral', 'Each throne is sealed. Beat its two guards first: blitz, three minutes each.', { bg: 'aura', aura: PASSANT.color, duration: 3 }),
      say(P, 'grit', 'Then the legend. Three minutes plus two seconds a move, and three phases. At 70% and 40% of their army, they change the rules. Read the panel under their name. Always read the panel.', { bg: 'blood', aura: PASSANT.color, duration: 4.2, shake: 4 }),
      say(P, 'sad', 'When one falls, you choose: spare them and learn their technique, or absorb their power. Your choices shape how this ends.', { bg: 'tone', duration: 3.6 }),
      say(P, 'smile', 'Relics you find are listed on the left in every battle, with what they do. If something is helping you, you will see it. No translucent rectangles.', { bg: 'aura', aura: PASSANT.color, duration: 3.6 }),
      talk(hero, 'smirk', 'Guards, phases, choices, relics. Got it. Can I go fight a grandmaster now?', 'left', P, 'smile', 'gold'),
    ],
  };
}

export function graduationCutscene(hero: Actor): CutsceneScript {
  const P = passantA();
  return {
    id: 'training-graduation',
    accent: '#ffd166',
    shots: [
      { type: 'shout', text: '卒業', sub: 'TRAINING COMPLETE · +60 GOLD', actor: a2(hero, 'smile'), bg: 'gold', duration: 2, particles: 'sparkles', tint: '#ffd166' },
      say(P, 'smile', "You are ready. Well. Ready enough. The first throne is east, in the Shogun's realm. And if anyone tells you en passant is illegal...", { bg: 'sunset', aura: PASSANT.color, duration: 3.6, particles: 'petals' }),
      say(hero, 'smirk', '...I tell them to google it.', { bg: 'gold', duration: 2 }),
      { type: 'title', text: "THE OPENING MEADOW", sub: 'Your journey begins.', color: '#ffd166', bg: 'sunset', duration: 2.8, particles: 'petals', transition: 'iris' },
    ],
  };
}

// ================================================================== famous games (lore stones)

export function famousGameCutscene(hero: Actor, g: FamousGame): CutsceneScript {
  const P = passantA();
  return {
    id: `famous-${g.id}`,
    accent: '#e9c46a',
    shots: [
      { type: 'scene', bg: 'throne', title: g.title.toUpperCase(), caption: g.where, piece: g.piece, pieceColor: 'w', duration: 3, particles: 'motes', tint: '#e9c46a', transition: 'iris' },
      ...g.beats.map((b, i) => ({ type: 'flashback', text: b, piece: i === g.beats.length - 1 ? g.piece : undefined, duration: 3.4, transition: 'ink' }) as Shot),
      { type: 'title', text: g.move, sub: 'THE MOVE THEY STILL TALK ABOUT', color: '#ffd166', bg: 'throne', duration: 2.6, particles: 'sparkles', tint: '#ffd166', transition: 'flash' },
      say(P, 'smile', g.moral, { bg: 'sunset', aura: PASSANT.color, duration: 3, particles: 'petals' }),
      say(hero, 'smile', 'Chat, we are standing on history. Somebody clip this.', { bg: 'gold', duration: 2, chat: chatBurst('secret', 5) }),
    ],
  };
}

// ================================================================== the grand finale (100/100 trophies)

const REALM_OF: Record<string, [PanelBg, string]> = {
  nakamora: ['sakura', 'THE SAKURA ISLES'],
  tahl: ['forest', 'THE DARK FOREST OF RIGA'],
  fyscher: ['snowfield', 'FROSTFANG REACH'],
  kasparoth: ['lava', 'THE EMBER PEAKS'],
  karpoff: ['swamp', 'THE COILING MARSH'],
  anandar: ['dunes', 'THE SUNSCORCH DUNES'],
  mugnus: ['throne', 'THE SHATTERED CITADEL'],
};

/** Ten minutes: the whole of Chapter 1, replayed as a victory lap. */
export function grandFinaleCutscene(hero: Actor): CutsceneScript {
  const P = passantA();
  const W = alienActor;
  const shots: Shot[] = [];
  const add = (...x: Shot[]) => shots.push(...x);
  // ---- opening
  add(
    { type: 'flash', color: '#ffd166', duration: 0.4 },
    { type: 'title', text: 'ONE HUNDRED TROPHIES', sub: 'Every throne. Every secret. Every ending.', color: '#ffd166', bg: 'void', duration: 5, particles: 'sparkles', tint: '#ffd166' },
    { type: 'scene', bg: 'throne', title: 'THE SIXTY-FOUR REMEMBERS', caption: 'Let the board replay how one streamer took everything.', piece: 'k', pieceColor: 'w', duration: 6, particles: 'motes', tint: '#ffd166', transition: 'iris' },
    say(hero, 'smile', 'Chat... we did it. All of it. Let me show you how we got here.', { bg: 'gold', duration: 5, particles: 'sparkles', chat: chatBurst('boss_win', 8) }),
    // ---- the academy
    { type: 'scene', bg: 'sunset', title: 'ASHES OF THE ACADEMY', caption: 'Where a ghost pawn taught a streamer to fight.', piece: 'p', pieceColor: 'w', duration: 6, particles: 'ash', transition: 'iris' },
    say(P, 'smile', 'Six lessons. You fell asleep in two of them. You still passed. Barely.', { bg: 'aura', aura: PASSANT.color, duration: 5.5, particles: 'motes', tint: PASSANT.color }),
    { type: 'silhouette', actor: a2(W, 'smirk'), text: '???', sub: 'A "perfectly normal" training partner', duration: 4 },
  );
  // ---- seven thrones
  for (const id of BOSS_ORDER) {
    const L = LEGEND_BY_ID[id];
    const st = BOSS_STORY[id];
    const B = legendAct(id);
    const [bg, realm] = REALM_OF[id];
    const guards = GUARDS[id] ?? [];
    const line = st.intro.find((l) => l[0] === 'boss')?.[2] ?? L.lines.greet[0];
    add(
      { type: 'scene', bg, title: realm, caption: `${L.name}, ${L.title}`, duration: 6, particles: st.particles, tint: st.tint ?? L.color, transition: 'iris' },
      ...(guards.length ? [{ type: 'lineup', actors: guards.map((g) => ({ portrait: g.spec, name: g.name, color: L.color, expr: 'angry' as Expression })), title: 'THE THRONE GUARDS', caption: guards.map((g) => g.name).join(' · '), duration: 5.5, transition: 'wipe' } as Shot] : []),
      { type: 'silhouette', actor: a2(B, 'smirk'), text: L.name.toUpperCase(), sub: L.title, duration: 4.5 },
      say(B, 'smirk', line, { bg: st.bg, aura: L.color, move: 'pull', duration: 6, particles: st.particles, tint: st.tint ?? L.color }),
      { type: 'clash', left: a2(hero, 'shout'), right: a2(B, 'shout'), text: st.power, duration: 3 },
      { type: 'flashback', text: st.memory, actor: a2(B, 'sad'), duration: 7, transition: 'ink' },
      { type: 'slash', text: '決着', sub: `${L.name.toUpperCase()} DETHRONED`, duration: 3 },
      say(B, 'smile', id === 'mugnus' ? 'It suits you. Someone is always coming for the crown. I hope you are ready.' : st.epiSpared, { bg: st.bg, duration: 7, particles: st.particles, tint: st.tint ?? L.color }),
    );
  }
  // ---- the alien
  add(
    { type: 'scene', bg: 'storm', title: 'CLOSE ENCOUNTERS', caption: SIGHTINGS.map((x) => x.title).join(' · '), piece: 'n', pieceColor: 'w', duration: 6, particles: 'sparkles', tint: W.color, transition: 'iris' },
    { type: 'shout', text: 'THE ALIEN GAMBIT', sub: '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nf6 5.Ng5 6.Nxf7!?', actor: a2(W, 'shout'), bg: 'aura', duration: 5, particles: 'shards', tint: W.color },
    say(W, 'shock', 'Gambit protocol complete. Returning to normal rating. Why is the board so big?', { bg: 'void', aura: W.color, duration: 6, chat: chatBurst('alien_drop', 8) }),
    { type: 'scene', bg: 'storm', title: 'THE MOTHERSHIP', caption: 'Chess above the clouds.', piece: 'k', pieceColor: 'b', duration: 5.5, particles: 'sparkles', tint: W.color, transition: 'iris' },
    { type: 'silhouette', actor: a2(W, 'smirk'), text: 'THE VOICE FROM THE SKY', sub: 'Witty Alien was behind everything.', duration: 5.5 },
    say(W, 'smug', TWIST.alienReveal, { bg: 'void', aura: W.color, duration: 8, particles: 'motes', tint: W.color }),
    { type: 'scene', bg: 'sunset', title: 'PLANET DRAUGHTONIA', caption: 'Where a chess war briefly became a game of checkers.', duration: 6, particles: 'sparkles', tint: '#c77dff', transition: 'iris' },
    say(W, 'smile', ORBIT.redeemed, { bg: 'sky', aura: W.color, duration: 7, particles: 'sparkles', tint: W.color }),
  );
  // ---- the colosseum
  add(
    { type: 'lineup', actors: GLADIATORS.slice(0, 4).map((g) => ({ portrait: g.spec, name: g.name, color: '#ffd166', expr: 'smirk' as Expression })), title: 'THE COLOSSEUM', caption: GLADIATORS.slice(0, 4).map((g) => g.name).join(' · '), duration: 6, particles: 'sparkles', transition: 'wipe' },
    { type: 'lineup', actors: GLADIATORS.slice(4).map((g) => ({ portrait: g.spec, name: g.name, color: '#ffd166', expr: 'smirk' as Expression })), title: 'EIGHT GLADIATORS', caption: GLADIATORS.slice(4).map((g) => g.name).join(' · '), duration: 6, particles: 'sparkles', transition: 'wipe' },
    { type: 'shout', text: 'CHAMPION', sub: 'ARE YOU NOT ENTERTAINED', actor: a2(hero, 'shout'), bg: 'gold', duration: 4, particles: 'sparkles', tint: '#ffd166', chat: chatBurst('arena_win', 7) },
  );
  // ---- the merchants
  add({ type: 'lineup', actors: PEDDLERS.map((p) => ({ portrait: p.spec, name: p.name, color: p.color, expr: 'smile' as Expression })), title: 'LEGENDS OF THE LORE', caption: 'Five merchants. Questionable business practices.', duration: 6.5, particles: 'sparkles', transition: 'iris' });
  for (const p of PEDDLERS) add(say({ name: p.name, portrait: p.spec, color: p.color }, 'smile', p.greet[0], { bg: 'sparkle', aura: p.color, duration: 4.5, tint: p.color }));
  // ---- secrets
  add({ type: 'title', text: 'SECRETS OF THE SIXTY-FOUR', sub: 'Twelve tricks, traps and memes. You played every one.', color: '#ff70a6', bg: 'void', duration: 5, transition: 'flash' });
  for (const x of SECRETS) add({ type: 'shout', text: x.name.toUpperCase(), sub: x.what, bg: 'aura', duration: 3.6, particles: 'sparkles', tint: x.color });
  // ---- famous games
  add({ type: 'title', text: 'ECHOES OF IMMORTAL GAMES', sub: 'The stones remembered. So did you.', color: '#e9c46a', bg: 'throne', duration: 5, transition: 'ink' });
  for (const g of FAMOUS_GAMES) add({ type: 'flashback', text: `${g.title}. ${g.where}. ${g.move}. ${g.moral}`, piece: g.piece, duration: 6.5, transition: 'ink' });
  // ---- endings
  add({ type: 'title', text: 'SIX ENDINGS', sub: 'You saw them all.', color: '#9ad1ff', bg: 'void', duration: 4.5 });
  for (const e of ENDINGS) add({ type: 'title', text: e.title.toUpperCase(), sub: `${e.n}. ${e.subtitle}`, color: e.color, bg: e.path === 'devourer' ? 'blood' : 'throne', duration: 4.2, transition: 'wipe' });
  // ---- curtain call
  add(
    { type: 'lineup', actors: BOSS_ORDER.map((id) => L2(id, 'smile')), title: 'THE SEVEN', caption: 'Dethroned, every one.', duration: 7, particles: 'petals', transition: 'iris' },
    { type: 'lineup', actors: [a2(hero, 'smile'), a2(P, 'smile'), a2(W, 'smile')], title: 'THE PARTY', caption: 'A streamer, a ghost pawn and an alien walk into a chess war...', duration: 7, particles: 'sparkles', transition: 'iris' },
    say(P, 'smile', 'You brought en passant back from the dead. Holy hell, indeed. I will be at the shrine when you need me.', { bg: 'aura', aura: PASSANT.color, duration: 7, particles: 'motes', tint: PASSANT.color }),
    say(W, 'smile', 'One hundred trophies. On my planet that makes you a minor deity. I have prepared a shelf. For your trophies. Not your king. Probably.', { bg: 'sky', aura: W.color, duration: 8, particles: 'sparkles', tint: W.color }),
    say(hero, 'smile', 'Ladies and gentlemen, thank you for watching. Seven legends, one alien, one ghost pawn, and the longest stream of my life.', { bg: 'sunset', move: 'pull', duration: 8, particles: 'petals', chat: chatBurst('win', 9) }),
    { type: 'title', text: 'CHAPTER 1', sub: 'COMPLETE', color: '#ffd166', bg: 'gold', duration: 6, particles: 'sparkles', tint: '#ffd166', transition: 'flash' },
    { type: 'scene', bg: 'void', title: 'MEANWHILE...', caption: 'Far beyond the ninth dimension, a much larger saucer turns toward the Sixty-Four.', duration: 6, particles: 'motes', transition: 'iris' },
    { type: 'silhouette', actor: { portrait: ALIEN.spec, name: '???', color: '#9b5de5', expr: 'smirk' }, text: '???', sub: 'He plays the Bongcloud.', duration: 5 },
    { type: 'title', text: 'CHAPTER 2', sub: 'COMING SOON', color: '#9b5de5', bg: 'void', duration: 6, transition: 'flash' },
    { type: 'scene', bg: 'sunset', title: 'GAMB1T', caption: 'Open source on GitHub. Come help build Chapter 2.', duration: 7, particles: 'petals', transition: 'iris' },
  );
  // stretch to exactly ten minutes
  const timed = shots.filter((x) => (x as { duration?: number }).duration);
  const total = timed.reduce((a, x) => a + (x as { duration: number }).duration, 0);
  const k = 600 / total;
  for (const x of timed) (x as { duration: number }).duration = +((x as { duration: number }).duration * k).toFixed(2);
  return { id: 'grand-finale', accent: '#ffd166', shots };
}

// ================================================================== Chapter 2 sneak peek

/** A teaser for Chapter 2: the industrial age, the rifts, Stockfish steps forward, Mittens. */
export function chapter2TeaserCutscene(hero: Actor): CutsceneScript {
  const fish = PEDDLER_BY_ID.stockfish;
  const F: Actor = { name: fish.name, portrait: fish.spec, color: fish.color };
  const M: Actor = { name: MITTENS.name, portrait: MITTENS.spec, color: MITTENS.color };
  return {
    id: 'chapter2-teaser',
    accent: '#9b5de5',
    shots: [
      { type: 'title', text: 'CHAPTER 2', sub: 'THE RIFTING AGE · SNEAK PEEK', color: '#9b5de5', bg: 'void', duration: 3, transition: 'iris' },
      { type: 'scene', bg: 'dark', title: 'A NEW AGE', caption: 'With the Seven gone, the realm builds. Rails across the meadow. Smokestacks over the Citadel. The map is not the map you know.', piece: 'r', pieceColor: 'w', duration: 4.2, particles: 'ash', transition: 'iris' },
      { type: 'scene', bg: 'storm', title: 'THE RIFTS', caption: 'Then the board starts to tear. Squares vanish. Whole files fall into the dark, at random, without a sound.', piece: 'p', pieceColor: 'b', duration: 4, particles: 'shards', tint: '#9b5de5', transition: 'flash' },
      say(hero, 'shock', 'Chat... the e-file is gone. Like, GONE. Who deletes a file?', { bg: 'tone', duration: 2.6 }),
      { type: 'silhouette', actor: a2(F, 'neutral'), text: 'STOCKFISH', sub: 'No longer just a merchant', duration: 2.6, transition: 'iris' },
      say(F, 'neutral', 'I have calculated every rift, Gotham. Forty moves deep. They are not random. Something with a 1-Elo rating is making them, and it has never once been wrong about losing.', { bg: 'aura', aura: F.color, duration: 4.4, particles: 'motes', tint: F.color }),
      say(hero, 'shock', 'One Elo? That is not a threat, that is a free win.', { bg: 'tone', duration: 2.2 }),
      say(F, 'neutral', 'That is what the Seven said about you.', { bg: 'aura', aura: F.color, duration: 2.6 }),
      { type: 'silhouette', actor: a2(M, 'smug'), text: 'MITTENS', sub: '1 Elo · Chapter 2 villain', duration: 3, transition: 'flash' },
      say(M, 'smug', 'Meow.', { bg: 'void', aura: '#9b5de5', move: 'pull', duration: 2.4, particles: 'shards', tint: '#9b5de5' }),
      { type: 'title', text: 'CHAPTER 2', sub: 'COMING SOON', color: '#9b5de5', bg: 'void', duration: 3, transition: 'flash' },
    ],
  };
}

// ================================================================== special events

type EvSide = Actor & { story: [string, string, string]; winLine: string; lossLine: string; line: string; role: string; short: string };

/** World Championship 2026: each seat has its own road to Geneva, its own rival, and its own ending. */
export function eventIntroCutscene(hero: Actor, ev: { title: string; subtitle: string; when: string; where: string; facts: string[] }, me: EvSide, opp: EvSide, level: string): CutsceneScript {
  const first = me.short;
  const champ = me.role.startsWith('Defending');
  return {
    id: 'event-intro',
    accent: me.color,
    shots: [
      { type: 'title', text: 'SPECIAL EVENT', sub: ev.title.toUpperCase(), color: '#ffd166', bg: 'void', duration: 2.6, transition: 'iris' },
      { type: 'flashback', text: me.story[0], piece: 'p', duration: 3.8, transition: 'ink' },
      { type: 'flashback', text: me.story[1], piece: 'n', duration: 3.8, transition: 'ink' },
      { type: 'flashback', text: me.story[2], piece: 'k', duration: 3.8, transition: 'ink', particles: 'sparkles' },
      { type: 'scene', bg: 'throne', title: ev.where.toUpperCase(), caption: `${ev.when} · ${ev.facts.join(' · ')}`, piece: 'k', pieceColor: 'w', duration: 4, particles: 'sparkles', tint: '#ffd166', transition: 'iris' },
      say(hero, 'smile', champ
        ? `Welcome to Geneva. ${first} walks in as champion, and every single person in this hall wants to see if he can hold it. Pressure? This is ALL pressure.`
        : `Welcome to Geneva. ${first} has beaten everyone on the way here. One more man to go, and he happens to be the world champion. No big deal.`,
        { bg: 'gold', duration: 4.6, particles: 'sparkles', chat: chatBurst('win', 6) }),
      { type: 'lineup', actors: [a2(me, 'determined'), a2(opp, 'smirk')], title: ev.subtitle.toUpperCase(), caption: `You are ${me.name}. ${opp.short} plays at ${level} strength.`, duration: 3.6, transition: 'flash' },
      say(opp, 'smirk', opp.line, { bg: 'aura', aura: opp.color, duration: 3.4, particles: 'motes', tint: opp.color }),
      say(me, 'determined', me.line, { bg: 'aura', aura: me.color, duration: 3.4, particles: 'motes', tint: me.color }),
      say(hero, 'shout', 'Three games decide it, Armageddon if it is tied. Stakes: a Geneva board after Game 1, the winner\'s outfit for Gotham, and a Championship piece set at Master strength or above. LET\'S GO!', { bg: 'speed', move: 'push', shake: 8, duration: 3.8, chat: chatBurst('alien_gambit', 6) }),
    ],
  };
}

/** Before each game: the scorecard, where the match stands, and a word from both players. */
export function eventRoundCutscene(hero: Actor, me: EvSide, opp: EvSide, round: { game: string; title: string; blurb: string; armageddon?: boolean }, score: { me: number; opp: number; played: number }, myColor: 'w' | 'b'): CutsceneScript {
  const fmt = (n: number) => (n % 1 ? `${Math.floor(n) || ''}½` : `${n}`);
  const first = me.short;
  const rival = opp.short;
  const diff = score.me - score.opp;
  const gotham = round.armageddon
    ? `Tied! We are going to ARMAGEDDON. Three minutes each, and if it is drawn, Black is champion. I cannot watch. I am watching.`
    : score.played === 0
      ? `${round.title}. ${first} has ${myColor === 'w' ? 'White' : 'Black'}. Let us see the preparation.`
      : diff > 0
        ? `${first} leads. One more good game and the title is decided. ${rival} has to come out swinging.`
        : diff < 0
          ? `${first} is behind and running out of games. Win this or it is over. No pressure. Actually, ALL the pressure.`
          : `Level match! Everything is still on the table, and so are my fingernails.`;
  const meLine = round.armageddon ? 'Three minutes. No thinking, just chess.' : diff < 0 ? 'I have been behind before. I know what to do.' : diff > 0 ? 'Stay calm. Do not give him anything.' : 'Just play good moves. The rest follows.';
  const oppLine = round.armageddon ? 'Sudden death suits me.' : diff > 0 ? 'The match is not over until it is over.' : diff < 0 ? 'One more game and the trophy is mine.' : 'I prepared something special for today.';
  const shots: Shot[] = [{ type: 'title', text: round.game, sub: round.title.toUpperCase(), color: round.armageddon ? '#ff5d73' : '#ffd166', bg: round.armageddon ? 'blood' : 'void', duration: 2.4, transition: 'flash' }];
  if (score.played > 0) shots.push({ type: 'scene', bg: 'board', title: `${fmt(score.me)} – ${fmt(score.opp)}`, caption: `${first} vs ${rival} after ${score.played} game${score.played > 1 ? 's' : ''}`, piece: 'k', pieceColor: myColor, duration: 3, tint: me.color, transition: 'iris' });
  shots.push(
    { type: 'scene', bg: round.armageddon ? 'storm' : 'throne', title: round.title.toUpperCase(), caption: `${round.blurb} You play ${myColor === 'w' ? 'White' : 'Black'}.`, piece: round.armageddon ? 'q' : 'n', pieceColor: myColor, duration: 4, particles: 'motes', tint: '#ffd166', transition: 'iris' },
    say(hero, round.armageddon || diff < 0 ? 'shout' : 'smile', gotham, { bg: round.armageddon ? 'speed' : 'gold', duration: 4, chat: chatBurst(round.armageddon ? 'alien_gambit' : 'win', 5) }),
    say(opp, 'smirk', oppLine, { bg: 'aura', aura: opp.color, duration: 2.6, tint: opp.color }),
    say(me, 'determined', meLine, { bg: 'aura', aura: me.color, duration: 2.6, tint: me.color }),
  );
  return { id: 'event-round', accent: me.color, shots };
}

/** The result belongs to the player's seat: the trophy goes to whoever won, and the loser takes the walk. */
export function eventOutroCutscene(hero: Actor, me: EvSide, opp: EvSide, result: 'win' | 'loss' | 'draw'): CutsceneScript {
  const winner = result === 'loss' ? opp : me;
  const loser = result === 'loss' ? me : opp;
  const shots: Shot[] = [
    { type: 'title', text: result === 'win' ? 'WORLD CHAMPION' : result === 'draw' ? 'DRAW' : 'DEFEAT', sub: result === 'draw' ? 'THE MATCH GOES ON' : `${winner.name.toUpperCase()} TAKES THE TITLE`, color: result === 'win' ? '#ffd166' : result === 'draw' ? '#9ad1ff' : '#ff5d73', bg: result === 'win' ? 'gold' : 'void', duration: 2.6, particles: result === 'win' ? 'sparkles' : 'ash', transition: 'flash' },
  ];
  if (result === 'draw') {
    shots.push(
      say(me, 'determined', 'A draw. Fine. I will come back and finish this.', { bg: 'aura', aura: me.color, duration: 3.4 }),
      say(hero, 'smile', 'Half a point each and my heart rate is somewhere around 190. Run it back!', { bg: 'tone', duration: 3.6, chat: chatBurst('win', 6) }),
    );
  } else {
    shots.push(
      { type: 'scene', bg: 'gold', title: 'THE TROPHY', caption: `${winner.name} lifts it over his head in Geneva.`, piece: 'k', pieceColor: 'w', duration: 3.6, particles: 'sparkles', tint: winner.color, transition: 'iris' },
      say(winner, 'smile', winner.winLine, { bg: 'aura', aura: winner.color, duration: 3.6, particles: 'sparkles', tint: winner.color }),
      say(loser, 'sad', loser.lossLine, { bg: 'tone', duration: 3.4, particles: 'ash' }),
      say(hero, 'smile', result === 'win' ? `${me.short} is the champion of the world! Chat, clip it. Clip ALL of it.` : `${winner.short} takes it. Brutal. ${me.short} will have to regroup, and so will you. Try again.`, { bg: result === 'win' ? 'gold' : 'tone', duration: 3.8, chat: chatBurst(result === 'win' ? 'win' : 'death', 6) }),
    );
  }
  return { id: 'event-outro', accent: winner.color, shots };
}
