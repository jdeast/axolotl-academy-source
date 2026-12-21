import type { Point } from '../../platform/draw/strokes';
import { mulberry32 } from '../../platform/rng';

// Shared stroke basics live in the shell so other modules can draw too.
export { addPoint, curveSegments, smoothPoint, type Point } from '../../platform/draw/strokes';

// Studio drawing model. Pure: strokes are data; the canvas renderer in Canvas.tsx draws them.

export type BrushId = 'pen' | 'marker' | 'crayon' | 'eraser';

export interface Brush {
  id: BrushId;
  /** Multiplier on the chosen size. */
  width: number;
  alpha: number;
}

export const BRUSHES: Record<BrushId, Brush> = {
  pen: { id: 'pen', width: 1, alpha: 1 },
  marker: { id: 'marker', width: 2.2, alpha: 0.55 },
  crayon: { id: 'crayon', width: 1.6, alpha: 0.9 },
  eraser: { id: 'eraser', width: 3, alpha: 1 },
};

/** Line sizes in canvas pixels (logical, before devicePixelRatio). */
export const SIZES = [4, 10, 22] as const;

/** 24 colors: a rainbow in two shades, skin tones, and neutrals. */
export const PALETTE = [
  '#e53935', '#ff7043', '#ffb300', '#fdd835', '#7cb342', '#2e7d32',
  '#26c6da', '#1e88e5', '#3949ab', '#8e24aa', '#ec407a', '#f8bbd0',
  '#ffcdd2', '#ffe0b2', '#fff9c4', '#c8e6c9', '#b3e5fc', '#d1c4e9',
  '#f1c27d', '#c68642', '#8d5524', '#5d4037', '#9e9e9e', '#212121',
];

export interface Stroke {
  brush: BrushId;
  color: string;
  size: number;
  points: Point[];
  /** Seeds the crayon texture so redraws look identical. */
  seed: number;
}

/** Crayon texture: small dabs scattered along the stroke, the same every time for a given seed. */
export function crayonDabs(stroke: Stroke): { x: number; y: number; r: number; a: number }[] {
  const rng = mulberry32(stroke.seed);
  const w = stroke.size * BRUSHES.crayon.width;
  const dabs: { x: number; y: number; r: number; a: number }[] = [];
  for (let i = 1; i < stroke.points.length; i++) {
    const a = stroke.points[i - 1];
    const b = stroke.points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.ceil(len / (w * 0.35)));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      for (let j = 0; j < 3; j++) {
        dabs.push({
          x: a.x + (b.x - a.x) * t + (rng() - 0.5) * w,
          y: a.y + (b.y - a.y) * t + (rng() - 0.5) * w,
          r: w * (0.12 + rng() * 0.22),
          a: 0.35 + rng() * 0.5,
        });
      }
    }
  }
  return dabs;
}

// ---- history ----------------------------------------------------------------------------------------------------

export type Action = { kind: 'stroke'; stroke: Stroke } | { kind: 'clear' };

export interface History {
  done: Action[];
  undone: Action[];
}

export const emptyHistory = (): History => ({ done: [], undone: [] });

/** A new action clears the redo stack. Every action is kept: they are the picture, so dropping one would erase art. */
export function push(h: History, a: Action): History {
  return { done: [...h.done, a], undone: [] };
}

export function undo(h: History): History {
  if (!h.done.length) return h;
  return { done: h.done.slice(0, -1), undone: [...h.undone, h.done[h.done.length - 1]] };
}

export function redo(h: History): History {
  if (!h.undone.length) return h;
  return { done: [...h.done, h.undone[h.undone.length - 1]], undone: h.undone.slice(0, -1) };
}

/** The strokes visible now: everything after the last clear. */
export function visibleStrokes(h: History): Stroke[] {
  const lastClear = h.done.map((a) => a.kind).lastIndexOf('clear');
  return h.done.slice(lastClear + 1).flatMap((a) => (a.kind === 'stroke' ? [a.stroke] : []));
}

/** Newest strokes redrawn one by one; older ones are kept as an image, so a long drawing stays quick. */
export const LIVE_STROKES = 40;

/**
 * How to bring the image of older strokes up to date. `painted` is what it holds now; the result says whether to
 * wipe it first (undo or clear reached into it) and which strokes to add.
 */
export function settle(painted: readonly Stroke[], strokes: readonly Stroke[]): { reset: boolean; add: Stroke[] } {
  const reset = painted.length > strokes.length || painted.some((s, i) => s !== strokes[i]);
  const from = reset ? 0 : painted.length;
  return { reset, add: strokes.slice(from, Math.max(from, strokes.length - LIVE_STROKES)) };
}

export const isBlank = (h: History) => visibleStrokes(h).every((s) => s.brush === 'eraser');

// ---- gallery index ----------------------------------------------------------------------------------------------

export const GALLERY_KEY = 'gallery';
export const artKey = (id: string) => `art:${id}`;

export interface ArtEntry {
  id: string;
  ts: number;
  kind: 'draw' | 'color-in' | 'pbn';
}

/** Newest first. */
export const addArt = (list: ArtEntry[], e: ArtEntry): ArtEntry[] => [e, ...list.filter((x) => x.id !== e.id)];
export const removeArt = (list: ArtEntry[], id: string): ArtEntry[] => list.filter((x) => x.id !== id);
