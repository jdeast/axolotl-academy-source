import type { Rng } from '../../platform/rng';

// Calm toys (C-02): glitter swirl and bubble pool. Pure particle rules; the canvases in Toys.tsx draw them.
// No goal, no score, no end (EVIDENCE.md G7). Units are fractions of the toy's square area.

// ---- glitter -------------------------------------------------------------------------------------------------------

export interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hue: number;
}

export const GRAVITY = 0.05; // fraction per s²: glitter settles slowly, like in syrup
export const DRAG = 1.6; // per second

export function makeGlitter(n: number, rng: Rng): Speck[] {
  return Array.from({ length: n }, () => ({ x: rng(), y: 0.75 + rng() * 0.24, vx: 0, vy: 0, hue: Math.floor(rng() * 360) }));
}

/** A finger stirring at (x, y) moving with velocity (dx, dy) per second pushes nearby glitter. */
export function stir(specks: Speck[], x: number, y: number, dx: number, dy: number, radius = 0.18): Speck[] {
  return specks.map((s) => {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d >= radius) return s;
    const k = (1 - d / radius) * 0.6;
    // Push along the finger and swirl a little around it.
    const swirl = 0.4 * Math.hypot(dx, dy);
    const ax = dx * k + (-(s.y - y) / (d || 1)) * swirl * k;
    const ay = dy * k + ((s.x - x) / (d || 1)) * swirl * k;
    return { ...s, vx: s.vx + ax, vy: s.vy + ay };
  });
}

/** Advances glitter by dt seconds: drag, slow settling, soft bounces off the jar walls. */
export function stepGlitter(specks: Speck[], dt: number): Speck[] {
  const t = Math.min(dt, 0.05);
  const keep = Math.exp(-DRAG * t);
  return specks.map((s) => {
    let vx = s.vx * keep;
    let vy = s.vy * keep + GRAVITY * t;
    let x = s.x + vx * t;
    let y = s.y + vy * t;
    if (x < 0) [x, vx] = [0, Math.abs(vx) * 0.3];
    if (x > 1) [x, vx] = [1, -Math.abs(vx) * 0.3];
    if (y < 0) [y, vy] = [0, Math.abs(vy) * 0.3];
    if (y > 1) [y, vy] = [1, 0];
    return { ...s, x, y, vx, vy };
  });
}

/** How stirred-up the jar is (0 = settled): the average speed. */
export const activity = (specks: Speck[]) => specks.reduce((a, s) => a + Math.hypot(s.vx, s.vy), 0) / Math.max(1, specks.length);

// ---- bubble pool ------------------------------------------------------------------------------------------------

export interface Bubble {
  id: number;
  x: number;
  y: number;
  r: number;
}

export const MIN_R = 0.03;
export const MAX_R = 0.22;
/** Bubbles rise this fast (fraction per second) and wrap from top back to the bottom: a pool that never runs out. */
export const RISE = 0.04;

export function makeBubbles(n: number, rng: Rng, firstId = 1): Bubble[] {
  return Array.from({ length: n }, (_, i) => ({ id: firstId + i, x: 0.1 + rng() * 0.8, y: 0.1 + rng() * 0.85, r: MIN_R + rng() * 0.05 }));
}

/** Gentle rise with a little side wobble; bubbles that leave the top come back in at the bottom. */
export function stepBubbles(bs: Bubble[], dt: number, t: number, held: Set<number>): Bubble[] {
  return bs.map((b) => {
    if (held.has(b.id)) return b;
    let y = b.y - RISE * (1 + (0.12 - b.r) * 2) * dt;
    const x = Math.min(1 - b.r, Math.max(b.r, b.x + Math.sin(t * 1.3 + b.id) * 0.01 * dt));
    if (y < -b.r) y = 1 + b.r;
    return { ...b, x, y };
  });
}

/** Two touching bubbles merge into one with their combined area, up to MAX_R. */
export function mergeBubbles(bs: Bubble[]): { bubbles: Bubble[]; merged: boolean } {
  for (let i = 0; i < bs.length; i++) {
    for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i];
      const b = bs[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r) continue;
      const r = Math.min(MAX_R, Math.sqrt(a.r * a.r + b.r * b.r));
      const big = a.r >= b.r ? a : b;
      const merged = { id: big.id, x: (a.x * a.r ** 2 + b.x * b.r ** 2) / (a.r ** 2 + b.r ** 2), y: (a.y * a.r ** 2 + b.y * b.r ** 2) / (a.r ** 2 + b.r ** 2), r };
      return { bubbles: [...bs.filter((x) => x !== a && x !== b), merged], merged: true };
    }
  }
  return { bubbles: bs, merged: false };
}

/** The bubble under a point (topmost first), or null. */
export function bubbleAt(bs: Bubble[], x: number, y: number): Bubble | null {
  for (let i = bs.length - 1; i >= 0; i--) if (Math.hypot(bs[i].x - x, bs[i].y - y) <= bs[i].r) return bs[i];
  return null;
}

/** Most bubbles in the pool at once. */
export const MAX_BUBBLES = 13;

/** Popping a bubble sends new small ones up from below (two while there is room), so the pool never empties. */
export function pop(bs: Bubble[], id: number, rng: Rng, nextId: number): Bubble[] {
  const rest = bs.filter((b) => b.id !== id);
  const n = rest.length + 2 <= MAX_BUBBLES ? 2 : 1;
  return [...rest, ...makeBubbles(n, rng, nextId).map((b) => ({ ...b, y: 0.95 }))];
}
