import type { Rung } from '../../platform/levels';
import type { Rng } from '../../platform/rng';

// Four in a Row: drop pieces into a 7 × 6 board; four in a line (across, down, or slanted) wins. Two players on one
// tablet, or one player against the computer at four strengths. Pure: board, drops, wins, and the computer's move.

export const COLS = 7;
export const ROWS = 6;
/** 0 empty, 1 first player, 2 second player (or the computer). Row 0 is the top. */
export type Cell = 0 | 1 | 2;
export type Board = Cell[];
export type Ai = 'easy' | 'medium' | 'hard' | 'expert';

/**
 * Computer strengths, easiest first, with the youngest age each suits (platform/levels.ts). A stronger one opens by
 * age, or by beating the strongest open one WINS_TO_OPEN times.
 */
export const AI_LADDER: Rung<Ai>[] = [
  { value: 'easy', minAge: 4 },
  { value: 'medium', minAge: 5 },
  { value: 'hard', minAge: 7 },
  { value: 'expert', minAge: 10 },
];

/** How many moves ahead (beyond its own) the looking-ahead strengths search. */
export const LOOKAHEAD: Partial<Record<Ai, number>> = { hard: 5, expert: 7 };

export const emptyBoard = (): Board => new Array<Cell>(COLS * ROWS).fill(0);
export const other = (p: 1 | 2): 1 | 2 => (p === 1 ? 2 : 1);

/** The row a piece dropped in `col` lands on, or -1 when the column is full. */
export function landingRow(b: Board, col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) if (b[r * COLS + col] === 0) return r;
  return -1;
}

export function drop(b: Board, col: number, p: 1 | 2): { board: Board; row: number } | null {
  const row = landingRow(b, col);
  if (row < 0) return null;
  const board = b.slice();
  board[row * COLS + col] = p;
  return { board, row };
}

export const legalCols = (b: Board): number[] => Array.from({ length: COLS }, (_, c) => c).filter((c) => b[c] === 0);
export const isFull = (b: Board): boolean => legalCols(b).length === 0;

const LINES: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

/** The cells of a line of four or more through (row, col), or null. */
export function winLine(b: Board, row: number, col: number): number[] | null {
  const p = b[row * COLS + col];
  if (!p) return null;
  for (const [dr, dc] of LINES) {
    const cells = [row * COLS + col];
    for (const s of [1, -1]) {
      let r = row + dr * s;
      let c = col + dc * s;
      while (r >= 0 && r < ROWS && c >= 0 && c < COLS && b[r * COLS + c] === p) {
        cells.push(r * COLS + c);
        r += dr * s;
        c += dc * s;
      }
    }
    if (cells.length >= 4) return cells.sort((a, z) => a - z);
  }
  return null;
}

/** Columns where `p` wins at once. */
function winningCols(b: Board, p: 1 | 2): number[] {
  return legalCols(b).filter((c) => {
    const d = drop(b, c, p)!;
    return winLine(d.board, d.row, c) !== null;
  });
}

/** Middle columns first: they take part in the most lines. */
const ORDER = [3, 2, 4, 1, 5, 0, 6];

function pickCentered(cols: number[], rng: Rng): number {
  // Weighted toward the middle, so the computer looks sensible without being perfect.
  const weights = cols.map((c) => 4 - Math.abs(c - 3));
  let x = rng() * weights.reduce((a, w) => a + w, 0);
  for (let i = 0; i < cols.length; i++) {
    x -= weights[i];
    if (x < 0) return cols[i];
  }
  return cols[cols.length - 1];
}

/** How good the board looks for `me`: counts open windows of four. */
function score(b: Board, me: 1 | 2): number {
  const you = other(me);
  let s = 0;
  for (let r = 0; r < ROWS; r++) if (b[r * COLS + 3] === me) s += 3;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      for (const [dr, dc] of LINES) {
        const r3 = r + dr * 3;
        const c3 = c + dc * 3;
        if (r3 < 0 || r3 >= ROWS || c3 < 0 || c3 >= COLS) continue;
        let mine = 0;
        let yours = 0;
        for (let k = 0; k < 4; k++) {
          const v = b[(r + dr * k) * COLS + c + dc * k];
          if (v === me) mine++;
          else if (v === you) yours++;
        }
        if (yours === 0) s += mine === 3 ? 5 : mine === 2 ? 2 : 0;
        if (mine === 0) s -= yours === 3 ? 4 : 0;
      }
    }
  }
  return s;
}

function negamax(b: Board, p: 1 | 2, depth: number, alpha: number, beta: number): number {
  const cols = legalCols(b);
  if (!cols.length) return 0;
  for (const c of cols) {
    const d = drop(b, c, p)!;
    if (winLine(d.board, d.row, c)) return 1000 + depth;
  }
  if (depth === 0) return score(b, p);
  let best = -Infinity;
  for (const c of ORDER) {
    if (!cols.includes(c)) continue;
    const v = -negamax(drop(b, c, p)!.board, other(p), depth - 1, -beta, -alpha);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

/** The computer's column. Easy takes a win it sees; medium also blocks and avoids handing one over; hard looks ahead. */
export function aiMove(b: Board, me: 1 | 2, ai: Ai, rng: Rng): number {
  const cols = legalCols(b);
  const win = winningCols(b, me);
  if (win.length) return win[0];
  if (ai === 'easy') return pickCentered(cols, rng);
  const block = winningCols(b, other(me));
  if (block.length) return block[0];
  if (ai === 'medium') {
    // Do not drop right under a square that would let the other player win.
    const safe = cols.filter((c) => winningCols(drop(b, c, me)!.board, other(me)).length === 0);
    return pickCentered(safe.length ? safe : cols, rng);
  }
  let best = -Infinity;
  let picks: number[] = [];
  for (const c of ORDER) {
    if (!cols.includes(c)) continue;
    const v = -negamax(drop(b, c, me)!.board, other(me), LOOKAHEAD[ai] ?? 5, -Infinity, Infinity);
    if (v > best) {
      best = v;
      picks = [c];
    } else if (v === best) picks.push(c);
  }
  return picks[Math.floor(rng() * picks.length)];
}
