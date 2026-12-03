export interface RelicEffect {
  /** free Oracle's Eye uses per battle */
  hints?: number;
  /** free Threat Sight uses per battle */
  seeThreat?: number;
  /** free Rally (takeback) uses per battle */
  rally?: number;
  /** start every battle with this much extra Energy */
  energyStart?: number;
  /** extra Energy for every sacrifice */
  energyOnSac?: number;
  /** fraction more Energy from every source (0.2 = +20%) */
  energyBoost?: number;
  /** fraction of wounds avoided after battles */
  /** extra tries on every puzzle */
  retry?: number;
  /** show the evaluation bar in battles */
  evalBar?: number;
  /** rating points subtracted from enemy engine strength */
  enemyHandicap?: number;
  /** extra seconds on your clock in timed games */
  timeBonus?: number;
  /** extra increment (seconds) for you */
  incBonus?: number;
  /** fraction more gold from victories and chests */
  goldBonus?: number;
  /** extra maximum health */
  maxHp?: number;
  /** free Oracle uses when a battle reaches an endgame */
  endgameHint?: number;
  /** fraction more troop experience */
  xp?: number;
  /** ROOK RAGE: Energy gained (and one extra move) the first time you lose a rook in a battle */
  rookRage?: number;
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
  { id: 'crown_saavedra', crown: true, study: 'saavedra', name: 'The Saavedra Rook', icon: 'rook', color: '#ffd166', lore: 'A rook carved by a priest who saw that sometimes less is more. It hums when promoted.', effect: { hints: 1, xp: 0.15 }, effectText: "+1 free Oracle's Eye per battle · troops learn 15% faster" },
  { id: 'crown_reti', crown: true, study: 'reti', name: 'Réti\'s Impossible Compass', icon: 'clock', color: '#ffd166', lore: 'Its needle chases two goals at once and somehow reaches both.', effect: { timeBonus: 20, incBonus: 1 }, effectText: '+20s on your clock and +1s increment in every timed game' },
  { id: 'crown_lucena', crown: true, study: 'lucena', name: 'The Lucena Bridge Stone', icon: 'gem', color: '#ffd166', lore: 'A keystone from the bridge that has carried a thousand rooks to promotion.', effect: { endgameHint: 2, maxHp: 15 }, effectText: "Reaching an endgame grants 2 free Oracle's Eyes · +15 max health" },
  { id: 'crown_philidor', crown: true, study: 'philidor', name: 'Philidor\'s Legacy', icon: 'knight', color: '#ffd166', lore: '"Pawns are the soul of chess." The knight that whispered it still smothers kings.', effect: { energyStart: 20, energyBoost: 0.1 }, effectText: 'Start every battle with +20 Energy · +10% Energy' },
  { id: 'crown_opera', crown: true, study: 'opera', name: 'The Opera Box Key', icon: 'eye', color: '#ffd166', lore: 'Opens the private box where a duke and a count once lost to a young man in seventeen moves.', effect: { seeThreat: 1, energyStart: 10 }, effectText: '1 free Threat Sight per battle · +10 starting Energy' },
  { id: 'crown_legal', crown: true, study: 'legal', name: 'Légal\'s Gilded Trap', icon: 'queen', color: '#ffd166', lore: 'A queen offered on a silver plate. Those who bite are mated.', effect: { enemyHandicap: 60, energyOnSac: 10 }, effectText: 'Enemies play 60 rating weaker · sacrifices give +10 Energy' },
  { id: 'crown_riddle', crown: true, study: 'riddle', name: 'The Grandmaster\'s Riddle', icon: 'crown', color: '#ffd166', lore: 'The last shard. Its puzzle was set by whoever forged the Crown, and it has never been solved twice.', effect: { rally: 1, goldBonus: 0.2 }, effectText: '1 free Rally per battle · +20% gold' },

  // --- Gotham's own: every journey starts with it
  { id: 'gotham_rook', name: 'The Rook Is Gone', icon: 'rook', color: '#ff4d6d', lore: "Gotham's signature. He has lost more rooks on stream than anyone alive, and somehow it always makes him stronger.", effect: { rookRage: 50 }, effectText: 'ROOK RAGE: the first time you lose a rook each battle, gain +50 Energy and move twice' },

  // --- Legend relics
  { id: 'opera_glass', name: 'Morphey\'s Opera Glass', icon: 'glass', color: '#e9c46a', lore: 'Through its lens the enemy\'s intentions appear in gold leaf.', effect: { seeThreat: 1 }, effectText: '1 free Threat Sight per battle' },
  { id: 'burning_knight', name: 'Tahl\'s Burning Knight', icon: 'knight', color: '#c77dff', lore: 'It is always on fire. It has never burned anything except opponents\' certainty.', effect: { energyOnSac: 15 }, effectText: 'Sacrifices give +15 extra Energy' },
  { id: 'clockwork_heart', name: 'Capablanqua\'s Clockwork Heart', icon: 'heart', color: '#f1faee', lore: 'Ticks at exactly the tempo of a perfect endgame.', effect: { endgameHint: 1, incBonus: 1 }, effectText: "Endgames grant a free Oracle's Eye · +1s increment" },
  { id: 'iron_pawn', name: 'Steinitz\'s Iron Pawn', icon: 'pawn', color: '#adb5bd', lore: 'The first champion\'s pawn. It never moves backward, and never forgets.', effect: { energyStart: 10 }, effectText: '+10 Energy at the start of every battle' },
  { id: 'laskers_cup', name: 'Laskar\'s Philosopher Cup', icon: 'cup', color: '#d4a373', lore: 'Drink, and see the human behind every move.', effect: { enemyHandicap: 80 }, effectText: 'Enemies play 80 rating weaker' },
  { id: 'botvinnik_notes', name: 'Botvinnar\'s Notebooks', icon: 'book', color: '#6c757d', lore: 'Seven hundred pages of preparation, cross-referenced and annotated in red.', effect: { xp: 0.3 }, effectText: 'Troops learn 30% faster' },
  { id: 'nimzo_scroll', name: 'Nimzowitsch\'s Blockade Scroll', icon: 'scroll', color: '#bc6c25', lore: '"My System." The scroll is sealed with a knight standing on a blockading square.', effect: { energyStart: 5, maxHp: 10 }, effectText: '+5 starting Energy · +10 max health' },
  { id: 'polgar_circlet', name: 'Polgara\'s Siege Circlet', icon: 'crown', color: '#e76f51', lore: 'Worn by the youngest sister on the day she toppled the oldest king.', effect: { energyBoost: 0.2 }, effectText: '+20% Energy from every source' },
  { id: 'fischer_clock', name: 'Fyscher\'s Increment Clock', icon: 'clock', color: '#2a9d8f', lore: 'Every move you make, it gives you a moment back.', effect: { timeBonus: 15, retry: 1 }, effectText: '+15s in timed games · one retry on every puzzle' },
  { id: 'tiger_fang', name: 'Fang of the Madras Tiger', icon: 'gem', color: '#ff9f1c', lore: 'Light as lightning, sharp as a novelty on move 25.', effect: { timeBonus: 30 }, effectText: '+30s on your clock in every timed game' },
  { id: 'boa_coil', name: 'Karpoff\'s Boa Coil', icon: 'scroll', color: '#588157', lore: 'A green silk cord. Squeeze slowly.', effect: { maxHp: 20 }, effectText: '+20 max health' },
  { id: 'dark_wine', name: 'Alekhin\'s Black Wine', icon: 'cup', color: '#6d6875', lore: 'Combinations bloom in the mind of whoever drinks it. Headaches follow.', effect: { hints: 1, enemyHandicap: -30 }, effectText: "+1 free Oracle's Eye per battle, but enemies play 30 rating stronger" },
  { id: 'jade_seal', name: 'The Jade Seal', icon: 'gem', color: '#2ec4b6', lore: 'Stamped on every treaty in Xinghua for a thousand years.', effect: { goldBonus: 0.25, energyStart: 10 }, effectText: '+25% gold · +10 starting Energy' },
  { id: 'evergreen_leaf', name: 'The Evergreen Leaf', icon: 'gem', color: '#52b788', lore: 'Plucked from a game that never stops being beautiful.', effect: { energyOnSac: 8, hints: 1 }, effectText: "Sacrifices +8 Energy · +1 free Oracle's Eye per battle" },
  { id: 'immortal_bishop', name: 'The Immortal Bishop', icon: 'bishop', color: '#f8f9fa', lore: 'Both rooks and the queen were given up so this bishop could deliver mate.', effect: { rally: 1 }, effectText: '1 free Rally (takeback) per battle' },
  { id: 'deep_blue_shard', name: 'Shard of the Blue Golem', icon: 'gem', color: '#4361ee', lore: 'A fragment of the iron thinker that once defeated the Beast of Baku.', effect: { evalBar: 1 }, effectText: 'Shows the evaluation bar in battles' },
  { id: 'cartographer_board', name: 'The Cartographer\'s Board', icon: 'board', color: '#a98467', lore: 'Its squares are a map. The map is accurate.', effect: { retry: 1, goldBonus: 0.1 }, effectText: 'One retry on every puzzle · +10% gold' },
  { id: 'gambit_coin', name: 'The Gambit Coin', icon: 'gem', color: '#ffb703', lore: 'Always lands on "accept".', effect: { goldBonus: 0.35 }, effectText: '+35% gold from victories and chests' },
  { id: 'zugzwang_hourglass', name: 'Zugzwang Hourglass', icon: 'clock', color: '#8d99ae', lore: 'Whoever must turn it loses.', effect: { enemyHandicap: 50, timeBonus: 10 }, effectText: 'Enemies 50 rating weaker · +10s in timed games' },
  { id: 'fianchetto_banner', name: 'Banner of the Long Diagonal', icon: 'bishop', color: '#3a86ff', lore: 'Flown above the fortress of g2 since the old days.', effect: { energyStart: 15, maxHp: 10 }, effectText: '+15 starting Energy · +10 max health' },
  { id: 'en_passant_ring', name: 'The Ring of En Passant', icon: 'gem', color: '#ff006e', lore: 'Holy hell. It actually exists.', effect: { energyBoost: 0.15, seeThreat: 1 }, effectText: 'Holy hell: +15% Energy and 1 free Threat Sight' },
  { id: 'kings_gambit_horn', name: 'Horn of the King\'s Gambit', icon: 'king', color: '#d00000', lore: 'Sounded once, in a romantic age, before everyone charged.', effect: { hints: 1, energyOnSac: 5 }, effectText: "+1 free Oracle's Eye · sacrifices +5 Energy" },
  { id: 'sicilian_dagger', name: 'The Sicilian Dagger', icon: 'knight', color: '#9d0208', lore: 'Asymmetry, sharpened.', effect: { enemyHandicap: 40, energyOnSac: 6 }, effectText: 'Enemies 40 rating weaker · sacrifices +6 Energy' },
  { id: 'berlin_wall_brick', name: 'Brick of the Berlin Wall', icon: 'rook', color: '#9a8c98', lore: 'Nobody has ever broken through. Nobody.', effect: { timeBonus: 20, maxHp: 5 }, effectText: '+20s on timed games · +5 max health' },
];

export const RELIC_BY_ID: Record<string, Relic> = Object.fromEntries(RELICS.map((r) => [r.id, r]));

export function relicEffects(ids: string[]): Required<RelicEffect> {
  const out: Required<RelicEffect> = {
    hints: 0, seeThreat: 0, rally: 0, energyStart: 0, energyOnSac: 0, energyBoost: 0, retry: 0, evalBar: 0,
    enemyHandicap: 0, timeBonus: 0, incBonus: 0, goldBonus: 0, maxHp: 0, endgameHint: 0, xp: 0, rookRage: 0,
  };
  for (const id of ids) {
    const r = RELIC_BY_ID[id];
    if (!r) continue;
    for (const [k, v] of Object.entries(r.effect)) (out as any)[k] += v;
  }
  return out;
}
