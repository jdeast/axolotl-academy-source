import type { Rng } from '../../platform/rng';

// Rhythm Echo: listen, then play it back. Two games: 🎨 notes (four colored pads light up in a tune that grows by one
// note each round) and 👏 rhythm (a drum pattern of short and long gaps, tapped back on one big drum). No lives:
// a slip replays the same tune, and two slips make it one note shorter. Pure: tunes, rhythms, judging.

export const PADS = 4;

/** Notes a first tune has, by age. */
export const startLength = (age: number) => (age < 6 ? 2 : 3);
export const MAX_LENGTH = 20;

/** Below her best by this much is where a game starts once she has a best: no need to climb from the bottom again. */
export const BEST_HEADROOM = 2;
/** Where a game starts: by age, or just under her best (mastery), whichever is longer. Never at `max` itself. */
export const openingLength = (floor: number, best: number, max: number) => Math.max(floor, Math.min(best - BEST_HEADROOM, max - 1));

/** Milliseconds per note when the tune is played, a little slower for young players and longer tunes stay steady. */
export const noteMs = (age: number) => (age < 6 ? 700 : age < 9 ? 600 : 500);

/** A new tune: the same notes, one more on the end. Never the same pad three times running (hard to hear). */
export function extend(tune: readonly number[], rng: Rng): number[] {
  let p = Math.floor(rng() * PADS);
  const n = tune.length;
  if (n >= 2 && tune[n - 1] === tune[n - 2] && p === tune[n - 1]) p = (p + 1 + Math.floor(rng() * (PADS - 1))) % PADS;
  return [...tune, p];
}

export function newTune(length: number, rng: Rng): number[] {
  let t: number[] = [];
  while (t.length < length) t = extend(t, rng);
  return t;
}

export interface Echo {
  tune: number[];
  /** Notes she has played back right so far. */
  played: number;
  /** Slips at this length. */
  slips: number;
}

export type Heard = 'ok' | 'done' | 'slip';

/** One tap on a pad while she plays it back. */
export function hear(e: Echo, pad: number): { echo: Echo; heard: Heard } {
  if (pad !== e.tune[e.played]) return { echo: { ...e, played: 0, slips: e.slips + 1 }, heard: 'slip' };
  const played = e.played + 1;
  return { echo: { ...e, played }, heard: played === e.tune.length ? 'done' : 'ok' };
}

/** After a finished tune: one note longer. After a second slip: one note shorter (never below the start). */
export function nextRound(e: Echo, heard: 'done' | 'slip', start: number, rng: Rng): Echo {
  if (heard === 'done') return { tune: e.tune.length >= MAX_LENGTH ? e.tune : extend(e.tune, rng), played: 0, slips: 0 };
  if (e.slips >= 2 && e.tune.length > start) return { tune: e.tune.slice(0, -1), played: 0, slips: 0 };
  return { ...e, played: 0 };
}

// ---- rhythm -------------------------------------------------------------------------------------------------------

/** Gaps between drum hits, in beats. */
export const GAPS = [1, 0.5, 2] as const;
export const BEAT_MS = 520;

/** A rhythm of `hits` drum hits: the gaps between them, in beats. Short gaps come in pairs so it swings. */
export function newRhythm(hits: number, rng: Rng): number[] {
  const gaps: number[] = [];
  while (gaps.length < hits - 1) {
    const r = rng();
    if (r < 0.3 && gaps.length < hits - 2) gaps.push(0.5, 0.5);
    else gaps.push(r < 0.8 ? 1 : 2);
  }
  // A rhythm of all even gaps is just counting; make sure there is something to hear.
  if (hits >= 3 && gaps.every((g) => g === gaps[0])) gaps[gaps.length - 1] = gaps[0] === 1 ? 2 : 1;
  return gaps.slice(0, hits - 1);
}

/**
 * Whether her taps (times in ms) match the gaps. Her speed does not matter: her gaps are scaled to the same total
 * length first; then each gap must be within about a third of the right one.
 */
export function rhythmMatches(gaps: readonly number[], taps: readonly number[], tolerance = 0.35): boolean {
  if (taps.length !== gaps.length + 1) return false;
  if (gaps.length === 0) return true;
  const hers = taps.slice(1).map((t, i) => t - taps[i]);
  const total = hers.reduce((a, b) => a + b, 0);
  const want = gaps.reduce((a, b) => a + b, 0);
  if (total <= 0) return false;
  return hers.every((h, i) => Math.abs((h / total) * want - gaps[i]) <= tolerance * gaps[i] + 0.12);
}

/** How long to wait after her last tap before judging (a hit or two may be missing). */
export const waitMs = (gaps: readonly number[]) => BEAT_MS * (Math.max(1, ...gaps) + 1.5);
