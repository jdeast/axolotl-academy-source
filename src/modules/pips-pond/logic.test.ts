import { describe, expect, it } from 'vitest';
import catalog from '../../../content/squishies/squishies.json';
import {
  REST,
  isSettled,
  ownedSquishies,
  pressTarget,
  squashScale,
  stepSpring,
  validateCatalog,
  type SquishyCatalog,
} from './logic';

const run = (start: typeof REST, target: number, seconds: number, fps = 60) => {
  let s = start;
  const xs: number[] = [];
  for (let i = 0; i < seconds * fps; i++) {
    s = stepSpring(s, target, 1 / fps);
    xs.push(s.x);
  }
  return { s, xs };
};

describe('squish spring', () => {
  it('squashes toward the press target and settles there', () => {
    expect(isSettled(run(REST, 1, 1).s, 1)).toBe(true);
  });

  it('jiggles on release: overshoots past rest, then settles within a second', () => {
    const pressed = run(REST, 1, 1).s;
    const { s, xs } = run(pressed, 0, 1);
    expect(Math.min(...xs)).toBeLessThan(-0.05);
    expect(isSettled(s, 0)).toBe(true);
  });

  it('is frame-rate independent and survives a stalled frame', () => {
    const a = run(REST, 1, 0.5, 60).s.x;
    const b = run(REST, 1, 0.5, 120).s.x;
    expect(Math.abs(a - b)).toBeLessThan(0.02);
    const stalled = stepSpring({ x: 1, v: 0 }, 0, 5);
    expect(Number.isFinite(stalled.x)).toBe(true);
    expect(Math.abs(stalled.x)).toBeLessThan(1.5);
  });

  it('presses deeper the longer or harder you hold', () => {
    expect(pressTarget(0)).toBeLessThan(pressTarget(400));
    expect(pressTarget(5000)).toBe(1);
    expect(pressTarget(200, 0.1)).toBeLessThan(pressTarget(200, 0.9));
  });

  it('widens as it flattens and stretches on the rebound', () => {
    const flat = squashScale(1);
    expect(flat.sy).toBeLessThan(1);
    expect(flat.sx).toBeGreaterThan(1);
    expect(squashScale(0)).toEqual({ sx: 1, sy: 1 });
    expect(squashScale(-0.3).sy).toBeGreaterThan(1);
  });
});

describe('squishy catalog', () => {
  const c = catalog as SquishyCatalog;

  it('is valid and has six starter designs', () => {
    expect(validateCatalog(c)).toEqual([]);
    expect(c.starter.length).toBe(6);
  });

  it('owned = starters plus bought, in catalog order, ignoring unknown ids', () => {
    const extra = { ...c, squishies: [...c.squishies, { ...c.squishies[0], id: 'shop-1', name: 'Shop One' }] };
    expect(ownedSquishies(extra, []).length).toBe(6);
    expect(ownedSquishies(extra, ['shop-1', 'nope']).map((s) => s.id)).toContain('shop-1');
    expect(ownedSquishies(extra, ['shop-1']).length).toBe(7);
  });

  it('flags bad entries', () => {
    const bad = { starter: ['x'], squishies: [{ ...c.squishies[0], shape: 'cube' as never, body: 'pink' }] };
    expect(validateCatalog(bad).length).toBeGreaterThanOrEqual(3);
  });
});
