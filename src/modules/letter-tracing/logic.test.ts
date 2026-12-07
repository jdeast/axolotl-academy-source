import { describe, expect, it } from 'vitest';
import data from '../../../content/letter-tracing/letters.json';
import { addStar, BOX_H, BOX_W, follow, grab, isDot, levelFor, spoken, strokeDone, strokePoints, toleranceFor, type Pt } from './logic';

const strokes = data.strokes as Record<string, string[]>;

describe('letter data', () => {
  it('has strokes for every letter in every group, inside the box', () => {
    const all = data.groups.flatMap((g) => g.letters);
    expect(all).toHaveLength(26 + 26 + 10);
    for (const l of all) {
      expect(strokes[l], l).toBeDefined();
      for (const s of strokes[l]) {
        const pts = strokePoints(s);
        expect(pts.length, `${l}: ${s}`).toBeGreaterThan(1);
        for (const [x, y] of pts) {
          expect(x, l).toBeGreaterThanOrEqual(0);
          expect(x, l).toBeLessThanOrEqual(BOX_W);
          expect(y, l).toBeGreaterThanOrEqual(0);
          expect(y, l).toBeLessThanOrEqual(BOX_H);
        }
      }
    }
  });

  it('samples evenly, so a trace cannot skip ahead', () => {
    for (const l of Object.keys(strokes))
      for (const s of strokes[l]) {
        const pts = strokePoints(s);
        for (let i = 1; i < pts.length; i++) expect(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]), `${l}: ${s}`).toBeLessThan(4);
      }
  });

  it('rejects a curve that does not start at the pen', () => {
    expect(() => strokePoints('M0 0 A50 50 10 10 0 90')).toThrow();
  });
});

describe('tracing', () => {
  const line = strokePoints('M10 10 L90 10');
  const tol = toleranceFor(0);

  it('starts only at the start of the stroke', () => {
    expect(grab(line, 0, [12, 12], tol)).toBe(0);
    expect(grab(line, 0, [88, 10], tol)).toBeNull();
  });

  it('follows the finger along the stroke to the end', () => {
    let p = 0;
    for (let x = 10; x <= 90; x += 3) p = follow(line, p, [x, 11], tol);
    expect(strokeDone(line, p)).toBe(true);
  });

  it('does not jump far ahead or go backwards', () => {
    expect(follow(line, 0, [80, 10], tol)).toBe(0);
    const p = follow(line, 5, [12, 10], tol);
    expect(p).toBe(5);
  });

  it('a lifted finger carries on from where it stopped', () => {
    let p = 0;
    for (let x = 10; x <= 40; x += 3) p = follow(line, p, [x, 10], tol);
    expect(grab(line, p, line[p], tol)).toBe(p);
  });

  it('cannot cut a circle short by going backwards round it', () => {
    const o = strokePoints(strokes.o[0]);
    let p = grab(o, 0, o[0], tol)!;
    // Going the wrong way round from the start: the points just before the end are near, but too far ahead.
    for (let k = o.length - 2; k > o.length - 12; k--) p = follow(o, p, o[k], tol);
    expect(strokeDone(o, p)).toBe(false);
  });

  it('a dot is done with a touch', () => {
    const dot = strokePoints(strokes.i[1]);
    expect(isDot(dot)).toBe(true);
    const p = grab(dot, 0, [50, 32] as Pt, tol);
    expect(p).not.toBeNull();
    expect(strokeDone(dot, p!)).toBe(true);
    expect(strokeDone(dot, 0)).toBe(false);
  });
});

describe('stars', () => {
  it('guides fade with each star, then stay at writing from memory', () => {
    let s: Record<string, number> = {};
    expect(levelFor(s.a ?? 0)).toBe(0);
    s = addStar(addStar(s, 'a'), 'a');
    expect(levelFor(s.a)).toBe(2);
    s = addStar(addStar(s, 'a'), 'a');
    expect(s.a).toBe(3);
  });

  it('says letters so they can be told apart', () => {
    expect(spoken('b')).toBe('b');
    expect(spoken('B')).toBe('capital B');
    expect(spoken('7')).toBe('number 7');
  });
});
