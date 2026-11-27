import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../platform/rng';
import {
  MAX_BUBBLES,
  MAX_R,
  activity,
  bubbleAt,
  makeBubbles,
  makeGlitter,
  mergeBubbles,
  pop,
  stepBubbles,
  stepGlitter,
  stir,
  type Bubble,
} from './toys';

describe('glitter swirl', () => {
  it('starts settled at the bottom, stirs up, then settles again by itself', () => {
    let g = makeGlitter(200, mulberry32(1));
    expect(g.every((s) => s.y >= 0.75)).toBe(true);
    g = stir(g, 0.5, 0.85, 3, -4);
    expect(activity(g)).toBeGreaterThan(0.1);
    for (let i = 0; i < 60 * 20; i++) g = stepGlitter(g, 1 / 60);
    expect(activity(g)).toBeLessThan(0.02);
    expect(g.filter((s) => s.y > 0.8).length).toBeGreaterThan(150);
  });

  it('only moves glitter near the finger and keeps it in the jar', () => {
    const g = makeGlitter(50, mulberry32(2));
    const far = stir(g, 0.5, -1, 9, 9);
    expect(far).toEqual(g);
    let s = stir(g, 0.5, 0.9, 50, -50);
    for (let i = 0; i < 300; i++) s = stepGlitter(s, 1 / 60);
    expect(s.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)).toBe(true);
  });
});

describe('bubble pool', () => {
  const b = (id: number, x: number, y: number, r: number): Bubble => ({ id, x, y, r });

  it('touching bubbles merge, keeping their total area, up to a size limit', () => {
    const { bubbles, merged } = mergeBubbles([b(1, 0.5, 0.5, 0.05), b(2, 0.55, 0.5, 0.05), b(3, 0.1, 0.1, 0.03)]);
    expect(merged).toBe(true);
    expect(bubbles.length).toBe(2);
    const big = bubbles.find((x) => x.id === 1)!;
    expect(big.r).toBeCloseTo(Math.sqrt(2 * 0.05 ** 2));
    expect(mergeBubbles([b(1, 0, 0, 0.2), b(2, 0, 0, 0.2)]).bubbles[0].r).toBe(MAX_R);
    expect(mergeBubbles([b(1, 0, 0, 0.01), b(2, 0.5, 0.5, 0.01)]).merged).toBe(false);
  });

  it('rises, wraps from the top to the bottom, and leaves held bubbles where the finger is', () => {
    const start = [b(1, 0.5, 0.02, 0.05), b(2, 0.5, 0.5, 0.05)];
    let s = start;
    for (let i = 0; i < 120; i++) s = stepBubbles(s, 1 / 60, i / 60, new Set([2]));
    expect(s[0].y).toBeGreaterThan(0.9);
    expect(s[1]).toEqual(start[1]);
  });

  it('popping makes room for new bubbles, so the pool never empties (no end)', () => {
    let s = makeBubbles(5, mulberry32(3));
    for (let i = 0; i < 20; i++) s = pop(s, s[0].id, mulberry32(i), 100 + i * 2);
    expect(s.length).toBeGreaterThanOrEqual(5);
    expect(s.length).toBeLessThanOrEqual(MAX_BUBBLES);
    expect(new Set(s.map((x) => x.id)).size).toBe(s.length);
  });

  it('finds the bubble under a finger', () => {
    const s = [b(1, 0.2, 0.2, 0.05), b(2, 0.21, 0.2, 0.05)];
    expect(bubbleAt(s, 0.2, 0.2)?.id).toBe(2);
    expect(bubbleAt(s, 0.9, 0.9)).toBeNull();
  });
});
