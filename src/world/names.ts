import { Rng } from '../core/rng';

const PRE = ['Ash', 'Black', 'Bright', 'Cold', 'Crow', 'Dun', 'Elder', 'Fair', 'Frost', 'Gold', 'Grey', 'Hollow', 'Iron', 'King', 'Long', 'Mor', 'North', 'Oak', 'Raven', 'Red', 'Salt', 'Silver', 'Stone', 'Storm', 'Thorn', 'Wolf', 'Winter', 'Wyrm', 'Queen', 'Knight', 'Bishop', 'Castle', 'Rook', 'Pawn', 'Gambit', 'Fianchetto'];
const SUF = ['bridge', 'brook', 'by', 'crest', 'dale', 'fall', 'fell', 'field', 'ford', 'gate', 'guard', 'haven', 'helm', 'hold', 'holm', 'march', 'mere', 'moor', 'mouth', 'reach', 'rest', 'ridge', 'shire', 'stead', 'ton', 'vale', 'watch', 'wick', 'wood'];
const SYL = ['ar', 'bel', 'cas', 'dor', 'el', 'fen', 'gar', 'hal', 'is', 'jor', 'kel', 'lor', 'mar', 'nor', 'or', 'pel', 'quin', 'ros', 'sel', 'tar', 'ul', 'val', 'wen', 'yr', 'zan'];

export function regionName(rng: Rng, used: Set<string>): string {
  for (let i = 0; i < 50; i++) {
    let n: string;
    if (rng.chance(0.75)) {
      n = rng.pick(PRE) + rng.pick(SUF);
    } else {
      const s = rng.pick(SYL) + rng.pick(SYL) + (rng.chance(0.5) ? rng.pick(SYL) : '');
      n = s[0].toUpperCase() + s.slice(1);
    }
    if (!used.has(n)) {
      used.add(n);
      return n;
    }
  }
  return 'Region ' + used.size;
}

const FIRST = ['Aldric', 'Bertil', 'Cedric', 'Dagny', 'Edda', 'Faris', 'Greta', 'Hakon', 'Ilse', 'Jory', 'Kael', 'Lisbet', 'Magnar', 'Nell', 'Osric', 'Petra', 'Quill', 'Rowan', 'Sigrun', 'Tomas', 'Ulla', 'Viggo', 'Wren', 'Yorick', 'Zora'];
const EPITHET = ['the Patient', 'the Gambiteer', 'Two-Bishops', 'the Fianchetto', 'Pawnbreaker', 'the Stubborn', 'the Hedgehog', 'Half-Open', 'the Zugzwanger', 'of the Long Diagonal', 'the Berlin Wall', 'Knight-Rider', 'the Isolani', 'the Outpost', 'Castlekeeper'];

export function wardenName(rng: Rng): string {
  return `${rng.pick(FIRST)} ${rng.pick(EPITHET)}`;
}

const SOLDIER = ['Alf', 'Bram', 'Cora', 'Dirk', 'Elin', 'Finn', 'Gwen', 'Hugo', 'Ivy', 'Jan', 'Kit', 'Lars', 'Mila', 'Nils', 'Orla', 'Pim', 'Rhea', 'Sven', 'Tilde', 'Ulf', 'Vera', 'Wim'];
export function soldierName(rng: Rng): string {
  return rng.pick(SOLDIER);
}
