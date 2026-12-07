import type { Rung } from '../../platform/levels';
import type { Rng } from '../../platform/rng';

// Finger Maze: a fresh maze every time (a "perfect" maze: exactly one path between any two cells), traced with a
// finger from the top-left start to the bottom-right goal. Pure: generation, moves, and following a finger.

/** Wall bits per cell. */
export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;
const DIRS: [number, number, number, number][] = [
  [N, 0, -1, S],
  [E, 1, 0, W],
  [S, 0, 1, N],
  [W, -1, 0, E],
];

export interface Maze {
  cols: number;
  rows: number;
  /** Walls still standing per cell (index y * cols + x). */
  walls: Uint8Array;
}

/**
 * Short-side cell counts, easiest first, with the youngest age each suits (platform/levels.ts). Bigger ones open by
 * age or by solving the biggest open size WINS_TO_OPEN times without 💡.
 */
export const SIZE_LADDER: Rung<number>[] = [
  { value: 3, minAge: 3 },
  { value: 4, minAge: 3 },
  { value: 5, minAge: 4 },
  { value: 6, minAge: 5 },
  { value: 8, minAge: 5 },
  { value: 9, minAge: 7 },
  { value: 12, minAge: 7 },
  { value: 16, minAge: 9 },
  { value: 22, minAge: 9 },
  { value: 28, minAge: 11 },
  { value: 34, minAge: 12 },
];

/** A solve counts toward opening the next size only without 💡. */
export const countsAsWin = (hinted: boolean) => !hinted;

/** Columns and rows for a short side of `short` cells in a box `aspect` = width / height. */
export function dims(short: number, aspect: number): { cols: number; rows: number } {
  const long = Math.max(short, Math.round(short * Math.max(aspect, 1 / aspect)));
  return aspect >= 1 ? { cols: long, rows: short } : { cols: short, rows: long };
}

/** Depth-first carving with a stack (no recursion, so big mazes are safe). */
export function generate(cols: number, rows: number, rng: Rng): Maze {
  const walls = new Uint8Array(cols * rows).fill(N | E | S | W);
  const seen = new Uint8Array(cols * rows);
  const stack = [0];
  seen[0] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const x = cur % cols;
    const y = (cur - x) / cols;
    const options = DIRS.filter(([, dx, dy]) => {
      const nx = x + dx;
      const ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny * cols + nx];
    });
    if (!options.length) {
      stack.pop();
      continue;
    }
    const [bit, dx, dy, back] = options[Math.floor(rng() * options.length)];
    const next = (y + dy) * cols + x + dx;
    walls[cur] &= ~bit;
    walls[next] &= ~back;
    seen[next] = 1;
    stack.push(next);
  }
  return { cols, rows, walls };
}

export const goalOf = (m: Maze): number => m.cols * m.rows - 1;

/** True when cells a and b are side by side with no wall between. */
export function open(m: Maze, a: number, b: number): boolean {
  const ax = a % m.cols;
  const bx = b % m.cols;
  const d = b - a;
  if (d === 1 && bx === ax + 1) return !(m.walls[a] & E);
  if (d === -1 && bx === ax - 1) return !(m.walls[a] & W);
  if (d === m.cols) return !(m.walls[a] & S);
  if (d === -m.cols) return !(m.walls[a] & N);
  return false;
}

/** The open neighbors of a cell. */
export function neighbors(m: Maze, a: number): number[] {
  return [a - m.cols, a + 1, a + m.cols, a - 1].filter((b) => b >= 0 && b < m.cols * m.rows && open(m, a, b));
}

/**
 * Moves the trail toward the cell under the finger. Stepping back onto the previous cell rubs out the last step;
 * touching any cell already on the trail cuts it back to there. A fast finger slides along open corridors (up to
 * a few cells per call) but never through a wall.
 */
export function follow(m: Maze, path: number[], target: number, maxSteps = 6): number[] {
  const onPath = path.indexOf(target);
  if (onPath >= 0) return path.slice(0, onPath + 1);
  let p = path;
  const tx = target % m.cols;
  const ty = Math.floor(target / m.cols);
  for (let k = 0; k < maxSteps; k++) {
    const head = p[p.length - 1];
    if (head === target) break;
    const dist = (c: number) => Math.abs((c % m.cols) - tx) + Math.abs(Math.floor(c / m.cols) - ty);
    const step = neighbors(m, head)
      .filter((c) => dist(c) < dist(head))
      .sort((a, b) => dist(a) - dist(b))[0];
    if (step === undefined) break;
    const back = p.indexOf(step);
    p = back >= 0 ? p.slice(0, back + 1) : [...p, step];
  }
  return p;
}

/** The solution, for checks and for a hint. */
export function solve(m: Maze, from = 0, to = goalOf(m)): number[] {
  const prev = new Int32Array(m.cols * m.rows).fill(-1);
  prev[from] = from;
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const a = queue[i];
    if (a === to) break;
    for (const b of neighbors(m, a)) {
      if (prev[b] !== -1) continue;
      prev[b] = a;
      queue.push(b);
    }
  }
  const out = [to];
  while (out[0] !== from) out.unshift(prev[out[0]]);
  return out;
}
