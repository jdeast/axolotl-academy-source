import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../platform/rng';
import { dims, follow, generate, goalOf, neighbors, open, SIZE_LADDER, solve, countsAsWin } from './logic';

describe('generate', () => {
  it('makes a perfect maze: every cell reachable, no loops', () => {
    for (const [c, r] of [
      [3, 3],
      [8, 12],
      [22, 31],
    ]) {
      const m = generate(c, r, mulberry32(c * r));
      let passages = 0;
      for (let a = 0; a < c * r; a++) passages += neighbors(m, a).length;
      expect(passages / 2).toBe(c * r - 1); // a tree
      const seen = new Set([0]);
      const queue = [0];
      while (queue.length) for (const b of neighbors(m, queue.pop()!)) if (!seen.has(b)) seen.add(b), queue.push(b);
      expect(seen.size).toBe(c * r);
    }
  });

  it('is the same for the same seed', () => {
    expect(generate(6, 6, mulberry32(9)).walls).toEqual(generate(6, 6, mulberry32(9)).walls);
  });

  it('never opens through the outer edge', () => {
    const m = generate(5, 4, mulberry32(2));
    expect(open(m, 4, 5)).toBe(false); // end of row 0 to start of row 1
  });
});

describe('sizes', () => {
  it('grow with age and fit the screen shape', () => {
    const v = SIZE_LADDER.map((r) => r.value);
    expect(v).toEqual([...v].sort((a, b) => a - b));
    expect(SIZE_LADDER.map((r) => r.minAge)).toEqual(SIZE_LADDER.map((r) => r.minAge).sort((a, b) => a - b));
    expect(countsAsWin(true)).toBe(false);
    expect(dims(6, 16 / 10)).toEqual({ cols: 10, rows: 6 });
    expect(dims(6, 10 / 16)).toEqual({ cols: 6, rows: 10 });
  });
});

describe('follow', () => {
  const m = generate(8, 8, mulberry32(4));
  const sol = solve(m);

  it('the solution runs from start to goal through open walls', () => {
    expect(sol[0]).toBe(0);
    expect(sol[sol.length - 1]).toBe(goalOf(m));
    for (let i = 1; i < sol.length; i++) expect(open(m, sol[i - 1], sol[i])).toBe(true);
  });

  it('steps along the corridor and reaches the goal', () => {
    let path = [0];
    for (const cell of sol.slice(1)) path = follow(m, path, cell);
    expect(path).toEqual(sol);
  });

  it('never goes through a wall', () => {
    const blocked = [1, 8].find((b) => !open(m, 0, b));
    if (blocked !== undefined) expect(follow(m, [0], blocked)).toEqual([0]);
    for (let t = 0; t < 64; t++) {
      const p = follow(m, [0], t, 64);
      for (let i = 1; i < p.length; i++) expect(open(m, p[i - 1], p[i])).toBe(true);
    }
  });

  it('touching the trail cuts it back', () => {
    expect(follow(m, sol.slice(0, 6), sol[2])).toEqual(sol.slice(0, 3));
  });
});
