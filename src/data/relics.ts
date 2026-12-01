export interface RelicEffect {
  /** extra hint tokens per battle */
  hints?: number;
  /** extra healing per turn */
  heal?: number;
  gold?: number;
  insight?: number;
  morale?: number;
  moraleOnSac?: number;
  /** once per battle: reveal opponent's best threat */
  seeThreat?: number;
  /** rally (undo after losing a piece) charges per battle */
  rally?: number;
  move?: number;
  /** multiplicative xp bonus, 0.25 = +25% */
  xp?: number;
  /** attacked garrisons lose this many extra pieces before battle */
  garrisonWeaken?: number;
  /** fraction of injuries avoided on defeat */
  injuryResist?: number;
  vision?: number;
  /** puzzle retries */
  retry?: number;
  evalBar?: number;
  /** rating points subtracted from enemy engine strength */
  enemyHandicap?: number;
  endgameHint?: number;
}

export interface Relic {
  id: string;
  name: string;
  lore: string;
  effect: RelicEffect;
  effectText: string;
  crown?: boolean;
  /** famous study used as the vault puzzle for crown relics */
  study?: string;
  color: string;
  icon: 'glass' | 'knight' | 'heart' | 'crown' | 'book' | 'clock' | 'rook' | 'pawn' | 'bishop' | 'queen' | 'gem' | 'scroll' | 'board' | 'king' | 'eye' | 'cup';
}

export const RELICS: Relic[] = [
  // --- Crown relics: collect all seven for the Grandmaster's Crown victory.
  { id: 'crown_saavedra', crown: true, study: 'saavedra', name: 'The Saavedra Rook', icon: 'rook', color: '#ffd166', lore: 'A rook carved by a priest who saw that sometimes less is more. It hums when promoted.', effect: { hints: 1, xp: 0.1 }, effectText: '+1 hint token per battle, +10% training XP' },
  { id: 'crown_reti', crown: true, study: 'reti', name: 'Réti\'s Impossible Compass', icon: 'clock', color: '#ffd166', lore: 'Its needle chases two goals at once and somehow reaches both.', effect: { move: 1, heal: 1 }, effectText: '+1 army movement, +1 healing per turn' },
  { id: 'crown_lucena', crown: true, study: 'lucena', name: 'The Lucena Bridge Stone', icon: 'gem', color: '#ffd166', lore: 'A keystone from the bridge that has carried a thousand rooks to promotion.', effect: { endgameHint: 1, gold: 2 }, effectText: 'Endgames grant a hint; +2 gold per turn' },
  { id: 'crown_philidor', crown: true, study: 'philidor', name: 'Philidor\'s Legacy', icon: 'knight', color: '#ffd166', lore: '"Pawns are the soul of chess." The knight that whispered it still smothers kings.', effect: { garrisonWeaken: 1 }, effectText: 'Enemy garrisons you attack lose a piece' },
  { id: 'crown_opera', crown: true, study: 'opera', name: 'The Opera Box Key', icon: 'eye', color: '#ffd166', lore: 'Opens the private box where a duke and a count once lost to a young man in seventeen moves.', effect: { seeThreat: 1, morale: 5 }, effectText: 'Reveal the enemy threat once per battle; +5 morale per turn' },
  { id: 'crown_legal', crown: true, study: 'legal', name: 'Légal\'s Gilded Trap', icon: 'queen', color: '#ffd166', lore: 'A queen offered on a silver plate. Those who bite are mated.', effect: { enemyHandicap: 60, moraleOnSac: 6 }, effectText: 'Enemies play 60 rating weaker; sacrifices give +6 morale' },
  { id: 'crown_riddle', crown: true, study: 'riddle', name: 'The Grandmaster\'s Riddle', icon: 'crown', color: '#ffd166', lore: 'The last shard. Its puzzle was set by whoever forged the Crown, and it has never been solved twice.', effect: { rally: 1, insight: 2 }, effectText: '+1 Rally per battle, +2 insight per turn' },

  // --- Legend relics
  { id: 'opera_glass', name: 'Morphey\'s Opera Glass', icon: 'glass', color: '#e9c46a', lore: 'Through its lens the enemy\'s intentions appear in gold leaf.', effect: { seeThreat: 1 }, effectText: 'Reveal the enemy\'s best threat once per battle' },
  { id: 'burning_knight', name: 'Tahl\'s Burning Knight', icon: 'knight', color: '#c77dff', lore: 'It is always on fire. It has never burned anything except opponents\' certainty.', effect: { moraleOnSac: 10 }, effectText: 'Sacrifices grant +10 morale' },
  { id: 'clockwork_heart', name: 'Capablanqua\'s Clockwork Heart', icon: 'heart', color: '#f1faee', lore: 'Ticks at exactly the tempo of a perfect endgame.', effect: { endgameHint: 1 }, effectText: 'Reaching an endgame grants a hint token' },
  { id: 'iron_pawn', name: 'Steinitz\'s Iron Pawn', icon: 'pawn', color: '#adb5bd', lore: 'The first champion\'s pawn. It never moves backward, and never forgets.', effect: { injuryResist: 0.3 }, effectText: '30% fewer wounded after a defeat' },
  { id: 'laskers_cup', name: 'Laskar\'s Philosopher Cup', icon: 'cup', color: '#d4a373', lore: 'Drink, and see the human behind every move.', effect: { enemyHandicap: 80 }, effectText: 'Enemies play 80 rating weaker' },
  { id: 'botvinnik_notes', name: 'Botvinnar\'s Notebooks', icon: 'book', color: '#6c757d', lore: 'Seven hundred pages of preparation, cross-referenced and annotated in red.', effect: { xp: 0.25 }, effectText: '+25% training XP' },
  { id: 'nimzo_scroll', name: 'Nimzowitsch\'s Blockade Scroll', icon: 'scroll', color: '#bc6c25', lore: '"My System." The scroll is sealed with a knight standing on a blockading square.', effect: { injuryResist: 0.2, heal: 1 }, effectText: '20% fewer wounded on defeat, +1 healing' },
  { id: 'polgar_circlet', name: 'Polgara\'s Siege Circlet', icon: 'crown', color: '#e76f51', lore: 'Worn by the youngest sister on the day she toppled the oldest king.', effect: { garrisonWeaken: 1 }, effectText: 'Enemy garrisons you attack lose a piece' },
  { id: 'fischer_clock', name: 'Fyscher\'s Increment Clock', icon: 'clock', color: '#2a9d8f', lore: 'Every move you make, it gives you a moment back.', effect: { retry: 1 }, effectText: 'One retry on every puzzle' },
  { id: 'tiger_fang', name: 'Fang of the Madras Tiger', icon: 'gem', color: '#ff9f1c', lore: 'Light as lightning, sharp as a novelty on move 25.', effect: { move: 1 }, effectText: '+1 army movement' },
  { id: 'boa_coil', name: 'Karpoff\'s Boa Coil', icon: 'scroll', color: '#588157', lore: 'A green silk cord. Squeeze slowly.', effect: { garrisonWeaken: 1, morale: 2 }, effectText: 'Enemy garrisons lose a piece; +2 morale per turn' },
  { id: 'dark_wine', name: 'Alekhin\'s Black Wine', icon: 'cup', color: '#6d6875', lore: 'Combinations bloom in the mind of whoever drinks it. Headaches follow.', effect: { hints: 1, morale: -2 }, effectText: '+1 hint per battle, -2 morale per turn' },
  { id: 'jade_seal', name: 'The Jade Seal', icon: 'gem', color: '#2ec4b6', lore: 'Stamped on every treaty in Xinghua for a thousand years.', effect: { insight: 2, morale: 2 }, effectText: '+2 insight and +2 morale per turn' },
  { id: 'evergreen_leaf', name: 'The Evergreen Leaf', icon: 'gem', color: '#52b788', lore: 'Plucked from a game that never stops being beautiful.', effect: { moraleOnSac: 6, hints: 1 }, effectText: 'Sacrifices +6 morale, +1 hint per battle' },
  { id: 'immortal_bishop', name: 'The Immortal Bishop', icon: 'bishop', color: '#f8f9fa', lore: 'Both rooks and the queen were given up so this bishop could deliver mate.', effect: { rally: 1 }, effectText: '+1 Rally per battle' },
  { id: 'deep_blue_shard', name: 'Shard of the Blue Golem', icon: 'gem', color: '#4361ee', lore: 'A fragment of the iron thinker that once defeated the Beast of Baku.', effect: { evalBar: 1 }, effectText: 'Show the evaluation bar in battles' },
  { id: 'cartographer_board', name: 'The Cartographer\'s Board', icon: 'board', color: '#a98467', lore: 'Its squares are a map. The map is accurate.', effect: { vision: 1 }, effectText: 'Reveal the entire map' },
  { id: 'gambit_coin', name: 'The Gambit Coin', icon: 'gem', color: '#ffb703', lore: 'Always lands on "accept".', effect: { gold: 4 }, effectText: '+4 gold per turn' },
  { id: 'zugzwang_hourglass', name: 'Zugzwang Hourglass', icon: 'clock', color: '#8d99ae', lore: 'Whoever must turn it loses.', effect: { enemyHandicap: 50, insight: 1 }, effectText: 'Enemies 50 rating weaker; +1 insight' },
  { id: 'fianchetto_banner', name: 'Banner of the Long Diagonal', icon: 'bishop', color: '#3a86ff', lore: 'Flown above the fortress of g2 since the old days.', effect: { morale: 4 }, effectText: '+4 morale per turn' },
  { id: 'en_passant_ring', name: 'The Ring of En Passant', icon: 'gem', color: '#ff006e', lore: 'Holy hell. It actually exists.', effect: { insight: 3 }, effectText: '+3 insight per turn' },
  { id: 'kings_gambit_horn', name: 'Horn of the King\'s Gambit', icon: 'king', color: '#d00000', lore: 'Sounded once, in a romantic age, before everyone charged.', effect: { hints: 1, move: 1 }, effectText: '+1 hint per battle, +1 movement' },
  { id: 'sicilian_dagger', name: 'The Sicilian Dagger', icon: 'knight', color: '#9d0208', lore: 'Asymmetry, sharpened.', effect: { enemyHandicap: 40, moraleOnSac: 4 }, effectText: 'Enemies 40 weaker; sacrifices +4 morale' },
  { id: 'berlin_wall_brick', name: 'Brick of the Berlin Wall', icon: 'rook', color: '#9a8c98', lore: 'Nobody has ever broken through. Nobody.', effect: { injuryResist: 0.4 }, effectText: '40% fewer wounded on defeat' },
];

export const RELIC_BY_ID: Record<string, Relic> = Object.fromEntries(RELICS.map((r) => [r.id, r]));

export function relicEffects(ids: string[]): Required<RelicEffect> {
  const out: Required<RelicEffect> = {
    hints: 0, heal: 0, gold: 0, insight: 0, morale: 0, moraleOnSac: 0, seeThreat: 0, rally: 0, move: 0,
    xp: 0, garrisonWeaken: 0, injuryResist: 0, vision: 0, retry: 0, evalBar: 0, enemyHandicap: 0, endgameHint: 0,
  };
  for (const id of ids) {
    const r = RELIC_BY_ID[id];
    if (!r) continue;
    for (const [k, v] of Object.entries(r.effect)) (out as any)[k] += v;
  }
  out.injuryResist = Math.min(0.8, out.injuryResist);
  return out;
}
