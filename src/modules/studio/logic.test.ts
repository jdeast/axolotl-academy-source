import { describe, expect, it } from 'vitest';
import {
  LIVE_STROKES,
  PALETTE,
  addArt,
  addPoint,
  crayonDabs,
  curveSegments,
  emptyHistory,
  isBlank,
  push,
  redo,
  removeArt,
  settle,
  smoothPoint,
  undo,
  visibleStrokes,
  type Stroke,
} from './logic';

const stroke = (n: number, brush: Stroke['brush'] = 'pen'): Stroke => ({
  brush,
  color: '#000000',
  size: 10,
  points: Array.from({ length: n }, (_, i) => ({ x: i * 10, y: i * 5 })),
  seed: 42,
});

describe('input', () => {
  it('smoothing moves part of the way and starts at the raw point', () => {
    expect(smoothPoint(null, { x: 5, y: 5 })).toEqual({ x: 5, y: 5 });
    const p = smoothPoint({ x: 0, y: 0 }, { x: 10, y: 0 }, 0.5);
    expect(p).toEqual({ x: 5, y: 0 });
  });

  it('skips points too close together', () => {
    const pts = addPoint(addPoint([], { x: 0, y: 0 }), { x: 0.5, y: 0.5 });
    expect(pts.length).toBe(1);
    expect(addPoint(pts, { x: 5, y: 0 }).length).toBe(2);
  });

  it('curves connect through midpoints and end at the last point', () => {
    const segs = curveSegments(stroke(4).points);
    expect(segs.length).toBe(3);
    expect(segs[0][0]).toEqual({ x: 0, y: 0 });
    expect(segs[segs.length - 1][2]).toEqual({ x: 30, y: 15 });
    for (let i = 1; i < segs.length; i++) expect(segs[i][0]).toEqual(segs[i - 1][2]);
    expect(curveSegments(stroke(1).points)).toEqual([]);
  });

  it('crayon texture is the same on every redraw', () => {
    expect(crayonDabs(stroke(5, 'crayon'))).toEqual(crayonDabs(stroke(5, 'crayon')));
    expect(crayonDabs(stroke(5, 'crayon')).length).toBeGreaterThan(10);
  });
});

describe('undo and redo', () => {
  it('undoes and redoes strokes in order', () => {
    let h = push(push(emptyHistory(), { kind: 'stroke', stroke: stroke(2) }), { kind: 'stroke', stroke: stroke(3) });
    expect(visibleStrokes(h).length).toBe(2);
    h = undo(h);
    expect(visibleStrokes(h).length).toBe(1);
    h = redo(h);
    expect(visibleStrokes(h).map((s) => s.points.length)).toEqual([2, 3]);
  });

  it('a new stroke clears redo; undo on empty is a no-op', () => {
    let h = undo(push(emptyHistory(), { kind: 'stroke', stroke: stroke(2) }));
    h = push(h, { kind: 'stroke', stroke: stroke(4) });
    expect(h.undone).toEqual([]);
    const e = emptyHistory();
    expect(undo(e)).toBe(e);
    expect(redo(e)).toBe(e);
  });

  it('clear hides earlier strokes and can itself be undone', () => {
    let h = push(emptyHistory(), { kind: 'stroke', stroke: stroke(2) });
    h = push(h, { kind: 'clear' });
    expect(visibleStrokes(h)).toEqual([]);
    expect(isBlank(h)).toBe(true);
    h = undo(h);
    expect(visibleStrokes(h).length).toBe(1);
  });

  it('never drops a stroke, however long the drawing', () => {
    let h = emptyHistory();
    for (let i = 0; i < 1000; i++) h = push(h, { kind: 'stroke', stroke: stroke(2) });
    expect(visibleStrokes(h).length).toBe(1000);
  });

  it('older strokes settle into an image, rebuilt only when undo or clear reaches them', () => {
    const all = Array.from({ length: LIVE_STROKES + 10 }, () => stroke(2));
    expect(settle([], all.slice(0, LIVE_STROKES))).toEqual({ reset: false, add: [] });
    const first = settle([], all);
    expect(first.reset).toBe(false);
    expect(first.add.length).toBe(10);
    // The image plus the live strokes is always the whole picture.
    expect(settle(first.add, [...all, stroke(3)]).add).toEqual([all[10]]);
    expect(settle(first.add, all.slice(0, 20))).toEqual({ reset: false, add: [] });
    expect(settle(first.add, all.slice(0, 5))).toEqual({ reset: true, add: [] });
    expect(settle(first.add, [])).toEqual({ reset: true, add: [] });
    expect(settle(first.add, Array.from({ length: 12 }, () => stroke(2))).reset).toBe(true);
  });

  it('a picture with only eraser strokes counts as blank', () => {
    expect(isBlank(push(emptyHistory(), { kind: 'stroke', stroke: stroke(3, 'eraser') }))).toBe(true);
  });
});

describe('palette and gallery', () => {
  it('has 24 distinct colors', () => {
    expect(PALETTE.length).toBe(24);
    expect(new Set(PALETTE).size).toBe(24);
  });

  it('keeps the gallery newest first without duplicates', () => {
    let g = addArt([], { id: 'a', ts: 1, kind: 'draw' });
    g = addArt(g, { id: 'b', ts: 2, kind: 'draw' });
    g = addArt(g, { id: 'a', ts: 3, kind: 'draw' });
    expect(g.map((e) => e.id)).toEqual(['a', 'b']);
    expect(removeArt(g, 'a').map((e) => e.id)).toEqual(['b']);
  });
});
