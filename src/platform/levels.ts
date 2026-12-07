import { useEffect, useState } from 'react';
import type { ScopedStore } from './types';

// Level ladders, shared by every game and learn module that offers harder and easier levels (docs/ARCHITECTURE.md
// "Level ladders"). A ladder lists its rungs easiest first, each with the youngest age it suits. A rung is open when
// she is old enough, or when she has beaten the rung below it WINS_TO_OPEN times: mastery opens levels past her age
// one at a time. Rungs EASY_YEARS or more below her age are hidden as too easy, unless a grown-up turned easy levels
// back on for that module (moduleSettings[id].showEasy, set in the grown-up area). Pure apart from useLadderWins.

/** A rung this many years below her age is too easy to offer by default. */
export const EASY_YEARS = 3;
/** Wins on the hardest open rung that open the next one. */
export const WINS_TO_OPEN = 3;
/** Never offer fewer than this many rungs (or every open rung, when fewer are open) just because the rest are easy. */
export const MIN_SHOWN = 3;

export interface Rung<T> {
  value: T;
  minAge: number;
}

export interface ShownRung<T> extends Rung<T> {
  /** Open only because of her wins, not her age (shown with a ✨). */
  earned: boolean;
}

export const rungKey = (v: unknown) => String(v);

/** True when something made for `minAge` is too easy at `age`. */
export const isEasy = (minAge: number, age: number) => age >= minAge + EASY_YEARS;

/** The module's "show easy levels too" setting, set by a grown-up. */
export const showsEasy = (settings: Readonly<Record<string, unknown>>) => settings.showEasy === true;

/** How many rungs, from the bottom, are open: by age, then one more per rung beaten WINS_TO_OPEN times. At least 1. */
export function openCount<T>(ladder: readonly Rung<T>[], age: number, wins: Readonly<Record<string, number>>): number {
  let n = 0;
  while (n < ladder.length && (ladder[n].minAge <= age || (n > 0 && (wins[rungKey(ladder[n - 1].value)] ?? 0) >= WINS_TO_OPEN))) n++;
  return Math.max(1, Math.min(n, ladder.length));
}

/** The rungs to offer, easiest first: open ones, less the too-easy ones (keeping at least MIN_SHOWN). */
export function shownRungs<T>(
  ladder: readonly Rung<T>[],
  age: number,
  wins: Readonly<Record<string, number>>,
  showEasy: boolean,
): ShownRung<T>[] {
  const open = openCount(ladder, age, wins);
  let start = 0;
  if (!showEasy) {
    while (start < open && isEasy(ladder[start].minAge, age)) start++;
    start = Math.min(start, Math.max(0, open - MIN_SHOWN));
  }
  return ladder.slice(start, open).map((r) => ({ ...r, earned: r.minAge > age }));
}

/** The hardest rung open to her: where a game without a level picker plays. */
export const topRung = <T,>(ladder: readonly Rung<T>[], age: number, wins: Readonly<Record<string, number>>): Rung<T> =>
  ladder[openCount(ladder, age, wins) - 1];

/** The hardest rung open by age alone: a sensible first pick. */
export function ageRung<T>(ladder: readonly Rung<T>[], age: number): Rung<T> {
  let i = 0;
  while (i + 1 < ladder.length && ladder[i + 1].minAge <= age) i++;
  return ladder[i];
}

/** Adds one win on a rung. */
export const addWin = (wins: Readonly<Record<string, number>>, value: unknown): Record<string, number> => ({
  ...wins,
  [rungKey(value)]: (wins[rungKey(value)] ?? 0) + 1,
});

/** The age at which some rung of this ladder starts being hidden as too easy. */
export const easyFrom = <T,>(ladder: readonly Rung<T>[]) => Math.min(...ladder.map((r) => r.minAge)) + EASY_YEARS;

/** Store key for wins per rung. */
export const WINS_KEY = 'ladder-wins';

/** Wins per rung, kept in the module's own store under `key`. */
export function useLadderWins(store: ScopedStore, key = WINS_KEY) {
  const [wins, setWins] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    let live = true;
    void store.get<Record<string, number>>(key, {}).then((w) => live && setWins(w && typeof w === 'object' ? w : {}));
    return () => {
      live = false;
    };
  }, [store, key]);
  const win = (value: unknown) =>
    setWins((w) => {
      const next = addWin(w ?? {}, value);
      void store.set(key, next);
      return next;
    });
  return { wins, win };
}
