import type { Rng } from '../../platform/rng';

// Dumpling Drop rules, kept apart from the physics (Matter.js lives in DumplingDrop.tsx). Pure.

export interface Tier {
  id: string;
  name: string;
  /** Radius as a fraction of the jar width. */
  radius: number;
  body: string;
  shade: string;
  /** Points for making this tier by a merge. */
  points: number;
}

export function validateTiers(tiers: Tier[]): string[] {
  const errs: string[] = [];
  if (tiers.length !== 11) errs.push('expected 11 tiers');
  for (let i = 1; i < tiers.length; i++) {
    if (tiers[i].radius <= tiers[i - 1].radius) errs.push(`${tiers[i].id} must be bigger than ${tiers[i - 1].id}`);
    if (tiers[i].points <= tiers[i - 1].points) errs.push(`${tiers[i].id} must be worth more than ${tiers[i - 1].id}`);
  }
  for (const t of tiers) if (!/^#[0-9a-f]{6}$/i.test(t.body) || !/^#[0-9a-f]{6}$/i.test(t.shade)) errs.push(`${t.id}: colors`);
  if (new Set(tiers.map((t) => t.id)).size !== tiers.length) errs.push('duplicate ids');
  return errs;
}

export type MergeOutcome = { kind: 'merge'; tier: number; points: number } | { kind: 'vanish'; points: number } | null;

/**
 * Two dumplings touching: equal tiers merge into the next tier up. Two of the biggest tier vanish for a bonus
 * (the jar can always be cleared a little). Different tiers just bump.
 */
export function merge(a: number, b: number, tiers: Tier[]): MergeOutcome {
  if (a !== b) return null;
  if (a >= tiers.length - 1) return { kind: 'vanish', points: tiers[a].points * 2 };
  return { kind: 'merge', tier: a + 1, points: tiers[a + 1].points };
}

/** Only the five smallest tiers are ever dropped; smaller ones more often. */
export const DROP_TIERS = 5;
export function nextDrop(rng: Rng): number {
  const weights = [5, 4, 3, 2, 1];
  const total = weights.reduce((s, w) => s + w, 0);
  let x = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i];
    if (x < 0) return i;
  }
  return 0;
}

/** Keeps the drop point inside the jar walls for a dumpling of this radius (all in jar-width units). */
export const clampDropX = (x: number, radius: number) => Math.min(1 - radius, Math.max(radius, x));

// ---- game over ----------------------------------------------------------------------------------------------------

/** The line is this far from the top of the jar (fraction of jar height). */
export const LINE_Y = 0.16;
/** A dumpling must stay over the line this long before the game ends, so a bounce does not end it. */
export const OVER_LINE_MS = 2000;
/** Fresh drops get this long to fall before they count. */
export const DROP_GRACE_MS = 1200;

export interface Watched {
  id: number;
  /** Top edge of the dumpling, fraction of jar height (0 = top). */
  top: number;
  bornAt: number;
}

/**
 * Tracks how long each dumpling has stayed over the line. Returns the updated timers and whether the game is over.
 * `since` maps body id to when it first went over the line.
 */
export function checkOver(bodies: Watched[], since: Map<number, number>, now: number): { since: Map<number, number>; over: boolean } {
  const next = new Map<number, number>();
  let over = false;
  for (const b of bodies) {
    if (now - b.bornAt < DROP_GRACE_MS || b.top >= LINE_Y) continue;
    const start = since.get(b.id) ?? now;
    next.set(b.id, start);
    if (now - start >= OVER_LINE_MS) over = true;
  }
  return { since: next, over };
}

export const BEST_KEY = 'best';

// ---- power-ups ----------------------------------------------------------------------------------------------------
// Earned by math practice (ctx.powerUps, see economy.ts); each use costs one. The player picks which, nothing random.

export type PowerUp = 'pluck' | 'shake' | 'swap';

export const POWER_UPS: { id: PowerUp; icon: string; label: string }[] = [
  { id: 'pluck', icon: '🥢', label: 'Chopsticks: tap a dumpling to take it out' },
  { id: 'shake', icon: '🫨', label: 'Shake the jar so the pile settles' },
  { id: 'swap', icon: '🔄', label: 'Swap this dumpling with the next one' },
];

/** Shake: each dumpling gets a hop up and a nudge sideways (physics units per step). Small ones hop higher. */
export function shakeKicks(radii: number[], rng: Rng): { x: number; y: number }[] {
  return radii.map((r) => {
    const lift = 3 + 4 * (1 - Math.min(1, r / 0.2));
    return { x: (rng() * 2 - 1) * 3, y: -lift * (0.8 + rng() * 0.4) };
  });
}

/** Swap: the current and next drops trade places. `changed` is false when they are the same (nothing to pay for). */
export const swapDrops = (current: number, upcoming: number) => ({ current: upcoming, upcoming: current, changed: current !== upcoming });
