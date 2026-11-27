// Pip's movement and moods. Pure: callers pass time steps. Positions are fractions of Pip's area (0..1).
// Pip is always content: there are no hunger, sadness, or neglect states (MODULES.md, pips-pond).

export type PipMode = 'idle' | 'swim' | 'react';

export interface PipState {
  x: number;
  y: number;
  /** 1 faces right, -1 faces left. */
  facing: 1 | -1;
  mode: PipMode;
  /** Seconds left in the current reaction. */
  reactLeft: number;
  /** Running clock for the idle wiggle, in seconds. */
  t: number;
}

/** Fraction of the area per second. */
export const SWIM_SPEED = 0.45;
export const REACT_S = 0.8;
export const ARRIVE = 0.008;

export const pipAt = (x: number, y: number): PipState => ({ x, y, facing: 1, mode: 'idle', reactLeft: 0, t: 0 });

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Advances Pip by dt seconds. With a target, Pip swims to it (slowing in the last stretch) and faces the way it is
 * going; on arrival Pip idles. A reaction plays out before swimming resumes.
 */
export function stepPip(s: PipState, target: { x: number; y: number } | null, dt: number): PipState {
  const d = Math.max(0, Math.min(dt, 0.1));
  let next: PipState = { ...s, t: s.t + d };
  if (next.mode === 'react') {
    next.reactLeft = Math.max(0, next.reactLeft - d);
    if (next.reactLeft > 0) return next;
    next.mode = 'idle';
  }
  if (!target) return { ...next, mode: 'idle' };
  const tx = clamp01(target.x);
  const ty = clamp01(target.y);
  const dx = tx - next.x;
  const dy = ty - next.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= ARRIVE) return { ...next, x: tx, y: ty, mode: 'idle' };
  // Ease in the last 15% of the way so Pip glides to a stop.
  const speed = SWIM_SPEED * Math.min(1, 0.25 + dist / 0.15);
  const stepLen = Math.min(dist, speed * d);
  next = { ...next, x: next.x + (dx / dist) * stepLen, y: next.y + (dy / dist) * stepLen, mode: 'swim' };
  if (Math.abs(dx) > 0.004) next.facing = dx > 0 ? 1 : -1;
  return next;
}

export const arrived = (s: PipState, target: { x: number; y: number } | null) =>
  !target || Math.hypot(target.x - s.x, target.y - s.y) <= ARRIVE;

/** A happy hop (a squishy was squished, new decor appeared, or Pip was tapped). */
export const react = (s: PipState): PipState => ({ ...s, mode: 'react', reactLeft: REACT_S });

export interface Pose {
  /** Vertical offset in fractions of Pip's height (negative is up). */
  lift: number;
  /** Tail swing in degrees. */
  tail: number;
  /** Gill sway in degrees. */
  gills: number;
}

/** Drawing pose. With reduced motion Pip holds still apart from where it is. */
export function pose(s: PipState, reducedMotion = false): Pose {
  if (reducedMotion) return { lift: 0, tail: 0, gills: 0 };
  const swim = s.mode === 'swim';
  const hop = s.mode === 'react' ? Math.sin(Math.PI * (1 - s.reactLeft / REACT_S)) : 0;
  return {
    lift: -0.06 * Math.sin(s.t * 2) - 0.45 * hop,
    tail: (swim ? 22 : 7) * Math.sin(s.t * (swim ? 11 : 3)),
    gills: (swim ? 4 : 9) * Math.sin(s.t * 4) + 12 * hop,
  };
}
