import type { Rng } from '../../platform/rng';

// Block Reef rules. Pure: randomness comes in as an Rng. 8 × 8 board, three pieces offered at a time.

export const N = 8;

/** Board cells, row-major: 0 = empty, otherwise the color index + 1 of the piece that filled it. */
export type Board = number[];

export interface Piece {
  id: string;
  /** [row, col] offsets from the piece's top-left. */
  cells: [number, number][];
  color: number;
}

const shape = (id: string, rows: string[], color: number): Piece => ({
  id,
  color,
  cells: rows.flatMap((r, y) => [...r].flatMap((ch, x) => (ch === '#' ? [[y, x] as [number, number]] : []))),
});

/** The piece set: small to large, each with a fixed color. */
export const PIECES: Piece[] = [
  shape('dot', ['#'], 0),
  shape('two-h', ['##'], 1),
  shape('two-v', ['#', '#'], 1),
  shape('three-h', ['###'], 2),
  shape('three-v', ['#', '#', '#'], 2),
  shape('four-h', ['####'], 3),
  shape('four-v', ['#', '#', '#', '#'], 3),
  shape('five-h', ['#####'], 4),
  shape('five-v', ['#', '#', '#', '#', '#'], 4),
  shape('square', ['##', '##'], 5),
  shape('big-square', ['###', '###', '###'], 6),
  shape('corner-a', ['##', '#.'], 7),
  shape('corner-b', ['##', '.#'], 7),
  shape('corner-c', ['#.', '##'], 7),
  shape('corner-d', ['.#', '##'], 7),
  shape('ell-a', ['#..', '#..', '###'], 8),
  shape('ell-b', ['###', '#..', '#..'], 8),
  shape('ell-c', ['###', '..#', '..#'], 8),
  shape('ell-d', ['..#', '..#', '###'], 8),
  shape('tee', ['###', '.#.'], 9),
  shape('tee-up', ['.#.', '###'], 9),
];

export const emptyBoard = (): Board => new Array(N * N).fill(0);

export function canPlace(board: Board, piece: Piece, row: number, col: number): boolean {
  return piece.cells.every(([dy, dx]) => {
    const r = row + dy;
    const c = col + dx;
    return r >= 0 && c >= 0 && r < N && c < N && board[r * N + c] === 0;
  });
}

/** Rows and columns that are completely full. */
export function fullLines(board: Board): { rows: number[]; cols: number[] } {
  const rows: number[] = [];
  const cols: number[] = [];
  for (let i = 0; i < N; i++) {
    if (board.slice(i * N, i * N + N).every((v) => v !== 0)) rows.push(i);
    let col = true;
    for (let r = 0; r < N; r++) if (board[r * N + i] === 0) col = false;
    if (col) cols.push(i);
  }
  return { rows, cols };
}

/** Points: one per cell placed, plus 10 per line cleared, doubled when two or more lines clear at once. */
export function score(cellsPlaced: number, linesCleared: number): number {
  const lineBonus = linesCleared * 10 * (linesCleared >= 2 ? 2 : 1);
  return cellsPlaced + lineBonus;
}

export interface PlaceResult {
  board: Board;
  /** Board indexes that were cleared (for the clear animation). */
  cleared: number[];
  lines: number;
  points: number;
}

/** Places a piece (caller checked canPlace), clears full rows and columns together, and scores it. */
export function place(board: Board, piece: Piece, row: number, col: number): PlaceResult {
  if (!canPlace(board, piece, row, col)) throw new Error('Piece does not fit there');
  const next = board.slice();
  for (const [dy, dx] of piece.cells) next[(row + dy) * N + col + dx] = piece.color + 1;
  const { rows, cols } = fullLines(next);
  const cleared = new Set<number>();
  for (const r of rows) for (let c = 0; c < N; c++) cleared.add(r * N + c);
  for (const c of cols) for (let r = 0; r < N; r++) cleared.add(r * N + c);
  for (const i of cleared) next[i] = 0;
  const lines = rows.length + cols.length;
  return { board: next, cleared: [...cleared].sort((a, b) => a - b), lines, points: score(piece.cells.length, lines) };
}

export function fitsAnywhere(board: Board, piece: Piece): boolean {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (canPlace(board, piece, r, c)) return true;
  return false;
}

/** The game ends when none of the pieces still in the tray fits anywhere. */
export const anyMoveLeft = (board: Board, tray: (Piece | null)[]) => tray.some((p) => p && fitsAnywhere(board, p));

/** Three pieces for the tray. Big pieces are less common so the board does not choke immediately. */
export function deal(rng: Rng): Piece[] {
  const weight = (p: Piece) => (p.cells.length >= 9 ? 1 : p.cells.length >= 5 ? 2 : 3);
  const total = PIECES.reduce((s, p) => s + weight(p), 0);
  const one = () => {
    let x = rng() * total;
    for (const p of PIECES) {
      x -= weight(p);
      if (x < 0) return p;
    }
    return PIECES[0];
  };
  return [one(), one(), one()];
}

/** Top-left cell for a piece whose top-left corner is at board coordinates (x, y), in cell units, snapped to nearest. */
export const snap = (x: number, y: number) => ({ row: Math.round(y), col: Math.round(x) });

export const BEST_KEY = 'best';
export const recordBest = (previous: number, points: number) => Math.max(previous || 0, points);
