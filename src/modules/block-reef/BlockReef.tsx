import { useEffect, useRef, useState } from 'react';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import {
  BEST_KEY,
  N,
  anyMoveLeft,
  canPlace,
  deal,
  emptyBoard,
  place,
  recordBest,
  snap,
  type Board,
  type Piece,
} from './logic';
import './block-reef.css';

// Block Reef: drag a piece from the tray onto the reef. Full rows and columns wash away.
// The dragged piece floats above the finger so the child can see where it goes.

const LIFT_CELLS = 1.6;

interface Drag {
  index: number;
  x: number;
  y: number;
}

const size = (p: Piece) => ({
  w: Math.max(...p.cells.map(([, x]) => x)) + 1,
  h: Math.max(...p.cells.map(([y]) => y)) + 1,
});

export default function BlockReef({ ctx }: ModuleProps) {
  const rng = useRef(mulberry32(Date.now()));
  const boardRef = useRef<HTMLDivElement>(null);
  const [board, setBoard] = useState<Board>(emptyBoard);
  const [tray, setTray] = useState<(Piece | null)[]>(() => deal(rng.current));
  const [points, setPoints] = useState(0);
  const [best, setBest] = useState(0);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [flash, setFlash] = useState<number[]>([]);
  const colors = ctx.skin.gameColors;
  const over = !anyMoveLeft(board, tray);

  useEffect(() => {
    let live = true;
    void ctx.store.get<number>(BEST_KEY, 0).then((b) => live && setBest(b));
    return () => {
      live = false;
    };
  }, [ctx.store]);

  useEffect(() => {
    if (!over) return;
    ctx.audio.play('done');
    if (points > best) {
      setBest(points);
      void ctx.store.set(BEST_KEY, recordBest(best, points));
    }
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Where the dragged piece would land, or null. */
  const target = (() => {
    if (!drag || !boardRef.current) return null;
    const piece = tray[drag.index];
    if (!piece) return null;
    const r = boardRef.current.getBoundingClientRect();
    const cell = r.width / N;
    const { w, h } = size(piece);
    const left = drag.x - (w * cell) / 2;
    const top = drag.y - h * cell - LIFT_CELLS * cell;
    const s = snap((left - r.left) / cell, (top - r.top) / cell);
    return canPlace(board, piece, s.row, s.col) ? { piece, ...s, cell } : null;
  })();

  const previewCells = new Set(target ? target.piece.cells.map(([dy, dx]) => (target.row + dy) * N + target.col + dx) : []);

  const start = (e: React.PointerEvent, index: number) => {
    if (!tray[index] || over) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setDrag({ index, x: e.clientX, y: e.clientY });
    ctx.audio.play('tap');
  };

  const moveTo = (e: React.PointerEvent) => {
    if (drag) setDrag({ ...drag, x: e.clientX, y: e.clientY });
  };

  const drop = () => {
    if (!drag) return;
    const t = target;
    const index = drag.index;
    setDrag(null);
    if (!t) return;
    const res = place(board, t.piece, t.row, t.col);
    setBoard(res.board);
    setPoints((p) => p + res.points);
    const nextTray = tray.map((p, i) => (i === index ? null : p));
    setTray(nextTray.every((p) => p === null) ? deal(rng.current) : nextTray);
    ctx.audio.play(res.lines ? 'correct' : 'pop');
    if (res.cleared.length) {
      setFlash(res.cleared);
      setTimeout(() => setFlash([]), 280);
    }
  };

  const restart = () => {
    setBoard(emptyBoard());
    setTray(deal(rng.current));
    setPoints(0);
  };

  const dragPiece = drag ? tray[drag.index] : null;
  const cellPx = boardRef.current ? boardRef.current.getBoundingClientRect().width / N : 40;

  return (
    <main className="screen center br">
      <header className="bar">
        <button className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
        <span className="pill" aria-label={`${points} points`}>
          ⭐ {points}
        </span>
        <span className="pill" aria-label={`Best: ${best}`}>
          🏆 {best}
        </span>
      </header>

      <div ref={boardRef} className="br-board" aria-label="Reef board">
        {board.map((v, i) => (
          <div
            key={i}
            className={`br-cell${flash.includes(i) ? ' flash' : ''}${previewCells.has(i) ? ' preview' : ''}`}
            style={{
              background: v ? colors[(v - 1) % colors.length] : previewCells.has(i) && target ? colors[target.piece.color % colors.length] : undefined,
            }}
          />
        ))}
      </div>

      {over ? (
        <div className="br-over">
          <p>{points >= best && points > 0 ? '🏆' : '🌊'} {points}</p>
          <button className="pill big" onClick={restart}>
            🔁 Again
          </button>
        </div>
      ) : (
        <div className="br-tray">
          {tray.map((p, i) => (
            <div
              key={i}
              className={`br-slot${drag?.index === i ? ' lifting' : ''}`}
              onPointerDown={(e) => start(e, i)}
              onPointerMove={moveTo}
              onPointerUp={drop}
              onPointerCancel={() => setDrag(null)}
              role="button"
              aria-label={p ? `Piece with ${p.cells.length} blocks` : 'Used'}
            >
              {p && <PieceView piece={p} cell={22} color={colors[p.color % colors.length]} />}
            </div>
          ))}
        </div>
      )}

      {drag && dragPiece && (
        <div
          className="br-float"
          style={{
            left: drag.x - (size(dragPiece).w * cellPx) / 2,
            top: drag.y - size(dragPiece).h * cellPx - LIFT_CELLS * cellPx,
          }}
        >
          <PieceView piece={dragPiece} cell={cellPx} color={colors[dragPiece.color % colors.length]} />
        </div>
      )}
    </main>
  );
}

function PieceView({ piece, cell, color }: { piece: Piece; cell: number; color: string }) {
  const { w, h } = size(piece);
  return (
    <div className="br-piece" style={{ width: w * cell, height: h * cell }}>
      {piece.cells.map(([y, x]) => (
        <span key={`${y}-${x}`} style={{ left: x * cell, top: y * cell, width: cell - 2, height: cell - 2, background: color }} />
      ))}
    </div>
  );
}
