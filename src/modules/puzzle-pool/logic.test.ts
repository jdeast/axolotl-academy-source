import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../platform/rng';
import {
  canZoom,
  clampInto,
  COUNTS,
  COUNT_LADDER,
  countsThatFit,
  cutPieces,
  edgesOnTop,
  gridFor,
  isDone,
  isEdge,
  isSaved,
  layout,
  PAD,
  piecePath,
  scatter,
  sidesOf,
  snaps,
  withAlways,
} from './logic';

/** Every point of a path, as [x, y] pairs. */
const points = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number).reduce<[number, number][]>((a, n, i, all) => (i % 2 ? a : [...a, [n, all[i + 1]]]), []);

describe('counts and grids', () => {
  it('offers few pieces to the youngest and up to 400 to older kids', () => {
    const countsForAge = (age: number) => COUNT_LADDER.filter((r) => r.minAge <= age).map((r) => r.value);
    expect(countsForAge(3)).toEqual([4, 6, 9]);
    expect(Math.max(...countsForAge(6))).toBe(25);
    expect(Math.max(...countsForAge(10))).toBe(400);
  });

  it('makes about the asked number of near-square pieces', () => {
    for (const aspect of [400 / 260, 1, 0.75]) {
      for (const n of COUNTS) {
        const { cols, rows } = gridFor(n, aspect);
        expect(cols).toBeGreaterThanOrEqual(2);
        expect(rows).toBeGreaterThanOrEqual(2);
        expect(Math.abs(cols * rows - n) / n).toBeLessThan(0.35);
        const cell = (aspect * rows) / cols;
        expect(cell).toBeGreaterThan(0.6);
        expect(cell).toBeLessThan(1.6);
      }
    }
    expect(gridFor(4, 1.54)).toEqual({ cols: 2, rows: 2 });
  });

  it('drops counts whose pieces would be too small, but always keeps one', () => {
    const all = [...COUNTS];
    expect(countsThatFit(all, 1.5, 900, 600)).toContain(100);
    expect(countsThatFit(all, 1.5, 300, 200)).not.toContain(100);
    expect(countsThatFit([100, 150], 1.5, 100, 60)).toEqual([100]);
  });
});

describe('big puzzles', () => {
  it('cut a 3:2 picture into exactly 400', () => {
    expect(gridFor(400, 1.5)).toEqual({ cols: 25, rows: 16 });
  });

  it('are offered on a tablet, not on a phone', () => {
    const fits = (w: number, h: number) => {
      const { board } = layout(w, h, 1.5, 400);
      return countsThatFit([4, 400], 1.5, board.w, board.h).includes(400);
    };
    expect(fits(1248, 690)).toBe(true);
    expect(fits(768, 1170)).toBe(true);
    expect(fits(821, 423)).toBe(true); // a small tablet
    expect(fits(812, 280)).toBe(false);
    expect(fits(358, 700)).toBe(false);
  });

  it('come with their picture whatever her age', () => {
    const offered = [{ value: 9, minAge: 3, earned: false }];
    expect(withAlways(offered, 400).map((r) => r.value)).toEqual([9, 400]);
    expect(withAlways(withAlways(offered, 400), 400)).toHaveLength(2);
    expect(withAlways(offered)).toBe(offered);
  });

  it('are the only ones that zoom, whatever the grid rounds to', () => {
    for (const n of COUNTS) {
      const { cols, rows } = gridFor(n, 1.5);
      expect(canZoom(cols * rows)).toBe(n === 400);
    }
  });
});

describe('cutting', () => {
  const cols = 4;
  const rows = 3;
  const cuts = cutPieces(cols, rows, mulberry32(7));

  it('gives the border flat sides and every inner side a tab or blank', () => {
    for (let i = 0; i < cols * rows; i++) {
      const s = sidesOf(cuts, cols, rows, i);
      const [c, r] = [i % cols, Math.floor(i / cols)];
      expect(s.top === null).toBe(r === 0);
      expect(s.bottom === null).toBe(r === rows - 1);
      expect(s.left === null).toBe(c === 0);
      expect(s.right === null).toBe(c === cols - 1);
    }
  });

  it('matches each tab with a blank on the neighbor', () => {
    for (let i = 0; i < cols * rows; i++) {
      const s = sidesOf(cuts, cols, rows, i);
      if (s.right) expect(sidesOf(cuts, cols, rows, i + 1).left!.out).toBe(-s.right.out);
      if (s.bottom) expect(sidesOf(cuts, cols, rows, i + cols).top!.out).toBe(-s.bottom.out);
    }
  });

  it('cuts the same way from the same seed', () => {
    expect(cutPieces(cols, rows, mulberry32(7))).toEqual(cuts);
    expect(cutPieces(cols, rows, mulberry32(8))).not.toEqual(cuts);
  });

  it('draws neighbors along the same curve', () => {
    const w = 100;
    const h = 80;
    const a = sidesOf(cuts, cols, rows, 5);
    const b = sidesOf(cuts, cols, rows, 6);
    // Right edge of piece 5 in its coordinates equals the left edge of piece 6 shifted by one cell width.
    const right = points(piecePath({ top: null, bottom: null, left: null, right: a.right }, w, h)).filter(([x]) => x !== 0);
    const left = points(piecePath({ top: null, bottom: null, right: null, left: b.left }, w, h))
      .filter(([x]) => x !== w)
      .map(([x, y]) => [x + w, y] as [number, number]);
    const key = (p: [number, number]) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
    expect(new Set(left.map(key))).toEqual(new Set(right.map(key)));
  });

  it('keeps tabs within the drawing pad', () => {
    for (let i = 0; i < cols * rows; i++) {
      const pts = points(piecePath(sidesOf(cuts, cols, rows, i), 100, 80));
      const pad = PAD * 80;
      for (const [x, y] of pts) {
        expect(x).toBeGreaterThanOrEqual(-pad);
        expect(x).toBeLessThanOrEqual(100 + pad);
        expect(y).toBeGreaterThanOrEqual(-pad);
        expect(y).toBeLessThanOrEqual(80 + pad);
      }
    }
  });

  it('is a plain rectangle for a piece with four flat sides', () => {
    expect(piecePath({ top: null, right: null, bottom: null, left: null }, 10, 20)).toBe('M0 0 L10 0 L10 20 L0 20 L0 0 Z');
  });
});

describe('table', () => {
  it('puts the tray beside the board in landscape and below it in portrait', () => {
    const wide = layout(1200, 700, 1.5);
    expect(wide.tray.x).toBeGreaterThan(wide.board.x + wide.board.w);
    const tall = layout(700, 1100, 1.5);
    expect(tall.tray.y).toBeGreaterThan(tall.board.y + tall.board.h);
    for (const { board } of [wide, tall]) expect(board.w / board.h).toBeCloseTo(1.5);
  });

  it('scatters pieces inside the tray', () => {
    const tray = { x: 5, y: -1, w: 3, h: 4 };
    for (const [x, y] of scatter(50, tray, mulberry32(1))) {
      expect(x).toBeGreaterThanOrEqual(5);
      expect(x).toBeLessThanOrEqual(7);
      expect(y).toBeGreaterThanOrEqual(-1);
      expect(y).toBeLessThanOrEqual(2);
    }
  });

  it('pulls a piece back onto a smaller stage', () => {
    expect(clampInto([9, -3], { x: 0, y: 0, w: 5, h: 4 })).toEqual([4, 0]);
  });

  it('snaps only near the right spot', () => {
    expect(snaps([2.2, 1.1], 6, 4)).toBe(true); // piece 6 lives at (2, 1)
    expect(snaps([2.5, 1.3], 6, 4)).toBe(false);
    expect(snaps([1, 1], 6, 4)).toBe(false);
  });

  it('knows the edge pieces and can bring them to the top', () => {
    const edges = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11];
    for (let i = 0; i < 12; i++) expect(isEdge(i, 4, 3)).toBe(edges.includes(i));
    expect(edgesOnTop([5, 0, 6, 11], 4, 3)).toEqual([5, 6, 0, 11]);
  });

  it('checks a saved puzzle and when it is done', () => {
    const ok = { picture: 'book:x/page-01.svg', count: 4, cols: 2, rows: 2, seed: 3, placed: [true, false, false, false], pos: [[0, 0], [1, 1], [2, 2], [3, 3]] };
    expect(isSaved(ok)).toBe(true);
    expect(isSaved({ ...ok, placed: [true] })).toBe(false);
    expect(isSaved(null)).toBe(false);
    expect(isDone(ok.placed)).toBe(false);
    expect(isDone([true, true])).toBe(true);
    expect(isDone([])).toBe(false);
  });
});
