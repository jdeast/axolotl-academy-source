// Shared squish spring (P-01), used by the squishy shelf and Calm Cove's squeeze and melt. Pure.

/** Squash amount: 0 = resting, 1 = fully squished. Overshoots below 0 on release, which is the jiggle. */
export interface Spring {
  x: number;
  v: number;
}

export const REST: Spring = { x: 0, v: 0 };
/** Stiffness and damping: bouncy but settles in well under a second. */
export const STIFFNESS = 260;
export const DAMPING = 14;
/** Frame gaps are split into steps of at most this size, so a stalled frame never explodes the spring. */
export const MAX_DT = 1 / 120;

/** Advances the spring toward `target` by dt seconds (semi-implicit Euler, sub-stepped). */
export function stepSpring(s: Spring, target: number, dt: number): Spring {
  let { x, v } = s;
  let left = Math.max(0, Math.min(dt, 0.25));
  while (left > 1e-9) {
    const h = Math.min(MAX_DT, left);
    v += (STIFFNESS * (target - x) - DAMPING * v) * h;
    x += v * h;
    left -= h;
  }
  return { x, v };
}

export const isSettled = (s: Spring, target: number) => Math.abs(s.x - target) < 0.002 && Math.abs(s.v) < 0.02;

/** How deep a press squashes: grows with hold time, and with finger pressure when the device reports it. */
export function pressTarget(heldMs: number, pressure = 0.5): number {
  const hold = Math.min(1, 0.55 + heldMs / 900);
  // Browsers report 0.5 when pressure is unknown; treat that as neutral.
  const p = pressure > 0 && pressure !== 0.5 ? 0.7 + 0.6 * pressure : 1;
  return Math.min(1, hold * p);
}

/** Squash to scale: wider and shorter when pressed (area roughly kept), taller during the rebound. */
export function squashScale(x: number): { sx: number; sy: number } {
  const sy = 1 - 0.38 * x;
  const sx = 1 / Math.sqrt(Math.max(0.2, sy));
  return { sx, sy };
}

