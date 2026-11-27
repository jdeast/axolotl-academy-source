import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../platform/rng';
import { SIZES, allowance, bestKey, flood, greedyMoves, isSolved, moveLimit, newGrid, optionsForAge, recordBest, regionSize } from './logic';

describe('tide-fill logic', () => {
  it('floods only the region connected to the top-left', () => {
    const grid = [
      [0, 0, 1],
      [1, 0, 1],
      [0, 1, 0],
    ];
    expect(flood(grid, 2)).toEqual([
      [2, 2, 1],
      [1, 2, 1],
      [0, 1, 0],
    ]);
    expect(grid[0][0]).toBe(0); // input untouched
  });

  it('absorbs neighbors of the new color on the next move', () => {
    const grid = [
      [0, 1],
      [1, 1],
    ];
    const done = flood(grid, 1);
    expect(isSolved(done)).toBe(true);
    expect(isSolved(grid)).toBe(false);
  });

  it('is deterministic for a seed and stays in color range', () => {
    const a = newGrid(10, 6, mulberry32(42));
    const b = newGrid(10, 6, mulberry32(42));
    expect(a).toEqual(b);
    expect(a.flat().every((c) => c >= 0 && c < 6)).toBe(true);
  });

  it('gives the classic allowance on the classic board', () => {
    expect(moveLimit(14, 6)).toBe(25);
  });
});

describe('options and best scores', () => {
  it('gives younger players smaller boards and fewer colors', () => {
    const five = optionsForAge(5);
    const nine = optionsForAge(9);
    expect(Math.max(...five.sizes)).toBeLessThan(Math.max(...nine.sizes));
    expect(Math.max(...five.colors)).toBeLessThan(Math.max(...nine.colors));
    for (const a of [4, 6, 9]) {
      const o = optionsForAge(a);
      expect(o.sizes).toContain(o.start.size);
      expect(o.colors).toContain(o.start.colors);
    }
  });

  it('keeps the fewest winning moves', () => {
    expect(recordBest(null, 20, true)).toEqual({ best: 20, isNew: true });
    expect(recordBest(20, 18, true)).toEqual({ best: 18, isNew: true });
    expect(recordBest(18, 19, true)).toEqual({ best: 18, isNew: false });
    expect(recordBest(18, 5, false)).toEqual({ best: 18, isNew: false });
    expect(bestKey({ size: 10, colors: 5 })).toBe('best:10x5');
  });

  it('every size and color count has a fair move limit', () => {
    for (const s of SIZES) for (const c of [3, 4, 5, 6]) expect(moveLimit(s, c)).toBeGreaterThan(s / 2);
  });
});

describe('move allowance per board', () => {
  it('every board is winnable within the allowance, with more room for younger players', () => {
    for (let seed = 1; seed < 40; seed++) {
      for (const [size, colors] of [[6, 3], [6, 4], [10, 5], [14, 6]]) {
        const grid = newGrid(size, colors, mulberry32(seed));
        const g = greedyMoves(grid, colors);
        let b = grid;
        for (let i = 0; i < g; i++) {
          let best = b;
          for (let c = 0; c < colors; c++) if (c !== b[0][0] && regionSize(flood(b, c)) > regionSize(best === b ? b : best)) best = flood(b, c);
          b = best;
        }
        expect(isSolved(b)).toBe(true);
        expect(allowance(grid, colors, 5)).toBeGreaterThan(allowance(grid, colors, 7));
        expect(allowance(grid, colors, 7)).toBeGreaterThanOrEqual(allowance(grid, colors, 9));
        expect(allowance(grid, colors, 9)).toBeGreaterThan(g);
      }
    }
  });

  it('is roomier than the old fixed limit on small boards', () => {
    const grid = newGrid(6, 4, mulberry32(3));
    expect(allowance(grid, 4, 5)).toBeGreaterThan(moveLimit(6, 4));
  });
});
