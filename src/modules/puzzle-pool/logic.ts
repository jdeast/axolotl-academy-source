import type { Rung, ShownRung } from '../../platform/levels';
import type { Rng } from '../../platform/rng';

// Puzzle Pool rules (G-05). Positions are in cell units: the board spans [0, cols] × [0, rows], and piece i
// (row-major) belongs at (i % cols, floor(i / cols)). Loose pieces may sit anywhere on the stage, including outside
// the board, so the same numbers work for any screen size.

export const COUNTS = [4, 6, 9, 12, 16, 25, 36, 49, 64, 100, 150, 400] as const;

/** Smallest piece, in px on screen, that is still comfortable to drag: smaller ones get a table that zooms. */
export const MIN_PIECE_PX = 36;
/** Below this, a zoomed tray would be screens away from the board: the pieces go in a scrolling strip instead. */
const MIN_SCATTER_PX = 22;
/** Below this, not even a zoomed board can be worked on. */
const MIN_STRIP_PX = 8;

/** Puzzles with more pieces than this always zoom. */
export const ZOOM_OVER = 200;
export const MAX_ZOOM = 3;
export const isHuge = (count: number) => count > ZOOM_OVER;

/** How close (in cells) a dropped piece must be to its spot to snap in. */
export const SNAP = 0.35;

/** Youngest age each piece count suits (platform/levels.ts). Bigger counts also open by finishing the biggest open one. */
const COUNT_AGES: Record<(typeof COUNTS)[number], number> = { 4: 3, 6: 3, 9: 3, 12: 5, 16: 5, 25: 5, 36: 7, 49: 7, 64: 7, 100: 9, 150: 9, 400: 9 };
export const COUNT_LADDER: Rung<number>[] = COUNTS.map((n) => ({ value: n, minAge: COUNT_AGES[n] }));

/** Adds a count a picture always comes in, whatever her age and wins, to the ones on offer. */
export function withAlways(offered: ShownRung<number>[], always?: number): ShownRung<number>[] {
  const rung = COUNT_LADDER.find((r) => r.value === always);
  if (!rung || offered.some((r) => r.value === always)) return offered;
  return [...offered, { ...rung, earned: false }].sort((a, b) => a.value - b.value);
}

/** Columns and rows for about `count` pieces of a picture `aspect` (width / height) wide, pieces close to square. */
export function gridFor(count: number, aspect: number): { cols: number; rows: number } {
  let best = { cols: 2, rows: 2, cost: Infinity };
  for (let cols = 2; cols <= count; cols++) {
    const rows = Math.max(2, Math.round(count / cols));
    const shape = Math.abs(Math.log((aspect * rows) / cols)); // 0 when pieces are square
    const off = Math.abs(cols * rows - count) / count;
    const cost = shape + off * 3;
    if (cost < best.cost) best = { cols, rows, cost };
  }
  return { cols: best.cols, rows: best.rows };
}

/** True when `count` pieces can be handled, with zoom if need be, on a board of this size. */
export function fitsBoard(count: number, aspect: number, boardW: number, boardH: number): boolean {
  const { cols, rows } = gridFor(count, aspect);
  return Math.min(boardW / cols, boardH / rows) >= MIN_STRIP_PX;
}

/** Counts that fit a board of this size (fitsBoard). Always keeps the smallest. */
export function countsThatFit(counts: number[], aspect: number, boardW: number, boardH: number): number[] {
  const ok = counts.filter((n) => fitsBoard(n, aspect, boardW, boardH));
  return ok.length ? ok : counts.slice(0, 1);
}

/** One cut between two pieces: which way the tab points, where it sits along the edge (0..1), and its size. */
export interface Cut {
  s: 1 | -1;
  o: number;
  k: number;
}

/** h[r][c]: the cut under row r (r < rows - 1). v[r][c]: the cut right of column c (c < cols - 1). */
export interface Cuts {
  h: Cut[][];
  v: Cut[][];
}

const cut = (rng: Rng): Cut => ({ s: rng() < 0.5 ? 1 : -1, o: 0.42 + rng() * 0.16, k: 0.9 + rng() * 0.2 });

export function cutPieces(cols: number, rows: number, rng: Rng): Cuts {
  const h = Array.from({ length: rows - 1 }, () => Array.from({ length: cols }, () => cut(rng)));
  const v = Array.from({ length: rows }, () => Array.from({ length: cols - 1 }, () => cut(rng)));
  return { h, v };
}

/** A side of one piece: null when flat (the puzzle's border), else `out` +1 for a tab, -1 for a blank. */
export interface Side {
  out: 1 | -1;
  o: number;
  k: number;
}

export interface Sides {
  top: Side | null;
  right: Side | null;
  bottom: Side | null;
  left: Side | null;
}

// A cut with s = +1 bulges down (h) or right (v): a tab on the piece above / left, a blank on the one below / right.
// `o` is measured from the left (h) or top (v), whichever piece is reading it.
export function sidesOf(cuts: Cuts, cols: number, rows: number, i: number): Sides {
  const c = i % cols;
  const r = Math.floor(i / cols);
  const flip = (x: Cut): Side => ({ out: (-x.s) as 1 | -1, o: x.o, k: x.k });
  const keep = (x: Cut): Side => ({ out: x.s, o: x.o, k: x.k });
  return {
    top: r > 0 ? flip(cuts.h[r - 1][c]) : null,
    bottom: r < rows - 1 ? keep(cuts.h[r][c]) : null,
    left: c > 0 ? flip(cuts.v[r][c - 1]) : null,
    right: c < cols - 1 ? keep(cuts.v[r][c]) : null,
  };
}

/** How far a tab reaches past its cell, as a share of the shorter cell side. Pieces are drawn with this much room. */
export const PAD = 0.3;

/**
 * The outline of a piece as an SVG path, with (0, 0) at the top-left corner of its cell of size w × h.
 * Tabs reach out to PAD × min(w, h) beyond the cell. Neighbors trace the same curve, so they fit.
 */
export function piecePath(sides: Sides, w: number, h: number): string {
  const m = Math.min(w, h);
  const f = (n: number) => (Math.round(n * 100) / 100).toString();
  const out: string[] = ['M0 0'];

  // One side, from its start corner along its length L. `at(u, v)` maps (along, outward) to piece coordinates.
  const side = (s: Side | null, L: number, fromStart: boolean, at: (u: number, v: number) => [number, number]) => {
    const pt = (u: number, v: number) => at(u, v).map(f).join(' ');
    if (s) {
      const c = (fromStart ? s.o : 1 - s.o) * L;
      const r = 0.12 * m * s.k;
      const nw = 0.07 * m * s.k;
      const h0 = 1.1 * r;
      const d = s.out; // outward sign
      out.push(`L${pt(c - nw, 0)}`);
      out.push(`C${pt(c - nw, 0.3 * h0 * d)} ${pt(c - r, 0.55 * h0 * d)} ${pt(c - r, h0 * d)}`);
      out.push(`C${pt(c - r, (h0 + 0.55 * r) * d)} ${pt(c - 0.55 * r, (h0 + r) * d)} ${pt(c, (h0 + r) * d)}`);
      out.push(`C${pt(c + 0.55 * r, (h0 + r) * d)} ${pt(c + r, (h0 + 0.55 * r) * d)} ${pt(c + r, h0 * d)}`);
      out.push(`C${pt(c + r, 0.55 * h0 * d)} ${pt(c + nw, 0.3 * h0 * d)} ${pt(c + nw, 0)}`);
    }
    out.push(`L${pt(L, 0)}`);
  };

  side(sides.top, w, true, (u, v) => [u, -v]);
  side(sides.right, h, true, (u, v) => [w + v, u]);
  side(sides.bottom, w, false, (u, v) => [w - u, h + v]);
  side(sides.left, h, false, (u, v) => [-v, h - u]);
  out.push('Z');
  return out.join(' ');
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Where the board and the tray go on a stage of w × h px for a picture `aspect` wide: the tray to the right of the
 * board or below it, whichever leaves the bigger board. Both rects are in px. Puzzles of few, big pieces get a
 * smaller board so their tray can hold them side by side, and so do the zoomable ones, whose hundreds of pieces need room.
 */
export function layout(w: number, h: number, aspect: number, count = 100): { board: Rect; tray: Rect } {
  const gap = 12;
  const share = count <= 6 ? 0.8 : count <= 12 ? 0.9 : isHuge(count) ? 0.85 : 1;
  const sw = Math.min(w * 0.64 * share, (h - 2 * gap) * aspect * share);
  const side = {
    board: { x: gap, y: (h - sw / aspect) / 2, w: sw, h: sw / aspect },
    tray: { x: sw + 2 * gap, y: gap, w: w - sw - 3 * gap, h: h - 2 * gap },
  };
  const bh = Math.min(h * 0.56 * share, ((w - 2 * gap) / aspect) * share);
  const below = {
    board: { x: (w - bh * aspect) / 2, y: gap, w: bh * aspect, h: bh },
    tray: { x: gap, y: bh + 2 * gap, w: w - 2 * gap, h: h - bh - 3 * gap },
  };
  return side.board.w >= below.board.w ? side : below;
}

/**
 * How a puzzle is played on a stage of w × h px: 'plain' (board and tray side by side), 'zoom' (the same, and it
 * zooms), or 'strip' (a zooming board with the pieces in a scrolling strip: big puzzles on phones and small tablets).
 */
export type Mode = 'plain' | 'zoom' | 'strip';
export function modeFor(cols: number, rows: number, aspect: number, w: number, h: number): Mode {
  const { board } = layout(w, h, aspect, cols * rows);
  const px = Math.min(board.w / cols, board.h / rows);
  return px < MIN_SCATTER_PX ? 'strip' : px < MIN_PIECE_PX || isHuge(cols * rows) ? 'zoom' : 'plain';
}

/** Where a piece waiting in the strip is, in place of a spot on the table. */
export const IN_STRIP: [number, number] = [-99, -99];
export const inStrip = (p: [number, number]) => p[0] <= -90;

/** The strip and the board's window on a stage: the strip below on a tall screen, at the right on a wide one. */
export function stripLayout(w: number, h: number): { tall: boolean; view: Rect; strip: Rect; lanes: number } {
  const tall = h >= w;
  const lanes = Math.max(1, Math.min(4, Math.round((tall ? h : w) * 0.36 / STRIP_PITCH)));
  const thick = lanes * STRIP_PITCH + 8;
  return tall
    ? { tall, lanes, view: { x: 0, y: 0, w, h: h - thick }, strip: { x: 0, y: h - thick, w, h: thick } }
    : { tall, lanes, view: { x: 0, y: 0, w: w - thick, h }, strip: { x: w - thick, y: 0, w: thick, h } };
}
/** Room for each piece in the strip, px. */
export const STRIP_PITCH = 60;

/**
 * The strip's lanes: pieces in `order` dealt out in turn, then the ones no longer waiting left out. Taking a piece only
 * closes the gap in its own lane, and a piece put back returns to where it was.
 */
export function stripLanes(order: number[], waiting: (i: number) => boolean, lanes: number): number[][] {
  return Array.from({ length: lanes }, (_, l) => order.filter((i, k) => k % lanes === l && waiting(i)));
}

/** How near a drop must be on a zooming board: a small piece on screen gets a little more room, up to 0.6 of a cell. */
export const snapReach = (cellPx: number) => Math.min(0.6, Math.max(SNAP, 12 / cellPx));

/**
 * Top-left corners (cell units) for n pieces inside `tray` (also cell units): an even grid of spots, shuffled so
 * neighbors do not land together, each nudged a little so the pile looks tipped out rather than laid out.
 */
export function scatter(n: number, tray: Rect, rng: Rng): [number, number][] {
  const spanX = Math.max(0, tray.w - 1);
  const spanY = Math.max(0, tray.h - 1);
  const cols = Math.max(1, Math.round(Math.sqrt((n * (spanX + 1)) / (spanY + 1))));
  const rows = Math.ceil(n / cols);
  const stepX = cols > 1 ? spanX / (cols - 1) : 0;
  const stepY = rows > 1 ? spanY / (rows - 1) : 0;
  const spots = Array.from({ length: cols * rows }, (_, k) => k);
  for (let k = spots.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [spots[k], spots[j]] = [spots[j], spots[k]];
  }
  const nudge = (step: number) => (rng() - 0.5) * Math.min(step, 1) * 0.5;
  const within = (v: number, lo: number, span: number) => Math.min(lo + span, Math.max(lo, v));
  return spots.slice(0, n).map((k) => {
    const x = tray.x + (cols > 1 ? (k % cols) * stepX : spanX / 2) + nudge(stepX);
    const y = tray.y + (rows > 1 ? Math.floor(k / cols) * stepY : spanY / 2) + nudge(stepY);
    return [within(x, tray.x, spanX), within(y, tray.y, spanY)];
  });
}

/** Keeps a loose piece on the stage (cell units) after the screen turns or resizes. */
export function clampInto(p: [number, number], stage: Rect): [number, number] {
  const x = Math.min(Math.max(p[0], stage.x), stage.x + Math.max(0, stage.w - 1));
  const y = Math.min(Math.max(p[1], stage.y), stage.y + Math.max(0, stage.h - 1));
  return [x, y];
}

export const home = (i: number, cols: number): [number, number] => [i % cols, Math.floor(i / cols)];

export function snaps(p: [number, number], i: number, cols: number, reach = SNAP): boolean {
  const [hx, hy] = home(i, cols);
  return Math.hypot(p[0] - hx, p[1] - hy) < reach;
}

export function isEdge(i: number, cols: number, rows: number): boolean {
  const [c, r] = home(i, cols);
  return c === 0 || r === 0 || c === cols - 1 || r === rows - 1;
}

/** Draw order with the edge pieces moved to the top (end), keeping their order otherwise. */
export function edgesOnTop(order: number[], cols: number, rows: number): number[] {
  return [...order.filter((i) => !isEdge(i, cols, rows)), ...order.filter((i) => isEdge(i, cols, rows))];
}

/** The saved puzzle in progress. */
export interface Saved {
  picture: string;
  count: number;
  cols: number;
  rows: number;
  seed: number;
  placed: boolean[];
  pos: [number, number][];
}

export function isSaved(x: unknown): x is Saved {
  const s = x as Saved;
  return (
    !!s &&
    typeof s.picture === 'string' &&
    Number.isInteger(s.cols) &&
    Number.isInteger(s.rows) &&
    Number.isInteger(s.seed) &&
    Array.isArray(s.placed) &&
    Array.isArray(s.pos) &&
    s.placed.length === s.cols * s.rows &&
    s.pos.length === s.cols * s.rows
  );
}

const samePuzzle = (a: Pick<Saved, 'picture' | 'count'>, b: Pick<Saved, 'picture' | 'count'>) => a.picture === b.picture && a.count === b.count;

/** The puzzles in progress, newest first: one for each picture and piece count, so starting one never loses another. */
export const putSave = (saves: Saved[], s: Saved): Saved[] => [s, ...dropSave(saves, s)];
export const dropSave = (saves: Saved[], s: Pick<Saved, 'picture' | 'count'>): Saved[] => saves.filter((x) => !samePuzzle(x, s));
export const findSave = (saves: Saved[], picture: string, count: number): Saved | undefined => saves.find((x) => samePuzzle(x, { picture, count }));

/** Reads the stored list, plus the single puzzle older versions kept. */
export function readSaves(list: unknown, old: unknown): Saved[] {
  const saves = Array.isArray(list) ? list.filter(isSaved) : [];
  return isSaved(old) && !findSave(saves, old.picture, old.count) ? [...saves, old] : saves;
}

/** Splits photo ids (newest first) into the ones to keep, the newest `max` and any with a puzzle in progress, and the rest. */
export function sortPhotos(ids: string[], max: number, busy: string[]): { keep: string[]; drop: string[] } {
  const stays = (id: string, k: number) => k < max || busy.includes(id);
  return { keep: ids.filter(stays), drop: ids.filter((id, k) => !stays(id, k)) };
}

export const isDone = (placed: boolean[]) => placed.length > 0 && placed.every(Boolean);

/** Default for the faint picture on the board. */
export const ghostByDefault = (age: number) => age < 7;
