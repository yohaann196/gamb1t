export type HairStyle = 'spiky' | 'long' | 'short' | 'swept' | 'bob' | 'wild' | 'ponytail' | 'slick' | 'receding' | 'curly';
export type EyeShape = 'sharp' | 'round' | 'narrow' | 'tired' | 'fierce';
export type Accessory = 'crown' | 'glasses' | 'circlet' | 'scar' | 'hood' | 'tiara' | 'headband' | 'monocle' | 'none';

export interface PortraitSpec {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  eyes: string;
  eyeShape: EyeShape;
  accessory: Accessory;
  outfit: string;
  trim: string;
  age: 'young' | 'adult' | 'elder';
  facialHair?: 'beard' | 'moustache' | 'stubble' | 'goatee';
  /** feminine features (lashes, softer jaw) */
  fem?: boolean;
  /** non-human portraits: Passant (the spirit of en passant) and Witty Alien */
  kind?: 'spirit' | 'alien' | 'turk' | 'fish' | 'hippo' | 'cloud' | 'knook' | 'cat';
}

export type PerkId =
  | 'endgame'
  | 'initiative'
  | 'magician'
  | 'lone'
  | 'machine'
  | 'development'
  | 'siege'
  | 'blitz'
  | 'tiger'
  | 'boa'
  | 'dark'
  | 'jade';

export interface Legend {
  id: string;
  name: string;
  title: string;
  realm: string;
  color: string;
  portrait: PortraitSpec;
  perk: { id: PerkId; name: string; desc: string };
  /** 0 = turtle, 1 = berserker. Drives strategic AI and chess move choice. */
  aggression: number;
  /** Chess style used for humanised engine move selection. */
  style: 'sharp' | 'positional' | 'universal' | 'endgame' | 'speed';
  /** Opening lines in SAN, used when this legend plays White / Black. */
  bookWhite: string[];
  bookBlack: string[];
  bio: string;
  lines: {
    greet: string[];
    taunt: string[];
    win: string[];
    lose: string[];
    sacrifice: string[];
    ally: string[];
  };
}

export const LEGENDS: Legend[] = [
  {
    id: 'mugnus',
    name: 'King Mugnus',
    title: 'the Endgame Grinder',
    realm: 'Norvhal',
    color: '#3f7fd9',
    portrait: { skin: '#f3d6c0', hair: '#c8a36a', hairStyle: 'swept', eyes: '#4a7bb0', eyeShape: 'tired', accessory: 'crown', outfit: '#1d3557', trim: '#e9c46a', age: 'adult', facialHair: 'stubble' },
    perk: { id: 'endgame', name: 'Grind of the North', desc: 'Gain a hint token whenever a battle reaches the endgame. Wounded troops heal one turn faster.' },
    aggression: 0.55,
    style: 'endgame',
    bookWhite: ['e4 e5 Nf3 Nc6 Bb5', 'd4 Nf6 Bf4', 'c4 e5 g3', 'e4 c5 Nf3 d6 Bb5+'],
    bookBlack: ['e4 e5', 'd4 Nf6 c4 e6', 'e4 c5 Nf3 Nc6'],
    bio: 'Born where the fjords freeze over, Mugnus was crowned before his twenty-third winter. He does not need an advantage. He needs a position, a cup of something warm, and eight more hours.',
    lines: {
      greet: ["Every move you are about to make, I have already seen.", "You look nervous, commentator. You should be."],
      taunt: ["Explain THIS move to your viewers.", "Equal? For you, maybe. Not for me.", "I will squeeze this position until you cry on stream.", "Your chat is very quiet now.", "That is a thumbnail blunder.", "I do not even need to calculate this.", "Resign. Save us both the time."],
      win: ["Another long one. Another win. Another commentator.", "You held for fifty moves. Cute. Not enough."],
      lose: ['...I need a walk.', 'Fine. Rematch. Now.'],
      sacrifice: ['A gift? I accept everything.', "Hm. I don't need the rook. Take it."],
      ally: ['Our banners together. The north approves.'],
    },
  },
  {
    id: 'kasparoth',
    name: 'Garri Kasparoth',
    title: 'the Beast of Baku',
    realm: 'Bakuun',
    color: '#d1393b',
    portrait: { skin: '#e8c2a0', hair: '#2b2220', hairStyle: 'curly', eyes: '#5b3a1e', eyeShape: 'fierce', accessory: 'none', outfit: '#4a0e0e', trim: '#ffb703', age: 'adult', facialHair: 'stubble' },
    perk: { id: 'initiative', name: 'Iron Initiative', desc: 'Begin every attack with an extra hint token. Conquests yield 25% more gold.' },
    aggression: 0.85,
    style: 'sharp',
    bookWhite: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3', 'd4 Nf6 c4 g6 Nc3 d5', 'e4 e5 Nf3 Nc6 Bb5'],
    bookBlack: ['e4 c5 Nf3 d6', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6'],
    bio: 'The storm from the Caspian shore. Kasparoth plays as if the board owes him something, and he has come to collect, with interest.',
    lines: {
      greet: ["Sit. You will remember this humiliation forever.", "The initiative is already mine. So is your king."],
      taunt: ["Do you even know what you are doing?", "Burn! Everything burns!", "This is what a REAL attack looks like, streamer."],
      win: ["As expected. You were never a threat.", "Go home and make a video about how badly you lost."],
      lose: ['This... is not possible!', 'I demand a rematch under proper conditions!'],
      sacrifice: ['Material is a detail! The attack is everything!'],
      ally: ['Together we will crush them all.'],
    },
  },
  {
    id: 'tahl',
    name: 'Mikhail Tahl',
    title: 'the Magician of Riga',
    realm: 'Rigamarch',
    color: '#8e44ad',
    portrait: { skin: '#efd2bc', hair: '#1a1a1a', hairStyle: 'wild', eyes: '#3d2c5e', eyeShape: 'sharp', accessory: 'none', outfit: '#2d1b3d', trim: '#c77dff', age: 'young' },
    perk: { id: 'magician', name: 'Dark Forest', desc: 'Every sacrifice cutscene grants +12 morale. Once per battle, a captured piece may Rally (undo).' },
    aggression: 0.95,
    style: 'sharp',
    bookWhite: ['e4 e5 Nf3 Nc6 Bc4 Bc5 b4', 'e4 c5 Nf3 e6 d4 cxd4 Nxd4', 'e4 e5 f4'],
    bookBlack: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'd4 Nf6 c4 c5 d5 e6'],
    bio: 'They say he leads his armies into a dark forest where two plus two equals five, and only one way out exists. Only he knows it.',
    lines: {
      greet: ["Welcome to the dark forest. You will not leave.", "Ah, a new sacrifice! How lovely."],
      taunt: ["Two plus two is five, and you are zero.", "Lost already? I haven't even started.", "Every square here is a trap. Every single one."],
      win: ["Lost in the forest. Like all the others.", "Beautiful! Your defeat, I mean."],
      lose: ['Beautiful game. Truly. I lost beautifully.', 'Next time I sacrifice twice.'],
      sacrifice: ['Take it! Take everything!', 'There are two kinds of sacrifice: correct ones, and mine.'],
      ally: ['A friendship! Let us burn the board together.'],
    },
  },
  {
    id: 'fyscher',
    name: 'Bobby Fyscher',
    title: 'the Lone Prodigy',
    realm: 'Brooklynn Reach',
    color: '#2a9d8f',
    portrait: { skin: '#f2d0b5', hair: '#5a3a22', hairStyle: 'short', eyes: '#3f5e3a', eyeShape: 'narrow', accessory: 'none', outfit: '#264653', trim: '#e9edc9', age: 'young' },
    perk: { id: 'lone', name: 'One Against the World', desc: 'Armies move +1 hex. Puzzle training grants 25% more experience.' },
    aggression: 0.7,
    style: 'universal',
    bookWhite: ['e4 e5 Nf3 Nc6 Bb5 a6 Bxc6', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bc4', 'e4 e6 d4 d5 Nc3'],
    bookBlack: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'd4 Nf6 c4 g6'],
    bio: 'He beat the masters of a whole empire alone, then walked out into the snow and was never fully seen again. Now the Prodigy has returned, and he trusts no one.',
    lines: {
      greet: ["I like the moment when I break a man's ego. Yours will be easy.", "Don't talk. Just play. Badly, probably."],
      taunt: ["Amateur.", "You prepared? Ha. Not enough.", "I've seen this line a thousand times. You lose in all of them."],
      win: ["Chess is war. You were a casualty.", "Too easy. Go back to your camera."],
      lose: ['The conditions were wrong. The light was wrong.', '...'],
      sacrifice: ['I don\'t believe in psychology. I believe in good moves.'],
      ally: ['Fine. But I play my own games.'],
    },
  },
  {
    id: 'capablanqua',
    name: 'José Capablanqua',
    title: 'the Chess Machine',
    realm: 'Havanor',
    color: '#f4a261',
    portrait: { skin: '#e3b894', hair: '#1c1c1c', hairStyle: 'slick', eyes: '#3b2a1a', eyeShape: 'round', accessory: 'none', outfit: '#f1faee', trim: '#1d3557', age: 'adult', facialHair: 'moustache' },
    perk: { id: 'machine', name: 'Effortless Technique', desc: 'The first drill each turn costs no insight. Victories leave fewer wounded.' },
    aggression: 0.45,
    style: 'positional',
    bookWhite: ['d4 d5 c4 e6 Nc3 Nf6 Bg5', 'e4 e5 Nf3 Nc6 Bb5', 'd4 Nf6 Nf3 e6 Bg5'],
    bookBlack: ['e4 e5 Nf3 Nc6 Bb5 a6', 'd4 d5 c4 e6'],
    bio: 'A diplomat in a white suit who never seems to think and never seems to err. Merchants say he learned chess by watching once.',
    lines: {
      greet: ['You carry crown shards you did not earn. Hand them over, or I take them.', 'Sit. This will be short.'],
      taunt: ['You complicate. I simplify.', 'The endgame will decide. It always does.'],
      win: ['Clean. As it should be.', 'Lovely game. For me.'],
      lose: ['Ah. An oversight. It happens once a decade.'],
      sacrifice: ['Unnecessary, but elegant.'],
      ally: ['A gentleman\'s alliance, then.'],
    },
  },
  {
    id: 'morphey',
    name: 'Paul Morphey',
    title: 'the Pride and Sorrow',
    realm: 'Orlean Vale',
    color: '#e9c46a',
    portrait: { skin: '#f6dcc8', hair: '#3b2416', hairStyle: 'swept', eyes: '#2f4858', eyeShape: 'round', accessory: 'none', outfit: '#3d2b1f', trim: '#e9c46a', age: 'young' },
    perk: { id: 'development', name: 'The Opera Gambit', desc: 'All armies move +1 hex. In battle, your first move each game reveals the opponent\'s best reply.' },
    aggression: 0.65,
    style: 'sharp',
    bookWhite: ['e4 e5 Nf3 d6 d4 Bg4', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4', 'e4 e5 f4'],
    bookBlack: ['e4 e5 Nf3 Nc6', 'e4 e5 f4 d5'],
    bio: 'He conquered every court in the old world in a single season, then laid down his pieces forever. A sorrowful genius drawn back by the call of the sixty-four.',
    lines: {
      greet: ['A streamer. Playing at being a champion. Disgusting.', 'Develop, castle, attack. Then I bury you.'],
      taunt: ['Your pieces are still asleep.', 'Help your pieces so they can help you.'],
      win: ['The opera can continue now.', 'Development wins.'],
      lose: ['...A fluke. Play me again in a hundred years.'],
      sacrifice: ['The queen? Of course the queen.'],
      ally: ['With pleasure. The south will march with you.'],
    },
  },
  {
    id: 'polgara',
    name: 'Judit Polgara',
    title: 'Queen of the Siege',
    realm: 'Budar',
    color: '#e76f51',
    portrait: { skin: '#f5d5c5', hair: '#7a2e1d', hairStyle: 'long', eyes: '#4a3728', eyeShape: 'fierce', accessory: 'circlet', outfit: '#6a040f', trim: '#ffba08', age: 'adult', fem: true },
    perk: { id: 'siege', name: 'Relentless Siege', desc: 'Sieges strip enemy garrisons twice as fast. Attacking battles grant +5 morale.' },
    aggression: 0.8,
    style: 'sharp',
    bookWhite: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3', 'e4 e5 Nf3 Nc6 d4', 'e4 c5 Nf3 e6 d4'],
    bookBlack: ['e4 c5 Nf3 Nc6 d4 cxd4 Nxd4', 'd4 Nf6 c4 g6 Nc3 Bg7'],
    bio: 'Trained in a fortress-house of three sisters, she toppled every king who called her pieces "decorative". Her sieges do not end. They conclude.',
    lines: {
      greet: ['Kings fall like any other piece.', 'You brought an army? Cute.'],
      taunt: ['I see your king. Do you?', 'Your walls are paper.'],
      win: ['Another crown for the collection.', 'The siege concludes.'],
      lose: ['Well played. I will remember every move.'],
      sacrifice: ['Pieces are ammunition. Fire!'],
      ally: ['Fine. Let us besiege the world.'],
    },
  },
  {
    id: 'nakamora',
    name: 'Hikaro Nakamora',
    title: 'the Blitz Shogun',
    realm: 'Hikari Isles',
    color: '#00b4d8',
    portrait: { skin: '#f0d0b0', hair: '#121212', hairStyle: 'spiky', eyes: '#2b1d0e', eyeShape: 'sharp', accessory: 'headband', outfit: '#023e8a', trim: '#90e0ef', age: 'adult', facialHair: 'goatee' },
    perk: { id: 'blitz', name: 'Bullet Instinct', desc: 'Puzzles grant 50% more insight. Solving three puzzles in a row grants a hint token.' },
    aggression: 0.75,
    style: 'speed',
    bookWhite: ['e4 e5 Nf3 Nc6 Bc4', 'g3 d5 Bg2', 'e4 c5 Nf3 d6 Bb5+'],
    bookBlack: ['e4 g6 d4 Bg7', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6'],
    bio: 'The Shogun of a thousand blitz duels. His armies move before the opponent has finished thinking. "Chat," he says to no one, "this is winning."',
    lines: {
      greet: ["Chat, look at this guy. He thinks he can beat me.", "You have three minutes. I need thirty seconds."],
      taunt: ["Chat, he's lost. He doesn't know it yet.", "Premove, premove, premove. Easy.", "Bro is playing in slow motion."],
      win: ["Easy game, easy life. Ratio.", "GG. Actually, not even GG."],
      lose: ['Okay okay okay. That was... yeah.', 'Rematch. Bullet. Now.'],
      sacrifice: ['Pawn storm! Piece storm! Everything storm!'],
      ally: ['Teaming up? Sure, chat says yes.'],
    },
  },
  {
    id: 'anandar',
    name: 'Vishy Anandar',
    title: 'the Tiger of Madras',
    realm: 'Madrasha',
    color: '#ff9f1c',
    portrait: { skin: '#b9845e', hair: '#1e1e1e', hairStyle: 'short', eyes: '#2a1b0f', eyeShape: 'round', accessory: 'glasses', outfit: '#7f4f24', trim: '#ffd166', age: 'adult' },
    perk: { id: 'tiger', name: 'Lightning Tiger', desc: 'Capturing a region fully heals the conquering army. Regions yield +1 gold.' },
    aggression: 0.6,
    style: 'universal',
    bookWhite: ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O', 'd4 d5 c4 c6', 'e4 c5 Nf3 d6 d4'],
    bookBlack: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'd4 d5 c4 c6'],
    bio: 'The fastest mind of the southern kingdoms, gentle in court and ferocious on the board. Five crowns already rest in his treasury.',
    lines: {
      greet: ["Namaste. This will be over quickly. For you.", "A fine day for a game. Not for you, though."],
      taunt: ["Too slow, my friend. Far too slow.", "Lightning does not wait for you to understand it.", "I smiled at five champions before taking their crowns."],
      win: ["A good fight. For a few moves.", "Lightning strikes. You were standing in the way."],
      lose: ['Ah! Beautiful. I learn something every game.'],
      sacrifice: ['Speed over material!'],
      ally: ['Gladly, friend.'],
    },
  },
  {
    id: 'karpoff',
    name: 'Anatoly Karpoff',
    title: 'the Boa',
    realm: 'Zlatogor',
    color: '#588157',
    portrait: { skin: '#f1d6c2', hair: '#6b5b4b', hairStyle: 'receding', eyes: '#41525e', eyeShape: 'narrow', accessory: 'none', outfit: '#344e41', trim: '#a3b18a', age: 'adult' },
    perk: { id: 'boa', name: 'Constriction', desc: 'Enemy regions bordering yours lose a garrison piece every 3 turns. Your armies are injured less on defeat.' },
    aggression: 0.35,
    style: 'positional',
    bookWhite: ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1', 'd4 Nf6 c4 e6 Nf3 b6', 'c4 Nf6 Nc3'],
    bookBlack: ['e4 c6 d4 d5', 'd4 Nf6 c4 e6 Nf3 b6'],
    bio: 'He does not attack. He waits. Each turn the coils tighten a little more, until his opponents discover they can no longer breathe.',
    lines: {
      greet: ["Slowly. We have time. You do not have air.", "Hm. Let us see how long you breathe."],
      taunt: ["Each move, a little less air.", "You are already lost. You simply do not know it.", "Struggle. It only tightens the coil."],
      win: ["You stopped moving. They always do.", "Pressure. Always pressure. And then nothing."],
      lose: ['I made a small mistake. Only one.'],
      sacrifice: ['Sacrifices are for those who cannot squeeze.'],
      ally: ['An alliance is also a position. Good.'],
    },
  },
  {
    id: 'alekhin',
    name: 'Alexander Alekhin',
    title: 'the Dark Tsar',
    realm: 'Moskvar',
    color: '#6d6875',
    portrait: { skin: '#ecd4c4', hair: '#9a8b7a', hairStyle: 'slick', eyes: '#5d4e75', eyeShape: 'sharp', accessory: 'monocle', outfit: '#1b1b1e', trim: '#b5838d', age: 'elder' },
    perk: { id: 'dark', name: 'Storm in the Fortress', desc: 'When defending, the attacker starts without a knight. Night battles favor you.' },
    aggression: 0.7,
    style: 'sharp',
    bookWhite: ['d4 d5 c4 e6 Nc3 Nf6', 'e4 Nf6 e5 Nd5 d4 d6'],
    bookBlack: ['e4 Nf6', 'd4 d5 c4 e6'],
    bio: 'An exiled tsar of the board who drinks from cups of black wine and dreams of combinations twenty moves deep. His cat sits on his throne when he is away.',
    lines: {
      greet: ['Chess is not merely a game. It is art. And war.', 'Kneel, or play.'],
      taunt: ['I see the combination. You see nothing.', 'Your fortress has already fallen. Let me show you.'],
      win: ['As it was written.', 'Darkness takes the board.'],
      lose: ['Impossible... the wine was bad.'],
      sacrifice: ['Combination! Delicious!'],
      ally: ['For now, yes. For now.'],
    },
  },
  {
    id: 'yifang',
    name: 'Hou Yifang',
    title: 'the Jade Strategist',
    realm: 'Xinghua',
    color: '#2ec4b6',
    portrait: { skin: '#f4d9c6', hair: '#141414', hairStyle: 'bob', eyes: '#2b1a12', eyeShape: 'round', accessory: 'tiara', outfit: '#0b6e4f', trim: '#cbf3f0', age: 'young', fem: true },
    perk: { id: 'jade', name: 'Jade Diplomacy', desc: 'Relations improve twice as fast. Allied factions share their vision with you.' },
    aggression: 0.4,
    style: 'universal',
    bookWhite: ['e4 e5 Nf3 Nc6 Bb5', 'd4 Nf6 c4 e6 Nc3 Bb4', 'e4 c5 Nf3 Nc6 Bb5'],
    bookBlack: ['e4 e5 Nf3 Nc6', 'd4 Nf6 c4 e6'],
    bio: 'The youngest to ever wear the jade crown, and the one who chose to set it down to study the world. She wins her wars mostly before they start.',
    lines: {
      greet: ['You let a ghost pawn whisper in your ear. I will silence it.', 'Calm water drowns the loud ones first.'],
      taunt: ['Your plan is visible from the moon.', 'Calm water runs deep.'],
      win: ['Harmony restored.', 'Thank you for the lesson. For you.'],
      lose: ['I will reflect on this.'],
      sacrifice: ['Bold. Let us see if it is correct.'],
      ally: ['Friendship is the strongest opening.'],
    },
  },
];

export const LEGEND_BY_ID: Record<string, Legend> = Object.fromEntries(LEGENDS.map((l) => [l.id, l]));

export const RANK_NAMES = ['Recruit', 'Veteran', 'Elite', 'Legend'];
