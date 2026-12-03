import type { Chess } from 'chess.js';
import { BOARD_SKINS, PIECE_SKINS } from '../data/cosmetics';

/**
 * The "2D Board" mod: a flat, classic board drawn over the 3D arena. Clicks go
 * through the same handler as the 3D board, so all rules and HUD logic are shared.
 */
const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const FILES = 'abcdefgh';

export function Board2D(p: {
  chess: Chess;
  orientation: 'w' | 'b';
  selected: string | null;
  targets: { to: string; captured?: string }[];
  lastMove?: { from: string; to: string } | null;
  premove?: { from: string; to: string } | null;
  boardSkin?: string;
  pieceSkin?: string;
  onClick: (sq: string) => void;
}) {
  const skin = BOARD_SKINS[p.boardSkin ?? ''] ?? BOARD_SKINS['board-classic'];
  const ps = PIECE_SKINS[p.pieceSkin ?? ''] ?? PIECE_SKINS['pieces-classic'];
  const ranks = p.orientation === 'w' ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const files = p.orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const board = p.chess.board();
  const targetSet = new Map(p.targets.map((t) => [t.to, !!t.captured]));
  let check: string | null = null;
  if (p.chess.inCheck()) for (const row of board) for (const pc of row) if (pc && pc.type === 'k' && pc.color === p.chess.turn()) check = pc.square;
  return (
    <div className="board2d-wrap" onPointerDown={(e) => e.stopPropagation()}>
      <div className="board2d" style={{ borderColor: skin.frame }}>
        {ranks.map((r) =>
          files.map((f) => {
            const sq = `${FILES[f]}${r + 1}`;
            const pc = board[7 - r][f];
            const light = (r + f) % 2 === 1;
            const last = p.lastMove && (p.lastMove.from === sq || p.lastMove.to === sq);
            const pre = p.premove && (p.premove.from === sq || p.premove.to === sq);
            const tgt = targetSet.get(sq);
            return (
              <div
                key={sq}
                className={`sq2d ${p.selected === sq ? 'sel' : ''} ${last ? 'last' : ''} ${check === sq ? 'check' : ''} ${pre ? 'pre' : ''}`}
                style={{ background: light ? skin.light : skin.dark }}
                onClick={() => p.onClick(sq)}
              >
                {f === files[0] && <span className="coord r">{r + 1}</span>}
                {r === ranks[7] && <span className="coord f">{FILES[f]}</span>}
                {pc && (
                  <span
                    className="pc2d"
                    style={{
                      color: pc.color === 'w' ? ps.white : ps.black,
                      WebkitTextStroke: pc.color === 'w' ? '1.5px #1b1224' : '1.5px #f4efe6',
                    }}
                  >
                    {GLYPH[pc.type]}
                  </span>
                )}
                {tgt !== undefined && <span className={tgt ? 'cap2d' : 'dot2d'} />}
              </div>
            );
          }),
        )}
      </div>
    </div>
  );
}
