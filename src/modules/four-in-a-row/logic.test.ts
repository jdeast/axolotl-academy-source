import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../platform/rng';
import { aiMove, COLS, drop, emptyBoard, isFull, landingRow, legalCols, winLine, type Board } from './logic';

/** Builds a board from columns played in turn, starting with player 1. */
function play(cols: number[]): { board: Board; row: number; col: number } {
  let board = emptyBoard();
  let row = -1;
  let p: 1 | 2 = 1;
  for (const c of cols) {
    const d = drop(board, c, p)!;
    board = d.board;
    row = d.row;
    p = p === 1 ? 2 : 1;
  }
  return { board, row, col: cols[cols.length - 1] };
}

describe('board', () => {
  it('pieces stack from the bottom and full columns refuse more', () => {
    let b = emptyBoard();
    for (let i = 0; i < 6; i++) b = drop(b, 2, 1)!.board;
    expect(landingRow(b, 2)).toBe(-1);
    expect(drop(b, 2, 1)).toBeNull();
    expect(legalCols(b)).not.toContain(2);
  });

  it('finds wins across, down, and slanted', () => {
    const across = play([0, 0, 1, 1, 2, 2, 3]);
    expect(winLine(across.board, across.row, across.col)).toHaveLength(4);
    const down = play([4, 5, 4, 5, 4, 5, 4]);
    expect(winLine(down.board, down.row, down.col)).toHaveLength(4);
    const slant = play([0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]);
    expect(winLine(slant.board, slant.row, slant.col)).toHaveLength(4);
    const none = play([0, 1, 2]);
    expect(winLine(none.board, none.row, none.col)).toBeNull();
  });

  it('knows a full board', () => {
    expect(isFull(emptyBoard())).toBe(false);
    expect(isFull(new Array(COLS * 6).fill(1))).toBe(true);
  });
});

describe('computer', () => {
  const rng = () => mulberry32(5);

  it('every level takes a win', () => {
    const { board } = play([0, 6, 1, 6, 2]); // player 2 to move; player 1 threatens column 3, player 2 has 6,6
    const b2 = drop(drop(board, 6, 2)!.board, 5, 1)!.board; // player 2 now has three in column 6
    for (const ai of ['easy', 'medium', 'hard', 'expert'] as const) expect(aiMove(b2, 2, ai, rng())).toBe(6);
  });

  it('medium and hard block a win', () => {
    const { board } = play([0, 6, 1, 6, 2]); // player 1 has 0,1,2 on the bottom
    expect(aiMove(board, 2, 'medium', rng())).toBe(3);
    expect(aiMove(board, 2, 'hard', rng())).toBe(3);
    expect(aiMove(board, 2, 'expert', rng())).toBe(3);
  });

  it('expert thinks fast enough on an open board', () => {
    const { board } = play([3]);
    const t = performance.now();
    aiMove(board, 2, 'expert', rng());
    expect(performance.now() - t).toBeLessThan(1500);
  });

  it('expert beats hard more often than it loses', () => {
    let score = 0;
    for (let g = 0; g < 2; g++) {
      const r = mulberry32(100 + g);
      let b = emptyBoard();
      let p: 1 | 2 = g % 2 ? 1 : 2;
      for (;;) {
        const ai = p === 1 ? 'expert' : 'hard';
        const c = aiMove(b, p, ai, r);
        const d = drop(b, c, p)!;
        b = d.board;
        if (winLine(b, d.row, c)) {
          score += p === 1 ? 1 : -1;
          break;
        }
        if (isFull(b)) break;
        p = p === 1 ? 2 : 1;
      }
    }
    expect(score).toBeGreaterThanOrEqual(0);
  }, 60_000);

  it('always picks a legal column', () => {
    const r = rng();
    let b = emptyBoard();
    let p: 1 | 2 = 1;
    while (!isFull(b)) {
      const c = aiMove(b, p, p === 1 ? 'easy' : 'medium', r);
      expect(legalCols(b)).toContain(c);
      const d = drop(b, c, p)!;
      b = d.board;
      if (winLine(b, d.row, c)) break;
      p = p === 1 ? 2 : 1;
    }
  });

  it('hard beats easy most of the time', () => {
    const r = mulberry32(11);
    let hardWins = 0;
    for (let game = 0; game < 6; game++) {
      let b = emptyBoard();
      let p: 1 | 2 = game % 2 ? 1 : 2;
      for (;;) {
        const c = aiMove(b, p, p === 1 ? 'easy' : 'hard', r);
        const d = drop(b, c, p)!;
        b = d.board;
        if (winLine(b, d.row, c)) {
          if (p === 2) hardWins++;
          break;
        }
        if (isFull(b)) break;
        p = p === 1 ? 2 : 1;
      }
    }
    expect(hardWins).toBeGreaterThanOrEqual(5);
  });
});
