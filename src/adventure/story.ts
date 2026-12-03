import type { PieceType } from '../core/types';
import type { PortraitSpec } from '../data/legends';

/**
 * Story data: why the Seven must fall, the guards who protect each throne,
 * the gladiators of the Colosseum, and how the surviving legends react when
 * one of their own is dethroned.
 */

/** Why GothamChess fights. Shown in the prologue and the codex. */
export const MOTIVE = {
  crime: 'The Seven shattered the Crown, split the board between them, and banned the people from playing it.',
  ban: 'Every club was closed. Every street board was burned. Only the crowned may rank, and only the crowned may teach.',
  gotham: 'In Gotham they burned the last open academy, the one that taught anybody who walked in, with its students still arguing about the Caro-Kann.',
  vow: "They took the game from everyone. I'm taking it back. One throne at a time.",
};

// ------------------------------------------------------------------ guards

export interface Guard {
  id: string;
  boss: string;
  name: string;
  title: string;
  spec: PortraitSpec;
  armoured: boolean;
  /** when you walk up */
  intro: string;
  /** your answer */
  reply: string;
  /** when they lose */
  defeat: string;
  /** when they beat you */
  win: string;
  motif: PieceType;
}

const sp = (skin: string, hair: string, outfit: string, trim: string, extra: Partial<PortraitSpec> = {}): PortraitSpec =>
  ({ skin, hair, hairStyle: 'short', eyes: '#2b1d12', eyeShape: 'sharp', accessory: 'none', outfit, trim, age: 'adult', ...extra }) as PortraitSpec;

export const GUARDS: Record<string, [Guard, Guard]> = {
  nakamora: [
    {
      id: 'nakamora:0', boss: 'nakamora', name: 'Kaede the Premover', title: 'First Blade of the Shogun', armoured: true, motif: 'n',
      spec: sp('#f3d6c0', '#111111', '#023e8a', '#90e0ef', { fem: true, hairStyle: 'ponytail', eyeShape: 'fierce' }),
      intro: 'You walk like a twelve-hundred and you think like an eight-hundred. Turn around before I flag you in front of everyone.',
      reply: 'Funny. I had the exact same thought about you.',
      defeat: '...Lag. That was LAG.',
      win: 'Flagged. Next.',
    },
    {
      id: 'nakamora:1', boss: 'nakamora', name: 'Ronin Daigo', title: "The Shogun's Clock-Keeper", armoured: true, motif: 'b',
      spec: sp('#e8c2a0', '#2b2220', '#0b2545', '#8da9c4', { hairStyle: 'spiky', facialHair: 'goatee' }),
      intro: "The Shogun doesn't waste his clock on nobodies. That's what I'm for. Thirty seconds and you're back in the meadow.",
      reply: 'Thirty seconds is plenty. For me.',
      defeat: "Go, then. He'll eat you alive in bullet.",
      win: 'Back to the meadow, tourist.',
    },
  ],
  tahl: [
    {
      id: 'tahl:0', boss: 'tahl', name: 'Ilze of the Mist', title: 'Witch of the Dark Forest', armoured: false, motif: 'n',
      spec: sp('#efd2bc', '#3d2c5e', '#2d1b3d', '#c77dff', { fem: true, hairStyle: 'long' }),
      intro: 'Another tourist with a camera. The forest eats people like you, and it never even says thank you.',
      reply: "Then it's about to get very full.",
      defeat: 'The forest... let you through? Impossible.',
      win: 'The trees will keep you. Forever.',
    },
    {
      id: 'tahl:1', boss: 'tahl', name: 'Old Janis', title: 'Gravedigger of Riga', armoured: false, motif: 'p',
      spec: sp('#e3c4ae', '#9a8b7a', '#3b3044', '#a3b18a', { age: 'elder', facialHair: 'beard' }),
      intro: "I've buried a hundred challengers under these trees. Every one of them thought they'd found the path. I'll dig one more.",
      reply: "Save your shovel. You'll need it for yourself.",
      defeat: 'Hah! Then go. Dig your own grave in there.',
      win: 'One hundred and one.',
    },
  ],
  fyscher: [
    {
      id: 'fyscher:0', boss: 'fyscher', name: 'Sven Icewall', title: 'Sentinel of Frostfang', armoured: true, motif: 'r',
      spec: sp('#f2d0b5', '#c8a36a', '#264653', '#e9edc9', { facialHair: 'beard' }),
      intro: "Bobby doesn't see visitors. Bobby doesn't see ANYONE. Especially not a clown who makes thumbnails for a living.",
      reply: "He'll see me. Everyone does eventually.",
      defeat: 'Fine. Freeze up there with him.',
      win: 'Go home. The cold keeps what it kills.',
    },
    {
      id: 'fyscher:1', boss: 'fyscher', name: 'Marta Kold', title: 'Keeper of the Lone Road', armoured: false, motif: 'b',
      spec: sp('#f6dcc8', '#e9edc9', '#1d3557', '#a8dadc', { fem: true, hairStyle: 'bob' }),
      intro: 'He trusted no one, and he was right. The world is full of people who want to use him. You want views.',
      reply: 'I want the board back. He just happens to be sitting on it.',
      defeat: "...Don't hurt him. Please.",
      win: 'Nobody gets to him. Nobody.',
    },
  ],
  kasparoth: [
    {
      id: 'kasparoth:0', boss: 'kasparoth', name: 'Ashot the Anvil', title: 'Forgemaster of the Beast', armoured: true, motif: 'r',
      spec: sp('#d9a47e', '#1a1412', '#4a0e0e', '#ffb703', { hairStyle: 'wild', facialHair: 'beard' }),
      intro: 'The Beast burns challengers for warmth. You will last about a minute. Less, if you start talking.',
      reply: 'Then let me save my breath for him.',
      defeat: 'You... cracked the anvil. Nobody cracks the anvil.',
      win: 'Into the fire with the rest.',
    },
    {
      id: 'kasparoth:1', boss: 'kasparoth', name: 'Nune Cinder', title: 'Herald of the Initiative', armoured: false, motif: 'q',
      spec: sp('#e8c2a0', '#2b2220', '#6a040f', '#ff7b00', { fem: true, hairStyle: 'long', eyeShape: 'fierce' }),
      intro: 'Kneel. The Beast allows exactly one apology before he takes your king. I suggest you rehearse it.',
      reply: "I've rehearsed something. It isn't an apology.",
      defeat: 'He will make you pay for this. Personally.',
      win: 'Your apology is accepted. Your king is not.',
    },
  ],
  karpoff: [
    {
      id: 'karpoff:0', boss: 'karpoff', name: 'Grigor Moss', title: "The Coil's Patience", armoured: true, motif: 'b',
      spec: sp('#e0c8b0', '#4a3020', '#344e41', '#a3b18a', { facialHair: 'moustache' }),
      intro: 'Breathe while you still can, streamer. Down here, every move takes a little more of your air.',
      reply: "I've got plenty of air. I talk for a living.",
      defeat: 'Hm. You breathe... strangely well.',
      win: 'There. Now you are quiet.',
    },
    {
      id: 'karpoff:1', boss: 'karpoff', name: 'Vera Silt', title: 'Warden of the Drowned Road', armoured: false, motif: 'p',
      spec: sp('#f1d6c2', '#6b5b4b', '#1b4332', '#95d5b2', { fem: true, hairStyle: 'ponytail' }),
      intro: "Nobody leaves the marsh. They don't lose, exactly. They just... stop moving.",
      reply: "Then I'll keep moving.",
      defeat: 'The gate... is open. He will not be pleased.',
      win: 'Still. Like the others.',
    },
  ],
  anandar: [
    {
      id: 'anandar:0', boss: 'anandar', name: 'Ravi Sandstorm', title: 'Lightning Lancer', armoured: true, motif: 'q',
      spec: sp('#b9845e', '#1e1e1e', '#7f4f24', '#ffd166', { facialHair: 'stubble' }),
      intro: 'The Tiger is kind. I am not. Leave his dunes before I bury you in them.',
      reply: "He's kind? Then he won't mind me borrowing his throne.",
      defeat: 'Fast... too fast...',
      win: 'Sand in your mouth. Good.',
    },
    {
      id: 'anandar:1', boss: 'anandar', name: 'Meera Dunewind', title: 'Keeper of the Five Crowns', armoured: false, motif: 'b',
      spec: sp('#a8774f', '#121212', '#9c6644', '#ffe8d6', { fem: true, hairStyle: 'long' }),
      intro: "You want a sixth crown? You couldn't hold the first one. I've watched your games. You panic in the endgame.",
      reply: "Watch this one. I'll try not to panic.",
      defeat: '...You did not panic.',
      win: 'Panicked. As predicted.',
    },
  ],
  mugnus: [
    {
      id: 'mugnus:0', boss: 'mugnus', name: 'Sir Hammar the Unmoved', title: 'Shield of the King', armoured: true, motif: 'r',
      spec: sp('#f3d6c0', '#c8a36a', '#1d3557', '#e9c46a', { facialHair: 'beard' }),
      intro: "Six thrones, and you're still a content creator. The King watched your games and laughed. Out loud. He never laughs.",
      reply: "Then I'll give him something to watch.",
      defeat: '...The shield breaks. Go. He is waiting for you.',
      win: 'Unmoved. As always.',
    },
    {
      id: 'mugnus:1', boss: 'mugnus', name: 'Lady Elsebeth Frost', title: 'Sword of the Long Night', armoured: true, motif: 'q',
      spec: sp('#f6dcc8', '#e9edc9', '#14213d', '#9ad1ff', { fem: true, hairStyle: 'long', eyeShape: 'narrow' }),
      intro: "His Majesty has never lost a game he cared about. He does not care about you. That's the worst part.",
      reply: "He'll care in about forty moves.",
      defeat: 'Then go, and lose to him properly.',
      win: 'The long night continues.',
    },
  ],
};

export const GUARD_BY_ID: Record<string, Guard> = Object.fromEntries(Object.values(GUARDS).flatMap((g) => g.map((x) => [x.id, x])));

// ------------------------------------------------------------------ gladiators

export interface Gladiator {
  id: string;
  name: string;
  title: string;
  spec: PortraitSpec;
  intro: string;
  defeat: string;
  win: string;
  /** rating relative to the player */
  offset: number;
  reward: { gold: number; unlock?: string };
}

/** The Colosseum ladder: honourable mentions of the board, renamed. */
export const GLADIATORS: Gladiator[] = [
  {
    id: 'sow', name: 'Wesley Sow', title: 'The Quiet Blade', offset: -120, reward: { gold: 80, unlock: 'board-walnut' },
    spec: sp('#d9a47e', '#141414', '#2d3142', '#bfc0c0', { eyeShape: 'round', accessory: 'glasses' }),
    intro: "I don't trash talk. I just win. Then I go home. Let's get this over with.",
    defeat: 'Hm. Well played. I need to go home and think about that.',
    win: "Like I said. I'm going home now.",
  },
  {
    id: 'gyri', name: 'Anish Gyri', title: 'The Drawmaster', offset: -60, reward: { gold: 100, unlock: 'font-classic' },
    spec: sp('#b9845e', '#1e1e1e', '#3d405b', '#f2cc8f', { eyeShape: 'tired' }),
    intro: 'I could offer you a draw right now and save us both the embarrassment. No? Your funeral.',
    defeat: 'Fine, you won. On Twitter I will say it was a draw.',
    win: 'And people say I only draw.',
  },
  {
    id: 'aronyan', name: 'Levon Aronyan', title: 'The Armenian Artist', offset: 0, reward: { gold: 120, unlock: 'pieces-glass' },
    spec: sp('#e8c2a0', '#3b2416', '#5f0f40', '#fb8b24', { hairStyle: 'curly', facialHair: 'stubble' }),
    intro: 'Chess is jazz, my friend. You play scales. I play music. The crowd came to hear music.',
    defeat: 'Ha! A beautiful improvisation. I tip my hat.',
    win: 'You played the notes. I played the song.',
  },
  {
    id: 'nepomni', name: 'Ian Nepomni', title: 'The Speedstorm', offset: 40, reward: { gold: 140, unlock: 'board-marble' },
    spec: sp('#f2d0b5', '#9a3c1c', '#264653', '#e76f51', { hairStyle: 'wild', facialHair: 'beard' }),
    intro: 'Fast. I play fast. Try to keep up, or at least try to make it interesting.',
    defeat: '...Too fast. Even for me.',
    win: 'Was that it? Already?',
  },
  {
    id: 'ding', name: 'Ding Lirun', title: 'The Patient Dragon', offset: 80, reward: { gold: 160, unlock: 'board-dragon' },
    spec: sp('#f0d0b0', '#121212', '#7d1128', '#f6bd60', { eyeShape: 'tired' }),
    intro: 'I was champion once. They said I was finished. They were wrong. You will be wrong too.',
    defeat: 'You played well. I am... happy for you. Truly.',
    win: 'The dragon still breathes.',
  },
  {
    id: 'firouzan', name: 'Alireza Firouzan', title: 'The Wildfire', offset: 120, reward: { gold: 180, unlock: 'pieces-gold' },
    spec: sp('#e3b894', '#1a1412', '#1b1b1e', '#ff006e', { hairStyle: 'swept' }),
    intro: "I quit tournaments because they bored me. You're boring me already. Let's make this quick.",
    defeat: '...Okay. You are not boring.',
    win: 'Boring. Like I said.',
  },
  {
    id: 'caruanna', name: 'Fabiano Caruanna', title: 'The Calculator', offset: 160, reward: { gold: 220, unlock: 'board-jade' },
    spec: sp('#f1d6c2', '#4a3020', '#1d3557', '#a8dadc', { eyeShape: 'narrow' }),
    intro: "I've prepared thirty moves deep for every opening you've ever streamed. Including the bad ones. Especially the bad ones.",
    defeat: 'I calculated everything except that. Unacceptable.',
    win: 'Move thirty-one. As prepared.',
  },
  {
    id: 'gukesh', name: 'Gukesh Dommarajan', title: 'Champion of the Colosseum', offset: 220, reward: { gold: 400, unlock: 'outfit-champion' },
    spec: sp('#a8774f', '#121212', '#f4f1de', '#e07a5f', { hairStyle: 'short', eyeShape: 'round', age: 'young' }),
    intro: "I became world champion at eighteen. You've been making videos about me since I was twelve. Today you get a closer look.",
    defeat: 'Hm. Respect. You may keep the title... until tomorrow.',
    win: 'The Colosseum keeps its champion.',
  },
];

// ------------------------------------------------------------------ grudges

/** How a surviving legend reacts when another is dethroned. {x} = the fallen legend. */
interface Grudge {
  absorbed: string;
  spared: string;
  /** greeting when the hero finally arrives, {n} = how many thrones have fallen */
  arrival: string;
}

export const GRUDGES: Record<string, Grudge> = {
  nakamora: {
    absorbed: "Chat... {x} is GONE. Like, gone gone. Okay, that's not content anymore. That's a crime.",
    spared: "He beat {x} and then just LET him go? Ratio. Mercy is a blunder, chat.",
    arrival: "{n} thrones. You know what that makes you? A guy who's about to get flagged by the fastest player alive.",
  },
  tahl: {
    absorbed: "{x}... I played him on a thousand evenings. He laughed at my sacrifices. Now there is nobody to laugh. I will not forgive this.",
    spared: "He spared {x}? Interesting. A magician who shows mercy is either a saint or a fool. We shall see which.",
    arrival: "You took {n} thrones and left a trail of ruined legends. Come into the dark, then. I have a sacrifice prepared just for you.",
  },
  fyscher: {
    absorbed: "{x} is gone. Swallowed. I always said they'd come for us one by one. Nobody listened. Nobody EVER listens.",
    spared: "He let {x} live so the whole world could watch him be humiliated. That's worse. That's what they always wanted.",
    arrival: "{n} thrones. You're just like the rest of them. Using us. I'll make sure you never use anyone again.",
  },
  kasparoth: {
    absorbed: "{x}! Taken! By a STREAMER! Do you understand what this means? It means I will crush him so completely the board will remember the sound.",
    spared: "He spared {x}? He humiliates us and calls it mercy! I will show him no such insult. I will simply destroy him.",
    arrival: "{n} thrones, and every one of them has made me angrier. Sit. You will not leave this mountain as a challenger.",
  },
  karpoff: {
    absorbed: "{x} is gone. Hm. He made one mistake, I suppose. I do not make mistakes. I make you make them.",
    spared: "{x} still lives, defeated and ashamed. I would rather be absorbed. He will not give me that choice. I will not need it.",
    arrival: "{n} thrones. Very energetic. Now we will see how much energy you have left when there is no air.",
  },
  anandar: {
    absorbed: "{x}... I knew him for thirty years. I poured his tea. For the first time in my life, I want to win a game cruelly.",
    spared: "He spared {x}. Good. Then perhaps he is a sportsman after all. It will not save his king.",
    arrival: "You have taken {n} thrones and the light from {n} friends' eyes. Sit. Today the Tiger is not gentle.",
  },
  mugnus: {
    absorbed: "So {x} is gone. Pity. He was the only one who ever made me think for more than a minute.",
    spared: "{x} lost and lived. Embarrassing. I would have resigned the crown on the spot.",
    arrival: "All six. I watched every single game. You were lucky in four of them, and I am not going to be one of your lucky ones.",
  },
};

/** Special lines when old rivals fall. key: `${survivor}<${fallen}` */
export const RIVALRIES: Record<string, string> = {
  'karpoff<kasparoth': 'Garri... we fought for five months once. Five months, and neither of us broke. This child took him in one afternoon. I will not let that stand.',
  'kasparoth<karpoff': 'Tolya! My oldest enemy! Only I was allowed to beat him! ONLY ME!',
  'nakamora<mugnus': "Mugnus? Nah. Nah, chat, that's not real. That's not real.",
  'tahl<fyscher': 'Bobby... he never trusted anyone, and the one time he sat down to play, they took him. Poor, lonely boy.',
  'fyscher<tahl': "Tahl... the only one who ever played me for fun. They took the only one who played for fun.",
  'anandar<kasparoth': 'Garri and I fought for a crown once. I won. I never wished him gone. Never.',
  'kasparoth<anandar': 'Vishy... my most honourable enemy. Taken by a thief with a webcam.',
};

export function grudgeLine(survivor: string, fallen: string, choice: 'spared' | 'absorbed', fallenName: string) {
  const r = RIVALRIES[`${survivor}<${fallen}`];
  if (r && choice === 'absorbed') return r;
  return (GRUDGES[survivor]?.[choice] ?? '{x} has fallen.').replaceAll('{x}', fallenName);
}

// ------------------------------------------------------------------ Passant, the spirit of en passant

/** The reviver: the ghost of the rule the Seven outlawed. */
export const PASSANT = {
  name: 'Passant',
  title: 'Spirit of En Passant',
  color: '#2bd9ff',
  spec: { kind: 'spirit', skin: '#8ff3ff', hair: '#8ff3ff', hairStyle: 'short', eyes: '#2bd9ff', eyeShape: 'round', accessory: 'none', outfit: '#2bd9ff', trim: '#ffffff', age: 'young' } as PortraitSpec,
  firstDeath: [
    'Holy hell.',
    'You died. Google how to not die.',
    "Okay, okay, I'm dragging you back. New response just dropped: resurrection.",
  ],
  intro: "Name's Passant. The spirit of en passant. You know, the rule everyone thinks is fake? Yeah. The Seven made it fake. Literally. Outlawed it.",
  backstory: 'When the Seven split the Crown, they burned the rulebook and wrote their own. Castling: kept. Promotion: kept. En passant: "too confusing for peasants." Banned. And just like that, I became a myth.',
  heroReply: "So you're the reason my chat spams 'holy hell' every single game.",
  comeback: 'I AM the holy hell. Now go. Every throne you break gives me a little more of myself back.',
  deaths: [
    'Holy hell. Again?',
    "Actual zombie. That's you. You're the zombie.",
    "Call the exorcist. Wait, don't, I'm the one doing the reviving.",
    'You hung your king. Google en passant. Then google "how to defend".',
    'Back you go. That one cost you some gold, by the way. Spirits have fees.',
  ],
  /** said at the next shrine after a throne falls */
  thrones: {
    nakamora: "The Shogun is down! I can feel my e-file again. Do you know how long I've been stuck on one file?",
    tahl: "Tahl's forest is lifting. I remember now... he always loved me. The only legend who ever used me to sacrifice something.",
    fyscher: 'Fyscher is beaten. He knew every rule ever written, you know. Even me. Especially me. He just never trusted anyone enough to say so.',
    kasparoth: "The Beast is gone and I'm glowing. Like, actually glowing. Is that normal? Don't answer that.",
    karpoff: "Karpoff's coils are loose. I can move two squares again! And capture things that moved two squares! Wait, that's my whole job.",
    anandar: 'The Tiger fell. Five crowns in his treasury, and not one of them had my rule written in it. Now one does.',
  } as Record<string, string>,
  reveal: 'The Crown of Sixty-Four had sixty-four squares... and one secret. A sixty-fifth move, hidden inside every pawn. Me. The Seven sealed the Citadel with the one rule they banned. Only en passant can open it.',
  finaleMugnus: 'In my kingdom, en passant is ILLEGAL. It always was. It always will be.',
  finalePassant: 'NEW RESPONSE JUST DROPPED!',
  epilogue: 'En passant is legal again. Every child who learns chess still asks "wait, that\'s a rule?" And somewhere, a little ghost pawn laughs.',
};

// ------------------------------------------------------------------ Witty Alien

export const ALIEN = {
  name: 'Witty Alien',
  title: 'Visitor from the Ninth Dimension',
  color: '#7ddc6b',
  spec: { kind: 'alien', skin: '#7ddc6b', hair: '#7ddc6b', hairStyle: 'short', eyes: '#0b0b12', eyeShape: 'round', accessory: 'none', outfit: '#2b2d42', trim: '#7ddc6b', age: 'adult' } as PortraitSpec,
};

export interface Sighting {
  title: string;
  twist: string;
  intro: string;
  reply: string;
  win: string;
  loss: string;
}

/** Three close encounters, then the mothership. */
export const SIGHTINGS: Sighting[] = [
  {
    title: 'Close Encounter of the First Kind',
    twist: 'First contact: Witty plays White. And he has been studying the Caro-Kann.',
    intro: "Greetings, Earth streamer. I have studied your planet's chess. Mostly your thumbnails. Here are the rules: if I win, I take your rating. All of it. Back to my planet, in a jar.",
    reply: '...Witty? Is that you? Why are you green?',
    win: 'Fascinating. Your species is more dangerous than the simulations predicted. I must recalibrate. And recolour.',
    loss: 'Beep boop. That is alien for "too easy". Come back when your mouth is closed.',
  },
  {
    title: 'Close Encounter of the Second Kind',
    twist: 'Alien interference: your techniques are jammed for this game.',
    intro: 'On my planet we play on a nine-dimensional board. This little eight-by-eight? Adorable. I have jammed your techniques. Lose, and I jam your stream too. Forever.',
    reply: "Without them? I'm a guy who's been playing since he was a kid. Let's go.",
    win: 'Impressive. Even without your little tricks. I am beginning to like you, human.',
    loss: 'As predicted: without techniques, you are mostly hair and enthusiasm.',
  },
  {
    title: 'Close Encounter of the Third Kind',
    twist: 'Abduction: both of your knights were taken for study.',
    intro: 'I abducted your knights. For science. They will be returned. Probably. They seemed to enjoy being probed... for tactics.',
    reply: 'You took my KNIGHTS? Those are my favourite pieces!',
    win: 'You win again. Meet me in the sky, human. Bring your best opening. And a jacket. It is cold up there.',
    loss: 'Your knights say hi. They are very happy on my ship. They have a little hay bed.',
  },
];

export const MOTHERSHIP = {
  title: 'The Mothership',
  intro: 'This is it, Gotham. The mothership. If you win, I join your quest. If I win, I take your king to my planet as a souvenir. It will go on my shelf. Next to the other kings.',
  reply: "Other kings? ...How many kings do you have up there?",
  alienAnswer: 'Several. Do not ask questions you do not want answered.',
  win: "Okay. Okay. You are officially the strongest human I have ever met. Mostly because I have met three. Let's go dethrone some legends. I will provide air support. And commentary.",
  loss: 'Your king looks lovely on my shelf. Try again, I will return it. Eventually.',
};

/** Alien rule-bending phases for the mothership battle. */
export const MOTHERSHIP_PHASES = [
  { name: 'Tractor Beam', atMaterial: 0.7, effects: [{ kind: 'freeze', count: 2, turns: 3 }], line: 'Activating tractor beam! Two of your pieces are now... temporarily mine.', sky: 'night' },
  { name: 'Warp Drive', atMaterial: 0.4, effects: [{ kind: 'fury', moves: 1 }, { kind: 'drain', factor: 1.5 }], line: 'Warp drive engaged! I move faster than your light. And your clock.' },
] as const;
export const MOTHERSHIP_PHASE_ONE = { name: 'Abduction Protocol', desc: 'Weird but beatable. At 70% his tractor beam freezes two pieces; at 40% he warps (moves twice, your clock runs faster).' };

/** Things Witty Alien says while following you around. */
export const ALIEN_QUIPS: Record<string, string[]> = {
  realm: ['Ooh, new biome. My scanners say: vibes.', 'This place smells like a Sicilian Najdorf. Do not ask how I know.', 'Scanning... scanning... yes. Many trees. Very Earth.'],
  boss: ['Boss detected. Threat level: Grandmaster. Your threat level: content.', 'If you lose this one, I am beaming up and pretending I do not know you.'],
  guard: ['Two guards. Classic. Try not to hang your queen this time.', 'Guards! On my planet, guards are just very tall pawns.'],
  chest: ['Loot! Can I keep the box?', 'Is it treasure? Is it a relic? Is it a smaller box? I love Earth.'],
  death: ['I did not see that. I was looking at a cloud. A very interesting cloud.', 'Your ghost friend is very glowy. I would like to study him.'],
  win: ['W. That is what your chat says, yes? W.', 'Excellent. I am adding this to my documentary.'],
  idle: ['Did you know on my planet the knight moves in a straight line? Boring planet.', 'I have been to 400 planets and you are the only species that invented the Bongcloud. Respect.', 'Should I abduct a merchant? For discounts?'],
};

// ================================================================== the twist: Witty was behind everything

export const TWIST = {
  mugnusDying: 'You fool. You think we broke the Crown because we were greedy? A voice from the sky promised each of us the whole board. Green light. Always green light.',
  hero: 'Green light...? No. No no no. Chat, tell me it is not who I think it is.',
  alienArrive: 'Thank you, Gotham! Truly. Seven kings, seven shards, all gathered into one shiny Crown. I could never have collected them myself. I am terrible at chess.',
  alienReveal: 'I whispered to the Seven. I told each of them the others were plotting. They shattered the Crown fighting over it. And you, my favourite human, put it back together. For me.',
  shelf: 'It goes on the shelf. Next to the other kings. Every world I visit, I take its king. Yours will be my favourite.',
  heroBetrayed: 'Everything. The sightings. The mothership. The "air support." You were scouting me the whole time?!',
  alienFriend: 'I did enjoy the commentary. That part was real. Mostly. Okay, maybe fifty percent.',
  passant: 'I knew that light. It was there the night en passant was outlawed. He wrote the law, Gotham. Not the Seven. HIM.',
  vow: 'Then I am going up there. Seven legends, one alien. Let us finish the stream.',
};

export const AMBUSHES = [
  { intro: 'SURPRISE! Did you miss me? Do not answer, I can read your eval bar. Quick game. Very quick. I have a planet to run.', win: 'Ow. My pride. I will be back. With a better gambit. Probably the same gambit.', loss: 'And THAT is why they call me the Ninth Dimension\'s finest. Ciao, human!' },
  { intro: 'Beep boop, it is me again. I was in the neighbourhood. I am always in the neighbourhood. Play me.', win: 'Fine. FINE. You win this round. My saucer needs a polish anyway.', loss: 'Another human added to my documentary. Chapter title: "Too Slow."' },
  { intro: 'Ha! You thought I was gone? I was hiding in a cloud. That cloud. Okay, a different cloud. Let us play!', win: 'You are getting better. That is bad for me. Good for you. Mostly bad for me.', loss: 'Victory! I shall celebrate by doing a little hover. *hovers*' },
];

export const ORBIT = {
  intro: 'Welcome to orbit, Gotham. Look at my shelf. Kings from four hundred worlds. And today, a king from the Sixty-Four.',
  reply: 'You manipulated seven legends into a war, outlawed en passant, and made me your delivery boy. I am taking that Crown back.',
  alienAnswer: 'Then play me. Five phases. Everything I have learned from your planet... and some things I learned from mine.',
  win: 'I... lost. To a human. In orbit. Fine. Take the Crown. Take the kings. I will tell the other planets you are not to be messed with.',
  loss: 'Your king looks wonderful on the shelf. Right between a squid king and a king who was mostly a rock. Try again, Gotham.',
  checkersIntro: 'PHASE THREE! On my home planet, we do not play your silly "chess". We play the superior game. Welcome to Planet Draughtonia. We play... CHECKERS.',
  checkersHero: 'Checkers?! Witty, I have played chess for twenty years. I have played checkers for twenty minutes!',
  checkersWin: 'You beat me at CHECKERS? On my own planet?! I am going back to chess. Chess is safer.',
  checkersLoss: 'King me! King me! I am the king! Back to chess, human. My army has been... reinforced.',
  redeemed: 'You know... the commentary really was real. All of it. Maybe I do not need a shelf. Maybe I need a co-streamer.',
  caged: 'You are putting ME in MY OWN saucer? On autopilot? To the far side of the moon? ...Okay, that is actually very fair.',
};

/** The true final boss: Witty Alien in orbit. Phase I is the Alien Gambit itself. */
export const ORBIT_PHASE_ONE = { name: 'The Alien Gambit', desc: 'He plays White and 1.e4. Answer with the Caro-Kann and he will sacrifice a knight on f7.' };
export const ORBIT_PHASES = [
  { name: 'Tractor Beam', atMaterial: 0.8, effects: [{ kind: 'freeze', count: 2, turns: 3 }], line: 'Tractor beam! Your two best pieces are now floating. Gently. Uselessly.', sky: 'night' },
  { name: 'Planet of Checkers', atMaterial: 0.6, effects: [], line: 'Hold on to your king. We are going on a little trip.' },
  { name: 'Warp Drive', atMaterial: 0.4, effects: [{ kind: 'fury', moves: 1 }, { kind: 'drain', factor: 1.5 }], line: 'Warp drive! I move faster than light. Your clock moves faster than you.' },
  { name: 'Shelf of Kings', atMaterial: 0.2, effects: [{ kind: 'restore', count: 2 }, { kind: 'steal', seconds: 20 }], line: 'Kings of four hundred worlds, lend me your armies!' },
] as const;
