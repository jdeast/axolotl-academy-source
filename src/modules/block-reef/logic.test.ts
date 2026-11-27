import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../platform/rng';
import {
  N,
  PIECES,
  anyMoveLeft,
  canPlace,
  deal,
  emptyBoard,
  fitsAnywhere,
  fullLines,
  place,
  recordBest,
  score,
  snap,
  type Board,
  type Piece,
} from './logic';

const P = (id: string) => PIECES.find((p) => p.id === id)!;
const filled = (cells: number[]): Board => {
  const b = emptyBoard();
  for (const i of cells) b[i] = 1;
  return b;
};

describe('pieces', () => {
  it('every piece has a unique id, at least one cell, and fits on an empty board', () => {
    expect(new Set(PIECES.map((p) => p.id)).size).toBe(PIECES.length);
    for (const p of PIECES) {
      expect(p.cells.length).toBeGreaterThan(0);
      expect(fitsAnywhere(emptyBoard(), p)).toBe(true);
    }
  });
});

describe('placing', () => {
  it('checks bounds and overlap', () => {
    const b = filled([0]);
    expect(canPlace(b, P('two-h'), 0, 0)).toBe(false);
    expect(canPlace(b, P('two-h'), 0, 1)).toBe(true);
    expect(canPlace(b, P('two-h'), 0, N - 1)).toBe(false);
    expect(canPlace(b, P('two-v'), N - 1, 3)).toBe(false);
    expect(canPlace(b, P('dot'), -1, 0)).toBe(false);
  });

  it('places cells with the piece color and refuses a bad spot', () => {
    const r = place(emptyBoard(), P('square'), 2, 3);
    expect(r.board.filter((v) => v !== 0).length).toBe(4);
    expect(r.board[2 * N + 3]).toBe(P('square').color + 1);
    expect(() => place(r.board, P('dot'), 2, 3)).toThrow();
    expect(r.points).toBe(4);
  });

  it('clears a full row', () => {
    const b = filled(Array.from({ length: N - 1 }, (_, c) => 5 * N + c));
    const r = place(b, P('dot'), 5, N - 1);
    expect(r.lines).toBe(1);
    expect(r.cleared).toEqual(Array.from({ length: N }, (_, c) => 5 * N + c));
    expect(r.board.every((v) => v === 0)).toBe(true);
    expect(r.points).toBe(1 + 10);
  });

  it('clears a row and a column at once, sharing the crossing cell', () => {
    const row = Array.from({ length: N }, (_, c) => 2 * N + c).filter((i) => i !== 2 * N + 6);
    const col = Array.from({ length: N }, (_, r) => r * N + 6).filter((i) => i !== 2 * N + 6);
    const r = place(filled([...row, ...col]), P('dot'), 2, 6);
    expect(r.lines).toBe(2);
    expect(r.cleared.length).toBe(2 * N - 1);
    expect(r.points).toBe(score(1, 2));
    expect(score(1, 2)).toBe(41);
  });

  it('finds full lines', () => {
    expect(fullLines(filled(Array.from({ length: N }, (_, r) => r * N)))).toEqual({ rows: [], cols: [0] });
  });
});

describe('game over', () => {
  it('ends only when no tray piece fits anywhere', () => {
    // A checkerboard leaves only single holes.
    const b = filled(Array.from({ length: N * N }, (_, i) => i).filter((i) => (Math.floor(i / N) + (i % N)) % 2 === 0));
    expect(anyMoveLeft(b, [P('two-h'), P('square'), null])).toBe(false);
    expect(anyMoveLeft(b, [P('two-h'), P('dot'), null])).toBe(true);
    expect(anyMoveLeft(b, [null, null, null])).toBe(false);
  });
});

describe('dealing and scoring', () => {
  it('deals three known pieces, the same for a seed, small ones more often', () => {
    expect(deal(mulberry32(5))).toEqual(deal(mulberry32(5)));
    const rng = mulberry32(9);
    const counts = new Map<string, number>();
    for (let i = 0; i < 3000; i++) for (const p of deal(rng)) counts.set(p.id, (counts.get(p.id) ?? 0) + 1);
    expect([...counts.keys()].every((id) => PIECES.some((p) => p.id === id))).toBe(true);
    expect(counts.get('dot')!).toBeGreaterThan(counts.get('big-square')!);
  });

  it('snaps to the nearest cell and keeps the best score', () => {
    expect(snap(2.4, 3.6)).toEqual({ row: 4, col: 2 });
    expect(recordBest(40, 25)).toBe(40);
    expect(recordBest(40, 55)).toBe(55);
  });

  it('a whole random game ends and only ever places legal pieces', () => {
    const rng = mulberry32(3);
    let board = emptyBoard();
    let tray: (Piece | null)[] = deal(rng);
    let total = 0;
    for (let turn = 0; turn < 500 && anyMoveLeft(board, tray); turn++) {
      const i = tray.findIndex((p) => p && fitsAnywhere(board, p));
      const p = tray[i]!;
      let done = false;
      for (let r = 0; r < N && !done; r++)
        for (let c = 0; c < N && !done; c++)
          if (canPlace(board, p, r, c)) {
            const res = place(board, p, r, c);
            board = res.board;
            total += res.points;
            done = true;
          }
      tray[i] = null;
      if (tray.every((x) => x === null)) tray = deal(rng);
    }
    expect(total).toBeGreaterThan(0);
  });
});
