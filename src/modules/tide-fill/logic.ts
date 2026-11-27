// Pure rules for Tide Fill. No DOM, no Math.random: the reference pattern for every module's logic.ts.
import type { Rng } from '../../platform/rng';

export type Grid = number[][];

export function newGrid(size: number, colors: number, rand: Rng): Grid {
  return Array.from({ length: size }, () =>
    Array.from({ length: size }, () => Math.floor(rand() * colors)),
  );
}

/** Recolor the region connected to the top-left cell. Returns a new grid. */
export function flood(grid: Grid, color: number): Grid {
  const from = grid[0][0];
  if (from === color) return grid;
  const next = grid.map((row) => row.slice());
  const size = next.length;
  const stack: [number, number][] = [[0, 0]];
  while (stack.length) {
    const [r, c] = stack.pop()!;
    if (r < 0 || c < 0 || r >= size || c >= size || next[r][c] !== from) continue;
    next[r][c] = color;
    stack.push([r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]);
  }
  return next;
}

export function isSolved(grid: Grid): boolean {
  const first = grid[0][0];
  return grid.every((row) => row.every((cell) => cell === first));
}

/** Move allowance that scales with board size and color count (25 moves for 14x14 with 6 colors). */
export function moveLimit(size: number, colors: number): number {
  return Math.floor((25 * 2 * size * colors) / (28 * 6));
}

/** Cells in the region connected to the top-left. */
export function regionSize(grid: Grid): number {
  const from = grid[0][0];
  const size = grid.length;
  const seen = new Set<number>();
  const stack: [number, number][] = [[0, 0]];
  while (stack.length) {
    const [r, c] = stack.pop()!;
    if (r < 0 || c < 0 || r >= size || c >= size || grid[r][c] !== from || seen.has(r * size + c)) continue;
    seen.add(r * size + c);
    stack.push([r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]);
  }
  return seen.size;
}

/** Moves a simple greedy player needs: each turn, the color that grows the tide most. Always a winnable count. */
export function greedyMoves(grid: Grid, colors: number): number {
  let g = grid;
  let moves = 0;
  while (!isSolved(g) && moves < 500) {
    let best = g;
    let bestSize = -1;
    for (let c = 0; c < colors; c++) {
      if (c === g[0][0]) continue;
      const next = flood(g, c);
      const n = regionSize(next);
      if (n > bestSize) [best, bestSize] = [next, n];
    }
    g = best;
    moves++;
  }
  return moves;
}

/**
 * Moves allowed for this board: what the greedy player needs plus room to spare, more for younger players. Every
 * board is winnable, and a careful player has moves left over (the best score still rewards fewer moves).
 */
export function allowance(grid: Grid, colors: number, age: number): number {
  const g = greedyMoves(grid, colors);
  const spare = age < 6 ? Math.ceil(g * 0.5) + 3 : age < 8 ? Math.ceil(g * 0.3) + 2 : Math.ceil(g * 0.15) + 1;
  return g + spare;
}

// ---- options and best scores (G-01) ---------------------------------------------------------------------------

export const SIZES = [6, 10, 14] as const;

export interface Options {
  size: number;
  colors: number;
}

/** Younger players get smaller boards and fewer colors (MODULES.md: fewer colors for younger players). */
export function optionsForAge(age: number): { sizes: number[]; colors: number[]; start: Options } {
  if (age < 6) return { sizes: [6, 10], colors: [3, 4], start: { size: 6, colors: 4 } };
  if (age < 8) return { sizes: [6, 10, 14], colors: [4, 5], start: { size: 10, colors: 5 } };
  return { sizes: [6, 10, 14], colors: [4, 5, 6], start: { size: 14, colors: 6 } };
}

export const bestKey = (o: Options) => `best:${o.size}x${o.colors}`;

/** Best is the fewest moves used to win; only wins count, and the best never gets worse. */
export function recordBest(previous: number | null, moves: number, won: boolean): { best: number | null; isNew: boolean } {
  if (!won) return { best: previous, isNew: false };
  if (previous === null || moves < previous) return { best: moves, isNew: true };
  return { best: previous, isNew: false };
}
