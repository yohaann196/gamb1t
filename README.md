[todo, fix readme]
# GAMB1T — Realm of Sixty-Four

A 3D medieval-fantasy grand-strategy game where **chess is war**.

* **Conquer with chess.** March your army onto an enemy castle and the battle is a real game of chess against a Stockfish-powered opponent. Win by checkmate to take the land.
* **Wounds matter.** Every army *is* a chess set of 16 named troops. Pieces captured in battle may be wounded — wounded troops are missing from your next starting position, so you fight at material odds until they heal. Lose a battle and you don't get the land, and your wounded pile up.
* **Puzzles train troops.** Drill an army and solve a tactic solved by that piece type: knights train on knight tactics, rooks on rook tactics… Veterans warn you of hanging pieces, Elites grant hint tokens, Legends grant a Rally (takeback).
* **Anime cutscenes.** Sacrifice a rook, deliver a smothered mate, capture en passant, meet a rival legend, find a relic — the game cuts to manga-style panels with speed lines, impact frames and shouting close-ups.
* **Play as a legend.** Twelve renamed icons of chess history — King Mugnus, Garri Kasparoth, Mikhail Tahl, Judit Polgara and more — each with a perk, a playing style and an opening book.
* **Explore.** Walk your hero through the 3D world to find ruins, shrines, wandering masters and seven sealed Crown vaults, each locked behind a famous study (Saavedra, Réti, Lucena, Philidor's Legacy, the Opera Game…).
* **Non-linear.** A condition-driven event system (envoys, betrayals, coalitions, duels of honour, rebellions, tournaments) and four victory paths: Domination, the Crown, Alliance and Legend.
* **Your rating is your XP.** Pick a starting rating from 400 to 2800; every battle and puzzle moves it, and the world scales with you.

## Run it

```bash
npm install
npm run dev
```

Open the printed URL. `npm run build` produces a static site in `dist/` that can be hosted anywhere.

## Controls

| World | |
|---|---|
| Click | select army / region |
| Click blue hex / red hex | march / attack |
| WASD, drag | pan · wheel: zoom · Q/E or right-drag: rotate |
| Tab | cycle armies · Enter: end turn |
| X | explore with your hero (WASD to walk, F to investigate, Esc to return) |

| Battle | |
|---|---|
| Click piece, then square | move |
| Right-drag / wheel | orbit / zoom the camera |
| Space / Enter / click | advance cutscenes · Esc: skip |

## Terrain rules

| Terrain | Rule |
|---|---|
| Plains | classical chess |
| Forest | Chess960, no castling |
| Mountain | defender gets an extra pawn on the third rank |
| Marsh | fog of war |
| Desert | no hints; the enemy plays weaker in the heat |
| Snow | both sides lose their a- and h-pawns |

## Architecture

Everything is generated in code — there are no model, texture or audio assets.

| Path | |
|---|---|
| `src/core` | game state, rules, turns, economy, battles, saves |
| `src/world` | hex math, procedural map & region generation |
| `src/ai` | strategic rival AI |
| `src/chess` | battle setup (odds, 960, terrain), Stockfish worker, humanised AI, move-moment detectors |
| `src/puzzles` | puzzle pool, sessions, famous studies |
| `src/narrative` | event engine |
| `src/cutscene` | procedural anime portraits (SVG) + canvas manga cutscene player and scripts |
| `src/render` | Three.js cel-shaded pipeline (ink outlines, bloom, grading), terrain, models, world & battle stages |
| `src/audio` | synthesised SFX and generative music |
| `src/ui` | React HUD and menus |

### Puzzles

`public/data/puzzles.json` is produced by a procedural miner (`scripts/puzzlegen`) that plays noisy Stockfish games, extracts positions where a blunder allows a unique forced win, tags themes (fork, pin, skewer, mate patterns, sacrifices…) and calibrates ratings. Generate more with:

```bash
npm run puzzles:generate   # 30 minutes of mining on one core
npm run puzzles:merge
```

## Tests

```bash
npm test
```

`npm run smoke` (with `npm run dev` running) drives the real game in a headless browser: new campaign, battle, puzzle and turns, failing on any page error.

Unit tests cover map determinism, battle setup legality (including heavy injuries and Chess960), cutscene move detectors, 120-turn AI campaign simulations, and a story-event fuzz test.

## License note

The chess engine is [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0). If you distribute builds, distribute them under GPL-compatible terms.
