// Paint by numbers (S-04). Pure rules for the grid format in content/paint-by-number/*.json.

export interface PbnPicture {
  id: string;
  title: string;
  w: number;
  h: number;
  /** Colors as #rrggbb; cell value i means palette[i], shown to the child as number i + 1. */
  palette: string[];
  /** Row-major palette indexes, length w * h. */
  cells: number[];
}

/** Squares across or down a picture. */
export const MIN_SIZE = 8;
export const MAX_SIZE = 200;
/** The challenge pictures go up to 100 numbers. */
export const MAX_COLORS = 100;
export const progressKey = (id: string) => `pbn:${id}`;

// ---- pictures made from photos ------------------------------------------------------------------------------------

/** Where a child's own pictures (made from photos) are kept, newest first. */
export const CUSTOM_KEY = 'pbn-custom';
export const MAX_CUSTOM = 24;
/** Choices offered when making a picture from a photo. */
export const MAKE_SIZES = [16, 32, 48, 64, 100, 150, 200];
export const MAKE_COLORS = [6, 12, 24, 50, 100];

/** Stored own pictures, keeping only valid ones. */
export function normalizeCustom(raw: unknown): PbnPicture[] {
  if (!Array.isArray(raw)) return [];
  const shaped = (p: unknown): p is PbnPicture => {
    const q = p as PbnPicture | null;
    return !!q && typeof q === 'object' && typeof q.id === 'string' && Array.isArray(q.cells) && Array.isArray(q.palette);
  };
  return raw.filter((p): p is PbnPicture => shaped(p) && validatePbn(p).length === 0);
}

/** Adds a new picture first; the oldest drop off past MAX_CUSTOM. */
export const addCustom = (list: PbnPicture[], p: PbnPicture): PbnPicture[] => [p, ...list.filter((q) => q.id !== p.id)].slice(0, MAX_CUSTOM);
export const removeCustom = (list: PbnPicture[], id: string): PbnPicture[] => list.filter((q) => q.id !== id);

export function validatePbn(p: PbnPicture): string[] {
  const errs: string[] = [];
  const okSize = (n: number) => Number.isInteger(n) && n >= MIN_SIZE && n <= MAX_SIZE;
  if (!okSize(p.w) || !okSize(p.h)) errs.push(`size ${p.w}x${p.h} not within ${MIN_SIZE} to ${MAX_SIZE}`);
  if (p.cells.length !== p.w * p.h) errs.push('cells length must be w * h');
  if (p.palette.length < 2 || p.palette.length > MAX_COLORS) errs.push(`palette needs 2 to ${MAX_COLORS} colors`);
  if (!p.palette.every((c) => /^#[0-9a-f]{6}$/i.test(c))) errs.push('palette colors must be #rrggbb');
  if (p.cells.some((c) => !Number.isInteger(c) || c < 0 || c >= p.palette.length)) errs.push('cell outside palette');
  const used = new Set(p.cells);
  if (used.size !== p.palette.length) errs.push('every palette color must be used');
  return errs;
}

/** Painted flags per cell. */
export type Painted = boolean[];

export const blank = (p: PbnPicture): Painted => new Array(p.cells.length).fill(false);

/** Paints the cell only if it carries the selected number; wrong cells stay unpainted. Returns the same array if nothing changed. */
export function paintCell(p: PbnPicture, painted: Painted, index: number, selected: number): Painted {
  if (index < 0 || index >= p.cells.length || painted[index] || p.cells[index] !== selected) return painted;
  const next = painted.slice();
  next[index] = true;
  return next;
}

/** Cells left to paint for each color. */
export function remaining(p: PbnPicture, painted: Painted): number[] {
  const left = new Array(p.palette.length).fill(0);
  p.cells.forEach((c, i) => {
    if (!painted[i]) left[c] += 1;
  });
  return left;
}

export const isDone = (p: PbnPicture, painted: Painted) => painted.every(Boolean);

/** Grid cell under a point, or -1. `x`, `y` are in cell units. */
export function cellAt(p: PbnPicture, x: number, y: number): number {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  if (cx < 0 || cy < 0 || cx >= p.w || cy >= p.h) return -1;
  return cy * p.w + cx;
}

/** Cells on the line between two points (so a fast drag does not skip cells). */
export function cellsAlong(p: PbnPicture, a: { x: number; y: number }, b: { x: number; y: number }): number[] {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2));
  const out: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const c = cellAt(p, a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps);
    if (c >= 0 && out[out.length - 1] !== c) out.push(c);
  }
  return out;
}

/** Restores saved progress; anything that does not match the picture starts fresh. */
export function loadPainted(p: PbnPicture, raw: unknown): Painted {
  if (!Array.isArray(raw) || raw.length !== p.cells.length) return blank(p);
  return raw.map((v) => v === true);
}

// ---- pinch zoom ---------------------------------------------------------------------------------------------------

export interface View {
  scale: number;
  x: number;
  y: number;
}

export const MIN_SCALE = 1;
export const MAX_SCALE = 6;

/** Most zoom for a picture: MAX_SCALE, or more on big grids so their numbers can be read (`numbersPx` per cell). */
export const maxScaleFor = (cellsAcross: number, framePx: number, numbersPx: number) =>
  framePx > 0 ? Math.max(MAX_SCALE, Math.ceil((numbersPx * 1.5 * cellsAcross) / framePx)) : MAX_SCALE;

/** New view after a two-finger gesture: zoom by `factor` around `center`, then pan by `dx`, `dy` (screen px). */
export function pinch(v: View, factor: number, center: { x: number; y: number }, dx: number, dy: number, maxScale = MAX_SCALE): View {
  const scale = Math.min(maxScale, Math.max(MIN_SCALE, v.scale * factor));
  const k = scale / v.scale;
  return { scale, x: center.x - (center.x - v.x) * k + dx, y: center.y - (center.y - v.y) * k + dy };
}

/** Keeps the zoomed picture covering the frame (no panning off into empty space). */
export function clampView(v: View, frameW: number, frameH: number): View {
  const minX = frameW - frameW * v.scale;
  const minY = frameH - frameH * v.scale;
  return { scale: v.scale, x: Math.min(0, Math.max(minX, v.x)), y: Math.min(0, Math.max(minY, v.y)) };
}
