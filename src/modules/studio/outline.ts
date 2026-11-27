// Color-in outlines (S-03). Format: content/outlines/<id>.svg with a viewBox, fillable regions as
// <path class="r" id="..." d="..."/> (closed, later ones draw on top), and line-only details as <path class="line" d="..."/>.
// Parsed with a small pure reader (no DOM) so it is testable and the format stays simple.

export interface Region {
  id: string;
  d: string;
}

export interface Outline {
  viewBox: string;
  regions: Region[];
  lines: string[];
}

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;

export function parseOutline(svg: string): Outline {
  const viewBox = attr(svg.match(/<svg\b[^>]*>/)?.[0] ?? '', 'viewBox') ?? '0 0 200 200';
  const regions: Region[] = [];
  const lines: string[] = [];
  for (const tag of svg.match(/<path\b[^>]*\/?>/g) ?? []) {
    const d = attr(tag, 'd');
    if (!d) continue;
    const cls = attr(tag, 'class');
    if (cls === 'r') regions.push({ id: attr(tag, 'id') ?? `r${regions.length}`, d });
    else if (cls === 'line') lines.push(d);
  }
  return { viewBox, regions, lines };
}

export function validateOutline(o: Outline): string[] {
  const errs: string[] = [];
  if (!/^0 0 \d+ \d+$/.test(o.viewBox)) errs.push('viewBox must be "0 0 w h"');
  if (o.regions.length < 3) errs.push('needs at least 3 regions');
  const ids = new Set<string>();
  for (const r of o.regions) {
    if (ids.has(r.id)) errs.push(`duplicate region ${r.id}`);
    ids.add(r.id);
    if (!/[Zz]\s*$/.test(r.d)) errs.push(`region ${r.id} is not closed`);
  }
  return errs;
}

// ---- filling ----------------------------------------------------------------------------------------------------

export type Fills = Record<string, string>;

export interface FillHistory {
  done: Fills[];
  undone: Fills[];
}

export const startFills = (): FillHistory => ({ done: [{}], undone: [] });
export const currentFills = (h: FillHistory): Fills => h.done[h.done.length - 1];

/** Fills one region; tapping with the same color again is a no-op (no empty undo steps). */
export function fill(h: FillHistory, regionId: string, color: string): FillHistory {
  const cur = currentFills(h);
  if (cur[regionId] === color) return h;
  return { done: [...h.done, { ...cur, [regionId]: color }].slice(-200), undone: [] };
}

export function undoFill(h: FillHistory): FillHistory {
  if (h.done.length <= 1) return h;
  return { done: h.done.slice(0, -1), undone: [...h.undone, h.done[h.done.length - 1]] };
}

export function redoFill(h: FillHistory): FillHistory {
  if (!h.undone.length) return h;
  return { done: [...h.done, h.undone[h.undone.length - 1]], undone: h.undone.slice(0, -1) };
}

// ---- crayon on a coloring page --------------------------------------------------------------------------------------

/** A free-drawn crayon line, in the outline's viewBox units. */
export interface Stroke {
  color: string;
  width: number;
  points: [number, number][];
}

/** One state of the page: region fills plus crayon lines. Fills and crayon share one undo history. */
export interface Snapshot {
  fills: Fills;
  strokes: Stroke[];
}

export interface PageHistory {
  done: Snapshot[];
  undone: Snapshot[];
}

const HISTORY_CAP = 200;
export const startPage = (): PageHistory => ({ done: [{ fills: {}, strokes: [] }], undone: [] });
export const currentPage = (h: PageHistory): Snapshot => h.done[h.done.length - 1];
const push = (h: PageHistory, s: Snapshot): PageHistory => ({ done: [...h.done, s].slice(-HISTORY_CAP), undone: [] });

export function fillRegion(h: PageHistory, regionId: string, color: string): PageHistory {
  const cur = currentPage(h);
  if (cur.fills[regionId] === color) return h;
  return push(h, { ...cur, fills: { ...cur.fills, [regionId]: color } });
}

/** Adds a crayon line; a tap with no movement still leaves a dot. Empty lines are ignored. */
export function addStroke(h: PageHistory, stroke: Stroke): PageHistory {
  if (!stroke.points.length) return h;
  const cur = currentPage(h);
  return push(h, { ...cur, strokes: [...cur.strokes, stroke] });
}

export function undoPage(h: PageHistory): PageHistory {
  if (h.done.length <= 1) return h;
  return { done: h.done.slice(0, -1), undone: [...h.undone, h.done[h.done.length - 1]] };
}

export function redoPage(h: PageHistory): PageHistory {
  if (!h.undone.length) return h;
  return { done: [...h.done, h.undone[h.undone.length - 1]], undone: h.undone.slice(0, -1) };
}

/** SVG path data for a crayon line (a dot when it has one point). */
export function strokeD(points: [number, number][]): string {
  if (!points.length) return '';
  const [x0, y0] = points[0];
  if (points.length === 1) return `M${x0} ${y0}l0.01 0`;
  return `M${x0} ${y0}` + points.slice(1).map(([x, y]) => `L${x} ${y}`).join('');
}

const round = (n: number) => Math.round(n * 10) / 10;
export const strokeSvg = (s: Stroke) =>
  `<path d="${strokeD(s.points.map(([x, y]) => [round(x), round(y)] as [number, number]))}" fill="none" stroke="${s.color}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** A standalone SVG of the colored picture (for saving as PNG). Crayon sits over fills and under the black lines. */
export function coloredSvg(o: Outline, fills: Fills, size = 1000, strokes: Stroke[] = []): string {
  const paths = o.regions
    .map((r) => `<path d="${r.d}" fill="${fills[r.id] ?? '#ffffff'}" stroke="#222" stroke-width="3" stroke-linejoin="round"/>`)
    .join('');
  const crayon = strokes.map(strokeSvg).join('');
  const edges = strokes.length ? o.regions.map((r) => `<path d="${r.d}" fill="none" stroke="#222" stroke-width="3" stroke-linejoin="round"/>`).join('') : '';
  const lines = o.lines.map((d) => `<path d="${d}" fill="none" stroke="#222" stroke-width="3" stroke-linecap="round"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${o.viewBox}" width="${size}" height="${size}"><rect width="100%" height="100%" fill="#fff"/>${paths}${crayon}${edges}${lines}</svg>`;
}
